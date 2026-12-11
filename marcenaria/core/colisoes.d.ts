/** Dois vetores perpendiculares a `n` (unitário). @param {V3} n @returns {[V3, V3]} */
export function base(n: V3): [V3, V3];
/** Um cilindro como sólido de teste (encolhido pela folga). @param {V3} a @param {V3} eixo @param {number} comprimento @param {number} diametro @returns {Solido} */
export function solidoCilindro(a: V3, eixo: V3, comprimento: number, diametro: number): Solido;
/** @param {V3} centro @param {[V3, V3, V3]} eixos @param {V3} meio @returns {Solido} */
export function solidoCaixa(centro: V3, eixos: [V3, V3, V3], meio: V3): Solido;
/** Dois sólidos se interpenetram? Cilindros: a caixa e a cápsula precisam ambas se tocar. @param {Solido} A @param {Solido} B */
export function seTocam(A: Solido, B: Solido): boolean;
/** @param {Resultado} r @returns {Colisao[]} */
export function colisoes(r: Resultado): Colisao[];
export type Resultado = import("./engine.js").Resultado;
export type Forma = import("./engine.js").Forma;
export type V3 = [number, number, number];
export type Colisao = {
    tipo: "ferragens" | "furos" | "pecas";
    a: string;
    b: string;
    ponto: V3;
    profundidade: number;
    peca?: string;
};
export type Solido = {
    centro: V3;
    eixos: [V3, V3, V3];
    meio: V3;
    seg?: {
        a: V3;
        b: V3;
        r: number;
    };
    min: V3;
    max: V3;
};
