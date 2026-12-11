/** @typedef {(caminho: string) => Promise<any | null>} Leitor */
/** @typedef {{ parametros?: Record<string, any>, materiais?: Record<string, any>, medidas?: Record<string, number>, nome?: string }} Ajuste */
/**
 * Aplica um ajuste à definição de um módulo (os valores padrão; a escolha de cada móvel no
 * projeto continua por cima). Devolve as chaves que o módulo não tem.
 * @param {any} def @param {Ajuste | null | undefined} aj @returns {string[]}
 */
export function aplicarAjuste(def: any, aj: Ajuste | null | undefined): string[];
/** @param {Leitor} ler */
export function abrirBiblioteca(ler: Leitor): Promise<{
    catalogo: any;
    preferencias: any;
    /** O fabricante de cada tipo de ferragem (o motor resolve as ferragens por ele). */
    fabricantes: Record<string, string>;
    oficina: Ajuste;
    modulos: Record<string, any>;
    garantir: (ids: string[]) => Promise<string[]>;
    /** @param {string} id */
    item: (id: string) => any;
}>;
export type Leitor = (caminho: string) => Promise<any | null>;
export type Ajuste = {
    parametros?: Record<string, any>;
    materiais?: Record<string, any>;
    medidas?: Record<string, number>;
    nome?: string;
};
export type Biblioteca = Awaited<ReturnType<typeof abrirBiblioteca>>;
