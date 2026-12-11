/**
 * Os eixos da peça: espessura (o menor, ou o que bate com a espessura da chapa), comprimento
 * (o do veio, quando há veio; senão o maior dos outros dois) e largura.
 * @param {Peca} p
 */
export function eixosDaPeca(p: Peca): {
    esp: "lenx" | "leny" | "lenz";
    comp: "lenx" | "leny" | "lenz";
    larg: "lenx" | "leny" | "lenz";
};
/**
 * O veio como o cut list do Sawhorse entende: "length" ao longo da maior medida, "width" ao
 * longo da outra, "none" sem veio.
 * @param {Peca} p @returns {"length" | "width" | "none"}
 */
export function veioSawhorse(p: Peca): "length" | "width" | "none";
/** "ameixanegra.jpg" -> "Ameixanegra". @param {string | null} t */
export function nomeAcabamento(t: string | null): string;
/** Uma cor para um acabamento: pelo nome, ou um tom de madeira estável. @param {string} nome @returns {[number, number, number, number]} */
export function corDoAcabamento(nome: string): [number, number, number, number];
/** O material do Sawhorse de uma peça: acabamento e espessura ("Branco 15mm"). @param {Peca} p */
export function materialDaPeca(p: Peca): {
    nome: string;
    cor: [number, number, number, number];
    espessura: number;
    acabamento: string;
};
/**
 * Uma linha do plano de corte. Fitas: C1 e C2 são as bordas ao longo do comprimento, L1 e
 * L2 as das pontas. A medida de corte desconta a espessura da fita das bordas com fita.
 * @typedef {{ peca: string, modulo: string, aplicacao: string, material: string, espessura: number,
 *   comprimento: number, largura: number, veio: boolean, fitas: { C1: boolean, C2: boolean, L1: boolean, L2: boolean },
 *   fita: string, espessuraFita: number, comprimentoCorte: number, larguraCorte: number, quantidade: number, chaves: string[] }} LinhaCorte
 */
/** @param {Peca} p @param {string} [prefixo] @returns {LinhaCorte} */
export function linhaDeCorte(p: Peca, prefixo?: string): LinhaCorte;
/**
 * O plano de corte: peças iguais (mesmo nome, material, medidas e fitas) somadas.
 * @param {{ prefixo: string, pecas: Peca[] }[]} grupos @returns {LinhaCorte[]}
 */
export function planoDeCorte(grupos: {
    prefixo: string;
    pecas: Peca[];
}[]): LinhaCorte[];
/**
 * Um furo nas coordenadas da peça, como se marca na bancada: em que face entra (face
 * superior/inferior, ou a borda C1, C2, L1, L2) e a posição nela (a partir do canto do
 * comprimento e largura mínimos; nas bordas, a altura a partir da face inferior).
 * @typedef {{ peca: string, nomePeca: string, face: string, faceModulo: string, u: number, v: number,
 *   eixoU: string, eixoV: string, diametro: number, profundidade: number, passante: boolean, ferragem: string, origem: string }} FuroLocal
 */
/** @param {Furo} f @param {Peca} p @returns {FuroLocal} */
export function furoNaPeca(f: Furo, p: Peca): FuroLocal;
/** @param {Resultado} r @returns {FuroLocal[]} */
export function furacaoPorPeca(r: Resultado): FuroLocal[];
/** "generico/minifix_tambor" -> "Minifix tambor". @param {string} id */
export function nomeFerragem(id: string): string;
/** Ferragens somadas por item. @param {{ prefixo: string, resultado: Resultado }[]} rs */
export function listaDeCompras(rs: {
    prefixo: string;
    resultado: Resultado;
}[]): {
    item: string;
    id: string;
    codigo: any;
    quantidade: number;
    unidade: "un" | "mm";
}[];
/** @param {(string | number | boolean | null | undefined)[][]} linhas */
export function csv(linhas: (string | number | boolean | null | undefined)[][]): string;
/** @param {LinhaCorte[]} linhas */
export function csvCorte(linhas: LinhaCorte[]): string;
/** @param {{ prefixo: string, furos: FuroLocal[] }[]} grupos */
export function csvFuracao(grupos: {
    prefixo: string;
    furos: FuroLocal[];
}[]): string;
/** @param {ReturnType<typeof listaDeCompras>} itens */
export function csvCompras(itens: ReturnType<typeof listaDeCompras>): string;
/**
 * Uma usinagem (rasgo ou rebaixo) nas medidas da peça: posição a partir do canto mínimo dela,
 * medidas, e para que serve (a peça que entra nela).
 * @typedef {{ peca: string, nomePeca: string, tipo: string, obs: string, para: string,
 *   x: number, y: number, z: number, lenx: number, leny: number, lenz: number, comprimento: number, largura: number, profundidade: number }} UsinagemLocal
 */
/** @param {Resultado} r @returns {UsinagemLocal[]} */
export function usinagensPorPeca(r: Resultado): UsinagemLocal[];
/** Usinagens (rasgos e rebaixos) nas coordenadas da peça. @param {{ prefixo: string, resultado: Resultado }[]} rs */
export function csvUsinagens(rs: {
    prefixo: string;
    resultado: Resultado;
}[]): string;
/** @param {{ prefixo: string, colisoes: import("./colisoes.js").Colisao[] }[]} grupos */
export function csvColisoes(grupos: {
    prefixo: string;
    colisoes: import("./colisoes.js").Colisao[];
}[]): string;
/**
 * O que comprar de chapa e fita: área por material (medida acabada, sem perda de corte) e
 * metros de fita por tipo.
 * @param {LinhaCorte[]} linhas
 */
export function resumoMateriais(linhas: LinhaCorte[]): {
    chapas: {
        material: string;
        pecas: number;
        m2: number;
    }[];
    fitas: {
        fita: string;
        metros: number;
    }[];
};
/** @param {ReturnType<typeof resumoMateriais>} r */
export function csvMateriais(r: ReturnType<typeof resumoMateriais>): string;
/**
 * O material das bordas com fita de uma peça ("Fita Branco 0,4mm"), ou null sem fita. A cor
 * real é a do acabamento um pouco mais escura (a borda aparece de leve); com `destacar`, laranja.
 * @param {Peca} p @param {boolean} destacar
 */
export function fitaDaPeca(p: Peca, destacar: boolean): {
    nome: string;
    cor: [number, number, number, number];
};
/** A cor de um material de fita pelo nome ("Fita Branco 0,4mm"). @param {string} nome @param {boolean} destacar @returns {[number, number, number, number]} */
export function corDaFita(nome: string, destacar: boolean): [number, number, number, number];
/** A camada de uma peça, pela aplicação (corpo, fundo, frentes, gavetas...). @param {Peca} p */
export function camadaDaPeca(p: Peca): "Móvel · Caixa" | "Móvel · Fundos" | "Móvel · Prateleiras" | "Móvel · Gavetas" | "Móvel · Frentes";
export function fmtNum(n: number): string;
/** As faces de uma caixa na ordem em que o plugin a monta (abaixo, acima, frente, trás, x mínimo, x máximo). */
export const FACES_CAIXA: readonly ["abaixo", "acima", "afrente", "atras", "direita", "esquerda"];
/** A cor de destaque das fitas (laranja). */
export const COR_FITA_DESTAQUE: [number, number, number, number];
/** As camadas (tags) do Sawhorse em que as peças vão, para esconder frentes, gavetas... */
export const CAMADAS: readonly ["Móvel · Caixa", "Móvel · Fundos", "Móvel · Prateleiras", "Móvel · Gavetas", "Móvel · Frentes"];
/**
 * Uma linha do plano de corte. Fitas: C1 e C2 são as bordas ao longo do comprimento, L1 e
 * L2 as das pontas. A medida de corte desconta a espessura da fita das bordas com fita.
 */
export type LinhaCorte = {
    peca: string;
    modulo: string;
    aplicacao: string;
    material: string;
    espessura: number;
    comprimento: number;
    largura: number;
    veio: boolean;
    fitas: {
        C1: boolean;
        C2: boolean;
        L1: boolean;
        L2: boolean;
    };
    fita: string;
    espessuraFita: number;
    comprimentoCorte: number;
    larguraCorte: number;
    quantidade: number;
    chaves: string[];
};
/**
 * Um furo nas coordenadas da peça, como se marca na bancada: em que face entra (face
 * superior/inferior, ou a borda C1, C2, L1, L2) e a posição nela (a partir do canto do
 * comprimento e largura mínimos; nas bordas, a altura a partir da face inferior).
 */
export type FuroLocal = {
    peca: string;
    nomePeca: string;
    face: string;
    faceModulo: string;
    u: number;
    v: number;
    eixoU: string;
    eixoV: string;
    diametro: number;
    profundidade: number;
    passante: boolean;
    ferragem: string;
    origem: string;
};
/**
 * Uma usinagem (rasgo ou rebaixo) nas medidas da peça: posição a partir do canto mínimo dela,
 * medidas, e para que serve (a peça que entra nela).
 */
export type UsinagemLocal = {
    peca: string;
    nomePeca: string;
    tipo: string;
    obs: string;
    para: string;
    x: number;
    y: number;
    z: number;
    lenx: number;
    leny: number;
    lenz: number;
    comprimento: number;
    largura: number;
    profundidade: number;
};
export type Peca = import("./engine.js").Peca;
export type Furo = import("./engine.js").Furo;
export type Resultado = import("./engine.js").Resultado;
