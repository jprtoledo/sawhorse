// A ferramenta Móvel: edita um móvel direto no 3D. Passando o cursor numa peça, as faces que
// têm alça acendem (as faces de fora mudam largura, altura e profundidade; as de dentro, os
// parâmetros que as movem: recuo do rodapé, altura do vão de gavetas, avanço do tampo...).
// Arrastar uma alça mostra o móvel recalculado ao vivo e soltar refaz o móvel. Clicar numa
// alça a deixa armada: digitar um valor (no campo de medida) aplica nela. Clicar numa peça
// sem alça só escolhe o móvel (o painel Marcenaria passa a mostrar ele).
import type { Resultado } from "../core/engine.js";
import { parseLength } from "../../src/lib/units";
import type { V3, Xform } from "../../src/kernel/types";
import type { OverlayItem } from "../../src/viewport/engine";
import type { Label } from "../../src/components/Viewport";
import { EMPTY_VIEW, Tool, type ToolEvent, type ToolHost, type ToolView } from "../../src/tools/tool";
import type { PluginToolId } from "../../src/lib/tools";
import { aplicar, aplicarDir, faces, inversa, type Alca, type Marcenaria } from "./controle";

export const ID_MOVEL = "plugin:marcenaria/movel" as PluginToolId;

const MM = 0.001;
const TOL = 0.6;

interface Alvo {
  uid: string;
  T: Xform;
  peca: string;
  nomePeca: string;
  /** A face sob o cursor (eixo, lado) e o retângulo dela (mm locais). */
  eixo: number;
  lado: number;
  canto: [V3, V3];
  alca: Alca | null;
}

interface Gesto {
  alvo: Alvo;
  alca: Alca;
  v0: number;
  v: number;
  origem: V3;
  dir: V3;
  previa: Resultado | null;
  arrastando: boolean;
}

export class FerramentaMovel extends Tool {
  readonly id = ID_MOVEL;
  private alvo: Alvo | null = null;
  private gesto: Gesto | null = null;
  /** A alça clicada: um valor digitado vai para ela. */
  private armada: Alvo | null = null;
  private off: (() => void) | null = null;

  constructor(
    host: ToolHost,
    private ctl: Marcenaria,
  ) {
    super(host);
  }

  activate(): void {
    this.off = this.ctl.assinar(() => this.host.changed());
    this.host.status("Passe o cursor num móvel: as faces que acendem podem ser arrastadas. Clique numa e digite um valor para ser exato.");
  }
  deactivate(): void {
    this.off?.();
    this.off = null;
    super.deactivate();
  }
  reset(): void {
    this.alvo = null;
    this.gesto = null;
    this.armada = null;
  }
  modelChanged(): void {
    this.reset();
  }
  busy(): boolean {
    return !!this.gesto || !!this.armada;
  }
  valueLabel(): string | null {
    return "Medida";
  }

  // ---- o que está sob o cursor ----
  private achar(e: ToolEvent): Alvo | null {
    const ent = e.picked?.entity ?? null;
    const uid = this.ctl.uidDe(ent);
    if (!uid || !e.picked) return null;
    const T = this.ctl.mundo(uid);
    const r = this.ctl.resultado(uid);
    if (!T || !r) return null;
    const pw = aplicar(inversa(T), e.picked.point);
    const p: V3 = [pw[0] / MM, pw[1] / MM, pw[2] / MM];
    const med = this.ctl.medidas(uid);
    const lens = [med.lenx, med.leny, med.lenz];
    const { alcas } = this.ctl.alcas(uid);
    let melhor: Alvo | null = null;
    let melhorVol = Infinity;
    for (const pc of r.pecas) {
      const f = faces(pc.caixa);
      if (![0, 1, 2].every((i) => p[i] >= f[i][0] - TOL && p[i] <= f[i][1] + TOL)) continue;
      for (let eixo = 0; eixo < 3; eixo++)
        for (let lado = 0; lado < 2; lado++) {
          if (Math.abs(p[eixo] - f[eixo][lado]) > TOL) continue;
          const vol = pc.caixa.lenx * pc.caixa.leny * pc.caixa.lenz;
          // Alça: a medida, se a face está na caixa do móvel; senão o parâmetro que mais a move.
          let alca: Alca | null = null;
          const naCaixa = Math.abs(f[eixo][lado] - (lado ? lens[eixo] : 0)) < TOL;
          if (naCaixa) alca = alcas?.find((a) => a.peca === null && a.face.eixo === eixo && a.face.lado === lado) ?? null;
          if (!alca)
            for (const a of alcas ?? [])
              if (a.peca === pc.chave && a.face.eixo === eixo && a.face.lado === lado && (!alca || Math.abs(a.coef) > Math.abs(alca.coef))) alca = a;
          // A menor peça ganha (uma prateleira encostada na lateral), e quem tem alça ganha de quem não tem.
          const nota = vol / (alca ? 1e6 : 1);
          if (nota >= melhorVol) continue;
          melhorVol = nota;
          const a: V3 = [f[0][0], f[1][0], f[2][0]];
          const b: V3 = [f[0][1], f[1][1], f[2][1]];
          a[eixo] = b[eixo] = f[eixo][lado];
          melhor = { uid, T, peca: pc.chave, nomePeca: pc.nome, eixo, lado, canto: [a, b], alca };
        }
    }
    return melhor;
  }

  onEvent(e: ToolEvent): void {
    switch (e.type) {
      case "move": {
        if (this.gesto) return;
        this.alvo = this.achar(e);
        if (this.alvo && !this.ctl.alcas(this.alvo.uid).alcas) this.host.status("Calculando as alças deste móvel…");
        else if (this.alvo?.alca) this.host.status(`${this.alvo.alca.rotulo}: arraste a face, ou clique nela e digite o valor.`);
        else this.host.status(null);
        this.host.changed();
        return;
      }
      case "down": {
        const alvo = this.achar(e);
        this.alvo = alvo;
        if (!alvo?.alca || !e.picked) return;
        const dirLocal: V3 = [0, 0, 0];
        dirLocal[alvo.eixo] = 1;
        const d = aplicarDir(alvo.T, dirLocal);
        const n = Math.hypot(...d);
        const v0 = this.ctl.valor(alvo.uid, alvo.alca);
        this.gesto = { alvo, alca: alvo.alca, v0, v: v0, origem: e.picked.point, dir: [d[0] / n, d[1] / n, d[2] / n], previa: null, arrastando: false };
        return;
      }
      case "drag": {
        const g = this.gesto;
        if (!g) return;
        g.arrastando = true;
        const t = paramNaReta(g.origem, g.dir, e.ray.origin, e.ray.dir);
        if (t === null) return;
        const mm = t / MM;
        let v = g.v0 + mm / g.alca.coef;
        v = Math.round(v);
        if (g.alca.alvo.tipo === "medida") v = Math.max(50, v);
        if (v !== g.v) {
          g.v = v;
          g.previa = this.ctl.resultado(g.alvo.uid, this.ctl.comValor(g.alvo.uid, g.alca, v));
        }
        this.host.showValue(this.host.fmt(v * MM));
        this.host.changed();
        return;
      }
      case "dragend": {
        const g = this.gesto;
        this.gesto = null;
        if (g && g.arrastando && g.v !== g.v0) void this.ctl.aplicarValor(g.alvo.uid, g.alca, g.v);
        this.host.changed();
        return;
      }
      case "click": {
        const alvo = this.achar(e);
        this.gesto = null;
        if (!alvo) {
          this.armada = null;
          this.host.changed();
          return;
        }
        this.ctl.selecionar(alvo.uid);
        this.armada = alvo.alca ? alvo : null;
        if (alvo.alca) {
          this.host.showValue(this.host.fmt(this.ctl.valor(alvo.uid, alvo.alca) * MM));
          this.host.status(`${alvo.alca.rotulo}: digite o novo valor e Enter.`);
        }
        this.host.changed();
        return;
      }
      case "leave": {
        if (!this.gesto) this.alvo = null;
        this.host.changed();
        return;
      }
      default:
        return;
    }
  }

  onValue(text: string): void {
    const a = this.armada;
    if (!a?.alca) {
      this.host.status("Clique antes numa face que acende.", true);
      return;
    }
    const p = parseLength(text, this.host.units());
    if (!p.ok) {
      this.host.status(p.error, true);
      return;
    }
    const v = Math.round((p.metres / MM) * 10) / 10;
    this.armada = null;
    void this.ctl.aplicarValor(a.uid, a.alca, v);
  }

  cancel(): boolean {
    if (!this.busy()) return false;
    this.gesto = null;
    this.armada = null;
    this.host.changed();
    return true;
  }

  view(): ToolView {
    const overlay: OverlayItem[] = [];
    const labels: Label[] = [];
    const g = this.gesto;
    if (g?.arrastando && g.previa) {
      // O móvel recalculado: as caixas de todas as peças.
      const desloc: V3 = [0, 0, 0];
      if (g.alca.desloca) desloc[g.alca.face.eixo] = -(g.v - g.v0);
      const pts: V3[] = [];
      for (const p of g.previa.pecas) pts.push(...arestas(p.caixa, desloc).map((q) => mundo(g.alvo.T, q)));
      overlay.push({ kind: "segments", points: pts, color: "--sel", width: 1.25 });
      const [a, b] = g.alvo.canto;
      const c: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
      c[g.alvo.eixo] += g.alca.desloca ? 0 : (g.v - g.v0) * g.alca.coef;
      labels.push({ at: mundo(g.alvo.T, c), text: `${g.alca.rotulo}: ${this.host.fmt(g.v * MM)}`, className: "live" });
      return { ...EMPTY_VIEW, overlay, labels };
    }
    for (const alvo of [this.armada, this.alvo]) {
      if (!alvo) continue;
      const [a, b] = alvo.canto;
      const loop = retangulo(a, b, alvo.eixo).map((q) => mundo(alvo.T, q));
      overlay.push({ kind: "loop", points: loop, color: alvo.alca ? "--accent" : "--muted", width: alvo === this.armada ? 3 : 2 });
      if (alvo === this.alvo) {
        const c: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
        const txt = alvo.alca ? `${alvo.alca.rotulo}: ${this.host.fmt(this.ctl.valor(alvo.uid, alvo.alca) * MM)}` : alvo.nomePeca;
        labels.push({ at: mundo(alvo.T, c), text: txt, className: alvo.alca ? "live" : undefined });
      }
    }
    return { ...EMPTY_VIEW, overlay, labels };
  }
}

const mundo = (T: Xform, p: V3) => aplicar(T, [p[0] * MM, p[1] * MM, p[2] * MM]);

/** O parâmetro t (metros) do ponto da reta origem + t·dir mais perto do raio. */
function paramNaReta(o: V3, d: V3, ro: V3, rd: V3): number | null {
  const w: V3 = [o[0] - ro[0], o[1] - ro[1], o[2] - ro[2]];
  const a = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
  const b = d[0] * rd[0] + d[1] * rd[1] + d[2] * rd[2];
  const c = rd[0] * rd[0] + rd[1] * rd[1] + rd[2] * rd[2];
  const dd = d[0] * w[0] + d[1] * w[1] + d[2] * w[2];
  const e = rd[0] * w[0] + rd[1] * w[1] + rd[2] * w[2];
  const den = a * c - b * b;
  if (Math.abs(den) < 1e-12) return null;
  return (b * e - c * dd) / den;
}

/** As 4 quinas de um retângulo plano (a e b são cantos opostos; `eixo` é a normal). */
function retangulo(a: V3, b: V3, eixo: number): V3[] {
  const [u, v] = [0, 1, 2].filter((i) => i !== eixo);
  const q = (x: number, y: number): V3 => {
    const p: V3 = [a[0], a[1], a[2]];
    p[u] = x;
    p[v] = y;
    return p;
  };
  return [q(a[u], a[v]), q(b[u], a[v]), q(b[u], b[v]), q(a[u], b[v])];
}

/** As 12 arestas de uma caixa, como pares de pontos (mm), deslocadas. */
function arestas(c: { x: number; y: number; z: number; lenx: number; leny: number; lenz: number }, d: V3): V3[] {
  const P = (i: number): V3 => [c.x + d[0] + (i & 1 ? c.lenx : 0), c.y + d[1] + (i & 2 ? c.leny : 0), c.z + d[2] + (i & 4 ? c.lenz : 0)];
  const E = [
    [0, 1], [2, 3], [4, 5], [6, 7],
    [0, 2], [1, 3], [4, 6], [5, 7],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ];
  return E.flatMap(([i, j]) => [P(i), P(j)]);
}
