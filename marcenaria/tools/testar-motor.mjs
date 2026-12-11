// Roda o motor com os parâmetros padrão e mostra o resultado.
// Uso: node marcenaria/tools/testar-motor.mjs <id> [--furos] [--json]
import { avaliar } from "../core/engine.js";
import { abrirLocal } from "./local.mjs";

const [id, ...flags] = process.argv.slice(2);
const bib = await abrirLocal();
if (!id) {
  console.log("Módulos:", Object.keys(bib.catalogo.itens).join(", "));
  process.exit(1);
}
const falta = await bib.garantir([id]);
if (falta.includes(id)) {
  console.log(`${id} não está na biblioteca`);
  process.exit(1);
}
const r = avaliar(bib.modulos, bib.fabricantes, { modulo: id });
if (flags.includes("--json")) {
  console.log(JSON.stringify(r, null, 1));
  process.exit(0);
}
const f1 = (n) => (Math.round(n * 10) / 10).toString().padStart(7);
console.log(`${r.nome}: ${r.pecas.length} peças, ${r.furos.length} furos (${r.furos.filter((f) => !f.peca).length} sem peça), ${r.usinagens.length} usinagens, ${r.ferragens.length} ferragens`);
for (const p of r.pecas) {
  const c = p.caixa;
  const fitas = Object.entries(p.fitas).filter(([, v]) => v).map(([k]) => k).join(",");
  console.log(`${p.chave.padEnd(40)} ${f1(c.x)}${f1(c.y)}${f1(c.z)} | ${f1(c.lenx)}${f1(c.leny)}${f1(c.lenz)} ${p.aplicacao.padEnd(12)} ${String(p.veio).padEnd(5)} ${fitas}`);
}
if (flags.includes("--furos")) for (const f of r.furos) console.log(`  furo ${String(f.peca).padEnd(28)} ${f.ponto.map(f1).join("")} dir ${f.dir.map((v) => Math.round(v)).join(",")} ø${f.diametro} x ${f.profundidade}  ${f.ferragem} @ ${f.origem}`);
for (const v of r.vaos) console.log(`  vão ${v.caminho}${v.nome} (${v.tipo}) ${v.ocupado ?? "vazio"}`);
for (const g of r.grupos) console.log(`  grupo ${g.caminho}${g.nome}: ${g.variante} [${g.variantes.map((v) => v.nome).join("|")}] frentes: ${g.frentes.map((f) => `${f.obs}=${f.ocupado ?? "-"}`).join(" ")}`);
for (const a of r.avisos) console.log(`  aviso (${a.tipo}): ${a.titulo}`);
for (const i of r.infos) console.log(`  info ${i.nome}: ${i.valor}`);
if (r.problemas.length) console.log(`  problemas (${r.problemas.length}):`, [...new Set(r.problemas)].slice(0, 15));
