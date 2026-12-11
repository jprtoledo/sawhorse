// @ts-check
// A biblioteca de móveis própria (marcenaria/biblioteca, repositório privado), lida por uma
// função `ler(caminho)` que devolve o JSON de um arquivo dela, ou null: no Node, do disco; no
// navegador, por HTTP. Nada aqui conhece a origem dos módulos.
//
// Os seus ajustes ficam em arquivos separados, então a biblioteca pode ser reconvertida sem
// perder nada:
//   ajustes/oficina.json       o padrão da oficina (o "molde"): cada móvel guarda uma cópia dele
//                              ao ser inserido, e o motor a aplica a esse móvel (ctx.padrao);
//                              os módulos carregados não a trazem:
//                              { "parametros": { "folga_frentes": 2 }, "materiais": { "espessura_chapa_corpo": 18 } }
//   ajustes/modulos/<id>.json  só para um módulo (vale por cima da oficina):
//                              { "nome": "...", "parametros": {...}, "materiais": {...}, "medidas": { "lenz": 720 } }
//   meus/<id>.json             módulos seus, no mesmo formato (docs/FORMATO.md), listados em
//                              meus/catalogo.json ({ "itens": { ... } }); um id em meus/ tem
//                              prioridade sobre o de modulos/.

/** @typedef {(caminho: string) => Promise<any | null>} Leitor */
/** @typedef {{ parametros?: Record<string, any>, materiais?: Record<string, any>, medidas?: Record<string, number>, nome?: string }} Ajuste */

/**
 * Aplica um ajuste à definição de um módulo (os valores padrão; a escolha de cada móvel no
 * projeto continua por cima). Devolve as chaves que o módulo não tem.
 * @param {any} def @param {Ajuste | null | undefined} aj @returns {string[]}
 */
export function aplicarAjuste(def, aj) {
  if (!aj) return [];
  /** @type {string[]} */
  const ignoradas = [];
  for (const [k, v] of Object.entries(aj.parametros ?? {})) {
    if (def.d?.[k]) def.d[k].valor = v;
    else ignoradas.push(k);
  }
  def.m ??= {};
  for (const [k, v] of Object.entries(aj.materiais ?? {})) {
    if (k in def.m) def.m[k] = v;
    else ignoradas.push(k);
  }
  for (const [k, v] of Object.entries(aj.medidas ?? {})) def.m[k] = v;
  if (aj.nome) def.nome = aj.nome;
  // O que o ajuste do módulo fixou fica acima da oficina de cada móvel.
  def.ajustados = [...new Set([...(def.ajustados ?? []), ...Object.keys(aj.parametros ?? {}), ...Object.keys(aj.materiais ?? {})])];
  return ignoradas;
}

/** @param {Leitor} ler */
export async function abrirBiblioteca(ler) {
  const catalogo = (await ler("catalogo.json")) ?? { formato: 1, categorias: [], itens: {} };
  const meusCatalogo = (await ler("meus/catalogo.json")) ?? { itens: {} };
  const preferencias = (await ler("preferencias.json")) ?? { parametros: {} };
  const ferragens = (await ler("ferragens.json")) ?? { fabricantes: {} };
  /** @type {Ajuste} */
  const oficina = (await ler("ajustes/oficina.json")) ?? {};
  const itens = { ...catalogo.itens, ...Object.fromEntries(Object.entries(meusCatalogo.itens ?? {}).map(([k, v]) => [k, { ...(/** @type {any} */ (v)), meu: true }])) };

  /** Módulos carregados, prontos para o motor. @type {Record<string, any>} */
  const modulos = {};
  /** @type {Map<string, Promise<any | null>>} */
  const carregando = new Map();

  /** @param {string} id */
  async function carregar(id) {
    const def = (await ler(`meus/${id}.json`)) ?? (await ler(`modulos/${id}.json`));
    if (!def) return null;
    aplicarAjuste(def, await ler(`ajustes/modulos/${id}.json`));
    modulos[id] = def;
    return def;
  }

  /**
   * Garante na memória os módulos pedidos e os submódulos padrão deles. Devolve os que não
   * existem na biblioteca. @param {string[]} ids
   */
  async function garantir(ids) {
    /** @type {string[]} */
    const faltando = [];
    const fila = [...ids];
    const vistos = new Set();
    while (fila.length) {
      const id = /** @type {string} */ (fila.shift());
      if (vistos.has(id)) continue;
      vistos.add(id);
      let def = modulos[id];
      if (!def) {
        if (!carregando.has(id)) carregando.set(id, carregar(id));
        def = await carregando.get(id);
      }
      if (!def) {
        faltando.push(id);
        continue;
      }
      fila.push(...(def.submodulosPadrao ?? []));
    }
    return faltando;
  }

  return {
    catalogo: { ...catalogo, itens },
    preferencias,
    /** O fabricante de cada tipo de ferragem (o motor resolve as ferragens por ele). */
    fabricantes: /** @type {Record<string, string>} */ (ferragens.fabricantes ?? {}),
    oficina,
    modulos,
    garantir,
    /** @param {string} id */
    item: (id) => itens[id] ?? null,
  };
}

/** @typedef {Awaited<ReturnType<typeof abrirBiblioteca>>} Biblioteca */
