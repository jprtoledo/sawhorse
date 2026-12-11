// Monta (ou refaz no mesmo lugar) um móvel no modelo: um componente por peça (peças iguais
// são cópias do mesmo componente), com material, veio, fitas nas faces e camada, tudo dentro
// de um componente do móvel. Um lote só: um Ctrl+Z desfaz.
import type { Resultado } from "../core/engine.js";
import { FACES_CAIXA, camadaDaPeca, fitaDaPeca, materialDaPeca, veioSawhorse } from "../core/plano.js";
import type { AppBridge } from "../../src/plugins/manager";
import type { V3, Xform } from "../../src/kernel/types";
import { nodesOf, solidsOf } from "../../src/plugins/model";
import { MATERIAIS, itensColisoes, itensFerragens, itensFuracao, type Colisao } from "./formas";

export type Ponte = Omit<AppBridge, "dialog">;
type Ref = { $ref: number; path: string };

const MM = 0.001;
const ID: [V3, V3, V3] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

/** Um lote de operações com referências entre elas (como o Batch da API de plugins). */
class Lote {
  ops: Record<string, unknown>[] = [];
  op(o: Record<string, unknown>) {
    this.ops.push(o);
    const i = this.ops.length - 1;
    return (path: string): Ref => ({ $ref: i, path });
  }
}

/** A instância montada de um móvel, pelo sufixo do nome. */
export function noDoMovel(ponte: Ponte, uid: string) {
  return nodesOf(ponte.scene()?.state ?? null).find((n) => n.kind === "instance" && (n.name ?? "").endsWith(`[${uid}]`)) ?? null;
}

export interface Opcoes {
  destacarFitas: boolean;
  /** Desenhar as ferragens, a furação e as colisões (cada uma um componente fora do plano de corte). */
  ferragens: boolean;
  furacao: boolean;
  colisoes: Colisao[] | null;
  /** Onde pôr o móvel (sem isso: onde já estava, ou à direita do que já existe). */
  transformacao?: Xform;
}

/** Monta o resultado do motor; devolve o id da instância. Lança o motivo quando o kernel recusa. */
export async function construir(ponte: Ponte, uid: string, nome: string, nomeNo: string, r: Resultado, op: Opcoes): Promise<number> {
  if (!r.pecas.length) throw new Error("o móvel não tem peças com essas escolhas");
  const estado = ponte.scene()?.state ?? null;
  const antigo = noDoMovel(ponte, uid);
  const b = new Lote();
  const existentes = new Set((estado?.materials ?? []).map((m) => m.name));
  for (const p of r.pecas) {
    const mat = materialDaPeca(p);
    if (!existentes.has(mat.nome)) {
      b.op({ op: "define_material", name: mat.nome, color: mat.cor });
      existentes.add(mat.nome);
    }
    const fita = fitaDaPeca(p, op.destacarFitas);
    if (fita && !existentes.has(`+${fita.nome}`)) {
      b.op({ op: "define_material", name: fita.nome, color: fita.cor });
      existentes.add(`+${fita.nome}`);
    }
  }
  let T: Xform;
  if (op.transformacao) T = op.transformacao;
  else if (antigo) T = antigo.transform;
  else {
    const solidos = solidsOf(estado);
    const maxX = solidos.length ? Math.max(...solidos.map((s) => s.max[0])) : null;
    const minY = solidos.length ? Math.min(...solidos.map((s) => s.min[1])) : 0;
    T = { linear: ID, translation: maxX === null ? [0, 0, 0] : [maxX + 0.1, minY, 0] };
  }
  const definicoes = new Map<string, { node: Ref; min: V3 }>();
  const itens: { node: Ref }[] = [];
  for (const p of r.pecas) {
    const c = p.caixa;
    const min: V3 = [c.x * MM, c.y * MM, c.z * MM];
    const size: V3 = [c.lenx * MM, c.leny * MM, c.lenz * MM];
    const mat = materialDaPeca(p);
    const base = p.nome.replace(/ \d+$/, "");
    const grain = veioSawhorse(p);
    const fita = fitaDaPeca(p, op.destacarFitas);
    const faceMats = FACES_CAIXA.map((f) => (fita && p.fitas[f] ? fita.nome : null));
    const camada = camadaDaPeca(p);
    const chave = JSON.stringify([base, size.map((v) => Math.round(v * 1e5)), mat.nome, p.veio, grain, faceMats, camada]);
    const ja = definicoes.get(chave);
    if (ja) {
      const delta: V3 = [min[0] - ja.min[0], min[1] - ja.min[1], min[2] - ja.min[2]];
      const no = b.op({ op: "copy", objects: [], nodes: [ja.node], xform: { linear: ID, translation: delta } })("nodes.0");
      b.op({ op: "rename", item: { node: no }, name: p.nome });
      itens.push({ node: no });
      continue;
    }
    const positions: V3[] = [];
    for (let k = 0; k < 8; k++) positions.push([min[0] + (k & 1 ? size[0] : 0), min[1] + (k & 2 ? size[1] : 0), min[2] + (k & 4 ? size[2] : 0)]);
    const faces = [[[0, 2, 3, 1]], [[4, 5, 7, 6]], [[0, 1, 5, 4]], [[2, 6, 7, 3]], [[0, 4, 6, 2]], [[1, 3, 7, 5]]];
    const caixa = b.op({ op: "import", items: [{ name: p.nome, positions, faces, material: mat.nome, tag: camada, ...(fita ? { face_materials: faceMats } : {}) }] });
    const comp = b.op({ op: "make_component", items: [{ object: caixa("objects.0") }], name: base });
    const def = { definition: comp("definition") };
    if (grain !== "length") b.op({ op: "set_grain", part: def, grain });
    b.op({ op: "set_stock", part: def, stock: null, sheet: true });
    b.op({ op: "rename", item: { node: comp("instance") }, name: p.nome });
    definicoes.set(chave, { node: comp("instance"), min });
    itens.push({ node: comp("instance") });
  }
  // Ferragens, furação e colisões: cada conjunto num componente só (um sólido por forma),
  // na sua camada, fora do plano de corte.
  const extras: [string, ReturnType<typeof itensFerragens>][] = [];
  if (op.ferragens) extras.push(["Ferragens", itensFerragens(r)]);
  if (op.furacao) extras.push(["Furação", itensFuracao(r)]);
  if (op.colisoes?.length) extras.push(["Colisões", itensColisoes(op.colisoes)]);
  for (const mat of Object.values(MATERIAIS))
    if (!existentes.has(mat.nome) && extras.some(([, its]) => its.some((i) => i.material === mat.nome))) {
      b.op({ op: "define_material", name: mat.nome, color: mat.cor });
      existentes.add(mat.nome);
    }
  for (const [nomeExtra, its] of extras) {
    if (!its.length) continue;
    const imp = b.op({ op: "import", items: its });
    const comp = b.op({ op: "make_component", items: its.map((_, i) => ({ object: imp(`objects.${i}`) })), name: `${nomeExtra} · ${nome}` });
    b.op({ op: "set_include", part: { definition: comp("definition") }, include: false });
    b.op({ op: "rename", item: { node: comp("instance") }, name: nomeExtra });
    itens.push({ node: comp("instance") });
  }
  const iMontagem = b.ops.length;
  const montagem = b.op({ op: "make_component", items: itens, name: nome });
  b.op({ op: "rename", item: { node: montagem("instance") }, name: nomeNo });
  b.op({ op: "transform", objects: [], nodes: [montagem("instance")], xform: T });
  // O antigo sai no fim do lote (o kernel resolve as referências numa cópia que limpa as
  // definições órfãs a cada passo; apagado no começo, os ids das definições divergiam).
  if (antigo) b.op({ op: "delete_node", node: antigo.id });
  const saidas = await ponte.applyBatch(antigo ? `Atualizar ${nome}` : `Inserir ${nome}`, b.ops, "Marcenaria");
  const saida = saidas[iMontagem] as { instance?: number } | undefined;
  return saida?.instance ?? -1;
}

/** As camadas que o móvel usa, para a vista "mostrar só...". */
export { CAMADAS } from "../core/plano.js";
