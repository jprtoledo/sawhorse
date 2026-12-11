// As formas simples que vão para o modelo além das peças: as ferragens (cilindros e cubos da
// geometria de cada uma), a furação (um cilindro escuro por furo, um pouco mais largo que a
// ferragem, para aparecer em volta dela no raio X) e as colisões (cubinhos vermelhos).
// Cada forma é um sólido fechado de um item de importação (metros, coordenadas do móvel).
import type { Resultado } from "../core/engine.js";
import { colisoes, base, type Colisao } from "../core/colisoes.js";
import type { ImportItem, V3 } from "../../src/kernel/types";

const MM = 0.001;
const LADOS = 16;

export const MATERIAIS = {
  ferragem: { nome: "Ferragem", cor: [168, 172, 178, 255] as [number, number, number, number] },
  furo: { nome: "Furo", cor: [38, 40, 46, 255] as [number, number, number, number] },
  colisao: { nome: "Colisão", cor: [214, 40, 40, 255] as [number, number, number, number] },
};
export const TAGS = { ferragens: "Móvel · Ferragens", furacao: "Móvel · Furação", colisoes: "Móvel · Colisões" };

const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const m = (p: V3): V3 => [p[0] * MM, p[1] * MM, p[2] * MM];

/** Um cilindro de `a` até a + eixo·comprimento (mm), com as arestas do lado suaves. */
export function cilindro(nome: string, a: V3, eixo: V3, comprimento: number, diametro: number, material: string, tag: string): ImportItem {
  const [u, v] = base(eixo) as [V3, V3];
  const r = diametro / 2;
  const b = add(a, mul(eixo, comprimento));
  const positions: V3[] = [];
  for (const c of [a, b])
    for (let i = 0; i < LADOS; i++) {
      const t = (2 * Math.PI * i) / LADOS;
      positions.push(m(add(c, add(mul(u, r * Math.cos(t)), mul(v, r * Math.sin(t))))));
    }
  const baixo = Array.from({ length: LADOS }, (_, i) => LADOS - 1 - i);
  const cima = Array.from({ length: LADOS }, (_, i) => LADOS + i);
  const faces: number[][][] = [[baixo], [cima]];
  const edge_flags: [number, number, number][] = [];
  for (let i = 0; i < LADOS; i++) {
    const j = (i + 1) % LADOS;
    faces.push([[i, j, LADOS + j, LADOS + i]]);
    edge_flags.push([i, LADOS + i, 3]);
  }
  return { name: nome, positions, faces, material, tag, merge_coplanar: false, edge_flags };
}

/** Uma caixa orientada: centro, eixos (unitários, destros) e meias medidas (mm). */
export function caixa(nome: string, centro: V3, eixos: [V3, V3, V3], meio: V3, material: string, tag: string): ImportItem {
  const positions: V3[] = [];
  for (let k = 0; k < 8; k++) {
    let p = centro;
    for (let i = 0; i < 3; i++) p = add(p, mul(eixos[i], k & (1 << i) ? meio[i] : -meio[i]));
    positions.push(m(p));
  }
  const faces = [[[0, 2, 3, 1]], [[4, 5, 7, 6]], [[0, 1, 5, 4]], [[2, 6, 7, 3]], [[0, 4, 6, 2]], [[1, 3, 7, 5]]];
  return { name: nome, positions, faces, material, tag };
}

const nomeFerragem = (id: string) => {
  const s = (id.split("/")[1] ?? id).replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export function itensFerragens(r: Resultado): ImportItem[] {
  return r.formas.map((f) =>
    f.tipo === "cilindro"
      ? cilindro(nomeFerragem(f.ferragem), f.a, f.eixo, f.comprimento, f.diametro, MATERIAIS.ferragem.nome, TAGS.ferragens)
      : caixa(nomeFerragem(f.ferragem), f.centro, f.eixos, f.meio, MATERIAIS.ferragem.nome, TAGS.ferragens),
  );
}

/** Os furos, 0,4 mm mais largos que a broca (aparecem em volta da ferragem). */
export function itensFuracao(r: Resultado): ImportItem[] {
  return r.furos.filter((f) => f.peca).map((f) => cilindro(`Furo ø${f.diametro} × ${f.profundidade}`, f.ponto, f.dir, f.profundidade, f.diametro + 0.4, MATERIAIS.furo.nome, TAGS.furacao));
}

/** Um cubinho vermelho em cada colisão. */
export function itensColisoes(cs: Colisao[]): ImportItem[] {
  const I: [V3, V3, V3] = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  return cs.map((c) => caixa(`Colisão: ${c.a} × ${c.b}`.slice(0, 120), c.ponto, I, [6, 6, 6], MATERIAIS.colisao.nome, TAGS.colisoes));
}

export { colisoes };
export type { Colisao };
