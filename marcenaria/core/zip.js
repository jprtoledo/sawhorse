// @ts-check
// Leitor de .zip mínimo: lista os arquivos pelo diretório central e descompacta (stored ou
// deflate) com o DecompressionStream da plataforma (navegador, worker do Sawhorse e Node 18+).

/** @typedef {{ nome: string, metodo: number, comprimido: number, tamanho: number, offset: number }} EntradaZip */

/** @param {Uint8Array} b @returns {EntradaZip[]} */
export function listarZip(b) {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let fim = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) {
      fim = i;
      break;
    }
  }
  if (fim < 0) throw new Error("não é um arquivo .zip");
  const n = dv.getUint16(fim + 10, true);
  let p = dv.getUint32(fim + 16, true);
  const dec = new TextDecoder();
  /** @type {EntradaZip[]} */
  const out = [];
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error("zip corrompido (diretório central)");
    const metodo = dv.getUint16(p + 10, true);
    const comprimido = dv.getUint32(p + 20, true);
    const tamanho = dv.getUint32(p + 24, true);
    const ln = dv.getUint16(p + 28, true);
    const le = dv.getUint16(p + 30, true);
    const lc = dv.getUint16(p + 32, true);
    const offset = dv.getUint32(p + 42, true);
    out.push({ nome: dec.decode(b.subarray(p + 46, p + 46 + ln)), metodo, comprimido, tamanho, offset });
    p += 46 + ln + le + lc;
  }
  return out;
}

/** O conteúdo de um arquivo do zip. @param {Uint8Array} b @param {EntradaZip} e @returns {Promise<Uint8Array>} */
export async function lerDoZip(b, e) {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (dv.getUint32(e.offset, true) !== 0x04034b50) throw new Error("zip corrompido (cabeçalho local)");
  const ini = e.offset + 30 + dv.getUint16(e.offset + 26, true) + dv.getUint16(e.offset + 28, true);
  const dados = b.slice(ini, ini + e.comprimido);
  if (e.metodo === 0) return dados;
  if (e.metodo !== 8) throw new Error(`zip com compressão ${e.metodo} não suportada`);
  const corpo = new Response(dados).body;
  if (!corpo) throw new Error("zip vazio");
  return new Uint8Array(await new Response(corpo.pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
}

/** O único .json de um pacote, já interpretado. @param {Uint8Array} b @returns {Promise<any>} */
export async function jsonDoPacote(b) {
  const jsons = listarZip(b).filter((e) => e.nome.toLowerCase().endsWith(".json"));
  if (jsons.length !== 1) throw new Error(`o pacote devia ter 1 JSON e tem ${jsons.length}`);
  return JSON.parse(new TextDecoder().decode(await lerDoZip(b, jsons[0])));
}

/** @type {Uint32Array | null} */
let tabelaCrc = null;
/** @param {Uint8Array} b */
function crc32(b) {
  if (!tabelaCrc) {
    tabelaCrc = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      tabelaCrc[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = tabelaCrc[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * Um .zip sem compressão (stored) com os arquivos dados: para salvar vários CSVs de uma vez
 * (um save só: o navegador abre um diálogo por clique).
 * @param {{ nome: string, dados: string | Uint8Array }[]} arquivos @returns {Uint8Array}
 */
export function criarZip(arquivos) {
  const enc = new TextEncoder();
  const agora = new Date();
  const hora = (agora.getHours() << 11) | (agora.getMinutes() << 5) | (agora.getSeconds() >> 1);
  const dia = ((agora.getFullYear() - 1980) << 9) | ((agora.getMonth() + 1) << 5) | agora.getDate();
  /** @type {Uint8Array[]} */
  const partes = [];
  /** @type {Uint8Array[]} */
  const central = [];
  let offset = 0;
  for (const a of arquivos) {
    const nome = enc.encode(a.nome);
    const dados = typeof a.dados === "string" ? enc.encode(a.dados) : a.dados;
    const crc = crc32(dados);
    const local = new Uint8Array(30 + nome.length);
    const dl = new DataView(local.buffer);
    dl.setUint32(0, 0x04034b50, true);
    dl.setUint16(4, 20, true);
    dl.setUint16(6, 0x0800, true); // nomes em UTF-8
    dl.setUint16(8, 0, true);
    dl.setUint16(10, hora, true);
    dl.setUint16(12, dia, true);
    dl.setUint32(14, crc, true);
    dl.setUint32(18, dados.length, true);
    dl.setUint32(22, dados.length, true);
    dl.setUint16(26, nome.length, true);
    local.set(nome, 30);
    const cab = new Uint8Array(46 + nome.length);
    const dc = new DataView(cab.buffer);
    dc.setUint32(0, 0x02014b50, true);
    dc.setUint16(4, 20, true);
    dc.setUint16(6, 20, true);
    dc.setUint16(8, 0x0800, true);
    dc.setUint16(12, hora, true);
    dc.setUint16(14, dia, true);
    dc.setUint32(16, crc, true);
    dc.setUint32(20, dados.length, true);
    dc.setUint32(24, dados.length, true);
    dc.setUint16(28, nome.length, true);
    dc.setUint32(42, offset, true);
    cab.set(nome, 46);
    partes.push(local, dados);
    central.push(cab);
    offset += local.length + dados.length;
  }
  const tamCentral = central.reduce((s, c) => s + c.length, 0);
  const fim = new Uint8Array(22);
  const df = new DataView(fim.buffer);
  df.setUint32(0, 0x06054b50, true);
  df.setUint16(8, arquivos.length, true);
  df.setUint16(10, arquivos.length, true);
  df.setUint32(12, tamCentral, true);
  df.setUint32(16, offset, true);
  const todas = [...partes, ...central, fim];
  const out = new Uint8Array(todas.reduce((s, p) => s + p.length, 0));
  let p = 0;
  for (const t of todas) {
    out.set(t, p);
    p += t.length;
  }
  return out;
}
