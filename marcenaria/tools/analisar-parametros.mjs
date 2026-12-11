// Levantamento dos parâmetros editáveis da biblioteca: para cada parâmetro de cada módulo, o
// que ele muda de verdade. Mexe no valor (números: +10 mm ou +1; opções: cada opção) e compara
// as peças com as do valor padrão:
//   faces   move faces de peças (quais, em que eixo, quanto por unidade): vira alça no 3D
//   pecas   muda quantas peças existem (número de prateleiras, com/sem rodapé...)
//   fitas   só as fitas de borda ou a chapa (espessura, acabamento)
//   furos   só furação, usinagem ou ferragens
//   nada    nada que o motor produza (texto, preço, informação)
// Uso: node marcenaria/tools/analisar-parametros.mjs [ids...] [--json saida.json]
import { writeFileSync } from "node:fs";
import { avaliar, texto } from "../core/engine.js";
import { abrirLocal } from "./local.mjs";

const args = process.argv.slice(2);
const iJson = args.indexOf("--json");
const saida = iJson >= 0 ? args[iJson + 1] : null;
const pedidos = args.filter((a, i) => !a.startsWith("--") && i !== iJson + 1);

const bib = await abrirLocal();
const globais = bib.preferencias.parametros ?? {};
const ids = pedidos.length ? pedidos : Object.keys(bib.catalogo.itens).filter((k) => bib.catalogo.itens[k].tipo === "modulo");
await bib.garantir(ids);

const EIXOS = ["x", "y", "z"];
/** @param {any} c */
const faces = (c) => ({ x0: c.x, x1: c.x + c.lenx, y0: c.y, y1: c.y + c.leny, z0: c.z, z1: c.z + c.lenz });

/** O que mudou entre dois resultados. @param {any} a @param {any} b @param {number} passo */
function diferenca(a, b, passo) {
  const pa = new Map(a.pecas.map((p) => [p.chave, p]));
  const pb = new Map(b.pecas.map((p) => [p.chave, p]));
  const pecasMudaram = pa.size !== pb.size || [...pa.keys()].some((k) => !pb.has(k));
  /** @type {Record<string, number>} face -> deslocamento por unidade (a maior) */
  const movidas = {};
  let nMovidas = 0;
  for (const [k, p] of pa) {
    const q = pb.get(k);
    if (!q) continue;
    const fa = faces(p.caixa);
    const fb = faces(q.caixa);
    let mexeu = false;
    for (const f of Object.keys(fa)) {
      const d = (fb[f] - fa[f]) / passo;
      if (Math.abs(d) > 1e-6) {
        mexeu = true;
        const chave = `${p.nome.replace(/ \d+$/, "")}.${f}`;
        if (!(chave in movidas) || Math.abs(d) > Math.abs(movidas[chave])) movidas[chave] = Math.round(d * 1000) / 1000;
      }
    }
    if (mexeu) nMovidas++;
  }
  const acab = (/** @type {any} */ r) => JSON.stringify(r.pecas.map((/** @type {any} */ p) => [p.chave, p.fitas, p.chapa, p.fita]));
  const fitas = acab(a) !== acab(b);
  const furos = a.furos.length !== b.furos.length || JSON.stringify(a.furos.map((f) => f.ponto)) !== JSON.stringify(b.furos.map((f) => f.ponto));
  const ferragens = JSON.stringify(a.ferragens) !== JSON.stringify(b.ferragens) || JSON.stringify(a.usinagens) !== JSON.stringify(b.usinagens);
  return { pecasMudaram, nMovidas, movidas, fitas, furos, ferragens, nPecas: [pa.size, pb.size] };
}

/** @type {any[]} */
const linhas = [];
const inicio = Date.now();
for (const [n, id] of ids.entries()) {
  const def = bib.modulos[id];
  if (!def?.d) continue;
  const base = avaliar(bib.modulos, bib.fabricantes, { modulo: id });
  for (const [nome, D] of Object.entries(def.d)) {
    const valor = /** @type {any} */ (D).valor;
    const opcoes = (/** @type {any} */ (D).opcoes || []).map((/** @type {any} */ o) => o?.valor).filter((v) => v !== undefined && v !== valor);
    /** @type {{ valor: any, passo: number }[]} */
    const testes = [];
    if (opcoes.length) for (const o of opcoes.slice(0, 6)) testes.push({ valor: o, passo: typeof o === "number" && typeof valor === "number" ? o - valor || 1 : 1 });
    else if (typeof valor === "number") testes.push({ valor: valor + (/** @type {any} */ (D).tipo === "medida" ? 10 : 1), passo: /** @type {any} */ (D).tipo === "medida" ? 10 : 1 });
    else if (typeof valor === "boolean") testes.push({ valor: !valor, passo: 1 });
    let efeito = "nada";
    /** @type {Record<string, number>} */
    const movidas = {};
    let pecas = false;
    for (const t of testes) {
      let r;
      try {
        r = avaliar(bib.modulos, bib.fabricantes, { modulo: id, params: { [nome]: t.valor } });
      } catch {
        continue;
      }
      const d = diferenca(base, r, t.passo);
      if (d.pecasMudaram) pecas = true;
      for (const [k, v] of Object.entries(d.movidas)) movidas[k] = v;
      if (d.pecasMudaram) efeito = "pecas";
      else if (d.nMovidas && efeito !== "pecas") efeito = "faces";
      else if (d.fitas && (efeito === "nada" || efeito === "furos")) efeito = "fitas";
      else if ((d.furos || d.ferragens) && efeito === "nada") efeito = "furos";
    }
    linhas.push({
      modulo: id,
      nome,
      rotulo: texto(/** @type {any} */ (D).nome),
      categoria: texto(/** @type {any} */ (D).categoria) || "Outros",
      tipo: opcoes.length ? "opcoes" : typeof valor === "number" ? (/** @type {any} */ (D).tipo === "medida" ? "medida" : "numero") : typeof valor,
      global: nome in globais,
      heranca: !!(/** @type {any} */ (D).heranca),
      efeito,
      pecas,
      movidas: efeito === "faces" ? movidas : undefined,
    });
  }
  if ((n + 1) % 20 === 0) console.error(`  ${n + 1}/${ids.length} módulos (${Math.round((Date.now() - inicio) / 1000)} s)`);
}

// ---- Resumo ----
const porNome = new Map();
for (const l of linhas) {
  const x = porNome.get(l.nome) ?? { nome: l.nome, rotulo: l.rotulo, categoria: l.categoria, global: l.global, modulos: 0, efeitos: {} };
  x.modulos++;
  x.efeitos[l.efeito] = (x.efeitos[l.efeito] ?? 0) + 1;
  porNome.set(l.nome, x);
}
const contar = (/** @type {(l: any) => string} */ f) => linhas.reduce((m, l) => m.set(f(l), (m.get(f(l)) ?? 0) + 1), new Map());
console.log(`${ids.length} módulos, ${linhas.length} parâmetros no total (média ${(linhas.length / ids.length).toFixed(1)} por módulo), ${porNome.size} nomes distintos.`);
console.log("\nPor efeito:", Object.fromEntries(contar((l) => l.efeito)));
console.log("Por tipo:", Object.fromEntries(contar((l) => l.tipo)));
console.log(`Globais (preferências do original): ${linhas.filter((l) => l.global).length} de ${linhas.length} (${[...porNome.values()].filter((x) => x.global).length} nomes)`);
console.log("\nPor categoria (efeito):");
const cats = new Map();
for (const l of linhas) {
  const c = cats.get(l.categoria) ?? { total: 0, faces: 0, pecas: 0, fitas: 0, furos: 0, nada: 0, global: 0 };
  c.total++;
  c[l.efeito]++;
  if (l.global) c.global++;
  cats.set(l.categoria, c);
}
for (const [c, v] of [...cats].sort((a, b) => b[1].total - a[1].total)) console.log(`  ${c.padEnd(32)} ${String(v.total).padStart(5)}  faces ${String(v.faces).padStart(4)}  peças ${String(v.pecas).padStart(4)}  fitas ${String(v.fitas).padStart(4)}  furos ${String(v.furos).padStart(4)}  nada ${String(v.nada).padStart(4)}  globais ${v.global}`);
console.log("\nOs 25 nomes mais comuns:");
for (const x of [...porNome.values()].sort((a, b) => b.modulos - a.modulos).slice(0, 25)) console.log(`  ${String(x.modulos).padStart(4)}  ${x.nome.padEnd(36)} ${x.rotulo.slice(0, 40).padEnd(40)} ${x.global ? "global " : "       "}${JSON.stringify(x.efeitos)}`);
if (saida) writeFileSync(saida, JSON.stringify({ linhas, porNome: [...porNome.values()] }, null, 1));
