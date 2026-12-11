/** @typedef {{ nome: string, metodo: number, comprimido: number, tamanho: number, offset: number }} EntradaZip */
/** @param {Uint8Array} b @returns {EntradaZip[]} */
export function listarZip(b: Uint8Array): EntradaZip[];
/** O conteúdo de um arquivo do zip. @param {Uint8Array} b @param {EntradaZip} e @returns {Promise<Uint8Array>} */
export function lerDoZip(b: Uint8Array, e: EntradaZip): Promise<Uint8Array>;
/** O único .json de um pacote, já interpretado. @param {Uint8Array} b @returns {Promise<any>} */
export function jsonDoPacote(b: Uint8Array): Promise<any>;
/**
 * Um .zip sem compressão (stored) com os arquivos dados: para salvar vários CSVs de uma vez
 * (um save só: o navegador abre um diálogo por clique).
 * @param {{ nome: string, dados: string | Uint8Array }[]} arquivos @returns {Uint8Array}
 */
export function criarZip(arquivos: {
    nome: string;
    dados: string | Uint8Array;
}[]): Uint8Array;
export type EntradaZip = {
    nome: string;
    metodo: number;
    comprimido: number;
    tamanho: number;
    offset: number;
};
