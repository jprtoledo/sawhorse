/** @param {M3} a @param {M3} b @returns {M3} */
export function mul(a: M3, b: M3): M3;
/** @param {"x" | "y" | "z"} eixo @param {number} deg @returns {M3} */
export function rot(eixo: "x" | "y" | "z", deg: number): M3;
/** @param {Partial<typeof CONV>} c */
export function definirConvencao(c: Partial<typeof CONV>): void;
/**
 * Rotação de três ângulos na convenção vigente. `nivel` "p" para pontos e elementos do
 * módulo (recebem o giro base), "c" para componentes, fixadores e furos.
 * @param {number} rx @param {number} ry @param {number} rz @param {"p" | "c"} [nivel] @returns {M3}
 */
export function euler(rx: number, ry: number, rz: number, nivel?: "p" | "c"): M3;
export function ident(): M3;
export function apply(m: M3, v: V3): V3;
export function add(a: V3, b: V3): V3;
export namespace CONV {
    let ordem: string;
    let sinal: number;
    let base: M3;
    let modelo: M3;
    let broca: V3;
}
export function compor(a: Xf, b: Xf): Xf;
export function xf(t: V3, R?: M3): Xf;
export type V3 = [number, number, number];
export type M3 = [V3, V3, V3];
/**
 * Uma transformação rígida: p -> R p + t.
 */
export type Xf = {
    R: M3;
    t: V3;
};
