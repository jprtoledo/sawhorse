// @ts-check
// Verificação de colisões de um móvel avaliado (mm):
//   ferragens  duas ferragens diferentes ocupando o mesmo espaço (o tambor de um minifix
//              batendo na cavilha de outra junta, a dobradiça no parafuso da corrediça);
//   furos      dois furos de juntas diferentes se cruzando dentro da mesma peça;
//   pecas      duas peças sobrepostas (fora os encaixes previstos: o fundo no rasgo).
// Peças de uma mesma ferragem (o tambor e o parafuso do minifix), de um mesmo conjunto (o
// caneco e o calço da dobradiça, o tubo e o suporte do cabideiro) e furos de uma mesma junta
// se tocam por projeto e não contam. Uma folga (FOLGA) evita acusar o que só encosta.
/** @typedef {import("./engine.js").Resultado} Resultado */
/** @typedef {import("./engine.js").Forma} Forma */
/** @typedef {[number, number, number]} V3 */

const FOLGA = 0.3;

/**
 * @typedef {{ tipo: "ferragens" | "furos" | "pecas", a: string, b: string, ponto: V3, profundidade: number, peca?: string }} Colisao
 */

/** Um sólido convexo para o teste: caixa orientada; cilindros guardam também o segmento. */
/** @typedef {{ centro: V3, eixos: [V3, V3, V3], meio: V3, seg?: { a: V3, b: V3, r: number }, min: V3, max: V3 }} Solido */

const sub = (/** @type {V3} */ a, /** @type {V3} */ b) => /** @type {V3} */ ([a[0] - b[0], a[1] - b[1], a[2] - b[2]]);
const add = (/** @type {V3} */ a, /** @type {V3} */ b) => /** @type {V3} */ ([a[0] + b[0], a[1] + b[1], a[2] + b[2]]);
const mul = (/** @type {V3} */ a, /** @type {number} */ k) => /** @type {V3} */ ([a[0] * k, a[1] * k, a[2] * k]);
const dot = (/** @type {V3} */ a, /** @type {V3} */ b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (/** @type {V3} */ a, /** @type {V3} */ b) => /** @type {V3} */ ([a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]);
const norma = (/** @type {V3} */ a) => Math.hypot(a[0], a[1], a[2]);

/** Dois vetores perpendiculares a `n` (unitário). @param {V3} n @returns {[V3, V3]} */
export function base(n) {
  const t = Math.abs(n[0]) < 0.9 ? /** @type {V3} */ ([1, 0, 0]) : /** @type {V3} */ ([0, 1, 0]);
  const u = cross(n, t);
  const un = mul(u, 1 / norma(u));
  return [un, cross(n, un)];
}

/** A caixa envolvente alinhada aos eixos de uma caixa orientada. @param {V3} c @param {[V3, V3, V3]} e @param {V3} h */
function envolvente(c, e, h) {
  const r = [0, 1, 2].map((i) => Math.abs(e[0][i]) * h[0] + Math.abs(e[1][i]) * h[1] + Math.abs(e[2][i]) * h[2]);
  return { min: /** @type {V3} */ ([c[0] - r[0], c[1] - r[1], c[2] - r[2]]), max: /** @type {V3} */ ([c[0] + r[0], c[1] + r[1], c[2] + r[2]]) };
}

/** Um cilindro como sólido de teste (encolhido pela folga). @param {V3} a @param {V3} eixo @param {number} comprimento @param {number} diametro @returns {Solido} */
export function solidoCilindro(a, eixo, comprimento, diametro) {
  const r = Math.max(0.01, diametro / 2 - FOLGA);
  const h = Math.max(0.01, comprimento / 2 - FOLGA);
  const centro = add(a, mul(eixo, comprimento / 2));
  const [u, v] = base(eixo);
  /** @type {[V3, V3, V3]} */
  const eixos = [u, v, eixo];
  /** @type {V3} */
  const meio = [r, r, h];
  return { centro, eixos, meio, seg: { a: add(centro, mul(eixo, -h)), b: add(centro, mul(eixo, h)), r }, ...envolvente(centro, eixos, meio) };
}

/** @param {V3} centro @param {[V3, V3, V3]} eixos @param {V3} meio @returns {Solido} */
export function solidoCaixa(centro, eixos, meio) {
  /** @type {V3} */
  const m = [Math.max(0.01, meio[0] - FOLGA), Math.max(0.01, meio[1] - FOLGA), Math.max(0.01, meio[2] - FOLGA)];
  return { centro, eixos, meio: m, ...envolvente(centro, eixos, m) };
}

/** @param {Forma} f */
const solidoDaForma = (f) => (f.tipo === "cilindro" ? solidoCilindro(f.a, f.eixo, f.comprimento, f.diametro) : solidoCaixa(f.centro, f.eixos, f.meio));

/** Teste dos eixos separadores entre duas caixas orientadas. @param {Solido} A @param {Solido} B */
function caixasSeTocam(A, B) {
  const T = sub(B.centro, A.centro);
  /** @type {V3[]} */
  const eixos = [...A.eixos, ...B.eixos];
  for (const a of A.eixos) for (const b of B.eixos) {
    const c = cross(a, b);
    if (norma(c) > 1e-6) eixos.push(mul(c, 1 / norma(c)));
  }
  for (const L of eixos) {
    const ra = A.meio[0] * Math.abs(dot(A.eixos[0], L)) + A.meio[1] * Math.abs(dot(A.eixos[1], L)) + A.meio[2] * Math.abs(dot(A.eixos[2], L));
    const rb = B.meio[0] * Math.abs(dot(B.eixos[0], L)) + B.meio[1] * Math.abs(dot(B.eixos[1], L)) + B.meio[2] * Math.abs(dot(B.eixos[2], L));
    if (Math.abs(dot(T, L)) > ra + rb) return false;
  }
  return true;
}

/** A menor distância entre dois segmentos. @param {V3} p1 @param {V3} q1 @param {V3} p2 @param {V3} q2 */
function distSegmentos(p1, q1, p2, q2) {
  const d1 = sub(q1, p1);
  const d2 = sub(q2, p2);
  const r = sub(p1, p2);
  const a = dot(d1, d1);
  const e = dot(d2, d2);
  const f = dot(d2, r);
  let s;
  let t;
  if (a < 1e-12 && e < 1e-12) return norma(r);
  if (a < 1e-12) {
    s = 0;
    t = Math.min(1, Math.max(0, f / e));
  } else {
    const c = dot(d1, r);
    if (e < 1e-12) {
      t = 0;
      s = Math.min(1, Math.max(0, -c / a));
    } else {
      const b = dot(d1, d2);
      const den = a * e - b * b;
      s = den > 1e-12 ? Math.min(1, Math.max(0, (b * f - c * e) / den)) : 0;
      t = (b * s + f) / e;
      if (t < 0) {
        t = 0;
        s = Math.min(1, Math.max(0, -c / a));
      } else if (t > 1) {
        t = 1;
        s = Math.min(1, Math.max(0, (b - c) / a));
      }
    }
  }
  return norma(sub(add(p1, mul(d1, s)), add(p2, mul(d2, t))));
}

/** Dois sólidos se interpenetram? Cilindros: a caixa e a cápsula precisam ambas se tocar. @param {Solido} A @param {Solido} B */
export function seTocam(A, B) {
  for (let i = 0; i < 3; i++) if (A.max[i] < B.min[i] || B.max[i] < A.min[i]) return false;
  if (!caixasSeTocam(A, B)) return false;
  if (A.seg && B.seg) return distSegmentos(A.seg.a, A.seg.b, B.seg.a, B.seg.b) < A.seg.r + B.seg.r;
  return true;
}

/**
 * Os pares que se tocam numa lista, com varredura pelo x (só compara quem se sobrepõe em x).
 * @template T @param {{ s: Solido, item: T }[]} lista @param {(a: T, b: T) => boolean} conta
 * @returns {[T, T, Solido, Solido][]}
 */
function pares(lista, conta) {
  const ord = [...lista].sort((a, b) => a.s.min[0] - b.s.min[0]);
  /** @type {[T, T, Solido, Solido][]} */
  const out = [];
  for (let i = 0; i < ord.length; i++)
    for (let j = i + 1; j < ord.length && ord[j].s.min[0] <= ord[i].s.max[0]; j++) {
      const A = ord[i];
      const B = ord[j];
      if (!conta(A.item, B.item)) continue;
      if (seTocam(A.s, B.s)) out.push([A.item, B.item, A.s, B.s]);
    }
  return out;
}

/** O ponto médio da sobreposição das caixas envolventes. @param {Solido} A @param {Solido} B @returns {V3} */
const meioDe = (A, B) => /** @type {V3} */ ([0, 1, 2].map((i) => (Math.max(A.min[i], B.min[i]) + Math.min(A.max[i], B.max[i])) / 2));

/** Conjuntos cujas peças se encaixam umas nas outras por projeto. */
const CONJUNTOS = ["dobradica", "cabideiro", "corredica", "pistao", "articulador", "puxador"];
/** As duas ferragens são do mesmo conjunto? @param {Forma} a @param {Forma} b */
const mesmoConjunto = (a, b) => CONJUNTOS.some((k) => a.principal.includes(k) && b.principal.includes(k));

/** O nome curto de uma ferragem ("generico/minifix_tambor" -> "minifix tambor"). @param {string} id */
const nomeCurto = (id) => (id.split("/")[1] ?? id).replace(/_/g, " ");

/** @param {Resultado} r @returns {Colisao[]} */
export function colisoes(r) {
  /** @type {Colisao[]} */
  const out = [];

  // Ferragem x ferragem (só as formas marcadas como colisivas, de ferragens diferentes).
  const fs = r.formas.filter((f) => f.colisivo).map((f) => ({ s: solidoDaForma(f), item: f }));
  const vistos = new Set();
  for (const [a, b, A, B] of pares(fs, (x, y) => x.instancia !== y.instancia && !mesmoConjunto(x, y))) {
    const k = [a.instancia, b.instancia].sort().join("|");
    if (vistos.has(k)) continue;
    vistos.add(k);
    out.push({ tipo: "ferragens", a: `${nomeCurto(a.ferragem)} (${a.origem})`, b: `${nomeCurto(b.ferragem)} (${b.origem})`, ponto: meioDe(A, B), profundidade: 0 });
  }

  // Furo x furo na mesma peça, de juntas diferentes.
  const furos = r.furos.filter((f) => f.peca).map((f) => ({ s: solidoCilindro(f.ponto, f.dir, f.profundidade, f.diametro), item: f }));
  const vistosF = new Set();
  for (const [a, b, A, B] of pares(furos, (x, y) => x.peca === y.peca && x.origem !== y.origem)) {
    const k = [a.origem, b.origem, a.peca].sort().join("|");
    if (vistosF.has(k)) continue;
    vistosF.add(k);
    out.push({ tipo: "furos", a: `ø${a.diametro} ${nomeCurto(a.ferragem)} (${a.origem})`, b: `ø${b.diametro} ${nomeCurto(b.ferragem)} (${b.origem})`, ponto: meioDe(A, B), profundidade: 0, peca: a.peca ?? undefined });
  }

  // Peça x peça: caixas alinhadas que se sobrepõem mais que a folga, fora os encaixes (rasgos e rebaixos).
  const encaixes = new Set(r.usinagens.map((u) => [u.peca, u.dono].sort().join("|")));
  const nomes = new Map(r.pecas.map((p) => [p.chave, p.nome]));
  const ps = [...r.pecas].sort((a, b) => a.caixa.x - b.caixa.x);
  for (let i = 0; i < ps.length; i++)
    for (let j = i + 1; j < ps.length && ps[j].caixa.x < ps[i].caixa.x + ps[i].caixa.lenx; j++) {
      const a = ps[i].caixa;
      const b = ps[j].caixa;
      const sob = [
        Math.min(a.x + a.lenx, b.x + b.lenx) - Math.max(a.x, b.x),
        Math.min(a.y + a.leny, b.y + b.leny) - Math.max(a.y, b.y),
        Math.min(a.z + a.lenz, b.z + b.lenz) - Math.max(a.z, b.z),
      ];
      if (sob.some((v) => v <= FOLGA)) continue;
      if (encaixes.has([ps[i].chave, ps[j].chave].sort().join("|"))) continue;
      /** @type {V3} */
      const ponto = [Math.max(a.x, b.x) + sob[0] / 2, Math.max(a.y, b.y) + sob[1] / 2, Math.max(a.z, b.z) + sob[2] / 2];
      out.push({ tipo: "pecas", a: nomes.get(ps[i].chave) ?? ps[i].chave, b: nomes.get(ps[j].chave) ?? ps[j].chave, ponto, profundidade: Math.min(...sob) });
    }
  return out;
}
