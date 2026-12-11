// Colisões de cada módulo da biblioteca com os valores padrão (core/colisoes.js).
// Uso: node marcenaria/tools/conferir-colisoes.mjs [ids...] [--detalhes]
import { avaliar } from "../core/engine.js";
import { colisoes } from "../core/colisoes.js";
import { abrirLocal } from "./local.mjs";

const args = process.argv.slice(2);
const bib = await abrirLocal();
const pedidos = args.filter((a) => !a.startsWith("--"));
const ids = pedidos.length ? pedidos : Object.keys(bib.catalogo.itens).filter((k) => bib.catalogo.itens[k].tipo === "modulo");
await bib.garantir(ids);
const tot = { ferragens: 0, furos: 0, pecas: 0 };
let limpos = 0;
const inicio = Date.now();
for (const id of ids) {
  let r;
  try {
    r = avaliar(bib.modulos, bib.fabricantes, { modulo: id });
  } catch {
    continue;
  }
  const t0 = Date.now();
  const cs = colisoes(r);
  const ms = Date.now() - t0;
  for (const c of cs) tot[c.tipo]++;
  if (!cs.length) limpos++;
  if (cs.length || pedidos.length) console.log(`${id}: ${cs.length} colisões (${r.formas.length} formas, ${r.furos.length} furos, ${ms} ms)`);
  if (args.includes("--detalhes")) for (const c of cs.slice(0, 30)) console.log(`   ${c.tipo}: ${c.a}  x  ${c.b}${c.peca ? ` em ${c.peca}` : ""}${c.profundidade ? ` (${c.profundidade.toFixed(1)} mm)` : ""}`);
}
console.log(`\n${ids.length} módulos, ${limpos} sem colisões. Total:`, tot, `${Math.round((Date.now() - inicio) / 1000)} s`);
