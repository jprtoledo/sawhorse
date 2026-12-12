// O estado da marcenaria na sessão: a biblioteca, os móveis do documento e o móvel em
// edição. O painel (React) lê daqui e assina as mudanças.
import { avaliar, type Instancia, type Padrao, type Resultado } from "../core/engine.js";
import type { Ajuste } from "../core/biblioteca.js";
import type { DocStore } from "../../src/plugins/store";
import type { Entity, Xform } from "../../src/kernel/types";
import { nodesOf, solidsOf } from "../../src/plugins/model";
import { abrir, oficinaLocal, salvarOficina, type Biblioteca } from "./biblioteca";
import { construir, noDoMovel, type Ponte } from "./construir";
import { gravar, ler, LIXEIRA, nomeNo, UID, type Apagado, type Estado } from "./estado";
import { colisoes, type Colisao } from "./formas";
import { compraCompleta, type Compra } from "../core/compra.js";

export interface Vista {
  destacarFitas: boolean;
  ferragens: boolean;
  furacao: boolean;
  colisoes: boolean;
}
const VISTA = "marcenaria.vista";
function lerVista(): Vista {
  const padrao: Vista = { destacarFitas: true, ferragens: true, furacao: true, colisoes: true };
  try {
    return { ...padrao, ...(JSON.parse(localStorage.getItem(VISTA) ?? "{}") as Partial<Vista>) };
  } catch {
    return padrao;
  }
}
function gravarVista(v: Vista) {
  try {
    localStorage.setItem(VISTA, JSON.stringify(v));
  } catch {
    /* vale nesta sessão */
  }
}

/** O que se compra e como se corta (tamanho e preço das chapas, serra, fitas, embalagens, retalhos): da oficina, neste navegador. */
const COMPRA = "marcenaria.compra";
function lerCompra(): Compra {
  try {
    return compraCompleta(JSON.parse(localStorage.getItem(COMPRA) ?? "{}"));
  } catch {
    return compraCompleta({});
  }
}

export class Marcenaria {
  bib: Biblioteca | null = null;
  erro: string | null = null;
  estado: Estado = { seq: 0, mods: {} };
  /** O móvel em edição. */
  uid: string | null = null;
  /** O que se desenha além das peças (neste navegador). */
  vista = lerVista();
  /** Dados de compra e corte (neste navegador). */
  compra = lerCompra();
  ocupado: string | null = null;
  private ouvintes = new Set<() => void>();
  private versao = 0;
  private cache = new Map<string, { k: string; r: Resultado }>();

  constructor(
    readonly ponte: Ponte,
    readonly doc: () => DocStore,
  ) {}

  // ---- assinatura (useSyncExternalStore) ----
  assinar = (f: () => void) => {
    this.ouvintes.add(f);
    return () => void this.ouvintes.delete(f);
  };
  instantaneo = () => this.versao;
  mudou() {
    this.versao++;
    for (const f of this.ouvintes) f();
  }

  async iniciar() {
    try {
      this.bib = await abrir();
      if (!Object.keys(this.bib.catalogo.itens).length) this.erro = "A biblioteca está vazia: clone o repositório moveis-biblioteca em marcenaria/biblioteca.";
    } catch (e) {
      this.erro = `Não deu para abrir a biblioteca: ${e instanceof Error ? e.message : String(e)}`;
    }
    this.lerDocumento();
  }

  /** Outro documento aberto (ou novo): os móveis dele. */
  lerDocumento() {
    this.estado = ler(this.doc());
    this.cache.clear();
    // Móveis de antes da oficina por móvel: ficam com a oficina de agora.
    const antigos = Object.values(this.estado.mods).filter((r) => !r.oficina);
    if (antigos.length && this.bib) {
      for (const r of antigos) r.oficina = this.copiaOficina();
      this.salvar();
    }
    if (this.uid && !this.estado.mods[this.uid]) this.uid = null;
    this.mudou();
    void this.carregarModulos();
  }

  /** Carrega da biblioteca os módulos e submódulos que os móveis do documento usam. */
  private carregandoMods: Promise<void> | null = null;
  private faltando = new Set<string>();
  private carregarModulos() {
    this.carregandoMods ??= this.carregar().finally(() => (this.carregandoMods = null));
    return this.carregandoMods;
  }
  private async carregar() {
    if (!this.bib) return;
    const ids = Object.values(this.estado.mods).flatMap((r) => [r.inst.modulo, ...submodulosEscolhidos(r.inst)]);
    if (ids.every((id) => this.bib!.modulos[id] || this.faltando.has(id))) return;
    const falta = await this.bib.garantir(ids);
    for (const id of falta) this.faltando.add(id);
    if (falta.length) this.ponte.status(`Não estão na biblioteca: ${[...new Set(falta)].join(", ")}`, "warning");
    this.mudou();
  }

  /** O armazenamento do documento mudou por fora (outro documento aberto, um novo)? */
  sincronizar() {
    if (JSON.stringify(ler(this.doc())) !== JSON.stringify(this.estado)) this.lerDocumento();
    else if (!this.recuperarDaLixeira() && !this.mandarParaLixeira()) this.mudou();
    this.noModelo = new Set(Object.keys(this.estado.mods).filter((uid) => noDoMovel(this.ponte, uid)));
  }

  /** Os móveis que estavam no modelo na última sincronização. */
  private noModelo = new Set<string>();

  /** Guarda um registro na lixeira (só os LIXEIRA mais recentes ficam). */
  private paraLixeira(uid: string) {
    const reg = this.estado.mods[uid];
    if (!reg) return;
    const lixeira = { ...this.estado.lixeira, [uid]: { ...reg, em: Date.now() } };
    for (const [k] of Object.entries(lixeira).sort((a, b) => b[1].em - a[1].em).slice(LIXEIRA)) delete lixeira[k];
    this.estado.lixeira = lixeira;
    delete this.estado.mods[uid];
    if (this.uid === uid) this.uid = null;
  }

  /** Móveis cujas peças saíram do modelo por fora do painel (borracha, Ctrl+Y) vão para a lixeira. */
  private mandarParaLixeira(): boolean {
    if (this.ocupado) return false;
    const sumiram = [...this.noModelo].filter((uid) => this.estado.mods[uid] && !noDoMovel(this.ponte, uid));
    if (!sumiram.length) return false;
    for (const uid of sumiram) this.paraLixeira(uid);
    this.salvar();
    this.mudou();
    return true;
  }

  /** Móveis apagados cujas peças voltaram ao modelo (Ctrl+Z) voltam a ser móveis. */
  private recuperarDaLixeira(): boolean {
    const lixeira = this.estado.lixeira ?? {};
    const voltaram = Object.keys(lixeira).filter((uid) => !this.estado.mods[uid] && noDoMovel(this.ponte, uid));
    if (!voltaram.length) return false;
    for (const uid of voltaram) {
      const { em: _em, ...reg } = lixeira[uid];
      this.estado.mods[uid] = reg;
      delete lixeira[uid];
    }
    this.salvar();
    this.ponte.status(voltaram.length === 1 ? `${this.estado.mods[voltaram[0]].nome} voltou.` : `${voltaram.length} móveis voltaram.`, "info");
    this.mudou();
    return true;
  }

  /** Os móveis apagados, do mais recente ao mais antigo. */
  apagados(): [string, Apagado][] {
    return Object.entries(this.estado.lixeira ?? {}).sort((a, b) => b[1].em - a[1].em);
  }

  /** Põe de volta um móvel apagado, com a escolha que ele tinha, e o monta no modelo. */
  async restaurar(uid: string) {
    const a = this.estado.lixeira?.[uid];
    if (!a || !this.bib) return;
    const { em: _em, ...reg } = a;
    this.estado.mods[uid] = reg;
    delete this.estado.lixeira![uid];
    this.salvar();
    this.uid = uid;
    this.mudou();
    await this.carregarModulos();
    if (!noDoMovel(this.ponte, uid)) await this.montar(uid);
  }

  /** Esquece de vez um móvel apagado. */
  esquecer(uid: string) {
    if (!this.estado.lixeira?.[uid]) return;
    delete this.estado.lixeira[uid];
    this.salvar();
    this.mudou();
  }

  private salvar() {
    gravar(this.doc(), this.estado);
  }

  nomeDe(id: string) {
    return this.bib?.item(id)?.nome ?? this.bib?.modulos[id]?.nome ?? id;
  }

  // ---- resultados ----
  resultado(uid: string, inst?: Instancia): Resultado | null {
    const reg = this.estado.mods[uid];
    if (!reg || !this.bib) return null;
    const i = inst ?? reg.inst;
    if (!this.bib.modulos[i.modulo]) {
      void this.carregarModulos();
      return null;
    }
    // A chave inclui quantos módulos estão carregados: um submódulo que chegou depois muda o resultado.
    const k = `${Object.keys(this.bib.modulos).length}|${JSON.stringify(i)}|${JSON.stringify(reg.oficina ?? null)}`;
    if (!inst) {
      const ja = this.cache.get(uid);
      if (ja && ja.k === k) return ja.r;
    }
    try {
      const r = avaliar(this.bib.modulos, this.bib.fabricantes, i, { padrao: reg.oficina ?? this.copiaOficina() });
      if (!inst) this.cache.set(uid, { k, r });
      return r;
    } catch (e) {
      console.warn("[marcenaria]", e);
      return null;
    }
  }

  /** As medidas do móvel (mm). */
  medidas(uid: string, inst?: Instancia): { lenx: number; leny: number; lenz: number } {
    const reg = this.estado.mods[uid];
    const i = inst ?? reg?.inst;
    const m = (i && this.bib?.modulos[i.modulo]?.m) || {};
    const d = i?.dims ?? {};
    return { lenx: d.lenx ?? Number(m.lenx) ?? 0, leny: d.leny ?? Number(m.leny) ?? 0, lenz: d.lenz ?? Number(m.lenz) ?? 0 };
  }

  /** A medida que o módulo não deixa mudar ("profundidade", "altura"...). */
  travada(uid: string): string | null {
    const id = this.estado.mods[uid]?.inst.modulo;
    return (id && (this.bib?.modulos[id]?.desativar || this.bib?.item(id)?.trava)) || null;
  }

  // ---- inserir e editar ----
  async inserir(id: string, onde?: Xform) {
    if (!this.bib) return;
    const falta = await this.bib.garantir([id]);
    if (falta.includes(id)) {
      this.ponte.status(`${id} não está na biblioteca.`, "error");
      return;
    }
    this.estado.seq += 1;
    const uid = `mv${this.estado.seq}`;
    this.estado.mods[uid] = { inst: { modulo: id }, nome: this.nomeDe(id), oficina: this.copiaOficina() };
    this.salvar();
    this.uid = uid;
    await this.montar(uid, onde);
  }

  /**
   * Um móvel igual a outro (a mesma escolha: medidas, opções, vãos, a oficina dele), posto ao
   * lado dele, 100 mm depois da largura, na direção em que ele está girado.
   */
  async duplicar(uid: string) {
    const reg = this.estado.mods[uid];
    if (!reg) return;
    const no = noDoMovel(this.ponte, uid);
    let onde: Xform | undefined;
    if (no) {
      const L = no.transform.linear;
      const largura = (Number(this.resultado(uid)?.niveis[""]?.m.lenx) || 0) + 100;
      // linear é por linhas: o x do móvel é a primeira coluna.
      const t = no.transform.translation;
      onde = { linear: L, translation: [t[0] + L[0][0] * largura * 0.001, t[1] + L[1][0] * largura * 0.001, t[2] + L[2][0] * largura * 0.001] };
    }
    this.estado.seq += 1;
    const novo = `mv${this.estado.seq}`;
    this.estado.mods[novo] = JSON.parse(JSON.stringify(reg));
    this.salvar();
    this.uid = novo;
    await this.montar(novo, onde);
  }

  /** Muda a escolha de um móvel e refaz. */
  async alterar(uid: string, f: (inst: Instancia) => void) {
    const reg = this.estado.mods[uid];
    if (!reg) return;
    f(reg.inst);
    this.salvar();
    await this.montar(uid);
  }

  /**
   * Muda a escolha num nível do móvel: o principal ("") ou um submódulo de vão ou frente
   * ("inferior_1/", "coluna_1.frente_total/"). Os submódulos padrão do caminho passam a ser
   * escolhas explícitas, para guardar o que for mudado neles.
   */
  async alterarEm(uid: string, caminho: string, f: (no: Instancia) => void) {
    const r = this.resultado(uid);
    await this.alterar(uid, (inst) => {
      const no = noEm(inst, caminho, r);
      if (no) f(no);
    });
  }

  /** Refaz um móvel no modelo (ou monta, se não está lá). */
  async montar(uid: string, onde?: Xform) {
    const reg = this.estado.mods[uid];
    if (!reg || !this.bib) return;
    await this.bib.garantir([reg.inst.modulo, ...submodulosEscolhidos(reg.inst)]);
    const r = this.resultado(uid);
    if (!r) {
      this.ponte.status(`Não deu para calcular ${reg.nome}.`, "error");
      return;
    }
    this.ocupado = `Montando ${reg.nome}…`;
    this.mudou();
    try {
      await this.ponte.settled();
      const T = noDoMovel(this.ponte, uid) ? undefined : onde;
      const v = this.vista;
      const id = await construir(this.ponte, uid, reg.nome, nomeNo(this.estado, uid), r, {
        destacarFitas: v.destacarFitas,
        ferragens: v.ferragens,
        furacao: v.furacao,
        colisoes: v.colisoes ? colisoes(r) : null,
        transformacao: T,
      });
      if (id >= 0) this.ponte.select([{ kind: "node", node: id } as Entity]);
      const ferr = r.ferragens.reduce((s, f) => s + (f.unidade === "mm" ? 1 : f.quantidade), 0);
      this.ponte.status(`${reg.nome}: ${r.pecas.length} peças, ${r.furos.filter((f) => f.peca).length} furos, ${ferr} ferragens.`, "info");
    } catch (e) {
      this.ponte.status(`Não deu para montar ${reg.nome}: ${e instanceof Error ? e.message : String(e)}`, "error");
    } finally {
      this.ocupado = null;
      this.mudou();
    }
  }

  async remover(uid: string) {
    const no = noDoMovel(this.ponte, uid);
    // A escolha vai para a lixeira antes de as peças saírem: o Ctrl+Z traz as peças de volta e
    // sincronizar() devolve a escolha (o armazenamento do documento não entra no desfazer).
    this.paraLixeira(uid);
    this.salvar();
    if (no) await this.ponte.applyBatch("Apagar móvel", [{ op: "delete_node", node: no.id }], "Marcenaria");
    if (this.uid === uid) this.uid = null;
    this.mudou();
  }

  // ---- seleção ----
  /** O móvel de uma entidade (face, sólido, instância): sobe a árvore até "[mvN]". */
  uidDe(e: Entity | null | undefined): string | null {
    if (!e) return null;
    const state = this.ponte.scene()?.state ?? null;
    const nos = new Map(nodesOf(state).map((n) => [n.id, n]));
    let at: number | null = null;
    if (e.kind === "node") at = e.node;
    else if (e.kind === "object" || e.kind === "face") {
      const obj = e.object;
      at = solidsOf(state).find((s) => s.id === obj)?.parent ?? null;
    }
    while (at !== null) {
      const n = nos.get(at);
      if (!n) break;
      const m = UID.exec(n.name ?? "");
      if (m && this.estado.mods[m[1]]) return m[1];
      at = n.parent;
    }
    return null;
  }

  selecionar(uid: string | null) {
    if (this.uid === uid) return;
    this.uid = uid;
    this.mudou();
  }

  /** As colisões de um móvel (guardadas por resultado). */
  colisoesDe(uid: string): Colisao[] {
    const r = this.resultado(uid);
    if (!r) return [];
    let c = this.colCache.get(r);
    if (!c) this.colCache.set(r, (c = colisoes(r)));
    return c;
  }
  private colCache = new WeakMap<Resultado, Colisao[]>();

  /** Muda o que se desenha. Ligar ou desligar um desenho refaz os móveis; mostrar ou esconder só troca a camada. */
  async definirVista(v: Partial<Vista>) {
    const antes = this.vista;
    this.vista = { ...antes, ...v };
    gravarVista(this.vista);
    this.mudou();
    const refazer = (["ferragens", "furacao", "colisoes", "destacarFitas"] as const).some((k) => k in v && v[k] !== antes[k]);
    if (refazer) for (const uid of Object.keys(this.estado.mods)) if (noDoMovel(this.ponte, uid)) await this.montar(uid);
  }

  /** Mostra ou esconde uma camada no modelo. */
  async camada(tag: string, visivel: boolean) {
    try {
      await this.ponte.applyBatch(visivel ? `Mostrar ${tag}` : `Esconder ${tag}`, [{ op: "set_tag_visible", tag, visible: visivel }], "Marcenaria");
    } catch (e) {
      this.ponte.status(e instanceof Error ? e.message : String(e), "warning");
    }
    this.mudou();
  }

  /** A camada está visível no modelo? */
  camadaVisivel(tag: string): boolean {
    return this.ponte.scene()?.state.tags?.[tag] !== false;
  }

  // ---- compra ----
  /** Muda os dados de compra (um objeto novo: o painel recalcula o encaixe). */
  definirCompra(mudar: (c: Compra) => Compra) {
    this.compra = compraCompleta(mudar(structuredClone(this.compra)));
    try {
      localStorage.setItem(COMPRA, JSON.stringify(this.compra));
    } catch {
      /* vale nesta sessão */
    }
    this.mudou();
  }

  // ---- oficina ----
  /** O que foi mudado na aba Oficina (neste navegador). */
  oficina(): Ajuste {
    return oficinaLocal();
  }
  /** Muda o padrão da oficina: vale para os móveis inseridos daqui em diante. */
  definirOficina(a: Ajuste) {
    salvarOficina(a);
    this.mudou();
  }
  /** O padrão da oficina agora (ajustes/oficina.json com o deste navegador por cima), como cópia. */
  copiaOficina(): Padrao {
    const arq = this.bib?.oficina ?? {};
    const loc = oficinaLocal();
    return JSON.parse(JSON.stringify({ parametros: { ...arq.parametros, ...loc.parametros }, materiais: { ...arq.materiais, ...loc.materiais } })) as Padrao;
  }
  /** As opções em que a oficina de um móvel difere do padrão de agora. */
  diferencasOficina(uid: string): string[] {
    const a = this.estado.mods[uid]?.oficina ?? {};
    const b = this.copiaOficina();
    const out: string[] = [];
    for (const g of ["parametros", "materiais"] as const) {
      const x = a[g] ?? {};
      const y = b[g] ?? {};
      for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) if (JSON.stringify(x[k]) !== JSON.stringify(y[k])) out.push(k);
    }
    return out;
  }
  /** Troca a oficina do móvel pelo padrão de agora (o que foi mudado no próprio móvel fica) e refaz. */
  async usarOficinaAtual(uid: string) {
    const reg = this.estado.mods[uid];
    if (!reg) return;
    reg.oficina = this.copiaOficina();
    this.salvar();
    this.cache.delete(uid);
    this.mudou();
    if (noDoMovel(this.ponte, uid)) await this.montar(uid);
  }

}

/**
 * O nó da instância num caminho ("interna_1/coluna_1.frente_total/"), criando no caminho os
 * submódulos padrão que ainda não foram escolhidos explicitamente. null: vão ou frente vazio.
 */
export function noEm(raiz: Instancia, caminho: string, r: Resultado | null): Instancia | null {
  let no = raiz;
  let feito = "";
  for (const seg of caminho.split("/").filter(Boolean)) {
    if (seg.includes(".")) {
      const [gn, obs] = seg.split(".");
      no.grupos ??= {};
      no.grupos[gn] ??= {};
      no.grupos[gn].frentes ??= {};
      const frentes = no.grupos[gn].frentes!;
      if (frentes[obs] === undefined) {
        const ocupado = r?.grupos.find((x) => x.caminho === feito && x.nome === gn)?.frentes.find((f) => f.obs === obs)?.ocupado;
        if (!ocupado) return null;
        frentes[obs] = { modulo: ocupado };
      }
      const prox = frentes[obs];
      if (!prox) return null;
      no = prox;
    } else {
      no.vaos ??= {};
      if (no.vaos[seg] === undefined) {
        const ocupado = r?.vaos.find((v) => v.caminho === feito && v.nome === seg)?.ocupado;
        if (!ocupado) return null;
        no.vaos[seg] = { modulo: ocupado };
      }
      const prox = no.vaos[seg];
      if (!prox) return null;
      no = prox;
    }
    feito += `${seg}/`;
  }
  return no;
}

/** Os submódulos escolhidos à mão numa instância (para carregar antes de avaliar). */
export function submodulosEscolhidos(i: Instancia): string[] {
  const out: string[] = [];
  for (const v of Object.values(i.vaos ?? {})) if (v) out.push(v.modulo, ...submodulosEscolhidos(v));
  for (const g of Object.values(i.grupos ?? {})) for (const f of Object.values(g.frentes ?? {})) if (f) out.push(f.modulo, ...submodulosEscolhidos(f));
  return out;
}
