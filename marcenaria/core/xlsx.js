// @ts-check
// Uma planilha .xlsx com várias abas, sem biblioteca: o formato é um zip de XMLs
// (SpreadsheetML). A primeira linha de cada aba é o cabeçalho (negrito, congelado, com filtro);
// números ficam números (abrem certo no Excel e no LibreOffice), o resto é texto.
import { criarZip } from "./zip.js";

/** @typedef {(string | number | boolean | null | undefined)[]} Linha */
/** @typedef {{ nome: string, linhas: Linha[] }} Aba */

/** @param {string} s */
const esc = (s) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    // Caracteres de controle não cabem em XML.
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");

/** "A", "B", ..., "Z", "AA"... @param {number} i coluna a partir de 0 */
function coluna(i) {
  let s = "";
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

/** Nome de aba válido e único: até 31 caracteres, sem []:*?/\ . @param {string} nome @param {Set<string>} usados */
function nomeDeAba(nome, usados) {
  const base = nome.replace(/[[\]:*?/\\]/g, " ").trim().slice(0, 31) || "Aba";
  let n = base;
  for (let k = 2; usados.has(n.toLowerCase()); k++) n = `${base.slice(0, 28)} ${k}`;
  usados.add(n.toLowerCase());
  return n;
}

/** @param {Linha[]} linhas */
function folha(linhas) {
  const larg = /** @type {number[]} */ ([]);
  const rows = linhas.map((l, r) => {
    const cels = l.map((v, c) => {
      const ref = `${coluna(c)}${r + 1}`;
      const estilo = r === 0 ? ' s="1"' : "";
      let txt;
      let xml;
      if (v === null || v === undefined || v === "") return "";
      if (typeof v === "number" && Number.isFinite(v)) {
        const n = Math.round(v * 100) / 100;
        txt = String(n);
        xml = `<c r="${ref}"${estilo}><v>${n}</v></c>`;
      } else {
        txt = typeof v === "boolean" ? (v ? "sim" : "") : String(v);
        if (!txt) return "";
        xml = `<c r="${ref}"${estilo} t="inlineStr"><is><t xml:space="preserve">${esc(txt)}</t></is></c>`;
      }
      larg[c] = Math.max(larg[c] ?? 0, Math.min(60, txt.length + (r === 0 ? 2 : 1)));
      return xml;
    });
    return `<row r="${r + 1}">${cels.join("")}</row>`;
  });
  const cols = larg.length ? `<cols>${larg.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${Math.max(6, w)}" customWidth="1"/>`).join("")}</cols>` : "";
  const ultima = `${coluna(Math.max(0, (linhas[0]?.length ?? 1) - 1))}${Math.max(1, linhas.length)}`;
  const congelar = linhas.length > 1 ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' : "";
  const filtro = linhas.length > 1 ? `<autoFilter ref="A1:${ultima}"/>` : "";
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${congelar}${cols}<sheetData>${rows.join("")}</sheetData>${filtro}</worksheet>`;
}

/**
 * A planilha com uma aba por tabela (a primeira linha de cada é o cabeçalho).
 * @param {Aba[]} abas @returns {Uint8Array}
 */
export function criarXlsx(abas) {
  const usados = new Set();
  const nomes = abas.map((a) => nomeDeAba(a.nome, usados));
  const tipos = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${abas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
  const livro = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${nomes.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets>${nomes
    .map((n, i) => (abas[i].linhas.length > 1 ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${esc(n).replace(/'/g, "''")}'!$A$1:$${coluna(Math.max(0, (abas[i].linhas[0]?.length ?? 1) - 1))}$${abas[i].linhas.length}</definedName>` : ""))
    .join("")
    .replace(/^(.+)$/, "<definedNames>$1</definedNames>")}</workbook>`;
  const livroRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${abas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${abas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
  const estilos = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  return criarZip([
    { nome: "[Content_Types].xml", dados: tipos },
    { nome: "_rels/.rels", dados: rels },
    { nome: "xl/workbook.xml", dados: livro },
    { nome: "xl/_rels/workbook.xml.rels", dados: livroRels },
    { nome: "xl/styles.xml", dados: estilos },
    ...abas.map((a, i) => ({ nome: `xl/worksheets/sheet${i + 1}.xml`, dados: folha(a.linhas) })),
  ]);
}
