/**
 * A planilha com uma aba por tabela (a primeira linha de cada é o cabeçalho).
 * @param {Aba[]} abas @returns {Uint8Array}
 */
export function criarXlsx(abas: Aba[]): Uint8Array;
export type Linha = (string | number | boolean | null | undefined)[];
export type Aba = {
    nome: string;
    linhas: Linha[];
};
