// @ts-check
// O plano de corte no formato JSON de importação do Cortecloud ("Serviço Completo" →
// "Carregar arquivo Cortecloud", documentação V 1.0.6): peças com fitas, furação e rasgos.
// Puro (roda no Node para testes).
//
// A peça no Cortecloud, olhando para a face interna ("i"): C1 à esquerda, C2 à direita, L1
// embaixo, L2 em cima; X ao longo de C (vertical), Y ao longo de L (horizontal), medidos para
// dentro a partir do canto de referência: 0 em cima à esquerda, 1 embaixo à esquerda, 2 embaixo
// à direita, 3 em cima à direita. z (furos de borda) vai da face interna para a externa. Os
// rasgos correm ao longo de C2, a uma distância da borda C2.
//
// Aqui: C ao longo do comprimento da peça e L ao longo da largura (como no plano de corte). A
// face interna é a que tem mais furos de face (a das ferragens); a peça é virada para que C2
// fique do lado do rasgo, quando há.

import { eixosDaPeca, materialDaPeca, nomeAcabamento, fmtNum } from "./plano.js";

/** @typedef {import("./engine.js").Peca} Peca */
/** @typedef {import("./engine.js").Furo} Furo */
/** @typedef {import("./engine.js").Usinagem} Usinagem */
/** @typedef {import("./engine.js").Resultado} Resultado */

/**
 * @typedef {{ corner: number, direction: "XP" | "YP", x: number, y: number, z: number, depth: number, diameter: number, face: "i" | "e" }} FuroHorizontal
 * @typedef {{ corner: number, bolthole: boolean, x: number, y: number, depth: number, diameter: number, face: "i" | "e" }} FuroVertical
 * @typedef {{ face: "i" | "e", depth: number, width: number, distance: number }} Rasgo
 * @typedef {{ quantity: number, c: number, l: number, function: string, complement: string,
 *   c1: string | null, c2: string | null, l1: string | null, l2: string | null, material: string,
 *   machining: { x: number, y: number, z: number, startSide: 0 | 1, horizontalDrills: FuroHorizontal[],
 *     verticalDrills: FuroVertical[], furrowMachining: Rasgo | null, furrowMachiningPair: Rasgo | null } }} PecaCortecloud
 */

const IDX = { lenx: 0, leny: 1, lenz: 2 };
/** @param {number} n */
const arred = (n) => Math.round(n * 100) / 100;

/**
 * O canto mais perto de um ponto (X ao longo de C, Y ao longo de L, a partir do canto 1) e as
 * medidas a partir dele.
 * @param {number} X @param {number} Y @param {number} C @param {number} L
 */
function doCanto(X, Y, C, L) {
  const baixo = X <= C / 2;
  const esq = Y <= L / 2;
  const corner = baixo ? (esq ? 1 : 2) : esq ? 0 : 3;
  return { corner, x: arred(baixo ? X : C - X), y: arred(esq ? Y : L - Y) };
}

/** As funções de peça que o Cortecloud aceita. */
export const FUNCOES = /** @type {const} */ (["Base", "Contra Frente / Contra Fundo de Gaveta", "Divisória", "Lateral Direita", "Lateral Esquerda", "Lateral de Gaveta", "Porta", "Prateleira", "Tampo", "Tira", "Travessa"]);

/** @param {string} t */
const norm = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/**
 * A função da peça no Cortecloud, pelo nome e pela aplicação. Sem função própria lá: frentes
 * (de gaveta, máscaras, painéis) vão como Porta; fundos e encostos, como Divisória.
 * @param {{ nome: string, aplicacao: string }} p @returns {(typeof FUNCOES)[number]}
 */
export function funcaoCortecloud(p) {
  const n = norm(p.nome);
  const a = norm(p.aplicacao || "");
  const lado = /esquerd/.test(n) ? "Lateral Esquerda" : "Lateral Direita";
  if (/^contra (frente|fundo)/.test(n)) return "Contra Frente / Contra Fundo de Gaveta";
  if (a === "gavetas" && /^lateral/.test(n)) return "Lateral de Gaveta";
  if (/^(fundo|encosto)/.test(n) || /^fundo/.test(a)) return "Divisória";
  if (/^tamponamento inferior/.test(n)) return "Base";
  if (/^tampo/.test(n)) return "Tampo";
  if (/^(base|estrado)/.test(n)) return "Base";
  if (/^prateleira/.test(n)) return "Prateleira";
  if (/^divisoria/.test(n)) return "Divisória";
  if (/^(porta|frente|mascara|cabeceira)/.test(n) || ((a === "frentes" || a === "frentesgavetas" || a === "portas") && /^painel/.test(n))) return "Porta";
  if (/^(lateral|fechamento|painel (direita|esquerda))/.test(n) || /^pe (direita|esquerda)/.test(n)) return lado;
  if (/^(rodape|rodateto|saia|vista|ripado|apliques?|guarnicao|tira)/.test(n)) return "Tira";
  if (/^(travessa|puxador travessa|trilho|batente|apoio|pinasio|sarrafo|dianteira|traseira|reforco|suporte|pe\b)/.test(n)) return "Travessa";
  if (a === "frentes" || a === "portas" || a === "painel") return "Porta";
  if (a === "prateleira") return "Prateleira";
  if (a === "divisoria" || a === "colmeia") return "Divisória";
  if (a === "travessas") return "Travessa";
  return "Divisória";
}

const APLICACOES = /** @type {Record<string, string>} */ ({
  corpo: "Corpo", tamponamento: "Tamponamento", prateleira: "Prateleira", frentes: "Frentes", gavetas: "Gaveta", fechamento: "Fechamento",
  encosto: "Encosto", travessas: "Travessas", painel: "Painel", divisoria: "Divisória", colmeia: "Colmeia", nicho: "Nicho", ripado: "Ripado",
  portas: "Portas", fundogavetas: "Fundo de gaveta", frentesgavetas: "Frente de gaveta", fundo: "Fundo", fundonicho: "Fundo de nicho", aplique: "Aplique",
});
/** "fundogavetas" -> "Fundo de gaveta". @param {string} a */
export function nomeAplicacao(a) {
  return APLICACOES[a] ?? (a ? a.charAt(0).toUpperCase() + a.slice(1) : "");
}

const EIXOS = /** @type {const} */ (["lenx", "leny", "lenz"]);
/** @param {import("./engine.js").Caixa} c @param {"lenx" | "leny" | "lenz"} e */
const ini = (c, e) => (e === "lenx" ? c.x : e === "leny" ? c.y : c.z);

/**
 * Junta os pedaços de um mesmo rasgo: o motor dá o rasgo do fundo numa lateral em partes (o
 * trecho do meio e as pontas onde a base e o tampo encostam), todas na mesma linha.
 * @param {Usinagem[]} us @returns {Usinagem[]}
 */
export function juntarRasgos(us) {
  const out = us.map((u) => ({ ...u, caixa: { ...u.caixa } }));
  let mudou = true;
  while (mudou) {
    mudou = false;
    for (let i = 0; i < out.length && !mudou; i++)
      for (let j = i + 1; j < out.length && !mudou; j++) {
        const a = out[i].caixa;
        const b = out[j].caixa;
        for (const e of EIXOS) {
          const outros = EIXOS.filter((x) => x !== e);
          const alinhados = outros.every((x) => Math.abs(ini(a, x) - ini(b, x)) < 0.05 && Math.abs(a[x] - b[x]) < 0.05);
          const i0 = ini(a, e), i1 = i0 + a[e], j0 = ini(b, e), j1 = j0 + b[e];
          if (!alinhados || j0 > i1 + 0.5 || i0 > j1 + 0.5) continue;
          const lo = Math.min(i0, j0);
          const nova = { ...a, [e === "lenx" ? "x" : e === "leny" ? "y" : "z"]: lo, [e]: Math.max(i1, j1) - lo };
          out[i] = { ...out[i], caixa: nova, obs: [...new Set([out[i].obs, out[j].obs])].join(" + ") };
          out.splice(j, 1);
          mudou = true;
          break;
        }
      }
  }
  return out;
}

/**
 * Uma peça no formato do Cortecloud, com os avisos do que não deu para levar.
 * @param {Peca} p @param {Furo[]} furos @param {Usinagem[]} usinagens @param {string} complemento
 * @returns {{ peca: Omit<PecaCortecloud, "quantity">, avisos: string[] }}
 */
export function pecaCortecloud(p, furos, usinagens, complemento) {
  const avisos = [];
  const cx = p.caixa;
  let { esp, comp, larg } = eixosDaPeca(p);
  const E = cx[esp];

  // Os rasgos e rebaixos: em que face, ao longo de que eixo, onde.
  const rasgos = juntarRasgos(usinagens.filter((u) => u.tipo !== "recorte"))
    .map((u) => {
      const o = { lenx: u.caixa.x - cx.x, leny: u.caixa.y - cx.y, lenz: u.caixa.z - cx.z };
      return { u, o, superior: o[esp] + u.caixa[esp] >= E - 0.05, inferior: o[esp] <= 0.05 };
    });
  for (const u of usinagens.filter((x) => x.tipo === "recorte")) avisos.push(`${p.nome}: o recorte (${u.obs}) não vai; o Cortecloud não tem recorte de borda`);
  // Um rasgo ao longo da largura: em peça sem veio, troca C e L para ele correr ao longo de C.
  const aoLongoDe = (/** @type {(typeof rasgos)[number]} */ r) => (r.u.caixa[comp] >= r.u.caixa[larg] ? comp : larg);
  if (rasgos.length && rasgos.every((r) => aoLongoDe(r) === larg) && (!p.veio || p.ignorarVeio)) [comp, larg] = [larg, comp];
  const C = cx[comp];
  const L = cx[larg];

  // A face interna: a de mais furos de face (entra pela face de esp máximo quando dir[esp] < 0).
  const deFace = furos.filter((f) => Math.abs(f.dir[IDX[esp]]) > 0.7);
  const pelaSuperior = deFace.filter((f) => f.dir[IDX[esp]] < 0).length;
  const rasgoSup = rasgos.filter((r) => r.superior && !r.inferior).length;
  const rasgoInf = rasgos.filter((r) => r.inferior && !r.superior).length;
  const internaSuperior = pelaSuperior * 2 + rasgoSup >= (deFace.length - pelaSuperior) * 2 + rasgoInf;
  // Olhando para a face interna, X (C) para cima e Y (L) para a direita: Y = X × normal.
  const n = [0, 0, 0];
  n[IDX[esp]] = internaSuperior ? 1 : -1;
  const eC = [0, 0, 0];
  eC[IDX[comp]] = 1;
  const eY = [eC[1] * n[2] - eC[2] * n[1], eC[2] * n[0] - eC[0] * n[2], eC[0] * n[1] - eC[1] * n[0]];
  let sx = 1;
  let sy = eY[IDX[larg]] > 0 ? 1 : -1;
  // Virar 180° (no plano da face) para o rasgo ficar do lado de C2 (Y = L).
  const aoLongoC = rasgos.filter((r) => aoLongoDe(r) === comp);
  if (aoLongoC.length) {
    const meio = aoLongoC[0].o[larg] + aoLongoC[0].u.caixa[larg] / 2;
    const Y = sy > 0 ? meio : L - meio;
    if (Y < L / 2) {
      sx = -sx;
      sy = -sy;
    }
  }
  /** @param {number} a ao longo do comprimento (de comp mínimo) */
  const X = (a) => (sx > 0 ? a : C - a);
  /** @param {number} b ao longo da largura (de larg mínimo) */
  const Yd = (b) => (sy > 0 ? b : L - b);
  /** z da face interna para a externa. @param {number} e */
  const Z = (e) => (internaSuperior ? E - e : e);

  /** @type {FuroHorizontal[]} */
  const horizontalDrills = [];
  /** @type {FuroVertical[]} */
  const verticalDrills = [];
  for (const f of furos) {
    const loc = { lenx: f.ponto[0] - cx.x, leny: f.ponto[1] - cx.y, lenz: f.ponto[2] - cx.z };
    const eixo = /** @type {const} */ (["lenx", "leny", "lenz"]).reduce((a, b) => (Math.abs(f.dir[IDX[b]]) > Math.abs(f.dir[IDX[a]]) ? b : a));
    const Xp = X(loc[comp]);
    const Yp = Yd(loc[larg]);
    if (eixo === esp) {
      const pelaSup = f.dir[IDX[esp]] < 0;
      const k = doCanto(Xp, Yp, C, L);
      verticalDrills.push({ corner: k.corner, bolthole: !!f.passante, x: k.x, y: k.y, depth: arred(f.passante ? E : f.profundidade), diameter: f.diametro, face: pelaSup === internaSuperior ? "i" : "e" });
    } else if (eixo === comp) {
      // Na borda L1 (X = 0) ou L2 (X = C): furo ao longo de X.
      const k = doCanto(Xp, Yp, C, L);
      horizontalDrills.push({ corner: k.corner, direction: "XP", x: 0, y: k.y, z: arred(Z(loc[esp])), depth: arred(f.profundidade), diameter: f.diametro, face: "i" });
    } else {
      const k = doCanto(Xp, Yp, C, L);
      horizontalDrills.push({ corner: k.corner, direction: "YP", x: k.x, y: 0, z: arred(Z(loc[esp])), depth: arred(f.profundidade), diameter: f.diametro, face: "i" });
    }
  }

  /** @type {Rasgo | null} */
  let furrowMachining = null;
  /** @type {Rasgo | null} */
  let furrowMachiningPair = null;
  for (const r of rasgos) {
    const nome = `${r.u.tipo} de ${p.nome} (${r.u.obs})`;
    if (aoLongoDe(r) !== comp) {
      avisos.push(`${nome}: corre ao longo da largura numa peça com veio; o Cortecloud só faz rasgo ao longo de C`);
      continue;
    }
    if (r.u.caixa[comp] < C - 1) avisos.push(`${nome}: tem ${fmtNum(r.u.caixa[comp])} mm de ${fmtNum(C)}; no Cortecloud o rasgo vai de ponta a ponta`);
    const a = Yd(r.o[larg]);
    const b = Yd(r.o[larg] + r.u.caixa[larg]);
    const distancia = arred(L - Math.max(a, b));
    if (Math.min(a, b) < L / 2 - 0.01 && distancia > 0.01) avisos.push(`${nome}: fica mais perto de C1; o Cortecloud mede o rasgo a partir de C2`);
    const face = r.superior === internaSuperior ? "i" : "e";
    const rasgo = { face: /** @type {"i" | "e"} */ (face), depth: arred(r.u.caixa[esp]), width: arred(r.u.caixa[larg]), distance: distancia };
    if (!furrowMachining && face === "i") furrowMachining = rasgo;
    else if (!furrowMachiningPair && face === "e") furrowMachiningPair = rasgo;
    else avisos.push(`${nome}: o Cortecloud aceita um rasgo por face`);
  }
  // Só um rasgo, na face externa: vai no principal.
  if (!furrowMachining && furrowMachiningPair) [furrowMachining, furrowMachiningPair] = [furrowMachiningPair, null];

  // Fitas: C1 é a borda em Y = 0, L1 a borda em X = 0.
  const f = p.fitas;
  const nomeFita = `${nomeAcabamento(p.fita.textura ?? p.chapa.textura)} ${fmtNum(p.fita.espessura || 0)}mm`;
  const borda = (/** @type {"lenx" | "leny" | "lenz"} */ e, /** @type {0 | 1} */ max) => {
    const FACES = { lenx: ["direita", "esquerda"], leny: ["afrente", "atras"], lenz: ["abaixo", "acima"] };
    return f[/** @type {keyof typeof f} */ (FACES[e][max])] ? nomeFita : null;
  };
  const peca = {
    c: arred(C),
    l: arred(L),
    function: funcaoCortecloud(p),
    complement: complemento,
    c1: borda(larg, sy > 0 ? 0 : 1),
    c2: borda(larg, sy > 0 ? 1 : 0),
    l1: borda(comp, sx > 0 ? 0 : 1),
    l2: borda(comp, sx > 0 ? 1 : 0),
    material: materialDaPeca(p).nome,
    machining: { x: arred(C), y: arred(L), z: arred(E), startSide: /** @type {0} */ (0), horizontalDrills, verticalDrills, furrowMachining, furrowMachiningPair },
  };
  return { peca, avisos };
}

/**
 * O arquivo do Cortecloud de um projeto: peças iguais (mesma medida, fitas e usinagem)
 * somadas na quantidade.
 * @param {{ prefixo: string, resultado: Resultado }[]} rs
 * @returns {{ json: { parts: PecaCortecloud[] }, avisos: string[], pecas: number }}
 */
export function cortecloud(rs) {
  /** @type {Map<string, PecaCortecloud>} */
  const iguais = new Map();
  const avisos = [];
  let pecas = 0;
  for (const { prefixo, resultado: r } of rs)
    for (const p of r.pecas) {
      pecas++;
      const { peca, avisos: a } = pecaCortecloud(
        p,
        r.furos.filter((f) => f.peca === p.chave),
        r.usinagens.filter((u) => u.peca === p.chave),
        [prefixo, nomeAplicacao(p.aplicacao)].filter(Boolean).join(" · "),
      );
      avisos.push(...a.map((x) => `${prefixo}: ${x}`));
      const k = JSON.stringify(peca);
      const ja = iguais.get(k);
      if (ja) ja.quantity++;
      else iguais.set(k, { quantity: 1, ...peca });
    }
  return { json: { parts: [...iguais.values()] }, avisos, pecas };
}
