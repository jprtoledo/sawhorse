// @ts-check
// Interpretador das expressões dos módulos.
//
// As fórmulas são um subconjunto de JavaScript: literais (números, textos, true/false/null,
// listas), membros (a.b.c), + - * / %, comparações (== != === !== < <= > >=), ! && ||,
// ternário ? : e chamadas de Math.* e de [..].includes(...). O sandbox dos plugins do
// Sawhorse proíbe eval/new Function, por isso este parser próprio (Pratt).
//
// A avaliação usa a semântica do próprio JS (os operadores são aplicados aos valores
// avaliados), então "cond && a || b" devolve operandos exatamente como no formato original.

/** @typedef {{ t: "num" | "str" | "id" | "op" | "end", v: any, pos: number }} Token */

const PUNCT = ["===", "!==", "==", "!=", "<=", ">=", "&&", "||", "(", ")", "[", "]", ",", ".", "?", ":", "!", "&", "|", "^", "+", "-", "*", "/", "%", "<", ">"];

/** @param {string} src @returns {Token[]} */
function tokenize(src) {
  /** @type {Token[]} */
  const out = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === " " || c === "\n" || c === "\t" || c === "\r") { i++; continue; }
    if ((c >= "0" && c <= "9") || (c === "." && src[i + 1] >= "0" && src[i + 1] <= "9")) {
      let j = i;
      while (j < src.length && /[0-9.eE]/.test(src[j])) {
        if ((src[j] === "e" || src[j] === "E") && (src[j + 1] === "-" || src[j + 1] === "+")) j++;
        j++;
      }
      out.push({ t: "num", v: Number(src.slice(i, j)), pos: i });
      i = j;
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      let s = "";
      while (j < src.length && src[j] !== c) {
        if (src[j] === "\\" && j + 1 < src.length) { j++; s += src[j] === "n" ? "\n" : src[j]; } else s += src[j];
        j++;
      }
      if (j >= src.length) throw new SyntaxError(`texto sem fim na posição ${i}`);
      out.push({ t: "str", v: s, pos: i });
      i = j + 1;
      continue;
    }
    if (/[A-Za-z_$]/.test(c)) {
      let j = i + 1;
      while (j < src.length && /[A-Za-z0-9_$]/.test(src[j])) j++;
      out.push({ t: "id", v: src.slice(i, j), pos: i });
      i = j;
      continue;
    }
    const p = PUNCT.find((q) => src.startsWith(q, i));
    if (!p) throw new SyntaxError(`caractere inesperado '${c}' na posição ${i}`);
    out.push({ t: "op", v: p, pos: i });
    i += p.length;
  }
  out.push({ t: "end", v: null, pos: src.length });
  return out;
}

/** Precedência dos operadores binários (como em JS). */
const BIN = { "||": 1, "&&": 2, "|": 3, "^": 4, "&": 5, "==": 6, "!=": 6, "===": 6, "!==": 6, "<": 7, ">": 7, "<=": 7, ">=": 7, "+": 8, "-": 8, "*": 9, "/": 9, "%": 9 };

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
export function parse(src) {
  const toks = tokenize(src);
  let i = 0;
  const peek = () => toks[i];
  const next = () => toks[i++];
  /** @param {string} v */
  const expect = (v) => {
    const t = next();
    if (t.t !== "op" || t.v !== v) throw new SyntaxError(`esperava '${v}' na posição ${t.pos} de: ${src}`);
  };
  /** @param {number} minPrec @returns {Node} */
  function expr(minPrec) {
    let left = unary();
    for (;;) {
      const t = peek();
      if (t.t === "op" && t.v === "?" && minPrec <= 0) {
        next();
        const a = expr(0);
        expect(":");
        const b = expr(0);
        left = { k: "cond", c: left, a, b };
        continue;
      }
      const prec = t.t === "op" ? BIN[/** @type {keyof typeof BIN} */ (t.v)] : undefined;
      if (prec === undefined || prec < minPrec || prec === 0) break;
      next();
      const right = expr(prec + 1);
      left = { k: "bin", op: t.v, a: left, b: right };
    }
    return left;
  }
  /** @returns {Node} */
  function unary() {
    const t = peek();
    if (t.t === "op" && (t.v === "!" || t.v === "-" || t.v === "+")) {
      next();
      return { k: "un", op: t.v, a: unary() };
    }
    return postfix(primary());
  }
  /** @param {Node} n @returns {Node} */
  function postfix(n) {
    for (;;) {
      const t = peek();
      if (t.t === "op" && t.v === ".") {
        next();
        const id = next();
        if (id.t !== "id") throw new SyntaxError(`nome esperado depois de '.' em: ${src}`);
        n = { k: "mem", o: n, n: id.v };
      } else if (t.t === "op" && t.v === "[") {
        next();
        const ix = expr(0);
        expect("]");
        n = { k: "idx", o: n, i: ix };
      } else if (t.t === "op" && t.v === "(") {
        next();
        /** @type {Node[]} */
        const args = [];
        if (!(peek().t === "op" && peek().v === ")")) {
          for (;;) {
            args.push(expr(0));
            if (peek().t === "op" && peek().v === ",") { next(); continue; }
            break;
          }
        }
        expect(")");
        n = { k: "call", f: n, a: args };
      } else return n;
    }
  }
  /** @returns {Node} */
  function primary() {
    const t = next();
    if (t.t === "num" || t.t === "str") return { k: "lit", v: t.v };
    if (t.t === "id") {
      if (t.v === "true") return { k: "lit", v: true };
      if (t.v === "false") return { k: "lit", v: false };
      if (t.v === "null") return { k: "lit", v: null };
      if (t.v === "undefined") return { k: "lit", v: undefined };
      return { k: "id", n: t.v };
    }
    if (t.t === "op" && t.v === "(") {
      const e = expr(0);
      expect(")");
      return e;
    }
    if (t.t === "op" && t.v === "[") {
      /** @type {Node[]} */
      const e = [];
      if (!(peek().t === "op" && peek().v === "]")) {
        for (;;) {
          e.push(expr(0));
          if (peek().t === "op" && peek().v === ",") { next(); continue; }
          break;
        }
      }
      expect("]");
      return { k: "arr", e };
    }
    throw new SyntaxError(`expressão inválida na posição ${t.pos} de: ${src}`);
  }
  const root = expr(0);
  if (peek().t !== "end") throw new SyntaxError(`sobra texto na posição ${peek().pos} de: ${src}`);
  return root;
}

/** Objetos com campos calculados sob demanda (seções p, a, e ... do módulo). */
export class Lazy {
  /** @param {(name: string) => any} get */
  constructor(get) {
    this.get = get;
  }
}

const MATH = { floor: Math.floor, ceil: Math.ceil, round: Math.round, abs: Math.abs, min: Math.min, max: Math.max, sqrt: Math.sqrt, pow: Math.pow, trunc: Math.trunc, PI: Math.PI };

/** @param {any} o @param {string} n */
function member(o, n) {
  if (o === null || o === undefined) return undefined;
  if (o instanceof Lazy) return o.get(n);
  if (o === MATH) return Object.prototype.hasOwnProperty.call(MATH, n) ? MATH[/** @type {keyof typeof MATH} */ (n)] : undefined;
  if (Array.isArray(o) || typeof o === "string") {
    if (n === "length") return o.length;
    if (n === "includes") return (/** @type {any} */ x) => o.includes(x);
    return undefined;
  }
  if (typeof o === "object" && Object.prototype.hasOwnProperty.call(o, n)) return o[n];
  return undefined;
}

/** @param {Node} n @param {Record<string, any>} env @returns {any} */
export function evaluate(n, env) {
  switch (n.k) {
    case "lit":
      return n.v;
    case "id":
      if (n.n === "Math") return MATH;
      return Object.prototype.hasOwnProperty.call(env, n.n) ? env[n.n] : undefined;
    case "mem":
      return member(evaluate(n.o, env), n.n);
    case "idx":
      return member(evaluate(n.o, env), String(evaluate(n.i, env)));
    case "call": {
      const f = evaluate(n.f, env);
      if (typeof f !== "function") return undefined;
      return f(...n.a.map((a) => evaluate(a, env)));
    }
    case "arr":
      return n.e.map((e) => evaluate(e, env));
    case "un": {
      const a = evaluate(n.a, env);
      if (n.op === "!") return !a;
      if (n.op === "-") return -a;
      return +a;
    }
    case "cond":
      return evaluate(n.c, env) ? evaluate(n.a, env) : evaluate(n.b, env);
    case "bin": {
      if (n.op === "&&") {
        const a = evaluate(n.a, env);
        return a ? evaluate(n.b, env) : a;
      }
      if (n.op === "||") {
        const a = evaluate(n.a, env);
        return a ? a : evaluate(n.b, env);
      }
      const a = evaluate(n.a, env);
      const b = evaluate(n.b, env);
      switch (n.op) {
        // eslint-disable-next-line eqeqeq
        case "==": return a == b;
        // eslint-disable-next-line eqeqeq
        case "!=": return a != b;
        case "===": return a === b;
        case "!==": return a !== b;
        case "<": return a < b;
        case ">": return a > b;
        case "<=": return a <= b;
        case ">=": return a >= b;
        case "+": return a + b;
        case "-": return a - b;
        case "*": return a * b;
        case "/": return a / b;
        case "%": return a % b;
        case "&": return a & b;
        case "|": return a | b;
        case "^": return a ^ b;
      }
    }
  }
  return undefined;
}

/** @type {Map<string, Node>} */
const cache = new Map();

/**
 * Avalia um valor do módulo: números, booleanos e null passam direto; textos são
 * expressões ("'corpo'" é o texto corpo; "r.x + 1" é calculado).
 * @param {any} value @param {Record<string, any>} env
 */
export function calc(value, env) {
  if (typeof value !== "string") return value;
  let ast = cache.get(value);
  if (!ast) {
    ast = parse(value);
    if (cache.size > 200000) cache.clear();
    cache.set(value, ast);
  }
  return evaluate(ast, env);
}
