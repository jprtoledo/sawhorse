/**
 * @typedef {{ k: "lit", v: any }
 *   | { k: "id", n: string }
 *   | { k: "mem", o: Node, n: string }
 *   | { k: "idx", o: Node, i: Node }
 *   | { k: "call", f: Node, a: Node[] }
 *   | { k: "un", op: string, a: Node }
 *   | { k: "bin", op: string, a: Node, b: Node }
 *   | { k: "cond", c: Node, a: Node, b: Node }
 *   | { k: "arr", e: Node[] }} Node
 */
/** @param {string} src @returns {Node} */
export function parse(src: string): Node;
/** @param {Node} n @param {Record<string, any>} env @returns {any} */
export function evaluate(n: Node, env: Record<string, any>): any;
/**
 * Avalia um valor do módulo: números, booleanos e null passam direto; textos são
 * expressões ("'corpo'" é o texto corpo; "r.x + 1" é calculado).
 * @param {any} value @param {Record<string, any>} env
 */
export function calc(value: any, env: Record<string, any>): any;
/** Objetos com campos calculados sob demanda (seções p, a, e ... do módulo). */
export class Lazy {
    /** @param {(name: string) => any} get */
    constructor(get: (name: string) => any);
    get: (name: string) => any;
}
export type Node = {
    k: "lit";
    v: any;
} | {
    k: "id";
    n: string;
} | {
    k: "mem";
    o: Node;
    n: string;
} | {
    k: "idx";
    o: Node;
    i: Node;
} | {
    k: "call";
    f: Node;
    a: Node[];
} | {
    k: "un";
    op: string;
    a: Node;
} | {
    k: "bin";
    op: string;
    a: Node;
    b: Node;
} | {
    k: "cond";
    c: Node;
    a: Node;
    b: Node;
} | {
    k: "arr";
    e: Node[];
};
export type Token = {
    t: "num" | "str" | "id" | "op" | "end";
    v: any;
    pos: number;
};
