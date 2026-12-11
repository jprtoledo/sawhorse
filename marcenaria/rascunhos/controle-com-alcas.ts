// O estado da marcenaria na sessão: a biblioteca, os móveis do documento, o móvel em edição e
// as alças de cada móvel (o que dá para arrastar no 3D). O painel (React) e a ferramenta
// Móvel leem daqui e assinam as mudanças.
import { avaliar, texto, type Instancia, type Resultado } from "../core/engine.js";
import type { Ajuste } from "../core/biblioteca.js";
import type { DocStore } from "../../src/plugins/store";
import type { Entity, V3, Xform } from "../../src/kernel/types";
import { nodesOf, solidsOf } from "../../src/plugins/model";
import { abrir, oficinaLocal, salvarOficina, type Biblioteca } from "./biblioteca";
import { construir, noDoMovel, type Ponte } from "./construir";
import { gravar, ler, nomeNo, UID, type Estado } from "./estado";

export type Eixo = 0 | 1 | 2;
export type Lado = 0 | 1;
/** Uma face de caixa: o eixo e o lado (0: mínimo, 1: máximo). */
export interface Face {
  eixo: Eixo;
  lado: Lado;
}

/**
 * Uma alça: arrastar a face `face` da peça `peca` (ou da caixa do móvel, peca null) muda
 * `alvo`. `coef`: quanto a face anda (mm) por unidade do valor.
 */
export interface Alca {
  peca: string | null;
  face: Face;
  alvo: { tipo: "medida"; chave: "lenx" | "leny" | "lenz" } | { tipo: "param"; nome: string };
  rotulo: string;
  coef: number;
  /** Arrastar a face mínima de uma medida também move o móvel (a face oposta fica parada). */
  desloca?: boolean;
}

const MEDIDAS = ["lenx", "leny", "lenz"] as const;
const ROTULO_MEDIDA = { lenx: "Largura", leny: "Profundidade", lenz: "Altura" };

export class Marcenaria {
  bib: Biblioteca | null = null;
  erro: string | null = null;
  estado: Estado = { seq: 0, mods: {} };
  /** O móvel em edição (o painel e a ferramenta mostram este). */
  uid: string | null = null;
  destacarFitas = true;
  ocupado: string | null = null;
  private ouvintes = new Set<() => void>();
  private versao = 0;
  private cache = new Map<string, { k: string; r: Resultado }>();
  private alcasCache = new Map<string, { k: string; alcas: Alca[] | null; pronto: Promise<Alca[]> }>();

  constructor(
    readonly ponte: Ponte,
    readonly doc: () => DocStore,
  ) {}

  // ---- assinatura (useSyncExternalStore) ----
  assinar = (f: () => void) => {
    this.ouvintes.add(f);
    return () => void this.ouvintes.delete(f);
  };
  instantaneo = () => this.versao;
  mudou() {
    this.versao++;
    for (const f of this.ouvintes) f();
  }

  async iniciar() {
    try {
      this.bib = await abrir();
      if (!Object.keys(this.bib.catalogo.itens).length) this.erro = "A biblioteca está vazia: clone o repositório moveis-biblioteca em marcenaria/biblioteca.";
    } catch (e) {
      this.erro = `Não deu para abrir a biblioteca: ${e instanceof Error ? e.message : String(e)}`;
    }
    this.lerDocumento();
  }

  /** Outro documento aberto (ou novo): os móveis dele. */
  lerDocumento() {
    this.estado = ler(this.doc());
    this.cache.clear();
    this.alcasCache.clear();
    if (this.uid && !this.estado.mods[this.uid]) this.uid = null;
    this.mudou();
  }

  /** O armazenamento do documento mudou por fora (outro documento aberto, um novo)? */
  sincronizar() {
    if (JSON.stringify(ler(this.doc())) !== JSON.stringify(this.estado)) this.lerDocumento();
    else this.mudou();
  }

  private salvar() {
    gravar(this.doc(), this.estado);
  }

  nomeDe(id: string) {
    return this.bib?.item(id)?.nome ?? this.bib?.modulos[id]?.nome ?? id;
  }

  // ---- resultados ----
  resultado(uid: string, inst?: Instancia): Resultado | null {
    const reg = this.estado.mods[uid];
    if (!reg || !this.bib) return null;
    const i = inst ?? reg.inst;
    const k = JSON.stringify(i);
    if (!inst) {
      const ja = this.cache.get(uid);
      if (ja && ja.k === k) return ja.r;
    }
    try {
      const r = avaliar(this.bib.modulos, this.bib.fabricantes, i);
      if (!inst) this.cache.set(uid, { k, r });
      return r;
    } catch (e) {
      console.warn("[marcenaria]", e);
      return null;
    }
  }

  /** As medidas do móvel (mm). */
  medidas(uid: string, inst?: Instancia): { lenx: number; leny: number; lenz: number } {
    const reg = this.estado.mods[uid];
    const i = inst ?? reg?.inst;
    const m = (i && this.bib?.modulos[i.modulo]?.m) || {};
    const d = i?.dims ?? {};
    return { lenx: d.lenx ?? Number(m.lenx) ?? 0, leny: d.leny ?? Number(m.leny) ?? 0, lenz: d.lenz ?? Number(m.lenz) ?? 0 };
  }

  /** A medida que o módulo não deixa mudar ("profundidade", "altura"...). */
  travada(uid: string): string | null {
    const id = this.estado.mods[uid]?.inst.modulo;
    return (id && (this.bib?.modulos[id]?.desativar || this.bib?.item(id)?.trava)) || null;
  }

  // ---- inserir e editar ----
  async inserir(id: string, onde?: Xform) {
    if (!this.bib) return;
    const falta = await this.bib.garantir([id]);
    if (falta.includes(id)) {
      this.ponte.status(`${id} não está na biblioteca.`, "error");
      return;
    }
    this.estado.seq += 1;
    const uid = `mv${this.estado.seq}`;
    this.estado.mods[uid] = { inst: { modulo: id }, nome: this.nomeDe(id) };
    this.salvar();
    this.uid = uid;
    await this.montar(uid, onde);
  }

  /** Muda a escolha do móvel em edição e refaz. */
  async alterar(uid: string, f: (inst: Instancia) => void, extra?: { deslocar?: V3 }) {
    const reg = this.estado.mods[uid];
    if (!reg) return;
    f(reg.inst);
    this.salvar();
    if (this.bib) await this.bib.garantir(submodulosEscolhidos(reg.inst));
    let T: Xform | undefined;
    if (extra?.deslocar) {
      const no = noDoMovel(this.ponte, uid);
      if (no) {
        const L = no.transform.linear;
        const d = extra.deslocar;
        const t = no.transform.translation;
        T = { linear: L, translation: [0, 1, 2].map((i) => t[i] + L[i][0] * d[0] + L[i][1] * d[1] + L[i][2] * d[2]) as V3 };
      }
    }
    await this.montar(uid, undefined, T);
  }

  /** Refaz um móvel no modelo. `mover`: a nova transformação (arrastar a face mínima). */
  async montar(uid: string, onde?: Xform, mover?: Xform) {
    const reg = this.estado.mods[uid];
    if (!reg || !this.bib) return;
    await this.bib.garantir([reg.inst.modulo, ...submodulosEscolhidos(reg.inst)]);
    const r = this.resultado(uid);
    if (!r) {
      this.ponte.status(`Não deu para calcular ${reg.nome}.`, "error");
      return;
    }
    this.ocupado = `Montando ${reg.nome}…`;
    this.mudou();
    try {
      await this.ponte.settled();
      const T = mover ?? (noDoMovel(this.ponte, uid) ? undefined : onde);
      const id = await construir(this.ponte, uid, reg.nome, nomeNo(this.estado, uid), r, { destacarFitas: this.destacarFitas, transformacao: T });
      if (id >= 0) this.ponte.select([{ kind: "node", node: id } as Entity]);
      const ferr = r.ferragens.reduce((s, f) => s + f.quantidade, 0);
      this.ponte.status(`${reg.nome}: ${r.pecas.length} peças, ${r.furos.filter((f) => f.peca).length} furos, ${ferr} ferragens.`, "info");
    } catch (e) {
      this.ponte.status(`Não deu para montar ${reg.nome}: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      this.ocupado = null;
      this.mudou();
    }
  }

  async remover(uid: string) {
    const no = noDoMovel(this.ponte, uid);
    if (no) await this.ponte.applyBatch("Apagar móvel", [{ op: "delete_node", node: no.id }], "Marcenaria");
    delete this.estado.mods[uid];
    this.salvar();
    if (this.uid === uid) this.uid = null;
    this.mudou();
  }

  // ---- seleção ----
  /** O móvel de uma entidade (face, sólido, instância): sobe a árvore até "[mvN]". */
  uidDe(e: Entity | null | undefined): string | null {
    if (!e) return null;
    const state = this.ponte.scene()?.state ?? null;
    const nos = new Map(nodesOf(state).map((n) => [n.id, n]));
    let at: number | null = null;
    if (e.kind === "node") at = e.node;
    else if (e.kind === "object" || e.kind === "face") {
      const obj = e.object;
      at = solidsOf(state).find((s) => s.id === obj)?.parent ?? null;
    }
    while (at !== null) {
      const n = nos.get(at);
      if (!n) break;
      const m = UID.exec(n.name ?? "");
      if (m && this.estado.mods[m[1]]) return m[1];
      at = n.parent;
    }
    return null;
  }

  selecionar(uid: string | null) {
    if (this.uid === uid) return;
    this.uid = uid;
    this.mudou();
  }

  /** Transformação mundo <- local do móvel (mm locais -> metros do mundo, compondo os pais). */
  mundo(uid: string): Xform | null {
    const no = noDoMovel(this.ponte, uid);
    if (!no) return null;
    const nos = new Map(nodesOf(this.ponte.scene()?.state ?? null).map((n) => [n.id, n]));
    let T = no.transform;
    for (let p = no.parent; p !== null; ) {
      const n = nos.get(p);
      if (!n) break;
      T = compor(n.transform, T);
      p = n.parent;
    }
    return T;
  }

  // ---- oficina ----
  oficina(): Ajuste {
    return oficinaLocal();
  }
  async definirOficina(a: Ajuste) {
    salvarOficina(a);
    this.bib = await abrir();
    this.cache.clear();
    this.alcasCache.clear();
    this.mudou();
  }

  // ---- alças ----
  /**
   * As alças de um móvel: as medidas (faces da caixa) e cada parâmetro numérico que move
   * faces de peças, descobertos mexendo no valor e comparando as peças (como
   * tools/analisar-parametros.mjs). Calculadas uma vez por escolha, sem travar a tela.
   */
  alcas(uid: string): { alcas: Alca[] | null; pronto: Promise<Alca[]> } {
    const reg = this.estado.mods[uid];
    if (!reg || !this.bib) return { alcas: [], pronto: Promise.resolve([]) };
    const k = JSON.stringify(reg.inst);
    const ja = this.alcasCache.get(uid);
    if (ja && ja.k === k) return ja;
    const ent = { k, alcas: null as Alca[] | null, pronto: Promise.resolve([] as Alca[]) };
    ent.pronto = this.descobrirAlcas(uid, reg.inst).then((a) => {
      ent.alcas = a;
      this.mudou();
      return a;
    });
    this.alcasCache.set(uid, ent);
    return ent;
  }

  private async descobrirAlcas(uid: string, inst: Instancia): Promise<Alca[]> {
    const bib = this.bib!;
    const def = bib.modulos[inst.modulo];
    const base = this.resultado(uid);
    if (!def || !base) return [];
    const alcas: Alca[] = [];
    const trava = this.travada(uid) ?? "";
    MEDIDAS.forEach((chave, eixo) => {
      if ((trava.includes("largura") && chave === "lenx") || (trava.includes("profundidade") && chave === "leny") || (trava.includes("altura") && chave === "lenz")) return;
      for (const lado of [0, 1] as Lado[]) alcas.push({ peca: null, face: { eixo: eixo as Eixo, lado }, alvo: { tipo: "medida", chave }, rotulo: ROTULO_MEDIDA[chave], coef: lado ? 1 : -1, desloca: !lado });
    });
    const porChave = new Map(base.pecas.map((p) => [p.chave, p]));
    for (const [nome, D] of Object.entries<any>(def.d ?? {})) {
      if (typeof D?.valor !== "number" || (Array.isArray(D.opcoes) && D.opcoes.length)) continue;
      await new Promise((ok) => setTimeout(ok, 0));
      const passo = 10;
      const atual = typeof inst.params?.[nome] === "number" ? inst.params[nome] : D.valor;
      let r: Resultado;
      try {
        r = avaliar(bib.modulos, bib.fabricantes, { ...inst, params: { ...inst.params, [nome]: atual + passo } });
      } catch {
        continue;
      }
      if (r.pecas.length !== base.pecas.length) continue;
      let melhor: { peca: string; face: Face; coef: number } | null = null;
      for (const q of r.pecas) {
        const p = porChave.get(q.chave);
        if (!p) continue;
        const a = faces(p.caixa);
        const b = faces(q.caixa);
        for (let eixo = 0; eixo < 3; eixo++)
          for (let lado = 0; lado < 2; lado++) {
            const coef = (b[eixo][lado] - a[eixo][lado]) / passo;
            if (Math.abs(coef) < 1e-6) continue;
            if (!melhor || Math.abs(coef) > Math.abs(melhor.coef) + 1e-9) melhor = { peca: p.chave, face: { eixo: eixo as Eixo, lado: lado as Lado }, coef };
          }
      }
      if (!melhor) continue;
      // Todas as faces que andam igual à melhor viram alça do mesmo parâmetro.
      for (const q of r.pecas) {
        const p = porChave.get(q.chave)!;
        const a = faces(p.caixa);
        const b = faces(q.caixa);
        for (let eixo = 0; eixo < 3; eixo++)
          for (let lado = 0; lado < 2; lado++) {
            const coef = (b[eixo][lado] - a[eixo][lado]) / passo;
            if (Math.abs(coef) < 1e-6) continue;
            // Faces que só acompanham a peça inteira (ela se move sem mudar de tamanho) contam também.
            alcas.push({ peca: p.chave, face: { eixo: eixo as Eixo, lado: lado as Lado }, alvo: { tipo: "param", nome }, rotulo: texto(D.nome) || nome, coef });
          }
      }
    }
    return alcas;
  }

  /** O valor atual do alvo de uma alça. */
  valor(uid: string, a: Alca): number {
    const reg = this.estado.mods[uid];
    if (a.alvo.tipo === "medida") return this.medidas(uid)[a.alvo.chave];
    const p = reg?.inst.params?.[a.alvo.nome];
    if (typeof p === "number") return p;
    return Number(this.bib?.modulos[reg!.inst.modulo]?.d?.[a.alvo.nome]?.valor ?? 0);
  }

  /** A escolha com o alvo da alça em `v`. */
  comValor(uid: string, a: Alca, v: number): Instancia {
    const inst: Instancia = JSON.parse(JSON.stringify(this.estado.mods[uid].inst));
    if (a.alvo.tipo === "medida") inst.dims = { ...inst.dims, [a.alvo.chave]: v };
    else inst.params = { ...inst.params, [a.alvo.nome]: v };
    return inst;
  }

  async aplicarValor(uid: string, a: Alca, v: number) {
    const antes = this.valor(uid, a);
    const nova = this.comValor(uid, a, v);
    const deslocar: V3 | undefined = a.desloca ? ([0, 0, 0].map((_, i) => (i === a.face.eixo ? -(v - antes) * 0.001 : 0)) as V3) : undefined;
    await this.alterar(
      uid,
      (inst) => {
        inst.dims = nova.dims;
        inst.params = nova.params;
      },
      { deslocar },
    );
  }
}

/** As faces de uma caixa: [eixo][lado]. */
export function faces(c: { x: number; y: number; z: number; lenx: number; leny: number; lenz: number }): [number, number][] {
  return [
    [c.x, c.x + c.lenx],
    [c.y, c.y + c.leny],
    [c.z, c.z + c.lenz],
  ];
}

/** Os submódulos escolhidos à mão numa instância (para carregar antes de avaliar). */
export function submodulosEscolhidos(i: Instancia): string[] {
  const out: string[] = [];
  for (const v of Object.values(i.vaos ?? {})) if (v) out.push(v.modulo, ...submodulosEscolhidos(v));
  for (const g of Object.values(i.grupos ?? {})) for (const f of Object.values(g.frentes ?? {})) if (f) out.push(f.modulo, ...submodulosEscolhidos(f));
  return out;
}

// ---- transformações afins (metros) ----
export function aplicar(T: Xform, p: V3): V3 {
  const L = T.linear;
  return [0, 1, 2].map((i) => L[i][0] * p[0] + L[i][1] * p[1] + L[i][2] * p[2] + T.translation[i]) as V3;
}
export function aplicarDir(T: Xform, d: V3): V3 {
  const L = T.linear;
  return [0, 1, 2].map((i) => L[i][0] * d[0] + L[i][1] * d[1] + L[i][2] * d[2]) as V3;
}
export function compor(A: Xform, B: Xform): Xform {
  const L = [0, 1, 2].map((i) => [0, 1, 2].map((j) => A.linear[i][0] * B.linear[0][j] + A.linear[i][1] * B.linear[1][j] + A.linear[i][2] * B.linear[2][j])) as [V3, V3, V3];
  return { linear: L, translation: aplicar(A, B.translation) };
}
export function inversa(T: Xform): Xform {
  const m = T.linear;
  const det = m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const inv = [
    [(m[1][1] * m[2][2] - m[1][2] * m[2][1]) / det, (m[0][2] * m[2][1] - m[0][1] * m[2][2]) / det, (m[0][1] * m[1][2] - m[0][2] * m[1][1]) / det],
    [(m[1][2] * m[2][0] - m[1][0] * m[2][2]) / det, (m[0][0] * m[2][2] - m[0][2] * m[2][0]) / det, (m[0][2] * m[1][0] - m[0][0] * m[1][2]) / det],
    [(m[1][0] * m[2][1] - m[1][1] * m[2][0]) / det, (m[0][1] * m[2][0] - m[0][0] * m[2][1]) / det, (m[0][0] * m[1][1] - m[0][1] * m[1][0]) / det],
  ] as [V3, V3, V3];
  const t = aplicarDir({ linear: inv, translation: [0, 0, 0] }, T.translation);
  return { linear: inv, translation: [-t[0], -t[1], -t[2]] };
}
