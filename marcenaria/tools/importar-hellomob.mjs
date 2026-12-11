#!/usr/bin/env node
// Importação única da biblioteca do Hellomob para a biblioteca de móveis própria
// (marcenaria/biblioteca, repositório privado). Depois dela, nada no Sawhorse consulta o
// Hellomob: a biblioteca é lida só do disco.
//
//   node marcenaria/tools/importar-hellomob.mjs                 tudo (retoma de onde parou)
//   node marcenaria/tools/importar-hellomob.mjs --so id1,id2    só alguns (e os submódulos deles)
//   node marcenaria/tools/importar-hellomob.mjs --reconverter   só converte de novo os originais
//                                                              guardados (sem rede)
//   --fabricantes generico,hafele,blum   ferragens a manter além das padrão
//   --destino <pasta>                    outra biblioteca (padrão: marcenaria/biblioteca)
//
// O que fica na biblioteca:
//   original/          os pacotes e catálogos como vieram (arquivo: permite reconverter depois
//                      com outras escolhas, sem rede)
//   modulos/<id>.json  cada módulo ou submódulo no formato próprio (marcenaria/docs/FORMATO.md)
//   imagens/<id>.png   a capa
//   catalogo.json      o que existe, por categoria
//   preferencias.json  os parâmetros globais (as "preferências de oficina")
//   ferragens.json     o fabricante usado em cada tipo de ferragem
//
// Educado com o servidor: 2 downloads de cada vez, com pausa, e nada é baixado duas vezes.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { paraFormatoProprio, catalogoProprio, preferenciasProprias, padroes, BASE } from "../core/converter.js";
import { jsonDoPacote } from "../core/zip.js";

const AQUI = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opcao = (/** @type {string} */ n) => {
  const i = args.indexOf(n);
  return i >= 0 ? args[i + 1] : undefined;
};
const DESTINO = resolve(opcao("--destino") ?? join(AQUI, "..", "biblioteca"));
const ORIGINAL = join(DESTINO, "original");
const SO = opcao("--so")?.split(",").filter(Boolean) ?? null;
const RECONVERTER = args.includes("--reconverter");
const EXTRAS = opcao("--fabricantes")?.split(",").filter(Boolean) ?? [];
const PAUSA_MS = 400;

for (const d of [DESTINO, ORIGINAL, join(ORIGINAL, "modulos"), join(ORIGINAL, "submodulos"), join(ORIGINAL, "imagens"), join(DESTINO, "modulos"), join(DESTINO, "imagens")]) mkdirSync(d, { recursive: true });

const espera = (/** @type {number} */ ms) => new Promise((ok) => setTimeout(ok, ms));

/** Baixa com até 3 tentativas. @param {string} url */
async function baixar(url) {
  for (let t = 1; ; t++) {
    try {
      const r = await fetch(url);
      if (r.status === 404 || r.status === 403) return null;
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return new Uint8Array(await r.arrayBuffer());
    } catch (e) {
      if (t >= 3) throw e;
      await espera(2000 * t);
    }
  }
}

/** Um arquivo do original, baixado se ainda não estiver guardado. @param {string} rel @param {string} url */
async function original(rel, url) {
  const p = join(ORIGINAL, rel);
  if (existsSync(p)) return new Uint8Array(readFileSync(p));
  if (RECONVERTER) return null;
  const b = await baixar(url);
  if (b) {
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, b);
    await espera(PAUSA_MS);
  }
  return b;
}

/** @param {string} rel */
async function catalogoOriginal(rel) {
  const b = await original(`catalogos/${rel}`, `${BASE}/${rel}`);
  if (!b) throw new Error(`sem ${rel} (nem no original guardado)`);
  return JSON.parse(new TextDecoder().decode(b));
}

const [modulos, submodulos, fabricantes, definicoes] = await Promise.all(["modulos.json", "submodulos.json", "fabricantes.json", "definicoes.json"].map(catalogoOriginal));
const fab = padroes(fabricantes);
const permitidos = new Set([...Object.values(fab), "generico", ...EXTRAS]);

/**
 * Tudo o que existe, pelo id na biblioteca própria. Alguns itens existem no original como
 * módulo avulso e como submódulo (versões diferentes): o submódulo fica com o id (os módulos o
 * citam nos vãos) e o avulso vira "<id>__avulso".
 * @type {Map<string, { entrada: any, submodulo: boolean }>}
 */
const fontes = new Map();
for (const [k, v] of Object.entries(submodulos)) fontes.set(k, { entrada: v, submodulo: true });
for (const [k, v] of Object.entries(modulos)) fontes.set(k in submodulos ? `${k}__avulso` : k, { entrada: v, submodulo: false });
const todos = [...fontes.keys()];

// Quais importar: tudo, ou os pedidos mais os submódulos que eles citam (descobertos ao converter).
const fila = SO ? [...SO] : [...todos];
const vistos = new Set();
/** @type {string[]} */
const falhas = [];
let feitos = 0;
let pulados = 0;

/** @param {string} id */
async function importar(id) {
  const f = fontes.get(id);
  if (!f) {
    falhas.push(`${id}: não está no catálogo`);
    return;
  }
  const { entrada: e, submodulo: ehSub } = f;
  const saida = join(DESTINO, "modulos", `${id}.json`);
  const pasta = ehSub ? "submodulos" : "modulos";
  const zip = await original(`${pasta}/${e.pacote}`, `${BASE}/${pasta}/${e.pacote}`);
  if (!zip) {
    falhas.push(`${id}: pacote ${e.pacote} indisponível`);
    return;
  }
  // A capa (o arquivo original e a cópia da biblioteca com o id como nome).
  if (e.imagem?.capa) {
    const img = await original(`imagens/${e.imagem.capa}`, `${BASE}/imagens/${e.imagem.capa}`);
    if (img) {
      const dest = join(DESTINO, "imagens", `${id}.png`);
      writeFileSync(dest, img);
      // Algumas capas vêm com milhares de pixels: a biblioteca guarda todas com 400 px.
      const largura = img.length > 24 ? new DataView(img.buffer, img.byteOffset).getUint32(16) : 0;
      if (largura > 400) execFileSync("convert", [dest, "-resize", "400x400", "-strip", dest]);
    }
  }
  const def = paraFormatoProprio(id, e, ehSub, await jsonDoPacote(zip), fab, permitidos);
  writeFileSync(saida, JSON.stringify(def));
  for (const s of def.submodulosPadrao ?? []) if (!vistos.has(s)) fila.push(s);
  feitos++;
}

const inicio = Date.now();
const total = () => fila.length;
async function trabalhador() {
  while (fila.length) {
    const id = /** @type {string} */ (fila.shift());
    if (vistos.has(id)) continue;
    vistos.add(id);
    try {
      await importar(id);
    } catch (err) {
      falhas.push(`${id}: ${err instanceof Error ? err.message : String(err)}`);
    }
    const n = vistos.size;
    if (n % 10 === 0) console.log(`  ${n} feitos, ${total()} na fila (${Math.round((Date.now() - inicio) / 1000)} s)`);
  }
}
await Promise.all([trabalhador(), trabalhador()]);
void pulados;

// Catálogo, preferências e ferragens: sempre de todos os módulos convertidos na biblioteca.
const convertidos = new Set(readdirSync(join(DESTINO, "modulos")).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)));
const catalogo = catalogoProprio([...fontes].map(([id, f]) => [id, f.entrada, f.submodulo]), convertidos, (id) => existsSync(join(DESTINO, "imagens", `${id}.png`)));
writeFileSync(join(DESTINO, "catalogo.json"), JSON.stringify(catalogo, null, 1));
writeFileSync(join(DESTINO, "preferencias.json"), JSON.stringify(preferenciasProprias(definicoes), null, 1));
writeFileSync(join(DESTINO, "ferragens.json"), JSON.stringify({ fabricantes: fab, mantidos: [...permitidos].sort() }, null, 1));

console.log(`\n${feitos} convertidos agora, ${convertidos.size} na biblioteca (${Object.keys(catalogo.itens).length} no catálogo), ${Math.round((Date.now() - inicio) / 1000)} s.`);
if (falhas.length) {
  console.log(`${falhas.length} falhas:`);
  for (const f of falhas) console.log(`  ${f}`);
}
