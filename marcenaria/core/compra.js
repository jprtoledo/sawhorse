// @ts-check
// O que comprar: as peças encaixadas nas chapas comerciais (corte em guilhotina, com a
// espessura da serra, o refilo das bordas e os retalhos que já se tem), os rolos de fita, as
// embalagens de ferragens e o custo. Os dados de compra (tamanho e preço da chapa, serra,
// fita, embalagens) são da oficina do usuário, não do móvel. Puro (roda no Node para testes).

/** @typedef {import("./plano.js").LinhaCorte} LinhaCorte */

/**
 * Uma chapa comercial. `comprimento` é o lado do veio quando a chapa tem veio.
 * @typedef {{ comprimento: number, largura: number, veio: boolean, preco: number }} ChapaComercial
 */
/**
 * Um retalho guardado (sobra de outro trabalho), usado antes de abrir chapa nova.
 * @typedef {{ material: string, comprimento: number, largura: number, quantidade: number }} Retalho
 */
/**
 * A configuração de compra. Medidas em mm, preços em reais.
 * @typedef {{
 *   chapa: ChapaComercial,
 *   chapas: Record<string, Partial<ChapaComercial>>,
 *   serra: number,
 *   refilo: number,
 *   sobraMinima: number,
 *   preFresagem: number,
 *   fita: { larguras: number[], rolo: number, sobraBorda: number },
 *   fitas: Record<string, { rolo?: number, preco?: number }>,
 *   ferragens: Record<string, { embalagem?: number, preco?: number }>,
 *   retalhos: Retalho[],
 * }} Compra
 */

/** @type {Compra} */
export const COMPRA_PADRAO = {
  chapa: { comprimento: 2750, largura: 1840, veio: true, preco: 0 },
  chapas: {},
  serra: 4,
  refilo: 10,
  sobraMinima: 300,
  preFresagem: 0,
  fita: { larguras: [22, 35, 45], rolo: 20, sobraBorda: 50 },
  fitas: {},
  ferragens: {},
  retalhos: [],
};

/** A configuração com os padrões no que faltar. @param {any} c @returns {Compra} */
export function compraCompleta(c) {
  const o = c && typeof c === "object" ? c : {};
  const P = COMPRA_PADRAO;
  return {
    chapa: { ...P.chapa, ...o.chapa },
    chapas: { ...o.chapas },
    serra: num(o.serra, P.serra),
    refilo: num(o.refilo, P.refilo),
    sobraMinima: num(o.sobraMinima, P.sobraMinima),
    preFresagem: num(o.preFresagem, P.preFresagem),
    fita: { ...P.fita, ...o.fita },
    fitas: { ...o.fitas },
    ferragens: { ...o.ferragens },
    retalhos: Array.isArray(o.retalhos) ? o.retalhos : [],
  };
}
/** @param {any} v @param {number} p */
const num = (v, p) => (typeof v === "number" && Number.isFinite(v) ? v : p);

/** A chapa comercial de um material ("Branco 15mm"): a padrão com o que foi dito para ele. @param {Compra} c @param {string} material @returns {ChapaComercial} */
export function chapaDe(c, material) {
  return { ...c.chapa, ...c.chapas[material] };
}

/** A largura de fita para uma espessura de chapa: a menor da lista que cobre a chapa com folga de 3 mm. @param {Compra} c @param {number} espessura */
export function larguraFita(c, espessura) {
  const ls = [...c.fita.larguras].filter((l) => l > 0).sort((a, b) => a - b);
  return ls.find((l) => l >= espessura + 3) ?? ls[ls.length - 1] ?? Math.ceil(espessura + 4);
}

// ---- Encaixe nas chapas (guilhotina) ----

/**
 * Uma peça a encaixar (uma unidade): medida de corte; `veio`: o comprimento vai no sentido do
 * veio da chapa.
 * @typedef {{ n: number, peca: string, modulo: string, comprimento: number, largura: number, veio: boolean }} PecaChapa
 */
/** @typedef {{ x: number, y: number, c: number, l: number }} Retangulo */
/**
 * Uma peça na chapa: x ao longo do comprimento da chapa, y ao longo da largura, a partir do
 * canto (dentro do refilo); `c` e `l` são o que ela ocupa em x e em y; `girada`: o comprimento
 * da peça está em y.
 * @typedef {Retangulo & { peca: PecaChapa, girada: boolean }} Colocacao
 */
/**
 * Uma chapa cortada.
 * @typedef {{ material: string, comprimento: number, largura: number, refilo: number, retalho: boolean,
 *   colocacoes: Colocacao[], sobras: Retangulo[], areaPecas: number, aproveitamento: number }} ChapaCortada
 */
/**
 * O encaixe de um material.
 * @typedef {{ material: string, espessura: number, chapa: ChapaComercial, chapas: ChapaCortada[], novas: number,
 *   retalhosUsados: number, naoCabem: PecaChapa[], areaPecas: number, aproveitamento: number, custo: number }} EncaixeMaterial
 */

/**
 * As peças de um material numa sequência de chapas: primeiro os retalhos, depois chapas novas.
 * Tenta várias ordens e regras de divisão e fica com a que abre menos chapas novas e, nelas,
 * deixa a maior sobra inteira.
 * @param {PecaChapa[]} pecas
 * @param {ChapaComercial} chapa
 * @param {{ serra: number, refilo: number, sobraMinima: number }} op
 * @param {{ comprimento: number, largura: number }[]} [retalhos]
 */
export function encaixar(pecas, chapa, op, retalhos = []) {
  const ordens = [
    (/** @type {PecaChapa} */ a, /** @type {PecaChapa} */ b) => b.comprimento * b.largura - a.comprimento * a.largura,
    (/** @type {PecaChapa} */ a, /** @type {PecaChapa} */ b) => Math.max(b.comprimento, b.largura) - Math.max(a.comprimento, a.largura),
    (/** @type {PecaChapa} */ a, /** @type {PecaChapa} */ b) => b.comprimento + b.largura - (a.comprimento + a.largura),
    (/** @type {PecaChapa} */ a, /** @type {PecaChapa} */ b) => b.largura - a.largura || b.comprimento - a.comprimento,
    (/** @type {PecaChapa} */ a, /** @type {PecaChapa} */ b) => b.comprimento - a.comprimento || b.largura - a.largura,
  ];
  /** @type {ReturnType<typeof encaixarUma> | null} */
  let melhor = null;
  for (const ordem of ordens)
    for (const divisao of /** @type {const} */ (["area", "curta", "longa"]))
      for (const escolha of /** @type {const} */ (["lado", "area"])) {
        const r = encaixarUma([...pecas].sort((a, b) => ordem(a, b) || a.n - b.n), chapa, op, retalhos, divisao, escolha);
        if (!melhor || melhorQue(r, melhor)) melhor = r;
      }
  return /** @type {NonNullable<typeof melhor>} */ (melhor);
}

/** @param {ReturnType<typeof encaixarUma>} a @param {ReturnType<typeof encaixarUma>} b */
function melhorQue(a, b) {
  if (a.naoCabem.length !== b.naoCabem.length) return a.naoCabem.length < b.naoCabem.length;
  const na = a.chapas.filter((c) => !c.retalho).length;
  const nb = b.chapas.filter((c) => !c.retalho).length;
  if (na !== nb) return na < nb;
  // Mesmo número de chapas: a que deixa a maior sobra inteira (mais fácil de reaproveitar).
  const maior = (/** @type {ChapaCortada[]} */ cs) => Math.max(0, ...cs.flatMap((c) => c.sobras.map((s) => s.c * s.l)));
  return maior(a.chapas) > maior(b.chapas) + 1;
}

/**
 * Um encaixe: cada peça na sobra livre onde fica mais justa, em qualquer chapa já aberta; não
 * cabendo, abre outra. Cada corte atravessa a sobra inteira (guilhotina).
 * @param {PecaChapa[]} pecas @param {ChapaComercial} chapa
 * @param {{ serra: number, refilo: number, sobraMinima: number }} op
 * @param {{ comprimento: number, largura: number }[]} retalhos
 * @param {"area" | "curta" | "longa"} divisao @param {"lado" | "area"} escolha
 */
function encaixarUma(pecas, chapa, op, retalhos, divisao, escolha) {
  const k = Math.max(0, op.serra);
  /** @type {(ChapaCortada & { livres: Retangulo[] })[]} */
  const abertas = [];
  const pendentesRetalho = [...retalhos].sort((a, b) => a.comprimento * a.largura - b.comprimento * b.largura);
  /** @param {number} C @param {number} L @param {number} r @param {boolean} retalho */
  const abrir = (C, L, r, retalho) => {
    /** @type {ChapaCortada & { livres: Retangulo[] }} */
    const ch = { material: "", comprimento: C, largura: L, refilo: r, retalho, colocacoes: [], sobras: [], areaPecas: 0, aproveitamento: 0, livres: [{ x: 0, y: 0, c: C - 2 * r, l: L - 2 * r }] };
    abertas.push(ch);
    return ch;
  };
  /** @type {PecaChapa[]} */
  const naoCabem = [];
  // Com veio na chapa, a peça com veio não gira.
  /** @param {PecaChapa} p @returns {[number, number, boolean][]} */
  const posicoes = (p) => {
    /** @type {[number, number, boolean][]} */
    const o = [[p.comprimento, p.largura, false]];
    if (!(chapa.veio && p.veio) && p.comprimento !== p.largura) o.push([p.largura, p.comprimento, true]);
    return o;
  };
  /** @param {Retangulo} f @param {number} c @param {number} l */
  const nota = (f, c, l) => (escolha === "lado" ? Math.min(f.c - c, f.l - l) * 1e6 + Math.max(f.c - c, f.l - l) : (f.c * f.l - c * l) * 1e3 + Math.min(f.c - c, f.l - l));

  for (const p of pecas) {
    /** @typedef {{ ch: (typeof abertas)[number], i: number, c: number, l: number, g: boolean, s: number }} Alvo */
    const procurar = () => {
      /** @type {Alvo | null} */
      let melhor = null;
      for (const ch of abertas)
        for (let i = 0; i < ch.livres.length; i++) {
          const f = ch.livres[i];
          for (const [c, l, g] of posicoes(p))
            if (c <= f.c + 1e-6 && l <= f.l + 1e-6) {
              const s = nota(f, c, l);
              if (!melhor || s < melhor.s) melhor = { ch, i, c, l, g, s };
            }
        }
      return melhor;
    };
    let alvo = procurar();
    // Um retalho que caiba (o menor primeiro), depois chapa nova.
    while (!alvo && pendentesRetalho.length) {
      const idx = pendentesRetalho.findIndex((r) => posicoes(p).some(([c, l]) => (c <= r.comprimento && l <= r.largura) || (!chapa.veio && c <= r.largura && l <= r.comprimento)));
      if (idx < 0) break;
      const [r] = pendentesRetalho.splice(idx, 1);
      abrir(r.comprimento, r.largura, 0, true);
      alvo = procurar();
    }
    if (!alvo) {
      const cabe = posicoes(p).some(([c, l]) => c <= chapa.comprimento - 2 * op.refilo && l <= chapa.largura - 2 * op.refilo);
      if (!cabe) {
        naoCabem.push(p);
        continue;
      }
      abrir(chapa.comprimento, chapa.largura, op.refilo, false);
      alvo = procurar();
      if (!alvo) {
        naoCabem.push(p);
        continue;
      }
    }
    const a = alvo;
    const f = a.ch.livres[a.i];
    a.ch.colocacoes.push({ x: f.x, y: f.y, c: a.c, l: a.l, peca: p, girada: a.g });
    a.ch.areaPecas += p.comprimento * p.largura;
    // O corte leva a espessura da serra; encostada na borda da sobra, não.
    const dc = f.c - a.c - k;
    const dl = f.l - a.l - k;
    /** @type {Retangulo[]} */
    let novos;
    // Corte ao longo de x primeiro (faixa de altura a.l) ou ao longo de y (faixa de largura a.c).
    const porX = divisao === "area" ? dc * a.l < dl * a.c : divisao === "curta" ? dc < dl : dc >= dl;
    if (porX) novos = [{ x: f.x + a.c + k, y: f.y, c: dc, l: a.l }, { x: f.x, y: f.y + a.l + k, c: f.c, l: dl }];
    else novos = [{ x: f.x + a.c + k, y: f.y, c: dc, l: f.l }, { x: f.x, y: f.y + a.l + k, c: a.c, l: dl }];
    a.ch.livres.splice(a.i, 1, ...novos.filter((r) => r.c > 0.5 && r.l > 0.5));
  }

  const chapas = abertas.map(({ livres, ...ch }) => {
    const util = (ch.comprimento - 2 * ch.refilo) * (ch.largura - 2 * ch.refilo);
    const sobras = juntarSobras(livres)
      .filter((s) => Math.min(s.c, s.l) >= op.sobraMinima)
      .sort((a, b) => b.c * b.l - a.c * a.l);
    return { ...ch, sobras, aproveitamento: util > 0 ? ch.areaPecas / (ch.comprimento * ch.largura) : 0 };
  });
  return { chapas, naoCabem };
}

/** Junta sobras vizinhas do mesmo tamanho (a divisão em guilhotina às vezes parte uma sobra em duas). @param {Retangulo[]} rs */
function juntarSobras(rs) {
  const out = rs.map((r) => ({ ...r }));
  let mudou = true;
  while (mudou) {
    mudou = false;
    for (let i = 0; i < out.length && !mudou; i++)
      for (let j = 0; j < out.length && !mudou; j++) {
        if (i === j) continue;
        const a = out[i];
        const b = out[j];
        if (a.y === b.y && a.l === b.l && Math.abs(a.x + a.c - b.x) < 0.01) {
          a.c += b.c;
          out.splice(j, 1);
          mudou = true;
        } else if (a.x === b.x && a.c === b.c && Math.abs(a.y + a.l - b.y) < 0.01) {
          a.l += b.l;
          out.splice(j, 1);
          mudou = true;
        }
      }
  }
  return out;
}

/**
 * O encaixe de todas as peças do plano, por material.
 * @param {LinhaCorte[]} linhas @param {Compra} c @returns {EncaixeMaterial[]}
 */
export function encaixeDoPlano(linhas, c) {
  /** @type {Map<string, { espessura: number, pecas: PecaChapa[] }>} */
  const porMaterial = new Map();
  let n = 0;
  for (const l of linhas) {
    const g = porMaterial.get(l.material) ?? { espessura: l.espessura, pecas: [] };
    for (let i = 0; i < l.quantidade; i++) g.pecas.push({ n: n++, peca: l.peca, modulo: l.modulo, comprimento: l.comprimentoCorte, largura: l.larguraCorte, veio: l.veio });
    porMaterial.set(l.material, g);
  }
  return [...porMaterial].map(([material, g]) => {
    const chapa = chapaDe(c, material);
    const retalhos = c.retalhos.filter((r) => r.material === material).flatMap((r) => Array.from({ length: Math.max(0, Math.floor(r.quantidade || 0)) }, () => ({ comprimento: r.comprimento, largura: r.largura })));
    const { chapas, naoCabem } = encaixar(g.pecas, chapa, c, retalhos);
    for (const ch of chapas) ch.material = material;
    const novas = chapas.filter((x) => !x.retalho).length;
    const areaPecas = chapas.reduce((a, x) => a + x.areaPecas, 0);
    const areaChapas = chapas.reduce((a, x) => a + x.comprimento * x.largura, 0);
    return {
      material, espessura: g.espessura, chapa, chapas, novas, retalhosUsados: chapas.length - novas, naoCabem,
      areaPecas, aproveitamento: areaChapas ? areaPecas / areaChapas : 0, custo: novas * (chapa.preco || 0),
    };
  }).sort((a, b) => b.areaPecas - a.areaPecas);
}

// ---- Fitas e ferragens ----

/**
 * A fita a comprar por tipo e largura: metros nas bordas, mais a sobra de cada borda, em rolos.
 * @param {LinhaCorte[]} linhas @param {Compra} c
 */
export function fitasDoPlano(linhas, c) {
  /** @type {Map<string, { fita: string, largura: number, bordas: number, metros: number }>} */
  const m = new Map();
  for (const l of linhas) {
    if (!l.fita) continue;
    const largura = larguraFita(c, l.espessura);
    const nome = `${l.fita} × ${largura}mm`;
    const g = m.get(nome) ?? { fita: nome, largura, bordas: 0, metros: 0 };
    const bordas = +l.fitas.C1 + +l.fitas.C2 + +l.fitas.L1 + +l.fitas.L2;
    const mm = (+l.fitas.C1 + +l.fitas.C2) * l.comprimento + (+l.fitas.L1 + +l.fitas.L2) * l.largura + bordas * c.fita.sobraBorda;
    g.bordas += bordas * l.quantidade;
    g.metros += (mm * l.quantidade) / 1000;
    m.set(nome, g);
  }
  return [...m.values()]
    .map((g) => {
      const rolo = c.fitas[g.fita]?.rolo ?? c.fita.rolo;
      const rolos = rolo > 0 ? Math.ceil(g.metros / rolo - 1e-9) : 0;
      const preco = c.fitas[g.fita]?.preco ?? 0;
      return { ...g, rolo, rolos, preco, custo: rolos * preco };
    })
    .sort((a, b) => b.metros - a.metros);
}

/**
 * As ferragens em embalagens: caixas (minifix de 100, por exemplo) ou, para tubos, barras.
 * `embalagem` é quantas unidades (ou quantos mm, nos tubos) vêm em cada uma; sem embalagem,
 * compra-se a unidade (ou o metro).
 * @param {ReturnType<typeof import("./plano.js").listaDeCompras>} itens @param {Compra} c
 */
export function ferragensDoPlano(itens, c) {
  return itens.map((i) => {
    const cfg = c.ferragens[i.id] ?? {};
    const embalagem = cfg.embalagem && cfg.embalagem > 0 ? cfg.embalagem : 0;
    const preco = cfg.preco ?? 0;
    const comprar = embalagem ? Math.ceil(i.quantidade / embalagem - 1e-9) : i.unidade === "mm" ? i.quantidade / 1000 : i.quantidade;
    const sobra = embalagem ? comprar * embalagem - i.quantidade : 0;
    return { ...i, embalagem, comprar, sobra, preco, custo: comprar * preco };
  });
}

/** O custo total do que tem preço. @param {EncaixeMaterial[]} chapas @param {ReturnType<typeof fitasDoPlano>} fitas @param {ReturnType<typeof ferragensDoPlano>} ferragens */
export function custoTotal(chapas, fitas, ferragens) {
  const ch = chapas.reduce((a, x) => a + x.custo, 0);
  const fi = fitas.reduce((a, x) => a + x.custo, 0);
  const fe = ferragens.reduce((a, x) => a + x.custo, 0);
  const semPreco = [...chapas.filter((x) => x.novas && !x.chapa.preco).map((x) => x.material), ...fitas.filter((x) => !x.preco).map((x) => x.fita), ...ferragens.filter((x) => !x.preco).map((x) => x.item)];
  return { chapas: ch, fitas: fi, ferragens: fe, total: ch + fi + fe, semPreco };
}

// ---- Tabelas ----

/** @param {EncaixeMaterial[]} chapas @param {ReturnType<typeof fitasDoPlano>} fitas @param {ReturnType<typeof ferragensDoPlano>} ferragens */
export function tabCompra(chapas, fitas, ferragens) {
  const t = custoTotal(chapas, fitas, ferragens);
  return [
    ["Tipo", "Item", "Medida", "Usado", "Unidade", "Comprar", "Embalagem", "Preço", "Custo", "Obs"],
    ...chapas.map((x) => [
      "Chapa", x.material, `${x.chapa.comprimento} × ${x.chapa.largura}`, arred(x.areaPecas / 1e6), "m²", x.novas, "chapa", x.chapa.preco || null, x.custo || null,
      [`aproveitamento ${Math.round(x.aproveitamento * 100)}%`, x.retalhosUsados ? `${x.retalhosUsados} retalho(s)` : "", x.naoCabem.length ? `${x.naoCabem.length} peça(s) não cabem` : ""].filter(Boolean).join(", "),
    ]),
    ...fitas.map((f) => ["Fita", f.fita, `${f.largura}mm`, arred(f.metros), "m", f.rolos, `rolo ${f.rolo}m`, f.preco || null, f.custo || null, `${f.bordas} bordas`]),
    ...ferragens.map((i) => [
      "Ferragem", i.item, i.codigo ?? "", i.unidade === "mm" ? i.quantidade / 1000 : i.quantidade, i.unidade === "mm" ? "m" : "un", arred(i.comprar),
      i.embalagem ? (i.unidade === "mm" ? `barra ${i.embalagem / 1000}m` : `caixa ${i.embalagem}`) : i.unidade === "mm" ? "metro" : "unidade", i.preco || null, i.custo || null, i.sobra ? `sobram ${i.unidade === "mm" ? `${i.sobra / 1000} m` : i.sobra}` : "",
    ]),
    ["Total", "", "", null, "", null, "", null, t.total || null, t.semPreco.length ? `${t.semPreco.length} item(ns) sem preço` : ""],
  ];
}

/** Cada peça em cada chapa (posição a partir do canto da chapa, com o refilo). @param {EncaixeMaterial[]} chapas */
export function tabChapas(chapas) {
  /** @type {(string | number | boolean | null)[][]} */
  const out = [["Chapa", "Material", "Tamanho", "Retalho", "Peça", "Módulo", "Comprimento", "Largura", "x", "y", "Girada"]];
  let i = 0;
  for (const m of chapas)
    for (const ch of m.chapas) {
      i++;
      for (const p of ch.colocacoes)
        out.push([i, m.material, `${ch.comprimento} × ${ch.largura}`, ch.retalho, p.peca.peca, p.peca.modulo, p.peca.comprimento, p.peca.largura, arred(p.x + ch.refilo), arred(p.y + ch.refilo), p.girada]);
      for (const s of ch.sobras) out.push([i, m.material, `${ch.comprimento} × ${ch.largura}`, ch.retalho, "(sobra)", "", arred(s.c), arred(s.l), arred(s.x + ch.refilo), arred(s.y + ch.refilo), false]);
    }
  return out;
}

/** @param {number} n */
const arred = (n) => Math.round(n * 100) / 100;

// ---- Desenho ----

/** Escapa texto para SVG/HTML. @param {string} s */
const esc = (s) => s.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch] ?? ch);

/**
 * O desenho de uma chapa em SVG (1 unidade = 1 mm): o refilo, as peças numeradas e as sobras.
 * `rotulos`: escreve nome e medida em cada peça (para imprimir); sem eles, só o número.
 * @param {ChapaCortada} ch @param {{ rotulos?: boolean, numeros?: Map<PecaChapa, number> }} [op]
 */
export function svgChapa(ch, op = {}) {
  const { comprimento: C, largura: L, refilo: r } = ch;
  const fs = Math.max(18, Math.min(C, L) / 30);
  const partes = [`<rect x="0" y="0" width="${C}" height="${L}" fill="#f3efe6" stroke="#555" stroke-width="3"/>`];
  if (r > 0) partes.push(`<rect x="${r}" y="${r}" width="${C - 2 * r}" height="${L - 2 * r}" fill="none" stroke="#bbb" stroke-dasharray="12 8" stroke-width="2"/>`);
  for (const s of ch.sobras)
    partes.push(`<rect x="${r + s.x}" y="${r + s.y}" width="${s.c}" height="${s.l}" fill="#e3f0dc" stroke="#8a8" stroke-width="2" stroke-dasharray="10 6"><title>Sobra ${Math.round(s.c)} × ${Math.round(s.l)}</title></rect>`);
  for (const p of ch.colocacoes) {
    const x = r + p.x;
    const y = r + p.y;
    const nr = op.numeros?.get(p.peca);
    const titulo = `${nr ? `${nr}. ` : ""}${p.peca.peca}${p.peca.modulo ? ` · ${p.peca.modulo}` : ""} · ${fmt(p.peca.comprimento)} × ${fmt(p.peca.largura)}${p.girada ? " (girada)" : ""}`;
    partes.push(`<g><title>${esc(titulo)}</title><rect x="${x}" y="${y}" width="${p.c}" height="${p.l}" fill="#d8c3a0" stroke="#5a4630" stroke-width="2"/>`);
    const cx = x + p.c / 2;
    const cy = y + p.l / 2;
    const vertical = p.l > p.c * 1.6;
    const t = vertical ? ` transform="rotate(-90 ${cx} ${cy})"` : "";
    const larg = vertical ? p.l : p.c;
    const alt = vertical ? p.c : p.l;
    const f = Math.min(fs, alt / 2.6, larg / 4);
    if (op.rotulos && f >= 9) {
      const nome = p.peca.peca.length * f * 0.55 > larg ? p.peca.peca.slice(0, Math.max(3, Math.floor(larg / (f * 0.55)) - 1)) + "…" : p.peca.peca;
      partes.push(`<text x="${cx}" y="${cy - f * 0.2}" font-size="${f}" text-anchor="middle" font-family="sans-serif"${t}>${nr ? `${nr}. ` : ""}${esc(nome)}</text>`);
      partes.push(`<text x="${cx}" y="${cy + f}" font-size="${f * 0.85}" text-anchor="middle" font-family="sans-serif" fill="#444"${t}>${fmt(p.peca.comprimento)} × ${fmt(p.peca.largura)}</text>`);
    } else if (nr && f > 4) partes.push(`<text x="${cx}" y="${cy + f * 0.35}" font-size="${f}" text-anchor="middle" font-family="sans-serif"${t}>${nr}</text>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${C + 8} ${L + 8}">${partes.join("")}</svg>`;
}
/** @param {number} n */
const fmt = (n) => String(arred(n)).replace(".", ",");

/**
 * Uma página para imprimir: cada chapa grande, com o nome e a medida de cada peça, a lista das
 * peças e as sobras.
 * @param {string} titulo @param {EncaixeMaterial[]} chapas @param {Compra} c
 */
export function htmlChapas(titulo, chapas, c) {
  let i = 0;
  const blocos = [];
  for (const m of chapas)
    for (const ch of m.chapas) {
      i++;
      /** @type {Map<PecaChapa, number>} */
      const numeros = new Map();
      ch.colocacoes.forEach((p, j) => numeros.set(p.peca, j + 1));
      const lista = ch.colocacoes
        .map((p, j) => `<tr><td>${j + 1}</td><td>${esc(p.peca.peca)}</td><td>${esc(p.peca.modulo)}</td><td>${fmt(p.peca.comprimento)} × ${fmt(p.peca.largura)}</td><td>${fmt(p.x + ch.refilo)} / ${fmt(p.y + ch.refilo)}${p.girada ? " (girada)" : ""}</td></tr>`)
        .join("");
      const sobras = ch.sobras.length ? `<p>Sobras: ${ch.sobras.map((s) => `${fmt(s.c)} × ${fmt(s.l)}`).join(", ")}</p>` : "";
      blocos.push(`<section><h2>Chapa ${i}: ${esc(m.material)}${ch.retalho ? " (retalho)" : ""} · ${ch.comprimento} × ${ch.largura} · ${ch.colocacoes.length} peças · aproveitamento ${Math.round(ch.aproveitamento * 100)}%</h2>${svgChapa(ch, { rotulos: true, numeros })}<table><thead><tr><th>#</th><th>Peça</th><th>Módulo</th><th>Corte (mm)</th><th>Posição x / y</th></tr></thead><tbody>${lista}</tbody></table>${sobras}</section>`);
    }
  const nao = chapas.flatMap((m) => m.naoCabem.map((p) => `${esc(p.peca)} (${fmt(p.comprimento)} × ${fmt(p.largura)}, ${esc(m.material)})`));
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(titulo)}</title><style>
body{font-family:sans-serif;margin:16px;color:#222}h1{font-size:20px}h2{font-size:15px;margin:0 0 6px}
section{page-break-inside:avoid;break-inside:avoid;margin:0 0 28px}svg{width:100%;max-height:70vh;display:block}
table{border-collapse:collapse;font-size:12px;margin-top:6px}td,th{border:1px solid #ccc;padding:2px 6px;text-align:left}
@media print{section{page-break-after:always}}</style></head><body>
<h1>${esc(titulo)}</h1><p>Serra ${fmt(c.serra)} mm · refilo ${fmt(c.refilo)} mm · corte em guilhotina · posição a partir do canto da chapa; x ao longo do comprimento${c.chapa.veio ? " (sentido do veio)" : ""}.</p>
${nao.length ? `<p><b>Não cabem em chapa nenhuma:</b> ${nao.join("; ")}</p>` : ""}${blocos.join("\n")}</body></html>`;
}
