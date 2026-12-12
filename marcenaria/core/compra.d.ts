/** A configuração com os padrões no que faltar. @param {any} c @returns {Compra} */
export function compraCompleta(c: any): Compra;
/** A chapa comercial de um material ("Branco 15mm"): a padrão com o que foi dito para ele. @param {Compra} c @param {string} material @returns {ChapaComercial} */
export function chapaDe(c: Compra, material: string): ChapaComercial;
/** A largura de fita para uma espessura de chapa: a menor da lista que cobre a chapa com folga de 3 mm. @param {Compra} c @param {number} espessura */
export function larguraFita(c: Compra, espessura: number): number;
/**
 * Uma peça a encaixar (uma unidade): medida de corte; `veio`: o comprimento vai no sentido do
 * veio da chapa.
 * @typedef {{ n: number, peca: string, modulo: string, comprimento: number, largura: number, veio: boolean }} PecaChapa
 */
/** @typedef {{ x: number, y: number, c: number, l: number }} Retangulo */
/**
 * Uma peça na chapa: x ao longo do comprimento da chapa, y ao longo da largura, a partir do
 * canto (dentro do refilo); `c` e `l` são o que ela ocupa em x e em y; `girada`: o comprimento
 * da peça está em y.
 * @typedef {Retangulo & { peca: PecaChapa, girada: boolean }} Colocacao
 */
/**
 * Uma chapa cortada.
 * @typedef {{ material: string, comprimento: number, largura: number, refilo: number, retalho: boolean,
 *   colocacoes: Colocacao[], sobras: Retangulo[], areaPecas: number, aproveitamento: number }} ChapaCortada
 */
/**
 * O encaixe de um material.
 * @typedef {{ material: string, espessura: number, chapa: ChapaComercial, chapas: ChapaCortada[], novas: number,
 *   retalhosUsados: number, naoCabem: PecaChapa[], areaPecas: number, aproveitamento: number, custo: number }} EncaixeMaterial
 */
/**
 * As peças de um material numa sequência de chapas: primeiro os retalhos, depois chapas novas.
 * Tenta várias ordens e regras de divisão e fica com a que abre menos chapas novas e, nelas,
 * deixa a maior sobra inteira.
 * @param {PecaChapa[]} pecas
 * @param {ChapaComercial} chapa
 * @param {{ serra: number, refilo: number, sobraMinima: number }} op
 * @param {{ comprimento: number, largura: number }[]} [retalhos]
 */
export function encaixar(pecas: PecaChapa[], chapa: ChapaComercial, op: {
    serra: number;
    refilo: number;
    sobraMinima: number;
}, retalhos?: {
    comprimento: number;
    largura: number;
}[]): NonNullable<{
    chapas: {
        sobras: {
            x: number;
            y: number;
            c: number;
            l: number;
        }[];
        aproveitamento: number;
        material: string;
        comprimento: number;
        largura: number;
        refilo: number;
        retalho: boolean;
        colocacoes: Colocacao[];
        areaPecas: number;
    }[];
    naoCabem: PecaChapa[];
}>;
/**
 * O encaixe de todas as peças do plano, por material.
 * @param {LinhaCorte[]} linhas @param {Compra} c @returns {EncaixeMaterial[]}
 */
export function encaixeDoPlano(linhas: LinhaCorte[], c: Compra): EncaixeMaterial[];
/**
 * A fita a comprar por tipo e largura: metros nas bordas, mais a sobra de cada borda, em rolos.
 * @param {LinhaCorte[]} linhas @param {Compra} c
 */
export function fitasDoPlano(linhas: LinhaCorte[], c: Compra): {
    rolo: number;
    rolos: number;
    preco: number;
    custo: number;
    fita: string;
    largura: number;
    bordas: number;
    metros: number;
}[];
/**
 * As ferragens em embalagens: caixas (minifix de 100, por exemplo) ou, para tubos, barras.
 * `embalagem` é quantas unidades (ou quantos mm, nos tubos) vêm em cada uma; sem embalagem,
 * compra-se a unidade (ou o metro).
 * @param {ReturnType<typeof import("./plano.js").listaDeCompras>} itens @param {Compra} c
 */
export function ferragensDoPlano(itens: ReturnType<typeof import("./plano.js").listaDeCompras>, c: Compra): {
    embalagem: number;
    comprar: number;
    sobra: number;
    preco: number;
    custo: number;
    item: string;
    id: string;
    codigo: any;
    quantidade: number;
    unidade: "un" | "mm";
}[];
/** O custo total do que tem preço. @param {EncaixeMaterial[]} chapas @param {ReturnType<typeof fitasDoPlano>} fitas @param {ReturnType<typeof ferragensDoPlano>} ferragens */
export function custoTotal(chapas: EncaixeMaterial[], fitas: ReturnType<typeof fitasDoPlano>, ferragens: ReturnType<typeof ferragensDoPlano>): {
    chapas: number;
    fitas: number;
    ferragens: number;
    total: number;
    semPreco: string[];
};
/** @param {EncaixeMaterial[]} chapas @param {ReturnType<typeof fitasDoPlano>} fitas @param {ReturnType<typeof ferragensDoPlano>} ferragens */
export function tabCompra(chapas: EncaixeMaterial[], fitas: ReturnType<typeof fitasDoPlano>, ferragens: ReturnType<typeof ferragensDoPlano>): any[][];
/** Cada peça em cada chapa (posição a partir do canto da chapa, com o refilo). @param {EncaixeMaterial[]} chapas */
export function tabChapas(chapas: EncaixeMaterial[]): (string | number | boolean)[][];
/**
 * O desenho de uma chapa em SVG (1 unidade = 1 mm): o refilo, as peças numeradas e as sobras.
 * `rotulos`: escreve nome e medida em cada peça (para imprimir); sem eles, só o número.
 * @param {ChapaCortada} ch @param {{ rotulos?: boolean, numeros?: Map<PecaChapa, number> }} [op]
 */
export function svgChapa(ch: ChapaCortada, op?: {
    rotulos?: boolean;
    numeros?: Map<PecaChapa, number>;
}): string;
/**
 * Uma página para imprimir: cada chapa grande, com o nome e a medida de cada peça, a lista das
 * peças e as sobras.
 * @param {string} titulo @param {EncaixeMaterial[]} chapas @param {Compra} c
 */
export function htmlChapas(titulo: string, chapas: EncaixeMaterial[], c: Compra): string;
/** @typedef {import("./plano.js").LinhaCorte} LinhaCorte */
/**
 * Uma chapa comercial. `comprimento` é o lado do veio quando a chapa tem veio.
 * @typedef {{ comprimento: number, largura: number, veio: boolean, preco: number }} ChapaComercial
 */
/**
 * Um retalho guardado (sobra de outro trabalho), usado antes de abrir chapa nova.
 * @typedef {{ material: string, comprimento: number, largura: number, quantidade: number }} Retalho
 */
/**
 * A configuração de compra. Medidas em mm, preços em reais.
 * @typedef {{
 *   chapa: ChapaComercial,
 *   chapas: Record<string, Partial<ChapaComercial>>,
 *   serra: number,
 *   refilo: number,
 *   sobraMinima: number,
 *   preFresagem: number,
 *   fita: { larguras: number[], rolo: number, sobraBorda: number },
 *   fitas: Record<string, { rolo?: number, preco?: number }>,
 *   ferragens: Record<string, { embalagem?: number, preco?: number }>,
 *   retalhos: Retalho[],
 * }} Compra
 */
/** @type {Compra} */
export const COMPRA_PADRAO: Compra;
/**
 * Uma peça a encaixar (uma unidade): medida de corte; `veio`: o comprimento vai no sentido do
 * veio da chapa.
 */
export type PecaChapa = {
    n: number;
    peca: string;
    modulo: string;
    comprimento: number;
    largura: number;
    veio: boolean;
};
export type Retangulo = {
    x: number;
    y: number;
    c: number;
    l: number;
};
/**
 * Uma peça na chapa: x ao longo do comprimento da chapa, y ao longo da largura, a partir do
 * canto (dentro do refilo); `c` e `l` são o que ela ocupa em x e em y; `girada`: o comprimento
 * da peça está em y.
 */
export type Colocacao = Retangulo & {
    peca: PecaChapa;
    girada: boolean;
};
/**
 * Uma chapa cortada.
 */
export type ChapaCortada = {
    material: string;
    comprimento: number;
    largura: number;
    refilo: number;
    retalho: boolean;
    colocacoes: Colocacao[];
    sobras: Retangulo[];
    areaPecas: number;
    aproveitamento: number;
};
/**
 * O encaixe de um material.
 */
export type EncaixeMaterial = {
    material: string;
    espessura: number;
    chapa: ChapaComercial;
    chapas: ChapaCortada[];
    novas: number;
    retalhosUsados: number;
    naoCabem: PecaChapa[];
    areaPecas: number;
    aproveitamento: number;
    custo: number;
};
export type LinhaCorte = import("./plano.js").LinhaCorte;
/**
 * Uma chapa comercial. `comprimento` é o lado do veio quando a chapa tem veio.
 */
export type ChapaComercial = {
    comprimento: number;
    largura: number;
    veio: boolean;
    preco: number;
};
/**
 * Um retalho guardado (sobra de outro trabalho), usado antes de abrir chapa nova.
 */
export type Retalho = {
    material: string;
    comprimento: number;
    largura: number;
    quantidade: number;
};
/**
 * A configuração de compra. Medidas em mm, preços em reais.
 */
export type Compra = {
    chapa: ChapaComercial;
    chapas: Record<string, Partial<ChapaComercial>>;
    serra: number;
    refilo: number;
    sobraMinima: number;
    preFresagem: number;
    fita: {
        larguras: number[];
        rolo: number;
        sobraBorda: number;
    };
    fitas: Record<string, {
        rolo?: number;
        preco?: number;
    }>;
    ferragens: Record<string, {
        embalagem?: number;
        preco?: number;
    }>;
    retalhos: Retalho[];
};
