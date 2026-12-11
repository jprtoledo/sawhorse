// A biblioteca de móveis no navegador: o servidor de desenvolvimento (vite) serve a pasta
// marcenaria/biblioteca do disco. O padrão da oficina editado no app fica neste navegador
// (localStorage), por cima de ajustes/oficina.json; cada móvel guarda a sua cópia ao ser inserido.
import { abrirBiblioteca, type Ajuste } from "../core/biblioteca.js";

export const BASE = "/marcenaria/biblioteca/";
const OFICINA = "marcenaria.oficina";

export type Biblioteca = Awaited<ReturnType<typeof abrirBiblioteca>>;

/** Um arquivo JSON da biblioteca, ou null. O vite responde index.html para o que não existe. */
async function ler(caminho: string): Promise<unknown> {
  try {
    const r = await fetch(BASE + caminho);
    if (!r.ok || !(r.headers.get("content-type") ?? "").includes("json")) return null;
    return await r.json();
  } catch {
    return null;
  }
}

export function oficinaLocal(): Ajuste {
  try {
    const v = JSON.parse(localStorage.getItem(OFICINA) ?? "null") as Ajuste | null;
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

export function salvarOficina(a: Ajuste): void {
  try {
    localStorage.setItem(OFICINA, JSON.stringify(a));
  } catch {
    /* sem armazenamento: vale nesta sessão */
  }
}

/** Abre a biblioteca. `oficina` é a de ajustes/oficina.json; a deste navegador vai por cima ao copiar para um móvel. */
export function abrir(): Promise<Biblioteca> {
  return abrirBiblioteca(ler);
}

export const urlImagem = (rel: string | null | undefined) => (rel ? BASE + rel : null);
