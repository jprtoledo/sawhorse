// O que fica salvo no documento: só a escolha de cada móvel (módulo, medidas, parâmetros,
// vãos). A geometria é refeita a partir dela. Guardado no armazenamento de documento do
// Sawhorse (o mesmo dos plugins, com a chave "marcenaria"): vai junto no .shz.
import type { Instancia, Padrao } from "../core/engine.js";
import type { DocStore } from "../../src/plugins/store";

export interface Registro {
  inst: Instancia;
  nome: string;
  /** A oficina do móvel: cópia do padrão da oficina quando ele foi inserido (ou quando se pediu "usar a oficina atual"). */
  oficina?: Padrao;
}
/** Um móvel apagado: a escolha dele, guardada para voltar (Ctrl+Z ou "Restaurar"). */
export interface Apagado extends Registro {
  /** Quando foi apagado (ms desde 1970). */
  em: number;
}
export interface Estado {
  seq: number;
  mods: Record<string, Registro>;
  /** Os últimos móveis apagados (no máximo LIXEIRA), pelo uid que tinham. */
  lixeira?: Record<string, Apagado>;
}

/** Quantos móveis apagados ficam guardados. */
export const LIXEIRA = 20;

const DONO = "marcenaria";
const CHAVE = "moveis";

export function ler(doc: DocStore): Estado {
  const s = doc.get(DONO, CHAVE) as Estado | null;
  return s && typeof s === "object" && s.mods ? (JSON.parse(JSON.stringify(s)) as Estado) : { seq: 0, mods: {} };
}

export function gravar(doc: DocStore, e: Estado): void {
  doc.set(DONO, CHAVE, e);
}

/** O nome do componente montado: "Balcão 2 colunas [mv3]". */
export const nomeNo = (e: Estado, uid: string) => `${e.mods[uid]?.nome ?? "Móvel"} [${uid}]`;
export const UID = /\[(mv\d+)\]$/;
