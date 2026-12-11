// A biblioteca do disco, para as ferramentas no Node.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { abrirBiblioteca } from "../core/biblioteca.js";

export const PASTA_PADRAO = resolve(join(dirname(fileURLToPath(import.meta.url)), "..", "biblioteca"));

/** @param {string} [pasta] */
export function abrirLocal(pasta = process.env.BIBLIOTECA || PASTA_PADRAO) {
  return abrirBiblioteca(async (p) => {
    const f = join(pasta, p);
    return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null;
  });
}
