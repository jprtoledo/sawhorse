/**
 * O valor de uma definição (parâmetro) como o usuário a vê: o escolhido, o herdado do módulo
 * pai ou o padrão.
 * @param {any} def @param {Instancia} inst @param {string} nome @param {((nome: string) => any) | null} herdar
 * @param {Padrao | null} [padrao] a oficina do móvel (abaixo da herança, acima do padrão do módulo)
 */
export function valorDefinicao(def: any, inst: Instancia, nome: string, herdar: ((nome: string) => any) | null, padrao?: Padrao | null): any;
/**
 * Avalia um módulo.
 * @param {Record<string, any>} lib módulos por id (lib/biblioteca)
 * @param {Record<string, string>} fabricantes fabricante padrão por categoria de ferragem
 * @param {Instancia} inst
 * @param {{ caixa?: Record<string, any>, herdar?: ((nome: string) => any) | null, mPai?: Record<string, any> | null, caminho?: string, padrao?: Padrao | null }} [ctx]
 * @returns {Resultado}
 */
export function avaliar(lib: Record<string, any>, fabricantes: Record<string, string>, inst: Instancia, ctx?: {
    caixa?: Record<string, any>;
    herdar?: ((nome: string) => any) | null;
    mPai?: Record<string, any> | null;
    caminho?: string;
    padrao?: Padrao | null;
}): Resultado;
/**
 * Peças que a oficina não fura nem usina: a frente de gaveta é posicionada e parafusada na
 * montagem, pela contra frente. O parafuso continua nas ferragens; só o furo e a usinagem na
 * frente deixam de existir.
 * @param {Peca} p
 */
export function semFuracao(p: Peca): boolean;
/**
 * Corta cada cilindro de furo pelas caixas das peças: cada trecho dentro de uma peça é um
 * furo nela, entrando pela face onde o trecho começa. Peças sem furação (semFuracao) contam
 * como atingidas, mas não ganham o furo.
 * @param {Peca[]} pecas @param {Cilindro[]} cilindros @returns {Furo[]}
 */
export function furosDasPecas(pecas: Peca[], cilindros: Cilindro[]): Furo[];
/**
 * Os rasgadores e esvaziadores de cada peça cortados pelas outras peças: o que sobra dentro
 * de cada vizinha é a usinagem nela.
 * @param {Peca[]} pecas @param {Usinagem[]} brutas @returns {Usinagem[]}
 */
export function usinagensDasPecas(pecas: Peca[], brutas: Usinagem[]): Usinagem[];
/**
 * Onde o módulo põe uma peça atravessando outra (sem encaixe previsto), a que é atravessada de
 * lado a lado na espessura, junto à borda e sem ser dividida, ganha um recorte do tamanho da
 * sobreposição. Se as duas servem, fica o recorte que tira menos da peça.
 * @param {Peca[]} pecas @param {Usinagem[]} usinagens @returns {Usinagem[]}
 */
export function recortesDasPecas(pecas: Peca[], usinagens: Usinagem[]): Usinagem[];
/** O trecho [t0, t1] do segmento a + d*t (0 <= t <= len) dentro da caixa, ou null. @param {Caixa} b @param {number[]} a @param {number[]} d @param {number} len */
export function cortar(b: Caixa, a: number[], d: number[], len: number): number[];
export function texto(t: any): any;
/**
 * O que o usuário escolheu para um módulo inserido (é o que vai para o storage do documento).
 */
export type Instancia = {
    modulo: string;
    dims?: {
        lenx?: number;
        leny?: number;
        lenz?: number;
    };
    params?: Record<string, any>;
    materiais?: Record<string, any>;
    vaos?: Record<string, Instancia | null>;
    grupos?: Record<string, {
        variante?: string | null;
        frentes?: Record<string, Instancia | null>;
    }>;
    pecas?: Record<string, AjustePeca>;
};
export type Caixa = {
    x: number;
    y: number;
    z: number;
    lenx: number;
    leny: number;
    lenz: number;
};
/**
 * O ajuste de uma peça do módulo (pelo nome dela em `p`), em mm somados ao que o módulo
 * calcula: mover (x, y, z) e mudar as medidas (lenx, leny, lenz). Vale antes de tudo o que
 * depende da peça (outras peças que a citam, os pontos de furação dela, as usinagens).
 */
export type AjustePeca = Partial<Record<"x" | "y" | "z" | "lenx" | "leny" | "lenz", number>>;
/**
 * A oficina de um móvel: a cópia do padrão da oficina guardada quando ele foi inserido.
 */
export type Padrao = {
    parametros?: Record<string, any>;
    materiais?: Record<string, any>;
};
export type Peca = {
    chave: string;
    nome: string;
    modulo: string;
    aplicacao: string;
    espessura: number;
    caixa: Caixa;
    veio: "lenx" | "leny" | "lenz" | null;
    ignorarVeio: boolean;
    fitas: Record<string, boolean>;
    chapa: {
        codigo: any;
        textura: string | null;
        espessura: number;
    };
    fita: {
        codigo: any;
        textura: string | null;
        espessura: number;
    };
    engrosso: string | null;
    faceInterna: string | null;
    eixoX: string | null;
};
/**
 * Um furo numa peça: entra por `ponto` (na face da peça) na direção `dir`, com `profundidade`.
 * `passante` quando atravessa a peça. Furos que não caem em nenhuma peça têm `peca` null.
 */
export type Furo = {
    peca: string | null;
    origem: string;
    ferragem: string;
    ponto: [number, number, number];
    dir: [number, number, number];
    diametro: number;
    profundidade: number;
    passante: boolean;
};
/**
 * O cilindro de um furo como o módulo o define: de `a` até a + eixo * comprimento.
 */
export type Cilindro = {
    a: [number, number, number];
    eixo: [number, number, number];
    comprimento: number;
    diametro: number;
    origem: string;
    ferragem: string;
};
/**
 * Um rasgo ou rebaixo numa peça, aberto pela peça `dono` (o fundo abre o rasgo na base e nas
 * laterais). `caixa` é o volume removido, nas coordenadas do módulo.
 * `recorte`: um entalhe na borda para outra peça passar (o batente pela base do maleiro),
 * achado pelo motor onde o módulo sobrepõe as peças sem prever nada.
 */
export type Usinagem = {
    peca: string;
    dono: string;
    tipo: "rasgo" | "rebaixo" | "recorte";
    obs: string;
    caixa: Caixa;
};
/**
 * `principal`: a ferragem de que ela é fixador (ou ela mesma).
 */
export type FormaGeo = {
    tipo: "cilindro";
    a: [number, number, number];
    eixo: [number, number, number];
    comprimento: number;
    diametro: number;
} | {
    tipo: "cubo";
    centro: [number, number, number];
    eixos: [[number, number, number], [number, number, number], [number, number, number]];
    meio: [number, number, number];
};
/**
 * Uma forma simples de uma ferragem posicionada (a geometria do componente), em mm do módulo.
 * Cilindro: de `a` até a + eixo * comprimento. Cubo: centro, eixos (unitários) e meias medidas.
 * `instancia`: a ferragem posicionada a que pertence (o componente e os fixadores dele têm a
 * mesma). `colisivo`: entra na verificação de colisões.
 */
export type Forma = FormaGeo & {
    ferragem: string;
    principal: string;
    instancia: string;
    origem: string;
    colisivo: boolean;
};
/**
 * Uma ferragem a comprar. `unidade` "mm": vendida por comprimento (tubo de cabideiro, perfil),
 * quando a quantidade do componente é uma expressão do comprimento.
 */
export type Ferragem = {
    id: string;
    codigo: any;
    quantidade: number;
    unidade: "un" | "mm";
    origem: string;
};
export type Resultado = {
    id: string;
    nome: string;
    caminho: string;
    pecas: Peca[];
    furos: Furo[];
    cilindros: Cilindro[];
    usinagens: Usinagem[];
    ferragens: Ferragem[];
    infos: {
        nome: string;
        valor: any;
        tipo: string;
    }[];
    avisos: {
        tipo: string;
        titulo: string;
        mensagem: string;
        modulo: string;
    }[];
    vaos: {
        nome: string;
        titulo: string;
        tipo: string;
        caixa: Caixa;
        ocupado: string | null;
        caminho: string;
    }[];
    grupos: {
        nome: string;
        variantes: {
            nome: string;
            titulo: string;
        }[];
        variante: string | null;
        frentes: {
            obs: string;
            titulo: string;
            ocupado: string | null;
        }[];
        caminho: string;
    }[];
    problemas: string[];
    niveis: Record<string, {
        modulo: string;
        d: Record<string, any>;
        m: Record<string, any>;
    }>;
    formas: Forma[];
};
