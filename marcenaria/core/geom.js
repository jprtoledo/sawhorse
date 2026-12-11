// @ts-check
// Matrizes de rotação e transformações rígidas (mm, graus).

/** @typedef {[number, number, number]} V3 */
/** @typedef {[V3, V3, V3]} M3 */
/** Uma transformação rígida: p -> R p + t. @typedef {{ R: M3, t: V3 }} Xf */

/** @returns {M3} */
export const ident = () => [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

/** @param {M3} a @param {M3} b @returns {M3} */
export function mul(a, b) {
  /** @type {M3} */
  const r = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) r[i][j] = a[i][0] * b[0][j] + a[i][1] * b[1][j] + a[i][2] * b[2][j];
  return r;
}

/** @param {M3} m @param {V3} v @returns {V3} */
export const apply = (m, v) => [m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2], m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2], m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2]];

/** @param {V3} a @param {V3} b @returns {V3} */
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/** Seno e cosseno exatos para múltiplos de 90°. @param {number} deg */
function sc(deg) {
  const d = ((deg % 360) + 360) % 360;
  if (d === 0) return [0, 1];
  if (d === 90) return [1, 0];
  if (d === 180) return [0, -1];
  if (d === 270) return [-1, 0];
  const r = (d * Math.PI) / 180;
  return [Math.sin(r), Math.cos(r)];
}

/** @param {"x" | "y" | "z"} eixo @param {number} deg @returns {M3} */
export function rot(eixo, deg) {
  const [s, c] = sc(deg);
  if (eixo === "x") return [[1, 0, 0], [0, c, -s], [0, s, c]];
  if (eixo === "y") return [[c, 0, s], [0, 1, 0], [-s, 0, c]];
  return [[c, -s, 0], [s, c, 0], [0, 0, 1]];
}

/**
 * Convenção dos ângulos rotx/roty/rotz dos módulos, deduzida de juntas cuja geometria é
 * óbvia (minifix e cavilha da mesa, caneco e calço de dobradiça da porta) e conferida contra
 * toda a biblioteca por tools/conferir-furacao.mjs --variar (e tools/conferir-colisoes.mjs):
 *
 * - ângulos negativos (sentido horário) compostos como R = Rz·Rx·Ry (a ordem só pesa nos
 *   pontos girados em x e em y ao mesmo tempo, como o minifix do fechamento do armário de
 *   canto; Rz·Ry·Rx punha o tambor na face errada);
 * - pontos e elementos do módulo têm ainda um giro fixo de 180° em z antes (`base`);
 * - furos vivem num referencial "y para cima" dentro do componente (`modelo`, Rx(-90)), em
 *   que a broca entra por -z.
 */
export const CONV = {
  ordem: "zxy",
  sinal: -1,
  base: /** @type {M3} */ (rot("z", 180)),
  modelo: /** @type {M3} */ (rot("x", -90)),
  broca: /** @type {V3} */ ([0, 0, -1]),
};

/** @param {Partial<typeof CONV>} c */
export function definirConvencao(c) {
  Object.assign(CONV, c);
}

/**
 * Rotação de três ângulos na convenção vigente. `nivel` "p" para pontos e elementos do
 * módulo (recebem o giro base), "c" para componentes, fixadores e furos.
 * @param {number} rx @param {number} ry @param {number} rz @param {"p" | "c"} [nivel] @returns {M3}
 */
export function euler(rx, ry, rz, nivel = "p") {
  const ang = { x: (rx || 0) * CONV.sinal, y: (ry || 0) * CONV.sinal, z: (rz || 0) * CONV.sinal };
  let m = nivel === "p" ? CONV.base : ident();
  // R = R_a * R_b * R_c para a ordem "abc" (a mais externa primeiro).
  for (const e of /** @type {("x"|"y"|"z")[]} */ (CONV.ordem.split(""))) m = mul(m, rot(e, ang[e]));
  return m;
}

/** @param {Xf} a @param {Xf} b @returns {Xf} a depois de b (b dentro de a). */
export const compor = (a, b) => ({ R: mul(a.R, b.R), t: add(apply(a.R, b.t), a.t) });

/** @param {V3} t @param {M3} [R] @returns {Xf} */
export const xf = (t, R = ident()) => ({ R, t });
