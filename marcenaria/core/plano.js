// @ts-check
// Do resultado do motor para o que se leva para a marcenaria: peças com medida de corte e
// fitas, furação de cada peça nas coordenadas da própria peça, ferragens para comprar, e os
// CSVs de tudo isso. Puro (roda no Node para testes).

/** @typedef {import("./engine.js").Peca} Peca */
/** @typedef {import("./engine.js").Furo} Furo */
/** @typedef {import("./engine.js").Resultado} Resultado */

const EIXOS = /** @type {const} */ (["lenx", "leny", "lenz"]);
/** As faces de cada eixo: [mínimo, máximo] (a direita do móvel fica em x = 0). */
const FACES = { lenx: ["direita", "esquerda"], leny: ["afrente", "atras"], lenz: ["abaixo", "acima"] };

/**
 * Os eixos da peça: espessura (o menor, ou o que bate com a espessura da chapa), comprimento
 * (o do veio, quando há veio; senão o maior dos outros dois) e largura.
 * @param {Peca} p
 */
export function eixosDaPeca(p) {
  const c = p.caixa;
  const porTamanho = [...EIXOS].sort((a, b) => c[a] - c[b]);
  const esp = EIXOS.find((e) => p.espessura > 0 && Math.abs(c[e] - p.espessura) < 0.01) ?? porTamanho[0];
  const outros = EIXOS.filter((e) => e !== esp);
  let comp = c[outros[0]] >= c[outros[1]] ? outros[0] : outros[1];
  if (p.veio && p.veio !== esp && !p.ignorarVeio) comp = p.veio;
  const larg = outros.find((e) => e !== comp) ?? outros[0];
  return { esp, comp, larg };
}

/**
 * O veio como o cut list do Sawhorse entende: "length" ao longo da maior medida, "width" ao
 * longo da outra, "none" sem veio.
 * @param {Peca} p @returns {"length" | "width" | "none"}
 */
export function veioSawhorse(p) {
  if (p.ignorarVeio || !p.veio) return "none";
  const { esp } = eixosDaPeca(p);
  if (p.veio === esp) return "none";
  const outros = EIXOS.filter((e) => e !== esp);
  const maior = p.caixa[outros[0]] >= p.caixa[outros[1]] ? outros[0] : outros[1];
  return p.veio === maior ? "length" : "width";
}

/** "ameixanegra.jpg" -> "Ameixanegra". @param {string | null} t */
export function nomeAcabamento(t) {
  if (!t) return "Sem acabamento";
  const base = String(t).replace(/\.[a-z0-9]+$/i, "").replace(/[_-]+/g, " ").trim();
  return base ? base.charAt(0).toUpperCase() + base.slice(1) : "Sem acabamento";
}

const CORES = /** @type {[RegExp, [number, number, number]][]} */ ([
  [/branc|white|neve|gelo|artico/i, [238, 238, 232]],
  [/pret|black|grafite|onix/i, [45, 45, 48]],
  [/cinza|grey|gray|titanio|cimento|concreto|chumbo/i, [140, 140, 140]],
  [/ameixa|imbuia|tabaco|nogueira|walnut|castanho|cafe|chocolate|tabaco/i, [92, 62, 45]],
  [/carvalho|oak|freijo|cumaru|teca|louro|amendoa|cedro/i, [176, 134, 88]],
  [/pinus|pinho|pine|marfim|bege|areia|cru|mdp|natural|crú/i, [214, 190, 150]],
  [/azul|blue/i, [70, 100, 150]],
  [/verde|green|salvia/i, [110, 140, 100]],
  [/vermelh|red|terracota/i, [160, 70, 60]],
  [/amarel|yellow/i, [220, 190, 80]],
]);

/** Uma cor para um acabamento: pelo nome, ou um tom de madeira estável. @param {string} nome @returns {[number, number, number, number]} */
export function corDoAcabamento(nome) {
  for (const [re, rgb] of CORES) if (re.test(nome)) return [...rgb, 255];
  let h = 0;
  for (const ch of nome) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return [120 + (h % 90), 90 + ((h >> 8) % 70), 60 + ((h >> 16) % 50), 255];
}

/** O material do Sawhorse de uma peça: acabamento e espessura ("Branco 15mm"). @param {Peca} p */
export function materialDaPeca(p) {
  const esp = p.caixa[eixosDaPeca(p).esp];
  const nome = `${nomeAcabamento(p.chapa.textura)} ${fmtNum(esp)}mm`;
  return { nome, cor: corDoAcabamento(nome), espessura: esp, acabamento: nomeAcabamento(p.chapa.textura) };
}

/**
 * Uma linha do plano de corte. Fitas: C1 e C2 são as bordas ao longo do comprimento, L1 e
 * L2 as das pontas. A medida de corte desconta a espessura da fita das bordas com fita.
 * @typedef {{ peca: string, modulo: string, aplicacao: string, material: string, espessura: number,
 *   comprimento: number, largura: number, veio: boolean, fitas: { C1: boolean, C2: boolean, L1: boolean, L2: boolean },
 *   fita: string, espessuraFita: number, comprimentoCorte: number, larguraCorte: number, quantidade: number, chaves: string[] }} LinhaCorte
 */

/** @param {Peca} p @param {string} [prefixo] @returns {LinhaCorte} */
export function linhaDeCorte(p, prefixo = "") {
  const { esp, comp, larg } = eixosDaPeca(p);
  const f = p.fitas;
  const fitas = {
    C1: !!f[FACES[larg][0]],
    C2: !!f[FACES[larg][1]],
    L1: !!f[FACES[comp][0]],
    L2: !!f[FACES[comp][1]],
  };
  const ef = p.fita.espessura || 0;
  const comprimento = p.caixa[comp];
  const largura = p.caixa[larg];
  return {
    peca: p.nome.replace(/ \d+$/, ""),
    modulo: prefixo,
    aplicacao: p.aplicacao,
    material: materialDaPeca(p).nome,
    espessura: p.caixa[esp],
    comprimento,
    largura,
    veio: !p.ignorarVeio && !!p.veio,
    fitas,
    fita: fitas.C1 || fitas.C2 || fitas.L1 || fitas.L2 ? `${nomeAcabamento(p.fita.textura)} ${fmtNum(ef)}mm` : "",
    espessuraFita: ef,
    comprimentoCorte: arred(comprimento - ef * (+fitas.L1 + +fitas.L2)),
    larguraCorte: arred(largura - ef * (+fitas.C1 + +fitas.C2)),
    quantidade: 1,
    chaves: [p.chave],
  };
}

/**
 * O plano de corte: peças iguais (mesmo nome, material, medidas e fitas) somadas.
 * @param {{ prefixo: string, pecas: Peca[] }[]} grupos @returns {LinhaCorte[]}
 */
export function planoDeCorte(grupos) {
  /** @type {Map<string, LinhaCorte>} */
  const linhas = new Map();
  for (const g of grupos)
    for (const p of g.pecas) {
      const l = linhaDeCorte(p, g.prefixo);
      const k = JSON.stringify([l.modulo, l.peca, l.material, l.comprimento, l.largura, l.fitas, l.fita, l.veio]);
      const ja = linhas.get(k);
      if (ja) {
        ja.quantidade++;
        ja.chaves.push(p.chave);
      } else linhas.set(k, l);
    }
  return [...linhas.values()];
}

/**
 * Um furo nas coordenadas da peça, como se marca na bancada: em que face entra (face
 * superior/inferior, ou a borda C1, C2, L1, L2) e a posição nela (a partir do canto do
 * comprimento e largura mínimos; nas bordas, a altura a partir da face inferior).
 * @typedef {{ peca: string, nomePeca: string, face: string, faceModulo: string, u: number, v: number,
 *   eixoU: string, eixoV: string, diametro: number, profundidade: number, passante: boolean, ferragem: string, origem: string }} FuroLocal
 */

/** @param {Furo} f @param {Peca} p @returns {FuroLocal} */
export function furoNaPeca(f, p) {
  const { esp, comp, larg } = eixosDaPeca(p);
  const c = p.caixa;
  const local = { lenx: f.ponto[0] - c.x, leny: f.ponto[1] - c.y, lenz: f.ponto[2] - c.z };
  const idx = { lenx: 0, leny: 1, lenz: 2 };
  // Entra contra a normal da face: dir -x entra pela face de x máximo.
  const eixo = EIXOS.reduce((a, b) => (Math.abs(f.dir[idx[b]]) > Math.abs(f.dir[idx[a]]) ? b : a));
  const lado = f.dir[idx[eixo]] < 0 ? 1 : 0;
  const faceModulo = FACES[eixo][lado];
  let face;
  let u;
  let v;
  let eixoU;
  let eixoV;
  if (eixo === esp) {
    face = lado ? "Face superior" : "Face inferior";
    [u, v, eixoU, eixoV] = [local[comp], local[larg], "comprimento", "largura"];
  } else if (eixo === comp) {
    face = lado ? "Borda L2" : "Borda L1";
    [u, v, eixoU, eixoV] = [local[larg], local[esp], "largura", "espessura"];
  } else {
    face = lado ? "Borda C2" : "Borda C1";
    [u, v, eixoU, eixoV] = [local[comp], local[esp], "comprimento", "espessura"];
  }
  return { peca: p.chave, nomePeca: p.nome, face, faceModulo, u: arred(u), v: arred(v), eixoU, eixoV, diametro: f.diametro, profundidade: f.profundidade, passante: f.passante, ferragem: nomeFerragem(f.ferragem), origem: f.origem };
}

/** @param {Resultado} r @returns {FuroLocal[]} */
export function furacaoPorPeca(r) {
  const porChave = new Map(r.pecas.map((p) => [p.chave, p]));
  /** @type {FuroLocal[]} */
  const out = [];
  for (const f of r.furos) {
    const p = f.peca ? porChave.get(f.peca) : null;
    if (p) out.push(furoNaPeca(f, p));
  }
  out.sort((a, b) => a.peca.localeCompare(b.peca) || a.face.localeCompare(b.face) || a.u - b.u || a.v - b.v);
  return out;
}

/** "generico/minifix_tambor" -> "Minifix tambor". @param {string} id */
export function nomeFerragem(id) {
  const s = String(id).split("/").pop()?.replace(/_/g, " ") ?? String(id);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Ferragens somadas por item. @param {{ prefixo: string, resultado: Resultado }[]} rs */
export function listaDeCompras(rs) {
  /** @type {Map<string, { item: string, id: string, codigo: any, quantidade: number, unidade: "un" | "mm" }>} */
  const m = new Map();
  for (const { resultado } of rs)
    for (const f of resultado.ferragens) {
      const k = `${f.id}|${f.codigo ?? ""}`;
      const ja = m.get(k);
      if (ja) ja.quantidade += f.quantidade;
      else m.set(k, { item: nomeFerragem(f.id), id: f.id, codigo: f.codigo, quantidade: f.quantidade, unidade: f.unidade ?? "un" });
    }
  return [...m.values()].sort((a, b) => a.item.localeCompare(b.item));
}

// ---- CSV (ponto e vírgula, vírgula decimal: abre direto no Excel/LibreOffice em português) ----

/** @param {number} n */
const arred = (n) => Math.round(n * 100) / 100;
/** @param {number} n */
export const fmtNum = (n) => String(arred(n)).replace(".", ",");

/** @param {(string | number | boolean | null | undefined)[][]} linhas */
export function csv(linhas) {
  const cel = (/** @type {any} */ v) => {
    if (v === null || v === undefined) return "";
    if (typeof v === "boolean") return v ? "sim" : "";
    if (typeof v === "number") return fmtNum(v);
    const s = String(v);
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  // BOM para o Excel reconhecer UTF-8.
  return "﻿" + linhas.map((l) => l.map(cel).join(";")).join("\r\n") + "\r\n";
}

/** @param {LinhaCorte[]} linhas */
export function csvCorte(linhas) {
  return csv([
    ["Qtd", "Peça", "Módulo", "Material", "Espessura", "Comprimento", "Largura", "Veio", "Fita C1", "Fita C2", "Fita L1", "Fita L2", "Fita", "Comp. corte", "Larg. corte", "Aplicação"],
    ...linhas.map((l) => [l.quantidade, l.peca, l.modulo, l.material, l.espessura, l.comprimento, l.largura, l.veio ? "comprimento" : "", l.fitas.C1, l.fitas.C2, l.fitas.L1, l.fitas.L2, l.fita, l.comprimentoCorte, l.larguraCorte, l.aplicacao]),
  ]);
}

/** @param {{ prefixo: string, furos: FuroLocal[] }[]} grupos */
export function csvFuracao(grupos) {
  return csv([
    ["Módulo", "Peça", "Face", "Face (módulo)", "Posição 1", "ao longo de", "Posição 2", "ao longo de", "Diâmetro", "Profundidade", "Passante", "Ferragem", "Ponto do projeto"],
    ...grupos.flatMap((g) => g.furos.map((f) => [g.prefixo, f.nomePeca, f.face, f.faceModulo, f.u, f.eixoU, f.v, f.eixoV, f.diametro, f.profundidade, f.passante, f.ferragem, f.origem])),
  ]);
}

/** @param {ReturnType<typeof listaDeCompras>} itens */
export function csvCompras(itens) {
  return csv([["Qtd", "Unidade", "Item", "Código", "Id"], ...itens.map((i) => (i.unidade === "mm" ? [i.quantidade / 1000, "m", i.item, i.codigo, i.id] : [i.quantidade, "un", i.item, i.codigo, i.id]))]);
}

/**
 * Uma usinagem (rasgo ou rebaixo) nas medidas da peça: posição a partir do canto mínimo dela,
 * medidas, e para que serve (a peça que entra nela).
 * @typedef {{ peca: string, nomePeca: string, tipo: string, obs: string, para: string,
 *   x: number, y: number, z: number, lenx: number, leny: number, lenz: number, comprimento: number, largura: number, profundidade: number }} UsinagemLocal
 */

/** @param {Resultado} r @returns {UsinagemLocal[]} */
export function usinagensPorPeca(r) {
  const porChave = new Map(r.pecas.map((p) => [p.chave, p]));
  /** @type {UsinagemLocal[]} */
  const out = [];
  for (const u of r.usinagens) {
    const p = porChave.get(u.peca);
    if (!p) continue;
    const c = p.caixa;
    const { esp } = eixosDaPeca(p);
    const outros = EIXOS.filter((e) => e !== esp).map((e) => u.caixa[e]).sort((a, b) => b - a);
    out.push({
      peca: p.chave, nomePeca: p.nome, tipo: u.tipo, obs: u.obs, para: porChave.get(u.dono)?.nome ?? u.dono,
      x: arred(u.caixa.x - c.x), y: arred(u.caixa.y - c.y), z: arred(u.caixa.z - c.z), lenx: u.caixa.lenx, leny: u.caixa.leny, lenz: u.caixa.lenz,
      comprimento: outros[0], largura: outros[1], profundidade: u.caixa[esp],
    });
  }
  return out;
}

/** Usinagens (rasgos e rebaixos) nas coordenadas da peça. @param {{ prefixo: string, resultado: Resultado }[]} rs */
export function csvUsinagens(rs) {
  return csv([
    ["Módulo", "Peça", "Tipo", "Para", "Comprimento", "Largura", "Profundidade", "x", "y", "z", "lenx", "leny", "lenz", "Obs"],
    ...rs.flatMap(({ prefixo, resultado }) => usinagensPorPeca(resultado).map((u) => [prefixo, u.nomePeca, u.tipo, u.para, u.comprimento, u.largura, u.profundidade, u.x, u.y, u.z, u.lenx, u.leny, u.lenz, u.obs])),
  ]);
}

/** @param {{ prefixo: string, colisoes: import("./colisoes.js").Colisao[] }[]} grupos */
export function csvColisoes(grupos) {
  const TIPO = { ferragens: "Ferragem x ferragem", furos: "Furo x furo", pecas: "Peça x peça" };
  return csv([["Módulo", "Tipo", "A", "B", "Peça", "Sobreposição (mm)", "x", "y", "z"], ...grupos.flatMap((g) => g.colisoes.map((c) => [g.prefixo, TIPO[c.tipo], c.a, c.b, c.peca ?? "", c.profundidade || "", c.ponto[0], c.ponto[1], c.ponto[2]]))]);
}

/**
 * O que comprar de chapa e fita: área por material (medida acabada, sem perda de corte) e
 * metros de fita por tipo.
 * @param {LinhaCorte[]} linhas
 */
export function resumoMateriais(linhas) {
  /** @type {Map<string, { material: string, pecas: number, m2: number }>} */
  const chapas = new Map();
  /** @type {Map<string, number>} */
  const fitas = new Map();
  for (const l of linhas) {
    const c = chapas.get(l.material) ?? { material: l.material, pecas: 0, m2: 0 };
    c.pecas += l.quantidade;
    c.m2 += (l.comprimento * l.largura * l.quantidade) / 1e6;
    chapas.set(l.material, c);
    if (l.fita) {
      const mm = (+l.fitas.C1 + +l.fitas.C2) * l.comprimento + (+l.fitas.L1 + +l.fitas.L2) * l.largura;
      fitas.set(l.fita, (fitas.get(l.fita) ?? 0) + (mm * l.quantidade) / 1000);
    }
  }
  return {
    chapas: [...chapas.values()].sort((a, b) => b.m2 - a.m2),
    fitas: [...fitas.entries()].map(([fita, metros]) => ({ fita, metros })).sort((a, b) => b.metros - a.metros),
  };
}

/** @param {ReturnType<typeof resumoMateriais>} r */
export function csvMateriais(r) {
  return csv([["Tipo", "Material", "Peças", "Quantidade", "Unidade"], ...r.chapas.map((c) => ["Chapa", c.material, c.pecas, c.m2, "m²"]), ...r.fitas.map((f) => ["Fita", f.fita, null, f.metros, "m"])]);
}

// ---- Fitas e camadas no modelo ----

/** As faces de uma caixa na ordem em que o plugin a monta (abaixo, acima, frente, trás, x mínimo, x máximo). */
export const FACES_CAIXA = /** @type {const} */ (["abaixo", "acima", "afrente", "atras", "direita", "esquerda"]);

/** A cor de destaque das fitas (laranja). */
export const COR_FITA_DESTAQUE = /** @type {[number, number, number, number]} */ ([235, 120, 35, 255]);

/**
 * O material das bordas com fita de uma peça ("Fita Branco 0,4mm"), ou null sem fita. A cor
 * real é a do acabamento um pouco mais escura (a borda aparece de leve); com `destacar`, laranja.
 * @param {Peca} p @param {boolean} destacar
 */
export function fitaDaPeca(p, destacar) {
  if (!Object.values(p.fitas).some(Boolean)) return null;
  const acabamento = nomeAcabamento(p.fita.textura ?? p.chapa.textura);
  const nome = `Fita ${acabamento} ${fmtNum(p.fita.espessura || 0)}mm`;
  return { nome, cor: corDaFita(nome, destacar) };
}

/** A cor de um material de fita pelo nome ("Fita Branco 0,4mm"). @param {string} nome @param {boolean} destacar @returns {[number, number, number, number]} */
export function corDaFita(nome, destacar) {
  if (destacar) return COR_FITA_DESTAQUE;
  const acabamento = nome.replace(/^Fita /, "").replace(/ [\d,]+mm$/, "");
  const [r, g, b] = corDoAcabamento(acabamento);
  return [Math.round(r * 0.88), Math.round(g * 0.88), Math.round(b * 0.88), 255];
}

/** As camadas (tags) do Sawhorse em que as peças vão, para esconder frentes, gavetas... */
export const CAMADAS = /** @type {const} */ (["Móvel · Caixa", "Móvel · Fundos", "Móvel · Prateleiras", "Móvel · Gavetas", "Móvel · Frentes"]);

/** A camada de uma peça, pela aplicação (corpo, fundo, frentes, gavetas...). @param {Peca} p */
export function camadaDaPeca(p) {
  const a = p.aplicacao || "";
  if (/^frente/.test(a)) return CAMADAS[4];
  if (/gaveta/.test(a)) return CAMADAS[3];
  if (/^prateleira/.test(a)) return CAMADAS[2];
  if (/^fundo/.test(a)) return CAMADAS[1];
  return CAMADAS[0];
}
