/**
 * A função da peça no Cortecloud, pelo nome e pela aplicação. Sem função própria lá: frentes
 * (de gaveta, máscaras, painéis) vão como Porta; fundos e encostos, como Divisória.
 * @param {{ nome: string, aplicacao: string }} p @returns {(typeof FUNCOES)[number]}
 */
export function funcaoCortecloud(p: {
    nome: string;
    aplicacao: string;
}): (typeof FUNCOES)[number];
/** "fundogavetas" -> "Fundo de gaveta". @param {string} a */
export function nomeAplicacao(a: string): string;
/**
 * Junta os pedaços de um mesmo rasgo: o motor dá o rasgo do fundo numa lateral em partes (o
 * trecho do meio e as pontas onde a base e o tampo encostam), todas na mesma linha.
 * @param {Usinagem[]} us @returns {Usinagem[]}
 */
export function juntarRasgos(us: Usinagem[]): Usinagem[];
/**
 * Uma peça no formato do Cortecloud, com os avisos do que não deu para levar.
 * @param {Peca} p @param {Furo[]} furos @param {Usinagem[]} usinagens @param {string} complemento
 * @returns {{ peca: Omit<PecaCortecloud, "quantity">, avisos: string[] }}
 */
export function pecaCortecloud(p: Peca, furos: Furo[], usinagens: Usinagem[], complemento: string): {
    peca: Omit<PecaCortecloud, "quantity">;
    avisos: string[];
};
/**
 * O arquivo do Cortecloud de um projeto: peças iguais (mesma medida, fitas e usinagem)
 * somadas na quantidade.
 * @param {{ prefixo: string, resultado: Resultado }[]} rs
 * @returns {{ json: { parts: PecaCortecloud[] }, avisos: string[], pecas: number }}
 */
export function cortecloud(rs: {
    prefixo: string;
    resultado: Resultado;
}[]): {
    json: {
        parts: PecaCortecloud[];
    };
    avisos: string[];
    pecas: number;
};
/** As funções de peça que o Cortecloud aceita. */
export const FUNCOES: readonly ["Base", "Contra Frente / Contra Fundo de Gaveta", "Divisória", "Lateral Direita", "Lateral Esquerda", "Lateral de Gaveta", "Porta", "Prateleira", "Tampo", "Tira", "Travessa"];
export type Peca = import("./engine.js").Peca;
export type Furo = import("./engine.js").Furo;
export type Usinagem = import("./engine.js").Usinagem;
export type Resultado = import("./engine.js").Resultado;
export type FuroHorizontal = {
    corner: number;
    direction: "XP" | "YP";
    x: number;
    y: number;
    z: number;
    depth: number;
    diameter: number;
    face: "i" | "e";
};
export type FuroVertical = {
    corner: number;
    bolthole: boolean;
    x: number;
    y: number;
    depth: number;
    diameter: number;
    face: "i" | "e";
};
export type Rasgo = {
    face: "i" | "e";
    depth: number;
    width: number;
    distance: number;
};
export type PecaCortecloud = {
    quantity: number;
    c: number;
    l: number;
    function: string;
    complement: string;
    c1: string | null;
    c2: string | null;
    l1: string | null;
    l2: string | null;
    material: string;
    machining: {
        x: number;
        y: number;
        z: number;
        startSide: 0 | 1;
        horizontalDrills: FuroHorizontal[];
        verticalDrills: FuroVertical[];
        furrowMachining: Rasgo | null;
        furrowMachiningPair: Rasgo | null;
    };
};
