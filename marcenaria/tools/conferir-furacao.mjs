// Confere a convenção de ângulos dos furos (core/geom.js) contra a biblioteca: quantos
// furos ficam inteiros dentro de material, com cada trecho entrando perpendicular a uma face.
// Com --variar, compara também as alternativas vizinhas (ordem, sinal, base, modelo).
// Uso: node marcenaria/tools/conferir-furacao.mjs [--variar] [--falhas]
import { avaliar, cortar } from "../core/engine.js";
import { CONV, definirConvencao, ident, rot } from "../core/geom.js";
import { abrirLocal } from "./local.mjs";
const bib = await abrirLocal();
const todos = Object.keys(bib.catalogo.itens);
await bib.garantir(todos);
const biblioteca = bib.modulos;
const fabricantes = bib.fabricantes;

/** Cada trecho do furo dentro de uma peça tem uma ponta numa face perpendicular ao eixo. */
function bom(r, c) {
  let soma = 0;
  for (const p of r.pecas) {
    const t = cortar(p.caixa, c.a, c.eixo, c.comprimento);
    if (!t || t[1] - t[0] < 0.3) continue;
    soma += t[1] - t[0];
    const b = p.caixa;
    const min = [b.x, b.y, b.z];
    const max = [b.x + b.lenx, b.y + b.leny, b.z + b.lenz];
    const ax = [0, 1, 2].find((i) => Math.abs(c.eixo[i]) > 0.99);
    if (ax === undefined) return false;
    const pontas = [t[0], t[1]].map((s) => c.a[ax] + c.eixo[ax] * s);
    if (!pontas.some((v) => Math.abs(v - min[ax]) < 0.05 || Math.abs(v - max[ax]) < 0.05)) return false;
  }
  return soma >= c.comprimento - 0.5;
}

const modulos = Object.keys(biblioteca).filter((id) => !biblioteca[id].submodulo);
function pontuar(falhas) {
  let n = 0;
  let ok = 0;
  for (const id of modulos) {
    const r = avaliar(biblioteca, fabricantes, { modulo: id });
    for (const c of r.cilindros) {
      n++;
      if (bom(r, c)) ok++;
      else if (falhas) console.log(`  ${id} | ${c.origem} | ${c.ferragem} ø${c.diametro}x${c.comprimento}`);
    }
  }
  return { ok, n };
}

if (process.argv.includes("--variar")) {
  const original = { ...CONV };
  const res = [];
  for (const ordem of ["xyz", "xzy", "yxz", "yzx", "zxy", "zyx"])
    for (const sinal of [1, -1])
      for (const [nb, base] of [["I", ident()], ["Rz180", rot("z", 180)]])
        for (const [nm, modelo] of [["I", ident()], ["Rx-90", rot("x", -90)], ["Rx90", rot("x", 90)]]) {
          definirConvencao({ ordem, sinal, base, modelo });
          res.push({ nome: `${ordem} ${sinal > 0 ? "+" : "-"} base ${nb} modelo ${nm}`, ...pontuar(false) });
        }
  definirConvencao(original);
  res.sort((a, b) => b.ok - a.ok);
  for (const r of res.slice(0, 10)) console.log(`${r.nome}: ${r.ok}/${r.n}`);
} else {
  const { ok, n } = pontuar(process.argv.includes("--falhas"));
  console.log(`convenção atual: ${ok}/${n} furos coerentes (${((100 * ok) / n).toFixed(1)}%)`);
}
