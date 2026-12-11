// @ts-check
// Importação do Hellomob: pacote original -> módulo no formato próprio da biblioteca
// (docs/FORMATO.md). Usado só por tools/importar-hellomob.mjs: o resto do código lê a
// biblioteca própria e não conhece o Hellomob.
//
// Compactação: só português, sem imagens nem modelos 3D (fica a geometria simples), só as ferragens
// dos fabricantes padrão, e cada ferragem guardada uma vez em `C` (os pontos passam a citá-la
// por chave). Um módulo de 20 MB vira 100 a 600 KB.

export const BASE = "https://biblioteca.hellomob.com.br";

const IDIOMAS = new Set(["pt", "es", "en"]);
// "geometria" (cilindros e cubos de cada ferragem) fica: o motor desenha as ferragens e confere colisões com ela.
const DESCARTAR = new Set(["imagem", "client", "furniture", "descricao"]);
/** Campos que só servem à visualização 3D das ferragens. */
const DESCARTAR_FERRAGEM = new Set(["modelo"]);

/** {pt, es, en} -> é uma tradução. @param {any} x */
function ehTraducao(x) {
  if (!x || typeof x !== "object" || Array.isArray(x)) return false;
  const k = Object.keys(x);
  return k.length > 0 && k.every((c) => IDIOMAS.has(c)) && "pt" in x;
}

/** Hash FNV-1a de 32 bits em hexadecimal. @param {string} s */
function fnv(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

/** O fabricante padrão de cada categoria de ferragem (de fabricantes.json). @param {Record<string, any>} fabricantes */
export function padroes(fabricantes) {
  return Object.fromEntries(Object.entries(fabricantes).map(([k, v]) => [k, v.padrao]));
}

/**
 * @param {any} def o JSON do pacote
 * @param {Set<string>} fabricantesPermitidos prefixos de id de ferragem aceitos ("generico", ...)
 */
export function compactar(def, fabricantesPermitidos) {
  /** @type {Record<string, any>} */
  const C = {};
  /** @type {Map<string, string>} */
  const chaves = new Map();
  const permitido = (/** @type {any} */ id) => typeof id !== "string" || fabricantesPermitidos.has(id.split("/")[0]);

  /** @param {any} comp */
  function guardar(comp) {
    const s = JSON.stringify(comp);
    let k = chaves.get(s);
    if (!k) {
      k = "c" + fnv(s);
      for (let n = 1; k in C; n++) k = `c${fnv(s)}_${n}`;
      chaves.set(s, k);
      C[k] = comp;
    }
    return k;
  }

  /** @param {any} x @param {string | null} chave @param {boolean} [ferragem] @returns {any} */
  function limpar(x, chave, ferragem = false) {
    if (ehTraducao(x)) return x.pt;
    if (Array.isArray(x)) {
      if (chave === "componentes") return x.filter((c) => permitido(c && c.id)).map((c) => guardar(limpar(c, null, true)));
      if (chave === "fixadores") return x.filter((c) => permitido(c && c.id)).map((c) => limpar(c, null, true));
      return x.map((v) => limpar(v, null));
    }
    if (x && typeof x === "object") {
      /** @type {Record<string, any>} */
      const out = {};
      for (const [k, v] of Object.entries(x)) {
        if (DESCARTAR.has(k) || (ferragem && DESCARTAR_FERRAGEM.has(k))) continue;
        out[k] = limpar(v, k);
      }
      return out;
    }
    return x;
  }
  return { ...limpar(def, null), C };
}

/** Submódulos citados como padrão nos vãos e grupos de um módulo (ids). @param {any} def */
export function submodulosPadrao(def) {
  /** @type {Set<string>} */
  const out = new Set();
  for (const v of Object.values(def.v || {})) if (v && v.submodulo) out.add(v.submodulo);
  for (const g of Object.values(def.g || {}))
    for (const variante of Object.values(g || {})) for (const ag of /** @type {any} */ (variante).agrupamentos || []) if (ag.submodulo) out.add(ag.submodulo);
  return [...out].map((p) => p.replace(/\.\d+\.zip$/, ""));
}

// ---------------------------------------------------------------------------------------------
// Formato próprio (versão 1): o que fica na biblioteca depois da importação.

export const FORMATO = 1;

/** "porta_avulsa.91.zip" -> "porta_avulsa". @param {any} ref */
const idDoPacote = (ref) => (typeof ref === "string" ? ref.replace(/\.\d+\.zip$/, "") : ref);

/** @param {any} t */
const pt = (t) => (ehTraducao(t) ? t.pt : t == null ? "" : String(t));

/**
 * Um módulo (ou submódulo) original no formato próprio: compactado, sem nada que aponte para
 * o Hellomob (pacotes viram ids, sem versões nem endereços), com os submódulos padrão listados.
 * @param {string} id @param {any} entrada a entrada de modulos.json/submodulos.json
 * @param {boolean} submodulo @param {any} original o JSON do pacote
 * @param {Record<string, string>} fabricantes o padrão de cada tipo de ferragem
 * @param {Set<string>} permitidos os fabricantes cujas ferragens ficam
 */
export function paraFormatoProprio(id, entrada, submodulo, original, fabricantes, permitidos) {
  const def = compactar(original, permitidos);
  for (const v of Object.values(def.v || {})) if (v && v.submodulo) v.submodulo = idDoPacote(v.submodulo);
  for (const g of Object.values(def.g || {}))
    for (const variante of Object.values(g || {})) for (const ag of /** @type {any} */ (variante).agrupamentos || []) if (ag.submodulo) ag.submodulo = idDoPacote(ag.submodulo);
  void fabricantes;
  return {
    formato: FORMATO,
    id,
    nome: pt(entrada.nome),
    submodulo,
    encaixe: submodulo ? entrada.tipo ?? null : null,
    desativar: entrada.desativar || null,
    submodulosPadrao: submodulosPadrao(def),
    ...def,
  };
}

/**
 * O catálogo da biblioteca: as categorias (na ordem do original) e cada item convertido.
 * @param {[string, any, boolean][]} entradas [id na biblioteca, entrada do original, é submódulo]
 * @param {Set<string>} convertidos @param {(id: string) => boolean} temImagem
 */
export function catalogoProprio(entradas, convertidos, temImagem) {
  /** @type {Map<string, { nome: string, ordem: number, subcategorias: Map<string, number> }>} */
  const cats = new Map();
  /** @type {Record<string, any>} */
  const itens = {};
  for (const [id, e, submodulo] of entradas) {
    if (!convertidos.has(id)) continue;
    const imagem = temImagem(id) ? `imagens/${id}.png` : null;
    const emTeste = e.lancado === false ? { emTeste: true } : {};
    if (submodulo) {
      itens[id] = { nome: pt(e.nome), tipo: "submodulo", categoria: "Submódulos", encaixe: e.tipo ?? "interno_externo", imagem, ...emTeste };
      continue;
    }
    const c = (e.categorias || [])[0];
    const categoria = c ? pt(c.nome) : "Outros";
    const subs = [];
    for (let s = c?.subcategorias?.[0]; s; s = s.subcategorias?.[0]) subs.push(pt(s.nome));
    const cat = cats.get(categoria) ?? { nome: categoria, ordem: c?.ordem ?? 999, subcategorias: new Map() };
    if (subs[0]) cat.subcategorias.set(subs[0], Math.min(cat.subcategorias.get(subs[0]) ?? 999, c?.subcategorias?.[0]?.ordem ?? 999));
    cats.set(categoria, cat);
    const descricao = pt(e.descricao).split("\n");
    itens[id] = {
      nome: pt(e.nome),
      tipo: "modulo",
      categoria,
      ...(subs.length ? { sub: subs.join(" / ") } : {}),
      ...(e.desativar ? { trava: e.desativar } : {}),
      ...(descricao[0] ? { descricao: descricao[0].trim() } : {}),
      ...(descricao[1] ? { palavras: descricao[1].trim() } : {}),
      imagem,
      ...emTeste,
    };
  }
  const categorias = [...cats.values()]
    .sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome))
    .map((c) => ({ nome: c.nome, subcategorias: [...c.subcategorias].sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0])).map(([n]) => n) }));
  return { formato: FORMATO, categorias, itens };
}

/**
 * As preferências globais (definicoes.json): parâmetros que valem para todos os módulos que os
 * têm (fitas, dispositivos de montagem, folgas...), com o valor padrão de cada um.
 * @param {Record<string, any>} definicoes
 */
export function preferenciasProprias(definicoes) {
  /** @type {Record<string, any>} */
  const out = {};
  for (const [k, D] of Object.entries(definicoes)) {
    out[k] = {
      nome: pt(D.nome),
      categoria: pt(D.categoria),
      valor: D.valor,
      tipo: D.tipo,
      ...(D.preferencia ? { preferencia: true } : {}),
      ...(D.heranca ? { heranca: true } : {}),
      ...(Array.isArray(D.opcoes) && D.opcoes.length ? { opcoes: D.opcoes.map((/** @type {any} */ o) => ({ nome: pt(o.nome), valor: o.valor })) } : {}),
    };
  }
  return { formato: FORMATO, parametros: out };
}
