// @ts-check
// Motor dos módulos: avalia um módulo (e os submódulos dos vãos) com os parâmetros
// escolhidos e devolve peças, fitas, furação, usinagens, ferragens, informações e avisos.
// Puro: não depende do Sawhorse (roda também no Node, para testes). Tudo em milímetros, nas
// coordenadas do módulo (X largura, Y profundidade a partir da frente, Z altura).
import { calc, Lazy } from "./expr.js";
import { CONV, apply, compor, euler, xf } from "./geom.js";

/**
 * O que o usuário escolheu para um módulo inserido (é o que vai para o storage do documento).
 * @typedef {{
 *   modulo: string,
 *   dims?: { lenx?: number, leny?: number, lenz?: number },
 *   params?: Record<string, any>,
 *   materiais?: Record<string, any>,
 *   vaos?: Record<string, Instancia | null>,
 *   grupos?: Record<string, { variante?: string | null, frentes?: Record<string, Instancia | null> }>,
 *   pecas?: Record<string, AjustePeca>,
 * }} Instancia
 */

/** @typedef {{ x: number, y: number, z: number, lenx: number, leny: number, lenz: number }} Caixa */
/**
 * O ajuste de uma peça do módulo (pelo nome dela em `p`), em mm somados ao que o módulo
 * calcula: mover (x, y, z) e mudar as medidas (lenx, leny, lenz). Vale antes de tudo o que
 * depende da peça (outras peças que a citam, os pontos de furação dela, as usinagens).
 * @typedef {Partial<Record<"x" | "y" | "z" | "lenx" | "leny" | "lenz", number>>} AjustePeca
 */
/**
 * A oficina de um móvel: a cópia do padrão da oficina guardada quando ele foi inserido.
 * @typedef {{ parametros?: Record<string, any>, materiais?: Record<string, any> }} Padrao
 */

/**
 * @typedef {{
 *   chave: string, nome: string, modulo: string, aplicacao: string, espessura: number,
 *   caixa: Caixa, veio: "lenx" | "leny" | "lenz" | null, ignorarVeio: boolean,
 *   fitas: Record<string, boolean>, chapa: { codigo: any, textura: string | null, espessura: number },
 *   fita: { codigo: any, textura: string | null, espessura: number }, engrosso: string | null,
 *   faceInterna: string | null, eixoX: string | null,
 * }} Peca
 */

/**
 * Um furo numa peça: entra por `ponto` (na face da peça) na direção `dir`, com `profundidade`.
 * `passante` quando atravessa a peça. Furos que não caem em nenhuma peça têm `peca` null.
 * @typedef {{ peca: string | null, origem: string, ferragem: string, ponto: [number, number, number], dir: [number, number, number], diametro: number, profundidade: number, passante: boolean }} Furo
 */
/** O cilindro de um furo como o módulo o define: de `a` até a + eixo * comprimento. @typedef {{ a: [number, number, number], eixo: [number, number, number], comprimento: number, diametro: number, origem: string, ferragem: string }} Cilindro */
/**
 * Um rasgo ou rebaixo numa peça, aberto pela peça `dono` (o fundo abre o rasgo na base e nas
 * laterais). `caixa` é o volume removido, nas coordenadas do módulo.
 * `recorte`: um entalhe na borda para outra peça passar (o batente pela base do maleiro),
 * achado pelo motor onde o módulo sobrepõe as peças sem prever nada.
 * @typedef {{ peca: string, dono: string, tipo: "rasgo" | "rebaixo" | "recorte", obs: string, caixa: Caixa }} Usinagem
 */
/**
 * Uma forma simples de uma ferragem posicionada (a geometria do componente), em mm do módulo.
 * Cilindro: de `a` até a + eixo * comprimento. Cubo: centro, eixos (unitários) e meias medidas.
 * `instancia`: a ferragem posicionada a que pertence (o componente e os fixadores dele têm a
 * mesma). `colisivo`: entra na verificação de colisões.
 * @typedef {{ tipo: "cilindro", a: [number, number, number], eixo: [number, number, number], comprimento: number, diametro: number }
 *   | { tipo: "cubo", centro: [number, number, number], eixos: [[number, number, number], [number, number, number], [number, number, number]], meio: [number, number, number] }} FormaGeo
 * `principal`: a ferragem de que ela é fixador (ou ela mesma).
 * @typedef {FormaGeo & { ferragem: string, principal: string, instancia: string, origem: string, colisivo: boolean }} Forma
 */
/**
 * Uma ferragem a comprar. `unidade` "mm": vendida por comprimento (tubo de cabideiro, perfil),
 * quando a quantidade do componente é uma expressão do comprimento.
 * @typedef {{ id: string, codigo: any, quantidade: number, unidade: "un" | "mm", origem: string }} Ferragem
 */

/**
 * @typedef {{
 *   id: string, nome: string, caminho: string,
 *   pecas: Peca[], furos: Furo[], cilindros: Cilindro[], usinagens: Usinagem[], ferragens: Ferragem[],
 *   infos: { nome: string, valor: any, tipo: string }[],
 *   avisos: { tipo: string, titulo: string, mensagem: string, modulo: string }[],
 *   vaos: { nome: string, titulo: string, tipo: string, caixa: Caixa, ocupado: string | null, caminho: string }[],
 *   grupos: { nome: string, variantes: { nome: string, titulo: string }[], variante: string | null, frentes: { obs: string, titulo: string, ocupado: string | null }[], caminho: string }[],
 *   problemas: string[],
 *   niveis: Record<string, { modulo: string, d: Record<string, any>, m: Record<string, any> }>,
 *   formas: Forma[],
 * }} Resultado
 */

const LADOS = ["afrente", "atras", "direita", "esquerda", "acima", "abaixo"];

/** @param {any} v */
const num = (v) => {
  if (v === true) return 1;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** Um texto do módulo: traduções já viraram português no conversor. @param {any} t */
export const texto = (t) => (t && typeof t === "object" ? t.pt ?? "" : t == null ? "" : String(t));

/**
 * O valor de uma definição (parâmetro) como o usuário a vê: o escolhido, o herdado do módulo
 * pai ou o padrão.
 * @param {any} def @param {Instancia} inst @param {string} nome @param {((nome: string) => any) | null} herdar
 * @param {Padrao | null} [padrao] a oficina do móvel (abaixo da herança, acima do padrão do módulo)
 */
export function valorDefinicao(def, inst, nome, herdar, padrao = null) {
  const d = def.d[nome];
  if (inst.params && Object.prototype.hasOwnProperty.call(inst.params, nome)) return inst.params[nome];
  if (d && d.heranca && herdar) {
    const h = herdar(nome);
    if (h !== undefined) return h;
  }
  if (d && padrao?.parametros && Object.prototype.hasOwnProperty.call(padrao.parametros, nome) && !def.ajustados?.includes(nome)) return padrao.parametros[nome];
  return d ? d.valor : undefined;
}

/**
 * Avalia um módulo.
 * @param {Record<string, any>} lib módulos por id (lib/biblioteca)
 * @param {Record<string, string>} fabricantes fabricante padrão por categoria de ferragem
 * @param {Instancia} inst
 * @param {{ caixa?: Record<string, any>, herdar?: ((nome: string) => any) | null, mPai?: Record<string, any> | null, caminho?: string, padrao?: Padrao | null }} [ctx]
 * @returns {Resultado}
 */
export function avaliar(lib, fabricantes, inst, ctx = {}) {
  const def = lib[inst.modulo];
  if (!def) throw new Error(`Módulo "${inst.modulo}" não está na biblioteca do plugin.`);
  const caminho = ctx.caminho ?? "";
  const C = def.C || {};
  /** @type {string[]} */
  const problemas = [];

  // ---- m: dados do módulo ----
  /** @type {Record<string, any>} */
  const m = { ...def.m };
  for (const [k, v] of Object.entries(ctx.padrao?.materiais ?? {})) if (k in m && !def.ajustados?.includes(k)) m[k] = v;
  if (ctx.mPai) {
    // Materiais escolhidos no módulo pai valem para os submódulos (mesmas aplicações).
    for (const [k, v] of Object.entries(ctx.mPai)) if (/^(chapa|fita|espessura_chapa|espessura_fita|textura_chapa|textura_fita)_/.test(k) && k in m) m[k] = v;
  }
  if (inst.materiais) for (const [k, v] of Object.entries(inst.materiais)) m[k] = v;
  if (inst.dims) for (const k of /** @type {const} */ (["lenx", "leny", "lenz"])) if (typeof inst.dims[k] === "number") m[k] = inst.dims[k];
  if (ctx.caixa) for (const [k, v] of Object.entries(ctx.caixa)) if (typeof v === "number") m[k] = v;

  // ---- d: parâmetros ----
  /** @type {Record<string, any>} */
  const d = {};
  for (const nome of Object.keys(def.d || {})) d[nome] = valorDefinicao(def, inst, nome, ctx.herdar ?? null, ctx.padrao ?? null);

  /** @type {Record<string, any>} */
  const env = { m, d, fabricante: fabricantes };

  /** Memoização com proteção contra ciclos. @param {Map<string, any>} memoMap @param {string} chave @param {() => any} f */
  const memo = (memoMap, chave, f) => {
    if (memoMap.has(chave)) {
      const v = memoMap.get(chave);
      if (v === EM_CURSO) {
        problemas.push(`ciclo em ${chave}`);
        return 0;
      }
      return v;
    }
    memoMap.set(chave, EM_CURSO);
    let v;
    try {
      v = f();
    } catch (e) {
      problemas.push(`${chave}: ${e instanceof Error ? e.message : String(e)}`);
      v = undefined;
    }
    memoMap.set(chave, v);
    return v;
  };
  const EM_CURSO = Symbol("em curso");

  /** Um registro de campos calculados. @param {string} prefixo @param {Record<string, any>} campos @param {Record<string, any>} [e] */
  const registro = (prefixo, campos, e = env) => {
    const cache = new Map();
    return new Lazy((f) => (Object.prototype.hasOwnProperty.call(campos, f) ? memo(cache, `${prefixo}.${f}`, () => calc(campos[f], e)) : undefined));
  };

  const rCache = new Map();
  env.r = new Lazy((n) => (def.r && Object.prototype.hasOwnProperty.call(def.r, n) ? memo(rCache, `r.${n}`, () => calc(def.r[n], env)) : undefined));

  /** @type {Map<string, any>} */
  const aRegs = new Map();
  env.a = new Lazy((n) => {
    if (!def.a || !Object.prototype.hasOwnProperty.call(def.a, n)) return undefined;
    if (!aRegs.has(n)) {
      const v = def.a[n];
      aRegs.set(n, typeof v === "string" ? memo(new Map(), `a.${n}`, () => calc(v, env)) : registro(`a.${n}`, v));
    }
    return aRegs.get(n);
  });

  /** @type {Map<string, any>} */
  const pRegs = new Map();
  env.p = new Lazy((n) => {
    if (!def.p || !Object.prototype.hasOwnProperty.call(def.p, n)) return undefined;
    if (!pRegs.has(n)) {
      const reg = registro(`p.${n}`, def.p[n]);
      const aj = inst.pecas?.[n];
      pRegs.set(n, aj ? new Lazy((f) => (typeof aj[/** @type {keyof AjustePeca} */ (f)] === "number" ? num(reg.get(f)) + /** @type {number} */ (aj[/** @type {keyof AjustePeca} */ (f)]) : reg.get(f))) : reg);
    }
    return pRegs.get(n);
  });

  /** O env de uma ferragem: o do módulo mais `extra`. @param {Record<string, any> | undefined} extra @param {string} prefixo */
  const envExtra = (extra, prefixo) => ({ ...env, extra: registro(`${prefixo}.extra`, extra || {}) });

  /** Os componentes de uma lista cuja condição vale. @param {any[]} refs @param {Record<string, any>} e */
  const componentesValidos = (refs, e) =>
    (refs || [])
      .map((ref) => (typeof ref === "string" ? C[ref] : ref))
      .filter((c) => c && (c.condicao === undefined || !!safeCalc(c.condicao, e)));

  /** @param {any} v @param {Record<string, any>} e */
  const safeCalc = (v, e) => {
    try {
      return calc(v, e);
    } catch (err) {
      problemas.push(String(err instanceof Error ? err.message : err));
      return undefined;
    }
  };

  /** @type {Map<string, any>} */
  const eRegs = new Map();
  env.e = new Lazy((n) => {
    if (!def.e || !Object.prototype.hasOwnProperty.call(def.e, n)) return undefined;
    if (!eRegs.has(n)) {
      const el = def.e[n];
      const ee = envExtra(el.extra, `e.${n}`);
      const base = registro(`e.${n}`, el);
      const cache = new Map();
      eRegs.set(
        n,
        new Lazy((f) => {
          if (f === "componente") {
            return memo(cache, `e.${n}.componente`, () => {
              const c = componentesValidos(el.componentes, ee)[0];
              return c ? componenteLazy(c, ee, `e.${n}.componente`) : undefined;
            });
          }
          if (f === "extra") return ee.extra;
          return base.get(f);
        }),
      );
    }
    return eRegs.get(n);
  });

  /** @param {any} c @param {Record<string, any>} e @param {string} prefixo */
  const componenteLazy = (c, e, prefixo) => {
    const reg = registro(prefixo, c, e);
    return new Lazy((f) => (f === "props" ? c.props || {} : reg.get(f)));
  };

  // ---- vãos e grupos: o que está inserido em cada um ----
  /** @param {string} nome */
  const vaoInst = (nome) => {
    const escolhido = inst.vaos && Object.prototype.hasOwnProperty.call(inst.vaos, nome) ? inst.vaos[nome] : undefined;
    if (escolhido !== undefined) return escolhido;
    const padrao = def.v?.[nome]?.submodulo;
    if (padrao) {
      const id = String(padrao).replace(/\.\d+\.zip$/, "");
      if (lib[id]) return { modulo: id };
    }
    return null;
  };
  /** @param {Instancia | null} i */
  const hashDe = (i) => (i && lib[i.modulo] ? { tipo: lib[i.modulo].extra?.tipo ?? lib[i.modulo].m?.tipo ?? null, modulo: i.modulo } : null);

  /** @type {Map<string, any>} */
  const vRegs = new Map();
  env.v = new Lazy((n) => {
    if (!def.v || !Object.prototype.hasOwnProperty.call(def.v, n)) return undefined;
    if (!vRegs.has(n)) {
      const reg = registro(`v.${n}`, def.v[n]);
      const hash = hashDe(vaoInst(n));
      vRegs.set(n, new Lazy((f) => (f === "hash" ? hash : reg.get(f))));
    }
    return vRegs.get(n);
  });
  env.g = new Lazy(() => undefined);
  env.t = new Lazy((n) => (def.t && def.t[n] ? registro(`t.${n}`, def.t[n]) : undefined));

  /** @param {string} n */
  const pecaNome = (n) => texto(def.p[n].nome) || n;

  // ---- peças ----
  /** @type {Peca[]} */
  const pecas = [];
  /** @type {Map<string, { base: Caixa, copias: Caixa[] }>} */
  const geometria = new Map();
  for (const n of Object.keys(def.p || {})) {
    const P = env.p.get(n);
    const qtd = Math.max(0, Math.floor(num(P.get("produzir"))));
    if (!qtd) continue;
    const base = { x: num(P.get("x")), y: num(P.get("y")), z: num(P.get("z")), lenx: num(P.get("lenx")), leny: num(P.get("leny")), lenz: num(P.get("lenz")) };
    if (!(base.lenx > 0.01 && base.leny > 0.01 && base.lenz > 0.01)) {
      problemas.push(`peça ${n} sem tamanho (${base.lenx} x ${base.leny} x ${base.lenz}): ignorada`);
      continue;
    }
    const rx = num(P.get("repeticaox"));
    const ry = num(P.get("repeticaoy"));
    const rz = num(P.get("repeticaoz"));
    /** @type {Caixa[]} */
    const copias = [];
    for (let k = 0; k < qtd; k++) {
      // Em X e Y a repetição é o passo; em Z é a folga entre as cópias (inferido dos dados).
      copias.push({ ...base, x: base.x + k * rx, y: base.y + k * ry, z: base.z + k * (rz ? rz + base.lenz : 0) });
    }
    geometria.set(n, { base, copias });
    const apl = String(P.get("aplicacao") ?? "corpo");
    const veio = P.get("sentido_veio");
    const fitas = Object.fromEntries(LADOS.map((l) => [l, !!P.get(`fita_${l}`)]));
    copias.forEach((cx, k) => {
      pecas.push({
        chave: `${caminho}${n}${qtd > 1 ? `#${k + 1}` : ""}`,
        nome: `${pecaNome(n)}${qtd > 1 ? ` ${k + 1}` : ""}`,
        modulo: inst.modulo,
        aplicacao: apl,
        espessura: num(P.get("espessura")),
        caixa: cx,
        veio: veio === "lenx" || veio === "leny" || veio === "lenz" ? veio : null,
        ignorarVeio: !!P.get("ignorar_veio"),
        fitas,
        chapa: { codigo: m[`chapa_${apl}`] ?? null, textura: m[`textura_chapa_${apl}`] ?? null, espessura: num(P.get("espessura")) || num(m[`espessura_chapa_${apl}`]) },
        fita: { codigo: m[`fita_${apl}`] ?? null, textura: m[`textura_fita_${apl}`] ?? null, espessura: num(m[`espessura_fita_${apl}`]) },
        engrosso: P.get("engrosso") || null,
        faceInterna: P.get("face_interna") ?? null,
        eixoX: P.get("eixo_x") ?? null,
      });
    });
  }

  // ---- furação e ferragens ----
  /** @type {Cilindro[]} */
  const cilindros = [];
  /** @type {Ferragem[]} */
  const ferragens = [];
  /** @type {Forma[]} */
  const formas = [];
  let nInstancia = 0;

  /**
   * Os furos e o item de compra de um componente posicionado.
   * @param {any} c @param {import("./geom.js").Xf} T posição do componente @param {Record<string, any>} e @param {string} origem
   */
  const usarComponente = (c, T, e, origem, instancia = `${caminho}${++nInstancia}`, principal = c.id) => {
    const quantidade = num(safeCalc(c.produto?.quantidade ?? 1, e));
    const linear = typeof c.produto?.quantidade === "string" && /comprimento|largura|altura|len[xyz]/.test(c.produto.quantidade);
    if (c.produto && quantidade) ferragens.push({ id: c.id, codigo: c.produto.codigo ?? null, quantidade, unidade: linear ? "mm" : "un", origem });
    const pos = xf([num(safeCalc(c.x, e)), num(safeCalc(c.y, e)), num(safeCalc(c.z, e))], euler(num(safeCalc(c.rotx, e)), num(safeCalc(c.roty, e)), num(safeCalc(c.rotz, e)), "c"));
    const Tc = compor(T, pos);
    const Tmodelo = compor(Tc, xf([0, 0, 0], CONV.modelo));
    for (const f of c.usinagem?.furos || []) {
      const Tf = compor(Tmodelo, xf([num(f.x), num(f.y), num(f.z)], euler(num(f.rotx), num(f.roty), num(f.rotz), "c")));
      const prof = num(safeCalc(f.profundidade, e));
      const diam = num(safeCalc(f.diametro, e));
      if (!(diam > 0 && prof > 0)) continue;
      cilindros.push({ a: Tf.t, eixo: apply(Tf.R, CONV.broca), comprimento: prof, diametro: diam, origem, ferragem: c.id });
    }
    // A forma da ferragem: cilindros e cubos no mesmo referencial dos furos (começam no ponto e
    // seguem a broca, -z; os cubos são centrados em x e y).
    for (const g of c.geometria?.cilindros || []) {
      const Tg = compor(Tmodelo, xf([num(g.x), num(g.y), num(g.z)], euler(num(g.rotx), num(g.roty), num(g.rotz), "c")));
      const comprimento = num(safeCalc(g.comprimento, e));
      const diametro = num(safeCalc(g.diametro, e));
      if (comprimento > 0 && diametro > 0) formas.push({ tipo: "cilindro", a: Tg.t, eixo: apply(Tg.R, CONV.broca), comprimento, diametro, ferragem: c.id, principal, instancia, origem, colisivo: g.colisivo !== false });
    }
    for (const g of c.geometria?.cubos || []) {
      const Tg = compor(Tmodelo, xf([num(g.x), num(g.y), num(g.z)], euler(num(g.rotx), num(g.roty), num(g.rotz), "c")));
      const med = [num(safeCalc(g.lenx, e)), num(safeCalc(g.leny, e)), num(safeCalc(g.lenz, e))];
      if (!med.every((v) => v > 0)) continue;
      const centro = compor(Tg, xf([0, 0, -med[2] / 2])).t;
      const eixos = /** @type {[[number, number, number], [number, number, number], [number, number, number]]} */ ([0, 1, 2].map((i) => [Tg.R[0][i], Tg.R[1][i], Tg.R[2][i]]));
      formas.push({ tipo: "cubo", centro, eixos, meio: [med[0] / 2, med[1] / 2, med[2] / 2], ferragem: c.id, principal, instancia, origem, colisivo: g.colisivo !== false });
    }
    for (const fx of componentesValidos(c.fixadores, e)) usarComponente(fx, Tc, e, origem, instancia, principal);
  };

  for (const n of Object.keys(def.p || {})) {
    const g = geometria.get(n);
    if (!g) continue;
    const pontos = def.p[n].pontos || [];
    for (const [pi, pt] of pontos.entries()) {
      const ee = envExtra(pt.extra, `p.${n}.pontos.${pi}`);
      if (pt.condicao !== undefined && !safeCalc(pt.condicao, ee)) continue;
      const local = xf([num(safeCalc(pt.x, ee)), num(safeCalc(pt.y, ee)), num(safeCalc(pt.z, ee))], euler(num(safeCalc(pt.rotx, ee)), num(safeCalc(pt.roty, ee)), num(safeCalc(pt.rotz, ee))));
      for (const cx of g.copias) {
        const T = compor(xf([cx.x, cx.y, cx.z]), local);
        for (const c of componentesValidos(pt.componentes, ee)) usarComponente(c, T, ee, `${pecaNome(n)} / ${pt.obs || pt.id}`);
      }
    }
  }

  for (const n of Object.keys(def.e || {})) {
    const el = def.e[n];
    const E = env.e.get(n);
    if (el.condicao !== undefined && !safeCalc(el.condicao, env)) continue;
    const qtd = Math.max(0, Math.floor(num(E.get("inserir"))));
    if (!qtd) continue;
    const ee = envExtra(el.extra, `e.${n}`);
    const R = euler(num(E.get("rotx")), num(E.get("roty")), num(E.get("rotz")));
    const passo = [num(E.get("repeticaox")), num(E.get("repeticaoy")), num(E.get("repeticaoz"))];
    const c = componentesValidos(el.componentes, ee)[0];
    if (!c) continue;
    for (let k = 0; k < qtd; k++) {
      const T = xf([num(E.get("x")) + k * passo[0], num(E.get("y")) + k * passo[1], num(E.get("z")) + k * passo[2]], R);
      usarComponente(c, T, ee, `${n}`);
    }
  }

  for (const [oi, o] of (def.o || []).entries()) {
    const ee = envExtra(o.extra, `o.${oi}`);
    if (o.condicao !== undefined && !safeCalc(o.condicao, ee)) continue;
    const T = xf([num(safeCalc(o.x, ee)), num(safeCalc(o.y, ee)), num(safeCalc(o.z, ee))], euler(num(o.rotx), num(o.roty), num(o.rotz)));
    for (const c of componentesValidos(o.componentes, ee)) usarComponente(c, T, ee, o.obs || o.id);
  }


  // ---- usinagens (rasgos e rebaixos) ----
  /** @type {Usinagem[]} */
  const usinagens = [];
  for (const n of Object.keys(def.p || {})) {
    const g = geometria.get(n);
    if (!g) continue;
    const P = def.p[n];
    const listas = [
      ["rasgo", P.rasgadores || []],
      ["rebaixo", P.esvaziadores?.cubos || []],
    ];
    for (const [tipo, lista] of /** @type {[ "rasgo" | "rebaixo", any[]][]} */ (listas)) {
      for (const u of lista) {
        if (u.condicao !== undefined && !safeCalc(u.condicao, env)) continue;
        const b = { x: num(safeCalc(u.x, env)), y: num(safeCalc(u.y, env)), z: num(safeCalc(u.z, env)), lenx: num(safeCalc(u.lenx, env)), leny: num(safeCalc(u.leny, env)), lenz: num(safeCalc(u.lenz, env)) };
        if (!(b.lenx > 0 && b.leny > 0 && b.lenz > 0)) continue;
        g.copias.forEach((cx, k) => {
          const dono = `${caminho}${n}${g.copias.length > 1 ? `#${k + 1}` : ""}`;
          usinagens.push({ peca: "", dono, tipo, obs: u.obs || tipo, caixa: { ...b, x: b.x + cx.x, y: b.y + cx.y, z: b.z + cx.z } });
        });
      }
    }
  }

  // ---- informações e avisos ----
  const infos = (def.i || [])
    .filter((/** @type {any} */ i) => i.condicao === undefined || safeCalc(i.condicao, env))
    .map((/** @type {any} */ i) => ({ nome: texto(i.nome), valor: safeCalc(i.valor, env), tipo: i.tipo }));
  const avisos = (def.n || [])
    .filter((/** @type {any} */ a) => !!safeCalc(a.condicao, env))
    .map((/** @type {any} */ a) => ({ tipo: a.tipo, titulo: texto(a.titulo), mensagem: texto(a.mensagem), modulo: texto(def.m?.nome) || def.nome }));

  /** @type {Resultado} */
  const res = { id: inst.modulo, nome: def.nome || texto(def.m?.nome), caminho, pecas, furos: [], cilindros, usinagens, ferragens, infos, avisos, vaos: [], grupos: [], problemas, niveis: { [caminho]: { modulo: inst.modulo, d, m } }, formas };

  // ---- submódulos ----
  /** O valor de um parâmetro deste módulo, para herança. @param {string} nome */
  const herdar = (nome) => {
    if (def.r && Object.prototype.hasOwnProperty.call(def.r, nome)) return env.r.get(nome);
    if (Object.prototype.hasOwnProperty.call(d, nome)) return d[nome];
    return undefined;
  };
  /** @param {Record<string, any>} reg */
  const caixaDe = (reg) => {
    /** @type {Record<string, number>} */
    const out = {};
    for (const k of ["x", "y", "z", "lenx", "leny", "lenz", "espessura_direita", "espessura_esquerda", "espessura_acima", "espessura_abaixo", "recobrimento_direita", "recobrimento_esquerda", "recobrimento_acima", "recobrimento_abaixo"]) {
      const v = reg.get(k);
      if (v !== undefined && v !== null) out[k] = num(v);
    }
    return out;
  };
  /** @param {Instancia} filho @param {Record<string, any>} caixa @param {string} sub */
  const inserirFilho = (filho, caixa, sub) => {
    if (!lib[filho.modulo]) {
      problemas.push(`submódulo ${filho.modulo} não está na biblioteca`);
      return;
    }
    const r2 = avaliar(lib, fabricantes, filho, { caixa, herdar, mPai: m, caminho: `${caminho}${sub}/`, padrao: ctx.padrao ?? null });
    for (const k of /** @type {const} */ (["pecas", "cilindros", "usinagens", "ferragens", "avisos", "vaos", "grupos", "problemas", "formas"])) /** @type {any[]} */ (res[k]).push(...r2[k]);
    Object.assign(res.niveis, r2.niveis);
  };

  for (const n of Object.keys(def.v || {})) {
    const V = env.v.get(n);
    if (!safeCalc(def.v[n].condicao ?? true, env)) continue;
    const caixa = caixaDe(V);
    const filho = vaoInst(n);
    res.vaos.push({ nome: n, titulo: texto(def.v[n].nome) || n, tipo: def.v[n].tipo, caixa: /** @type {Caixa} */ (/** @type {unknown} */ (caixa)), ocupado: filho ? filho.modulo : null, caminho });
    if (filho) inserirFilho(filho, caixa, n);
  }

  for (const gn of Object.keys(def.g || {})) {
    const variantes = Object.entries(def.g[gn]).filter(([, vr]) => !!safeCalc(vr.condicao ?? true, env));
    if (!variantes.length) continue;
    const escolha = inst.grupos?.[gn];
    const nomeVariante = escolha && escolha.variante !== undefined ? escolha.variante : variantes[0][0];
    const variante = variantes.find(([k]) => k === nomeVariante)?.[1] ?? null;
    /** @type {Resultado["grupos"][number]} */
    const info = { nome: gn, variantes: variantes.map(([k, vr]) => ({ nome: k, titulo: texto(vr.nome) || k })), variante: variante ? nomeVariante ?? null : null, frentes: [], caminho };
    res.grupos.push(info);
    if (!variante) continue;
    for (const [ai, ag] of (variante.agrupamentos || []).entries()) {
      if (ag.condicao !== undefined && !safeCalc(ag.condicao, env)) continue;
      const obs = ag.obs || `frente_${ai + 1}`;
      let filho = escolha?.frentes && Object.prototype.hasOwnProperty.call(escolha.frentes, obs) ? escolha.frentes[obs] : undefined;
      if (filho === undefined) {
        const id = ag.submodulo ? String(ag.submodulo).replace(/\.\d+\.zip$/, "") : null;
        filho = id && lib[id] ? { modulo: id } : null;
      }
      info.frentes.push({ obs, titulo: texto(ag.nome) || obs, ocupado: filho ? filho.modulo : null });
      if (filho) inserirFilho(filho, caixaDe(registro(`g.${gn}.${obs}`, ag)), `${gn}.${obs}`);
    }
  }

  // Os furos: cada cilindro cortado pelas peças (só no módulo de cima, que vê as peças de todos
  // os submódulos: uma corrediça do gaveteiro fura a lateral do armário).
  if (!caminho) {
    res.furos = furosDasPecas(res.pecas, res.cilindros);
    res.usinagens = usinagensDasPecas(res.pecas, res.usinagens);
    res.usinagens.push(...recortesDasPecas(res.pecas, res.usinagens));
  }
  return res;
}

/**
 * Peças que a oficina não fura nem usina: a frente de gaveta é posicionada e parafusada na
 * montagem, pela contra frente. O parafuso continua nas ferragens; só o furo e a usinagem na
 * frente deixam de existir.
 * @param {Peca} p
 */
export function semFuracao(p) {
  return p.aplicacao === "frentesgavetas";
}

/**
 * Corta cada cilindro de furo pelas caixas das peças: cada trecho dentro de uma peça é um
 * furo nela, entrando pela face onde o trecho começa. Peças sem furação (semFuracao) contam
 * como atingidas, mas não ganham o furo.
 * @param {Peca[]} pecas @param {Cilindro[]} cilindros @returns {Furo[]}
 */
export function furosDasPecas(pecas, cilindros) {
  /** @type {Furo[]} */
  const out = [];
  const tol = 0.05;
  for (const c of cilindros) {
    let achou = false;
    for (const p of pecas) {
      const t = cortar(p.caixa, c.a, c.eixo, c.comprimento);
      if (!t || t[1] - t[0] < 0.5) continue;
      achou = true;
      if (semFuracao(p)) continue;
      const P = (/** @type {number} */ s) => /** @type {[number, number, number]} */ ([0, 1, 2].map((i) => c.a[i] + c.eixo[i] * s));
      const naSuperficie = (/** @type {number} */ s) => superficie(p.caixa, P(s), tol);
      // Entra pela ponta que está numa face; se as duas estão, o furo é passante.
      const s0 = naSuperficie(t[0]);
      const s1 = naSuperficie(t[1]);
      const deTras = !s0 && s1;
      const ponto = deTras ? P(t[1]) : P(t[0]);
      const dir = /** @type {[number, number, number]} */ (deTras ? c.eixo.map((v) => -v) : c.eixo.slice());
      out.push({ peca: p.chave, origem: c.origem, ferragem: c.ferragem, ponto, dir, diametro: c.diametro, profundidade: Math.round((t[1] - t[0]) * 100) / 100, passante: s0 && s1 });
    }
    if (!achou) out.push({ peca: null, origem: c.origem, ferragem: c.ferragem, ponto: c.a, dir: c.eixo, diametro: c.diametro, profundidade: c.comprimento, passante: false });
  }
  return out;
}

/**
 * Os rasgadores e esvaziadores de cada peça cortados pelas outras peças: o que sobra dentro
 * de cada vizinha é a usinagem nela.
 * @param {Peca[]} pecas @param {Usinagem[]} brutas @returns {Usinagem[]}
 */
export function usinagensDasPecas(pecas, brutas) {
  /** @type {Usinagem[]} */
  const out = [];
  for (const u of brutas)
    for (const p of pecas) {
      if (p.chave === u.dono || semFuracao(p)) continue;
      const a = u.caixa;
      const b = p.caixa;
      const x0 = Math.max(a.x, b.x), y0 = Math.max(a.y, b.y), z0 = Math.max(a.z, b.z);
      const x1 = Math.min(a.x + a.lenx, b.x + b.lenx), y1 = Math.min(a.y + a.leny, b.y + b.leny), z1 = Math.min(a.z + a.lenz, b.z + b.lenz);
      if (x1 - x0 < 0.05 || y1 - y0 < 0.05 || z1 - z0 < 0.05) continue;
      out.push({ ...u, peca: p.chave, caixa: { x: x0, y: y0, z: z0, lenx: x1 - x0, leny: y1 - y0, lenz: z1 - z0 } });
    }
  return out;
}

/**
 * Onde o módulo põe uma peça atravessando outra (sem encaixe previsto), a que é atravessada de
 * lado a lado na espessura, junto à borda e sem ser dividida, ganha um recorte do tamanho da
 * sobreposição. Se as duas servem, fica o recorte que tira menos da peça.
 * @param {Peca[]} pecas @param {Usinagem[]} usinagens @returns {Usinagem[]}
 */
export function recortesDasPecas(pecas, usinagens) {
  const TOL = 0.3;
  const EIXOS = /** @type {const} */ ([["x", "lenx"], ["y", "leny"], ["z", "lenz"]]);
  const encaixes = new Set(usinagens.map((u) => [u.peca, u.dono].sort().join("|")));
  /** @type {Usinagem[]} */
  const out = [];
  /** Serve como peça recortada? Devolve a fração da face tirada, ou null. @param {Caixa} a @param {Caixa} o */
  const fracao = (a, o) => {
    const t = EIXOS.reduce((m, e) => (a[e[1]] < a[m[1]] ? e : m));
    if (o[t[1]] < a[t[1]] - TOL) return null;
    let borda = false;
    let f = 1;
    for (const e of EIXOS) {
      if (e === t) continue;
      if (o[e[1]] >= a[e[1]] - TOL) return null;
      if (o[e[0]] <= a[e[0]] + TOL || o[e[0]] + o[e[1]] >= a[e[0]] + a[e[1]] - TOL) borda = true;
      f *= o[e[1]] / a[e[1]];
    }
    return borda ? f : null;
  };
  for (let i = 0; i < pecas.length; i++)
    for (let j = i + 1; j < pecas.length; j++) {
      const A = pecas[i];
      const B = pecas[j];
      const a = A.caixa;
      const b = B.caixa;
      /** @type {Caixa} */
      const o = { x: Math.max(a.x, b.x), y: Math.max(a.y, b.y), z: Math.max(a.z, b.z), lenx: 0, leny: 0, lenz: 0 };
      o.lenx = Math.min(a.x + a.lenx, b.x + b.lenx) - o.x;
      o.leny = Math.min(a.y + a.leny, b.y + b.leny) - o.y;
      o.lenz = Math.min(a.z + a.lenz, b.z + b.lenz) - o.z;
      if (o.lenx <= TOL || o.leny <= TOL || o.lenz <= TOL) continue;
      if (encaixes.has([A.chave, B.chave].sort().join("|"))) continue;
      const fa = semFuracao(A) ? null : fracao(a, o);
      const fb = semFuracao(B) ? null : fracao(b, o);
      if (fa === null && fb === null) continue;
      const [alvo, outra] = fb === null || (fa !== null && fa <= fb) ? [A, B] : [B, A];
      out.push({ peca: alvo.chave, dono: outra.chave, tipo: "recorte", obs: `recorte para ${outra.nome}`, caixa: o });
    }
  return out;
}

/** O trecho [t0, t1] do segmento a + d*t (0 <= t <= len) dentro da caixa, ou null. @param {Caixa} b @param {number[]} a @param {number[]} d @param {number} len */
export function cortar(b, a, d, len) {
  const min = [b.x, b.y, b.z];
  const max = [b.x + b.lenx, b.y + b.leny, b.z + b.lenz];
  let t0 = 0;
  let t1 = len;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) {
      if (a[i] < min[i] - 1e-6 || a[i] > max[i] + 1e-6) return null;
      continue;
    }
    let u = (min[i] - a[i]) / d[i];
    let v = (max[i] - a[i]) / d[i];
    if (u > v) [u, v] = [v, u];
    t0 = Math.max(t0, u);
    t1 = Math.min(t1, v);
    if (t0 > t1) return null;
  }
  return [t0, t1];
}

/** O ponto está numa face da caixa? @param {Caixa} b @param {number[]} p @param {number} tol */
function superficie(b, p, tol) {
  const min = [b.x, b.y, b.z];
  const max = [b.x + b.lenx, b.y + b.leny, b.z + b.lenz];
  return [0, 1, 2].some((i) => Math.abs(p[i] - min[i]) <= tol || Math.abs(p[i] - max[i]) <= tol);
}
