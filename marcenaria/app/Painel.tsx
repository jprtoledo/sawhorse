// O painel Marcenaria (aba no painel da direita):
//   Adicionar: a biblioteca, com capas, categorias e busca;
//   Móvel: o móvel escolhido, por níveis (o principal e cada submódulo de vão ou frente):
//          medidas, vãos (com o desenho de frente), frentes, todas as opções do nível (as da
//          oficina vêm com o valor padrão dela e podem mudar só neste móvel), chapas e fitas,
//          ferragens, colisões, visualização e peças;
//   Oficina: o molde (fitas, dispositivos, folgas, fundo, rodapé...) que cada móvel copia
//            ao ser inserido;
//   Plano de Corte: a compra (chapas, fitas e ferragens, com embalagens e custo), as chapas
//            cortadas (o encaixe das peças), peças, furação, usinagens e colisões, cada um
//            explicado, com a planilha (CSV) de cada, tudo num .xlsx ou num zip, e o desenho das
//            chapas para imprimir.
import { useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { texto, type AjustePeca, type Caixa, type Instancia, type Resultado } from "../core/engine.js";
import { calc } from "../core/expr.js";
import { csv, tabColisoes, tabCorte, tabFuracao, tabUsinagens, furacaoPorPeca, listaDeCompras, nomeAcabamento, planoDeCorte, usinagensPorPeca, type FuroLocal } from "../core/plano.js";
import { chapaDe, custoTotal, encaixeDoPlano, ferragensDoPlano, fitasDoPlano, htmlChapas, svgChapa, tabChapas, tabCompra, type Compra, type EncaixeMaterial, type PecaChapa } from "../core/compra.js";
import { criarZip } from "../core/zip.js";
import { criarXlsx } from "../core/xlsx.js";
import { cortecloud } from "../core/cortecloud.js";
import { urlImagem } from "./biblioteca";
import { noEm, type Marcenaria } from "./controle";
import { TAGS } from "./formas";
import { noDoMovel } from "./construir";
import { nomeNo } from "./estado";
import "./marcenaria.css";

type Aba = "adicionar" | "movel" | "oficina" | "plano";

const semAcento = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const mm = (n: number) => (Math.round(n * 10) / 10).toLocaleString("pt-BR");

export function PainelMarcenaria({ ctl }: { ctl: Marcenaria }) {
  useSyncExternalStore(ctl.assinar, ctl.instantaneo);
  const [aba, setAba] = useState<Aba>("adicionar");
  const abaReal = aba === "movel" && !ctl.uid ? "adicionar" : aba;
  if (ctl.erro) return <p className="mc-aviso">{ctl.erro}</p>;
  if (!ctl.bib) return <p className="note">Abrindo a biblioteca…</p>;
  return (
    <div className="mc">
      <div className="mc-abas" role="tablist">
        {(
          [
            ["adicionar", "Adicionar"],
            ["movel", "Móvel"],
            ["oficina", "Oficina"],
            ["plano", "Plano de Corte"],
          ] as [Aba, string][]
        ).map(([id, rot]) => (
          <button key={id} type="button" role="tab" aria-selected={abaReal === id} disabled={id === "movel" && !ctl.uid} onClick={() => setAba(id)}>
            {rot}
          </button>
        ))}
      </div>
      {ctl.ocupado ? <p className="note">{ctl.ocupado}</p> : null}
      {abaReal === "adicionar" ? <Adicionar ctl={ctl} depois={() => setAba("movel")} /> : null}
      {abaReal === "movel" && ctl.uid ? <Movel ctl={ctl} uid={ctl.uid} /> : null}
      {abaReal === "oficina" ? <Oficina ctl={ctl} /> : null}
      {abaReal === "plano" ? <PlanoDeCorte ctl={ctl} /> : null}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------

/** A lixeira: os móveis apagados, com a escolha que tinham. */
function Apagados({ ctl, depois }: { ctl: Marcenaria; depois: () => void }) {
  const lista = ctl.apagados();
  if (!lista.length) return null;
  const quando = (ms: number) => new Date(ms).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  return (
    <Secao titulo={`Apagados recentemente (${lista.length})`}>
      <p className="note">Volta com tudo o que estava escolhido (medidas, opções, vãos, a oficina dele). Logo depois de apagar, Ctrl+Z também traz o móvel de volta.</p>
      <table className="mc-tabela">
        <tbody>
          {lista.map(([uid, a]) => (
            <tr key={uid}>
              <td>
                {a.nome}
                <br />
                <small>apagado {quando(a.em)}</small>
              </td>
              <td className="mc-num">
                <button type="button" className="mc-ir" disabled={!!ctl.ocupado} onClick={() => void ctl.restaurar(uid).then(depois)}>
                  Restaurar
                </button>{" "}
                <button type="button" className="mc-ir" title="Esquecer de vez" onClick={() => ctl.esquecer(uid)}>
                  ✕
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Secao>
  );
}

function Adicionar({ ctl, depois }: { ctl: Marcenaria; depois: () => void }) {
  const bib = ctl.bib!;
  const [busca, setBusca] = useState("");
  const [cat, setCat] = useState("");
  const [sub, setSub] = useState("");
  const [testes, setTestes] = useState(false);
  const itens = useMemo(() => {
    const q = semAcento(busca.trim());
    return Object.entries(bib.catalogo.itens)
      .filter(([, it]: [string, any]) => it.tipo === "modulo" && (testes || !it.emTeste))
      .filter(([, it]: [string, any]) => !cat || it.categoria === cat)
      .filter(([, it]: [string, any]) => !sub || (it.sub ?? "").startsWith(sub))
      .filter(([id, it]: [string, any]) => !q || semAcento(`${it.nome} ${it.descricao ?? ""} ${it.palavras ?? ""} ${id}`).includes(q))
      .sort((a: [string, any], b: [string, any]) => a[1].nome.localeCompare(b[1].nome));
  }, [bib, busca, cat, sub, testes]);
  const categorias = bib.catalogo.categorias as { nome: string; subcategorias: string[] }[];
  const subs = categorias.find((c) => c.nome === cat)?.subcategorias ?? [];
  return (
    <div>
      <input className="mc-busca" type="search" placeholder="Buscar (balcão, gaveta, nicho…)" value={busca} onChange={(e) => setBusca(e.target.value)} />
      <div className="mc-linha">
        <select
          value={cat}
          onChange={(e) => {
            setCat(e.target.value);
            setSub("");
          }}
        >
          <option value="">Todas as categorias</option>
          {categorias.map((c) => (
            <option key={c.nome}>{c.nome}</option>
          ))}
        </select>
        {subs.length ? (
          <select value={sub} onChange={(e) => setSub(e.target.value)}>
            <option value="">Todas</option>
            {subs.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        ) : null}
      </div>
      <label className="mc-check">
        <input type="checkbox" checked={testes} onChange={(e) => setTestes(e.target.checked)} /> Mostrar módulos em teste
      </label>
      <Apagados ctl={ctl} depois={depois} />
      <p className="note">{itens.length} móveis. Clique para pôr no modelo.</p>
      <div className="mc-grade">
        {itens.map(([id, it]: [string, any]) => (
          <button
            key={id}
            type="button"
            className="mc-cartao"
            title={it.descricao ?? it.nome}
            disabled={!!ctl.ocupado}
            onClick={() => {
              void ctl.inserir(id).then(depois);
            }}
          >
            {it.imagem ? <img src={urlImagem(it.imagem)!} alt="" loading="lazy" /> : <span className="mc-semimg" />}
            <span>{it.nome}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------

function Movel({ ctl, uid }: { ctl: Marcenaria; uid: string }) {
  const bib = ctl.bib!;
  const reg = ctl.estado.mods[uid];
  const r = ctl.resultado(uid);
  const [caminho, setCaminho] = useState("");
  // Outro móvel escolhido (ou o nível sumiu): volta ao principal.
  const [doUid, setDoUid] = useState(uid);
  if (doUid !== uid) {
    setDoUid(uid);
    setCaminho("");
  }
  if (!r) return ctl.bib?.modulos[reg.inst.modulo] ? <p className="mc-aviso">Não deu para calcular este móvel.</p> : <p className="note">Carregando o módulo da biblioteca…</p>;
  const nivel = r.niveis[caminho] ?? r.niveis[""];
  const alvo = r.niveis[caminho] ? caminho : "";
  const def = bib.modulos[nivel.modulo];
  if (!def) return <p className="mc-aviso">O módulo {nivel.modulo} não está na biblioteca.</p>;
  const noModelo = !!noDoMovel(ctl.ponte, uid);
  const vivos = Object.keys(ctl.estado.mods);
  const prefs = bib.preferencias.parametros as Record<string, any>;
  const no = noEm(JSON.parse(JSON.stringify(reg.inst)) as Instancia, alvo, r);
  const alterarAqui = (f: (no: Instancia) => void) => void ctl.alterarEm(uid, alvo, f);

  // A trilha: o principal e cada submódulo até o nível.
  const trilha: { caminho: string; titulo: string }[] = [{ caminho: "", titulo: reg.nome }];
  let feito = "";
  for (const seg of alvo.split("/").filter(Boolean)) {
    const pai = feito;
    feito += `${seg}/`;
    let titulo = seg;
    if (seg.includes(".")) {
      const [gn, obs] = seg.split(".");
      const f = r.grupos.find((g) => g.caminho === pai && g.nome === gn)?.frentes.find((x) => x.obs === obs);
      if (f) titulo = `${f.titulo}: ${ctl.nomeDe(f.ocupado ?? "")}`;
    } else {
      const v = r.vaos.find((x) => x.caminho === pai && x.nome === seg);
      if (v) titulo = `${v.titulo}: ${ctl.nomeDe(v.ocupado ?? "")}`;
    }
    trilha.push({ caminho: feito, titulo });
  }

  const vaos = r.vaos.filter((v) => v.caminho === alvo);
  const grupos = r.grupos.filter((g) => g.caminho === alvo);
  // As peças deste nível (para o desenho de frente).
  const pecasNivel = r.pecas.filter((p) => p.chave.startsWith(alvo) && !p.chave.slice(alvo.length).includes("/"));

  // As opções deste nível (todas as visíveis agora; as da oficina já vêm com o valor dela).
  const d = nivel.d;
  const m = nivel.m;
  const porCat = new Map<string, [string, any][]>();
  for (const [k, D] of Object.entries<any>(def.d ?? {})) {
    if (oculto(D, d, m, bib.fabricantes)) continue;
    const cat = texto(D.categoria) || "Outros";
    if (!porCat.has(cat)) porCat.set(cat, []);
    porCat.get(cat)!.push([k, D]);
  }
  const cats = [...porCat.keys()].sort((a, b) => +(b === "Básicas") - +(a === "Básicas"));

  return (
    <div>
      {vivos.length > 1 ? (
        <select className="mc-escolha" value={uid} onChange={(e) => ctl.selecionar(e.target.value)}>
          {vivos.map((u) => (
            <option key={u} value={u}>
              {nomeNo(ctl.estado, u)}
            </option>
          ))}
        </select>
      ) : null}
      <div className="mc-cabeca">
        {bib.item(reg.inst.modulo)?.imagem ? <img src={urlImagem(bib.item(reg.inst.modulo).imagem)!} alt="" /> : null}
        <div>
          <input
            className="mc-nome"
            value={reg.nome}
            onChange={(e) => {
              reg.nome = e.target.value;
              ctl.mudou();
            }}
            onBlur={() => void ctl.alterar(uid, () => undefined)}
          />
          <small>
            {nomeNo(ctl.estado, uid)} · {r.pecas.length} peças · {r.furos.filter((f) => f.peca).length} furos · {r.ferragens.reduce((s, f) => s + (f.unidade === "mm" ? 1 : f.quantidade), 0)} ferragens
          </small>
        </div>
      </div>
      {!noModelo ? (
        <p className="mc-aviso">
          Este móvel não está no modelo (apagado ou desfeito).{" "}
          <button type="button" onClick={() => void ctl.montar(uid)}>
            Montar de novo
          </button>
        </p>
      ) : null}

      {trilha.length > 1 ? (
        <nav className="mc-trilha">
          {trilha.map((t, i) => (
            <span key={t.caminho}>
              {i ? " › " : ""}
              {i === trilha.length - 1 ? (
                <b>{t.titulo}</b>
              ) : (
                <button type="button" onClick={() => setCaminho(t.caminho)}>
                  {t.titulo}
                </button>
              )}
            </span>
          ))}
        </nav>
      ) : null}

      {!alvo ? (
        <Secao titulo="Medidas" aberta>
          {(
            [
              ["lenx", "Largura", "largura"],
              ["lenz", "Altura", "altura"],
              ["leny", "Profundidade", "profundidade"],
            ] as const
          ).map(([k, rot, palavra]) => (
            <label className="mc-campo" key={k}>
              <span>{rot}</span>
              <NumeroMm
                valor={ctl.medidas(uid)[k]}
                desativado={(ctl.travada(uid) ?? "").includes(palavra)}
                aoMudar={(v) =>
                  void ctl.alterar(uid, (i) => {
                    i.dims = { ...i.dims, [k]: v };
                  })
                }
              />
            </label>
          ))}
          {ctl.travada(uid) ? <p className="note">A {ctl.travada(uid)} é fixa neste módulo.</p> : null}
        </Secao>
      ) : (
        <p className="note">
          {ctl.nomeDe(nivel.modulo)}: ocupa o espaço do vão ({mm(Number(m.lenx))} × {mm(Number(m.lenz))} × {mm(Number(m.leny))} mm). Os valores "herdado" vêm do móvel onde ele está e os "da oficina" do padrão geral, até serem mudados aqui.
        </p>
      )}

      {vaos.length ? (
        <Secao titulo={`Vãos (${vaos.length})`} aberta>
          <DesenhoVaos pecas={pecasNivel.map((p) => p.caixa)} vaos={vaos} aoEscolher={(v) => v.ocupado && setCaminho(`${alvo}${v.nome}/`)} nomeDe={(id) => ctl.nomeDe(id)} />
          {vaos.map((v, i) => (
            <div className="mc-vao" key={v.nome}>
              <label className="mc-campo">
                <span>
                  {i + 1}. {v.titulo} <small>{mm(v.caixa.lenx)} × {mm(v.caixa.lenz)}</small>
                </span>
                <select
                  value={v.ocupado ?? ""}
                  onChange={(e) =>
                    alterarAqui((n) => {
                      n.vaos = { ...n.vaos, [v.nome]: e.target.value ? { modulo: e.target.value } : null };
                    })
                  }
                >
                  <option value="">(vazio)</option>
                  {submodulos(ctl, v.tipo, v.ocupado).map(([id, nome]) => (
                    <option key={id} value={id}>
                      {nome}
                    </option>
                  ))}
                </select>
              </label>
              {v.ocupado ? (
                <button type="button" className="mc-ir" onClick={() => setCaminho(`${alvo}${v.nome}/`)}>
                  Ajustar {ctl.nomeDe(v.ocupado).toLowerCase()} →
                </button>
              ) : null}
            </div>
          ))}
        </Secao>
      ) : null}

      {grupos.length ? (
        <Secao titulo="Frentes" aberta>
          {grupos.map((g) => (
            <div key={g.nome}>
              <label className="mc-campo">
                <span>{g.nome.replace(/_/g, " ")}</span>
                <select
                  value={g.variante ?? ""}
                  onChange={(e) =>
                    alterarAqui((n) => {
                      n.grupos = { ...n.grupos, [g.nome]: { variante: e.target.value || null, frentes: {} } };
                    })
                  }
                >
                  <option value="">(sem frentes)</option>
                  {g.variantes.map((v) => (
                    <option key={v.nome} value={v.nome}>
                      {v.titulo}
                    </option>
                  ))}
                </select>
              </label>
              {g.frentes.map((f) => (
                <div className="mc-vao mc-sub" key={f.obs}>
                  <label className="mc-campo">
                    <span>{f.titulo}</span>
                    <select
                      value={f.ocupado ?? ""}
                      onChange={(e) =>
                        alterarAqui((n) => {
                          const gi = { ...n.grupos?.[g.nome] };
                          gi.frentes = { ...gi.frentes, [f.obs]: e.target.value ? { modulo: e.target.value } : null };
                          n.grupos = { ...n.grupos, [g.nome]: gi };
                        })
                      }
                    >
                      <option value="">(sem frente)</option>
                      {submodulos(ctl, "externo", f.ocupado).map(([id, nome]) => (
                        <option key={id} value={id}>
                          {nome}
                        </option>
                      ))}
                    </select>
                  </label>
                  {f.ocupado ? (
                    <button type="button" className="mc-ir" onClick={() => setCaminho(`${alvo}${g.nome}.${f.obs}/`)}>
                      Ajustar {ctl.nomeDe(f.ocupado).toLowerCase()} →
                    </button>
                  ) : null}
                </div>
              ))}
            </div>
          ))}
        </Secao>
      ) : null}

      {cats.map((cat) => (
        <Secao key={cat} titulo={`${cat} (${porCat.get(cat)!.length})`} aberta={cat === "Básicas" || cats.length === 1}>
          {porCat.get(cat)!.map(([k, D]) => {
            const proprio = !!no?.params && Object.prototype.hasOwnProperty.call(no.params, k);
            return (
              <Parametro
                key={k}
                D={D}
                valor={d[k]}
                alterado={proprio}
                herdado={proprio ? undefined : alvo && D.heranca ? "herdado" : prefs[k]?.preferencia ? "da oficina" : undefined}
                aoMudar={(v) =>
                  alterarAqui((n) => {
                    n.params = { ...n.params, [k]: v };
                  })
                }
                aoVoltar={() =>
                  alterarAqui((n) => {
                    if (n.params) delete n.params[k];
                  })
                }
              />
            );
          })}
        </Secao>
      ))}
      {!cats.length ? <p className="note">Este nível não tem opções.</p> : null}

      {!alvo ? <Materiais ctl={ctl} uid={uid} def={def} /> : null}
      {!alvo ? <OficinaDoMovel ctl={ctl} uid={uid} /> : null}
      {!alvo ? <Ferragens r={r} /> : null}
      {!alvo ? <Colisoes ctl={ctl} uid={uid} /> : null}
      {!alvo ? <Visualizacao ctl={ctl} /> : null}
      <AjustarPecas r={r} caminho={alvo} ajustes={no?.pecas ?? {}} aoMudar={(nome, aj) => alterarAqui((n) => {
        const todos = { ...n.pecas };
        if (aj && Object.keys(aj).length) todos[nome] = aj;
        else delete todos[nome];
        if (Object.keys(todos).length) n.pecas = todos;
        else delete n.pecas;
      })} />
      <Resumo r={r} caminho={alvo} />
      {alvo ? (
        <button type="button" className="mc-ir" onClick={() => setCaminho("")}>
          ← Voltar para {reg.nome}
        </button>
      ) : (
        <div className="mc-linha">
          <button type="button" onClick={() => void ctl.montar(uid)}>
            Refazer no modelo
          </button>
          <button type="button" disabled={!!ctl.ocupado} onClick={() => void ctl.duplicar(uid)}>
            Duplicar
          </button>
          <button type="button" onClick={() => void ctl.remover(uid)}>
            Apagar móvel
          </button>
        </div>
      )}
    </div>
  );
}

/** Chapas e fitas por aplicação (corpo, prateleira, fundo...): espessura e acabamento. Os submódulos usam as mesmas. */
function Materiais({ ctl, uid, def }: { ctl: Marcenaria; uid: string; def: any }) {
  const reg = ctl.estado.mods[uid];
  const m = { ...(def.m || {}), ...(reg.inst.materiais || {}) };
  const acabamentos = useMemo(() => {
    const s = new Set<string>();
    for (const md of Object.values<any>(ctl.bib!.modulos)) for (const [k, v] of Object.entries<any>(md.m ?? {})) if (k.startsWith("textura_chapa_") && typeof v === "string") s.add(nomeAcabamento(v));
    return [...s].sort();
  }, [ctl.bib]);
  const mudar = (vals: Record<string, unknown>) =>
    void ctl.alterar(uid, (i) => {
      i.materiais = { ...i.materiais, ...vals };
    });
  return (
    <Secao titulo="Chapas e fitas">
      <datalist id="mc-acabamentos">
        {acabamentos.map((a) => (
          <option key={a} value={a} />
        ))}
      </datalist>
      {Object.entries<any>(def.c ?? {}).map(([apl, C]) => {
        const nome = texto(C.nome) || apl;
        const esp = m[`espessura_chapa_${apl}`];
        const espessuras = [...new Set([esp, ...(C.espessuras?.mm ?? [])])].filter((v) => v !== undefined);
        const fita = def.f?.[apl];
        const ef = m[`espessura_fita_${apl}`];
        return (
          <div key={apl} className="mc-material">
            <b>{nome}</b>
            <label className="mc-campo">
              <span>Chapa</span>
              <select value={String(esp)} onChange={(e) => mudar({ [`espessura_chapa_${apl}`]: Number(e.target.value) })}>
                {espessuras.map((v) => (
                  <option key={v} value={String(v)}>
                    {String(v).replace(".", ",")} mm
                  </option>
                ))}
              </select>
            </label>
            <label className="mc-campo">
              <span>Acabamento</span>
              <input
                list="mc-acabamentos"
                defaultValue={nomeAcabamento(m[`textura_chapa_${apl}`] ?? null)}
                key={String(m[`textura_chapa_${apl}`])}
                onBlur={(e) => {
                  const t = e.target.value.trim();
                  if (!t || t === nomeAcabamento(m[`textura_chapa_${apl}`] ?? null)) return;
                  // A fita acompanha o acabamento da chapa.
                  mudar({ [`textura_chapa_${apl}`]: t, ...(fita ? { [`textura_fita_${apl}`]: t } : {}) });
                }}
              />
            </label>
            {fita ? (
              <label className="mc-campo">
                <span>Fita</span>
                <select value={String(ef)} onChange={(e) => mudar({ [`espessura_fita_${apl}`]: Number(e.target.value) })}>
                  {[...new Set([ef, ...(fita.espessuras ?? [])])]
                    .filter((v) => v !== undefined)
                    .map((v) => (
                      <option key={v} value={String(v)}>
                        {String(v).replace(".", ",")} mm
                      </option>
                    ))}
                </select>
              </label>
            ) : null}
          </div>
        );
      })}
      <p className="note">O acabamento dá nome e cor ao material no modelo e no plano de corte ("Branco 15mm"). Vale também para os submódulos.</p>
    </Secao>
  );
}

/** A oficina guardada no móvel e o que mudou no padrão desde então. */
function OficinaDoMovel({ ctl, uid }: { ctl: Marcenaria; uid: string }) {
  const dif = ctl.diferencasOficina(uid);
  const prefs = ctl.bib!.preferencias.parametros as Record<string, any>;
  const nome = (k: string) => texto(prefs[k]?.nome) || k.replace(/_/g, " ");
  return (
    <Secao titulo={dif.length ? `Oficina deste móvel (${dif.length} diferente${dif.length === 1 ? "" : "s"} do padrão)` : "Oficina deste móvel"}>
      <p className="note">
        Este móvel guardou o padrão da oficina de quando foi inserido: as opções marcadas "da oficina" vêm dessa cópia, e mudar a aba Oficina depois não mexe nele.
        {dif.length ? " O padrão de agora difere em:" : " Ela é igual ao padrão de agora."}
      </p>
      {dif.length ? (
        <>
          <ul className="mc-lista">
            {dif.map((k) => (
              <li key={k}>{nome(k)}</li>
            ))}
          </ul>
          <button type="button" className="mc-ir" onClick={() => void ctl.usarOficinaAtual(uid)}>
            Usar o padrão de agora neste móvel
          </button>
          <p className="note">O que você mudou no próprio móvel continua como está.</p>
        </>
      ) : null}
    </Secao>
  );
}

function Ferragens({ r }: { r: Resultado }) {
  const itens = listaDeCompras([{ prefixo: "", resultado: r }]);
  return (
    <Secao titulo={`Ferragens (${itens.length} itens)`}>
      {itens.length ? (
        <table className="mc-tabela">
          <tbody>
            {itens.map((i) => (
              <tr key={i.id}>
                <td className="mc-num">{i.unidade === "mm" ? `${mm(i.quantidade / 1000)} m` : i.quantidade}</td>
                <td>{i.item}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="note">Nenhuma ferragem.</p>
      )}
    </Secao>
  );
}

const TIPO_COLISAO = { ferragens: "Ferragem × ferragem", furos: "Furo × furo", pecas: "Peça × peça" } as const;

function Colisoes({ ctl, uid }: { ctl: Marcenaria; uid: string }) {
  const cs = ctl.colisoesDe(uid);
  return (
    <Secao titulo={cs.length ? `⚠ Colisões (${cs.length})` : "Colisões (nenhuma)"} aberta={cs.length > 0}>
      <p className="note">
        Ferragens que ocupam o mesmo espaço, furos de juntas diferentes que se cruzam na mesma peça e peças sobrepostas (fora encaixes como o fundo no rasgo).
        {ctl.vista.colisoes ? " No modelo, cada uma tem um cubo vermelho (camada Móvel · Colisões)." : ""}
      </p>
      {(["ferragens", "furos", "pecas"] as const).map((t) => {
        const lista = cs.filter((c) => c.tipo === t);
        if (!lista.length) return null;
        return (
          <div key={t}>
            <b>
              {TIPO_COLISAO[t]} ({lista.length})
            </b>
            <ul className="mc-lista">
              {lista.map((c, i) => (
                <li key={i}>
                  {c.a} <span className="mc-x">×</span> {c.b}
                  {c.peca ? <small> · na peça {c.peca}</small> : null}
                  {c.profundidade ? <small> · {mm(c.profundidade)} mm</small> : null}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </Secao>
  );
}

function Visualizacao({ ctl }: { ctl: Marcenaria }) {
  const v = ctl.vista;
  const linha = (chave: "ferragens" | "furacao" | "colisoes", rot: string, tag: string) => (
    <div className="mc-vista" key={chave}>
      <label className="mc-check">
        <input type="checkbox" checked={v[chave]} onChange={(e) => void ctl.definirVista({ [chave]: e.target.checked })} /> {rot}
      </label>
      {v[chave] ? (
        <button type="button" className="mc-ir" onClick={() => void ctl.camada(tag, !ctl.camadaVisivel(tag))}>
          {ctl.camadaVisivel(tag) ? "esconder" : "mostrar"}
        </button>
      ) : null}
    </div>
  );
  return (
    <Secao titulo="Visualização">
      {linha("ferragens", "Desenhar as ferragens", TAGS.ferragens)}
      {linha("furacao", "Desenhar a furação", TAGS.furacao)}
      {linha("colisoes", "Marcar as colisões", TAGS.colisoes)}
      <label className="mc-check">
        <input type="checkbox" checked={v.destacarFitas} onChange={(e) => void ctl.definirVista({ destacarFitas: e.target.checked })} /> Bordas com fita em laranja
      </label>
      <p className="note">Use o raio X (View) para ver as ferragens e os furos dentro das peças. Ligar ou desligar um desenho refaz os móveis; "esconder" só esconde a camada. Ferragens, furação e colisões ficam fora do plano de corte.</p>
    </Secao>
  );
}

const CAMPOS_PECA = [
  ["y", "Recuo frontal", "a partir da frente do móvel"],
  ["x", "Posição lateral", "a partir da lateral direita"],
  ["z", "Altura do chão", ""],
  ["lenx", "Medida em x", "largura"],
  ["leny", "Medida em y", "profundidade"],
  ["lenz", "Medida em z", "altura"],
] as const;

/**
 * As peças deste nível com a posição e as medidas que o módulo calcula, para ajustar uma a
 * uma (o ajuste fica no móvel e vale antes da furação e das usinagens dela).
 */
function AjustarPecas({ r, caminho, ajustes, aoMudar }: { r: Resultado; caminho: string; ajustes: Record<string, AjustePeca>; aoMudar: (nome: string, aj: AjustePeca | null) => void }) {
  const porNome = new Map<string, { nome: string; caixa: Caixa; n: number }>();
  for (const p of r.pecas) {
    if (!p.chave.startsWith(caminho)) continue;
    const resto = p.chave.slice(caminho.length);
    if (resto.includes("/")) continue;
    const nome = resto.replace(/#\d+$/, "");
    const ja = porNome.get(nome);
    if (ja) ja.n++;
    else porNome.set(nome, { nome: p.nome.replace(/ \d+$/, ""), caixa: p.caixa, n: 1 });
  }
  const nAj = Object.keys(ajustes).length;
  return (
    <Secao titulo={`Ajustar peças${nAj ? ` (${nAj} ajustada${nAj === 1 ? "" : "s"})` : ""}`}>
      <p className="note">Posição e medidas de cada peça como o módulo calcula, em mm. Mudar aqui vale só para esta peça deste móvel; a furação, as ferragens e as usinagens dela acompanham. Em peças repetidas, vale para todas as cópias.</p>
      {[...porNome].map(([chave, { nome, caixa, n }]) => {
        const aj = ajustes[chave] ?? {};
        const mudou = Object.keys(aj).length > 0;
        return (
          <details key={chave} className="mc-sub">
            <summary>
              {nome}
              {n > 1 ? <small> × {n}</small> : null}
              {mudou ? <small className="mc-herdado"> ajustada</small> : null}
            </summary>
            {CAMPOS_PECA.map(([f, rot, dica]) => (
              <label key={f} className={`mc-campo${aj[f] ? " mc-alterado" : ""}`} title={dica}>
                <span>
                  {rot}
                  {aj[f] ? <small className="mc-herdado"> {aj[f] > 0 ? "+" : ""}{mm(aj[f])}</small> : null}
                </span>
                <NumeroMm
                  valor={Math.round(caixa[f] * 10) / 10}
                  aoMudar={(v) => {
                    const delta = Math.round(((aj[f] ?? 0) + v - caixa[f]) * 10) / 10;
                    const novo: AjustePeca = { ...aj };
                    if (Math.abs(delta) < 0.05) delete novo[f];
                    else novo[f] = delta;
                    aoMudar(chave, novo);
                  }}
                />
              </label>
            ))}
            {mudou ? (
              <button type="button" className="mc-ir" onClick={() => aoMudar(chave, null)}>
                ↺ Voltar ao que o módulo calcula
              </button>
            ) : null}
          </details>
        );
      })}
    </Secao>
  );
}

function Resumo({ r, caminho }: { r: Resultado; caminho: string }) {
  const pecas = r.pecas.filter((p) => p.chave.startsWith(caminho));
  const linhas = planoDeCorte([{ prefixo: "", pecas }]);
  return (
    <Secao titulo={`Peças (${pecas.length})${r.avisos.length ? ` · ${r.avisos.length} aviso(s)` : ""}`}>
      {r.avisos.map((a, n) => (
        <p className="mc-aviso" key={n}>
          {a.titulo}
          {a.mensagem ? `: ${a.mensagem}` : ""}
        </p>
      ))}
      <table className="mc-tabela">
        <thead>
          <tr>
            <th>Qtd</th>
            <th>Peça</th>
            <th>Comp. × Larg.</th>
            <th>Material</th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((l, i) => (
            <tr key={i}>
              <td className="mc-num">{l.quantidade}</td>
              <td>{l.peca}</td>
              <td className="mc-num">
                {mm(l.comprimento)} × {mm(l.largura)}
              </td>
              <td>{l.material}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {r.infos.map((i) => (
        <p className="note" key={i.nome}>
          {i.nome}: {String(i.valor)}
        </p>
      ))}
    </Secao>
  );
}

/** O nível de frente: as peças em cinza e os vãos numerados; clicar num vão ocupado entra nele. */
function DesenhoVaos({ pecas, vaos, aoEscolher, nomeDe }: { pecas: Caixa[]; vaos: Resultado["vaos"]; aoEscolher: (v: Resultado["vaos"][number]) => void; nomeDe: (id: string) => string }) {
  const todas = [...pecas, ...vaos.map((v) => v.caixa)];
  if (!todas.length) return null;
  const x0 = Math.min(...todas.map((c) => c.x));
  const x1 = Math.max(...todas.map((c) => c.x + c.lenx));
  const z0 = Math.min(...todas.map((c) => c.z));
  const z1 = Math.max(...todas.map((c) => c.z + c.lenz));
  const L = x1 - x0 || 1;
  const H = z1 - z0 || 1;
  // De frente: a direita do móvel (x = 0) fica à direita do desenho.
  const X = (x: number) => x1 - x;
  const Z = (z: number) => z1 - z;
  const pad = Math.max(L, H) * 0.02;
  return (
    <svg className="mc-desenho" viewBox={`${-pad} ${-pad} ${L + 2 * pad} ${H + 2 * pad}`} style={{ aspectRatio: `${L + 2 * pad} / ${H + 2 * pad}` }}>
      {pecas.map((c, i) => (
        <rect key={i} x={X(c.x + c.lenx)} y={Z(c.z + c.lenz)} width={c.lenx} height={c.lenz} className="mc-d-peca" />
      ))}
      {vaos.map((v, i) => {
        const c = v.caixa;
        const fs = Math.min(c.lenx, c.lenz, Math.max(L, H) * 0.25) * 0.22;
        return (
          <g key={v.nome} className={`mc-d-vao${v.ocupado ? " ocupado" : ""}`} onClick={() => aoEscolher(v)}>
            <title>{`${v.titulo}: ${v.ocupado ? nomeDe(v.ocupado) : "vazio"} (${mm(c.lenx)} × ${mm(c.lenz)} mm)`}</title>
            <rect x={X(c.x + c.lenx)} y={Z(c.z + c.lenz)} width={c.lenx} height={c.lenz} />
            <text x={X(c.x + c.lenx / 2)} y={Z(c.z + c.lenz / 2)} fontSize={fs} textAnchor="middle" dominantBaseline="middle">
              {i + 1}
            </text>
          </g>
        );
      })}
    </svg>
  );
}


/** Os submódulos que cabem num vão ou frente do tipo dado: [id, nome]. */
function submodulos(ctl: Marcenaria, tipo: string | null | undefined, atual: string | null): [string, string][] {
  const quer = new Set(String(tipo || "interno_externo").split("_"));
  const out: [string, string][] = [];
  for (const [id, it] of Object.entries<any>(ctl.bib!.catalogo.itens)) {
    if (it.tipo !== "submodulo" || (it.emTeste && id !== atual)) continue;
    if (String(it.encaixe ?? "interno_externo").split("_").some((x) => quer.has(x)) || id === atual) out.push([id, it.nome]);
  }
  return out.sort((a, b) => a[1].localeCompare(b[1]));
}

function oculto(D: any, d: Record<string, any>, m: Record<string, any>, fabricante: Record<string, string>): boolean {
  if (D.ocultar === undefined || D.ocultar === false || D.ocultar === null) return false;
  if (D.ocultar === true) return true;
  try {
    return !!calc(D.ocultar, { d, m, r: {}, fabricante });
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------------------------

function Oficina({ ctl }: { ctl: Marcenaria }) {
  const prefs = ctl.bib!.preferencias.parametros as Record<string, any>;
  const of = ctl.oficina();
  const atual = ctl.copiaOficina();
  const [busca, setBusca] = useState("");
  const q = semAcento(busca.trim());
  const grupos = new Map<string, [string, any][]>();
  for (const [k, P] of Object.entries(prefs)) {
    if (!P.preferencia) continue;
    if (q && !semAcento(`${P.nome} ${P.categoria}`).includes(q)) continue;
    if (!grupos.has(P.categoria)) grupos.set(P.categoria, []);
    grupos.get(P.categoria)!.push([k, P]);
  }
  const mudar = (k: string, v: unknown) => {
    const parametros = { ...of.parametros };
    if (v === undefined) delete parametros[k];
    else parametros[k] = v;
    void ctl.definirOficina({ ...of, parametros });
  };
  const n = Object.keys(of.parametros ?? {}).length;
  return (
    <div>
      <p className="note">
        O molde da oficina: cada móvel copia estes valores ao ser inserido e daí em diante tem a sua própria configuração (aba Móvel). Mudar aqui vale só para os móveis inseridos depois; num móvel que já existe, use Móvel → Oficina deste móvel → "Usar o padrão de agora". {n ? `${n} opção(ões) mudada(s) aqui.` : ""}
      </p>
      <CompraECorte ctl={ctl} />
      <input className="mc-busca" type="search" placeholder="Buscar regra…" value={busca} onChange={(e) => setBusca(e.target.value)} />
      {[...grupos].map(([cat, ps]) => (
        <Secao key={cat} titulo={cat} aberta={!!q}>
          {ps.map(([k, P]) => (
            <Parametro key={k} D={P} valor={atual.parametros?.[k] ?? P.valor} alterado={!!of.parametros && k in of.parametros} aoMudar={(v) => mudar(k, v)} aoVoltar={() => mudar(k, undefined)} />
          ))}
        </Secao>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------

/** Os dados de compra e corte gerais (Oficina): chapa padrão, serra, fita. Não são copiados para os móveis. */
function CompraECorte({ ctl }: { ctl: Marcenaria }) {
  const c = ctl.compra;
  const mudar = (f: (c: Compra) => void) => ctl.definirCompra((x) => (f(x), x));
  return (
    <Secao titulo="Compra e corte">
      <p className="note">
        Como você compra e corta, para o Plano de Corte calcular quantas chapas, rolos de fita e caixas de ferragem comprar, e quanto custa. Vale para todos os projetos neste navegador (não é copiado para os móveis). Tamanho e preço de cada chapa, fita e ferragem se mudam no próprio Plano de Corte.
      </p>
      <b>Chapa padrão</b>
      <Campo rot="Comprimento" dica="O lado do veio, numa chapa com veio.">
        <NumeroMm valor={c.chapa.comprimento} aoMudar={(v) => mudar((x) => void (x.chapa.comprimento = v))} />
      </Campo>
      <Campo rot="Largura">
        <NumeroMm valor={c.chapa.largura} aoMudar={(v) => mudar((x) => void (x.chapa.largura = v))} />
      </Campo>
      <Campo rot="Tem veio no comprimento" dica="Peças com veio não giram na chapa.">
        <input type="checkbox" checked={c.chapa.veio} onChange={(e) => mudar((x) => void (x.chapa.veio = e.target.checked))} />
      </Campo>
      <Campo rot="Preço da chapa">
        <Numero valor={c.chapa.preco} unidade="R$" casas={2} aoMudar={(v) => mudar((x) => void (x.chapa.preco = v))} />
      </Campo>
      <b>Corte</b>
      <Campo rot="Espessura do corte da serra" dica="O que o disco come entre duas peças.">
        <NumeroMm valor={c.serra} aoMudar={(v) => mudar((x) => void (x.serra = v))} />
      </Campo>
      <Campo rot="Refilo" dica="Descartado em cada borda da chapa (a borda de fábrica vem lascada).">
        <NumeroMm valor={c.refilo} aoMudar={(v) => mudar((x) => void (x.refilo = v))} />
      </Campo>
      <Campo rot="Sobra mínima que vale guardar" dica="Sobras menores que isso (no lado menor) não aparecem como retalho.">
        <NumeroMm valor={c.sobraMinima} aoMudar={(v) => mudar((x) => void (x.sobraMinima = v))} />
      </Campo>
      <Campo rot="Pré-fresagem da coladeira" dica="Com coladeira de borda que fresa a borda antes de colar a fita: a peça é cortada maior por isso, em cada borda com fita. Sem coladeira (fita à mão ou com ferro), deixe 0.">
        <NumeroMm valor={c.preFresagem} aoMudar={(v) => mudar((x) => void (x.preFresagem = v))} />
      </Campo>
      <b>Fita de borda</b>
      <Campo rot="Larguras que você compra" dica="Para cada chapa vai a menor que cobre a espessura com 3 mm de folga.">
        <TextoLista valor={c.fita.larguras} aoMudar={(v) => mudar((x) => void (x.fita.larguras = v))} />
      </Campo>
      <Campo rot="Rolo">
        <Numero valor={c.fita.rolo} unidade="m" aoMudar={(v) => mudar((x) => void (x.fita.rolo = v))} />
      </Campo>
      <Campo rot="Sobra por borda" dica="A fita passa da peça nas duas pontas, para refilar.">
        <NumeroMm valor={c.fita.sobraBorda} aoMudar={(v) => mudar((x) => void (x.fita.sobraBorda = v))} />
      </Campo>
    </Secao>
  );
}

// ---------------------------------------------------------------------------------------------

const ARQUIVOS = { compra: "compra", chapas: "chapas", corte: "pecas", furacao: "furacao", usinagens: "usinagens", colisoes: "colisoes" } as const;
type Tipo = keyof typeof ARQUIVOS;
const CSV = { description: "Planilha CSV", mime: "text/csv", extensions: [".csv"] };
const ZIP = { description: "Arquivo zip", mime: "application/zip", extensions: [".zip"] };
const XLSX = { description: "Planilha do Excel", mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", extensions: [".xlsx"] };
const HTML = { description: "Página para imprimir", mime: "text/html", extensions: [".html"] };
const JSON_ = { description: "Arquivo do Cortecloud", mime: "application/json", extensions: [".json"] };
/** O nome de cada tabela como aba da planilha, na ordem do plano. */
const ABAS: Record<Tipo, string> = { compra: "Compra", chapas: "Chapas", corte: "Peças", furacao: "Furação", usinagens: "Usinagens", colisoes: "Colisões" };

/** Bordas de uma linha do plano em letras: "C1 C2 L1". */
const bordas = (f: { C1: boolean; C2: boolean; L1: boolean; L2: boolean }) => (["C1", "C2", "L1", "L2"] as const).filter((k) => f[k]).join(" ") || "—";
const reais = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const pct = (n: number) => `${Math.round(n * 100)}%`;
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

function PlanoDeCorte({ ctl }: { ctl: Marcenaria }) {
  const [so, setSo] = useState(false);
  const vivos = Object.keys(ctl.estado.mods).filter((uid) => noDoMovel(ctl.ponte, uid));
  const uids = so && ctl.uid && vivos.includes(ctl.uid) ? [ctl.uid] : vivos;
  const rs = uids.map((uid) => ({ uid, prefixo: nomeNo(ctl.estado, uid), resultado: ctl.resultado(uid)! })).filter((x) => x.resultado);
  const varios = rs.length > 1;
  const compra = ctl.compra;

  const linhas = planoDeCorte(
    rs.map((x) => ({ prefixo: x.prefixo, pecas: x.resultado.pecas })),
    compra.preFresagem,
  );
  // O encaixe leva algumas dezenas de ms: só refaz quando as peças ou os dados de compra mudam.
  const chaveEnc = JSON.stringify(linhas.map((l) => [l.material, l.espessura, l.peca, l.modulo, l.comprimentoCorte, l.larguraCorte, l.veio, l.quantidade]));
  const enc = useMemo(() => encaixeDoPlano(linhas, compra), [chaveEnc, compra]);
  const fitas = fitasDoPlano(linhas, compra);
  const ferragens = ferragensDoPlano(listaDeCompras(rs), compra);
  const custo = custoTotal(enc, fitas, ferragens);
  const furacao = rs.map((x) => ({ prefixo: x.prefixo, furos: furacaoPorPeca(x.resultado) }));
  const usinagens = rs.map((x) => ({ prefixo: x.prefixo, lista: usinagensPorPeca(x.resultado) }));
  const cols = rs.map((x) => ({ prefixo: x.prefixo, colisoes: ctl.colisoesDe(x.uid) }));
  const nFuros = furacao.reduce((a, g) => a + g.furos.length, 0);
  const nUsin = usinagens.reduce((a, g) => a + g.lista.length, 0);
  const nCols = cols.reduce((a, g) => a + g.colisoes.length, 0);
  const nPecas = linhas.reduce((a, l) => a + l.quantidade, 0);
  const nChapas = enc.reduce((a, m) => a + m.chapas.length, 0);
  const nNovas = enc.reduce((a, m) => a + m.novas, 0);
  const naoCabem = enc.flatMap((m) => m.naoCabem.map((p) => ({ m, p })));

  const tabela = (t: Tipo) => {
    if (t === "compra") return tabCompra(enc, fitas, ferragens);
    if (t === "chapas") return tabChapas(enc);
    if (t === "corte") return tabCorte(linhas);
    if (t === "furacao") return tabFuracao(furacao);
    if (t === "usinagens") return tabUsinagens(rs);
    return tabColisoes(cols);
  };
  const base = (ctl.ponte.docName() ?? "projeto").replace(/\.[a-z0-9]+$/i, "");
  const bytes = (s: string) => new TextEncoder().encode(s);
  const salvo = (s: { name: string } | null | undefined) => {
    if (s) ctl.ponte.status(`Salvo: ${s.name}`, "info");
  };
  const salvar = async (t: Tipo) => salvo(await ctl.ponte.saveFile(`${base}-${ARQUIVOS[t]}.csv`, bytes(csv(tabela(t))), CSV));
  const planilha = async () => salvo(await ctl.ponte.saveFile(`${base}-plano-de-corte.xlsx`, criarXlsx((Object.keys(ABAS) as Tipo[]).map((t) => ({ nome: ABAS[t], linhas: tabela(t) }))), XLSX));
  const tudo = async () => salvo(await ctl.ponte.saveFile(`${base}-marcenaria.zip`, criarZip((Object.keys(ARQUIVOS) as Tipo[]).map((t) => ({ nome: `${base}-${ARQUIVOS[t]}.csv`, dados: csv(tabela(t)) }))), ZIP));
  const cc = cortecloud(rs);
  const paraCortecloud = async () => salvo(await ctl.ponte.saveFile(`${base}-cortecloud.json`, bytes(JSON.stringify(cc.json, null, 2)), JSON_));
  const desenho = async () => salvo(await ctl.ponte.saveFile(`${base}-chapas.html`, bytes(htmlChapas(`${base}: chapas cortadas`, enc, compra)), HTML));
  const botao = (t: Tipo, rot = "Baixar CSV") => (
    <button type="button" className="mc-ir" disabled={!rs.length} onClick={() => void salvar(t)}>
      {rot}
    </button>
  );
  const mudar = (f: (c: Compra) => void) => ctl.definirCompra((x) => (f(x), x));

  if (!vivos.length) return <p className="note">Nenhum móvel no modelo. Adicione um na aba Adicionar.</p>;
  return (
    <div>
      <p className="note">
        {vivos.length} móvel(is) no modelo{so ? ", mostrando só o escolhido" : ""}. Cada seção abaixo é uma parte do que levar para a marcenaria ou para a bancada; abra para ver os itens e baixe a planilha de cada uma, ou tudo de uma vez: num .xlsx com uma aba por seção, ou num .zip com um CSV por seção.
      </p>
      <label className="mc-check">
        <input type="checkbox" checked={so} onChange={(e) => setSo(e.target.checked)} disabled={!ctl.uid} /> Só o móvel escolhido
      </label>
      <div className="mc-botoes">
        <button type="button" className="mc-primario" disabled={!rs.length} onClick={() => void planilha()}>
          Planilha (.xlsx)
        </button>
        <button type="button" disabled={!rs.length} onClick={() => void tudo()}>
          CSVs (.zip)
        </button>
        <button type="button" disabled={!nChapas} onClick={() => void desenho()}>
          Chapas para imprimir
        </button>
        <button type="button" disabled={!rs.length} onClick={() => void paraCortecloud()}>
          Cortecloud (.json)
        </button>
      </div>

      <Secao titulo={`Compra (${plural(nNovas, "chapa", "chapas")}${custo.total ? ` · ${reais(custo.total)}` : ""})`} aberta>
        <p className="note">
          O que comprar: as chapas inteiras que o encaixe das peças pede (já contando a serra, o refilo e os retalhos que você tem), os rolos de fita e as caixas de ferragem. Clique num item para mudar o tamanho, o preço ou a embalagem dele; o padrão (chapa, serra, refilo, fita) fica em Oficina → Compra e corte. Valem para todos os projetos neste navegador.
        </p>
        {naoCabem.length ? (
          <p className="mc-aviso">
            ⚠ Não cabem na chapa: {naoCabem.map(({ m, p }) => `${p.peca} ${mm(p.comprimento)} × ${mm(p.largura)} (${m.material})`).join("; ")}. Use uma chapa maior para esse material.
          </p>
        ) : null}
        {enc.map((m) => (
          <details key={m.material} className="mc-sub">
            <summary>
              {m.novas ? `${plural(m.novas, "chapa", "chapas")} ` : ""}
              {m.material}
              <small>
                {" "}
                · {m.chapa.comprimento} × {m.chapa.largura}
                {m.retalhosUsados ? ` · + ${plural(m.retalhosUsados, "retalho", "retalhos")}` : ""} · aproveitamento {pct(m.aproveitamento)}
                {m.custo ? ` · ${reais(m.custo)}` : ""}
              </small>
            </summary>
            <ChapaDoMaterial c={compra} m={m} mudar={mudar} />
          </details>
        ))}
        {fitas.map((f) => (
          <details key={f.fita} className="mc-sub">
            <summary>
              {plural(f.rolos, "rolo", "rolos")} de fita {f.fita}
              <small>
                {" "}
                · {mm(f.metros)} m em {f.bordas} bordas · rolo de {f.rolo} m{f.custo ? ` · ${reais(f.custo)}` : ""}
              </small>
            </summary>
            <Campo rot="Rolo">
              <Numero valor={f.rolo} unidade="m" aoMudar={(v) => mudar((x) => void (x.fitas[f.fita] = { ...x.fitas[f.fita], rolo: v }))} />
            </Campo>
            <Campo rot="Preço do rolo">
              <Numero valor={f.preco} unidade="R$" casas={2} aoMudar={(v) => mudar((x) => void (x.fitas[f.fita] = { ...x.fitas[f.fita], preco: v }))} />
            </Campo>
          </details>
        ))}
        {ferragens.map((i) => {
          const tubo = i.unidade === "mm";
          const emb = i.embalagem ? (tubo ? `barra de ${mm(i.embalagem / 1000)} m` : `caixa de ${i.embalagem}`) : tubo ? "metro" : "unidade";
          return (
            <details key={i.id + (i.codigo ?? "")} className="mc-sub">
              <summary>
                {i.embalagem ? `${i.comprar} × ${emb}` : tubo ? `${mm(i.comprar)} m` : i.comprar} {i.item}
                <small>
                  {" "}
                  · usa {tubo ? `${mm(i.quantidade / 1000)} m` : i.quantidade}
                  {i.sobra ? `, sobram ${tubo ? `${mm(i.sobra / 1000)} m` : i.sobra}` : ""}
                  {i.codigo ? ` · ${String(i.codigo)}` : ""}
                  {i.custo ? ` · ${reais(i.custo)}` : ""}
                </small>
              </summary>
              <Campo rot={tubo ? "Vende em barra de" : "Vende em caixa de"} dica={tubo ? "Comprimento da barra; 0 para comprar por metro." : "Unidades por caixa ou pacote (um par: 2); 0 para comprar avulso."}>
                {tubo ? (
                  <NumeroMm valor={i.embalagem} aoMudar={(v) => mudar((x) => void (x.ferragens[i.id] = { ...x.ferragens[i.id], embalagem: v }))} />
                ) : (
                  <Numero valor={i.embalagem} unidade="un" casas={0} aoMudar={(v) => mudar((x) => void (x.ferragens[i.id] = { ...x.ferragens[i.id], embalagem: v }))} />
                )}
              </Campo>
              <Campo rot={`Preço por ${emb.replace(/ de .*/, "")}`}>
                <Numero valor={i.preco} unidade="R$" casas={2} aoMudar={(v) => mudar((x) => void (x.ferragens[i.id] = { ...x.ferragens[i.id], preco: v }))} />
              </Campo>
            </details>
          );
        })}
        <p>
          <b>Total: {reais(custo.total)}</b>
          {custo.semPreco.length ? <small className="mc-herdado"> · sem preço: {custo.semPreco.join(", ")}</small> : null}
        </p>
        {botao("compra")}
      </Secao>

      <Secao titulo={`Chapas cortadas (${nChapas})`}>
        <p className="note">
          O encaixe das peças em cada chapa, em cortes de guilhotina (cada corte atravessa a chapa ou a sobra inteira, como na esquadrejadeira ou na seccionadora). A tracejada é o refilo; em verde, as sobras que valem guardar. Passe o mouse numa peça para ver o nome e a medida; "Chapas para imprimir" tem tudo escrito, chapa por chapa. As medidas são as de corte, já com o desconto da fita.
        </p>
        {enc.map((m) => {
          let i = 0;
          return m.chapas.map((ch) => {
            i++;
            const numeros = new Map<PecaChapa, number>(ch.colocacoes.map((p, j) => [p.peca, j + 1]));
            return (
              <div key={`${m.material}-${i}`} className="mc-chapa">
                <small>
                  <b>{m.material}</b> {ch.retalho ? "· retalho " : ""}
                  {i}/{m.chapas.length} · {ch.comprimento} × {ch.largura} · {plural(ch.colocacoes.length, "peça", "peças")} · {pct(ch.aproveitamento)}
                  {ch.sobras.length ? ` · sobra ${ch.sobras.map((s) => `${Math.round(s.c)} × ${Math.round(s.l)}`).join(", ")}` : ""}
                </small>
                <div className="mc-desenho" dangerouslySetInnerHTML={{ __html: svgChapa(ch, { numeros }) }} />
                <details className="mc-sub">
                  <summary>Peças desta chapa</summary>
                  <ol className="mc-lista">
                    {ch.colocacoes.map((p, j) => (
                      <li key={j}>
                        {p.peca.peca} <small>· {mm(p.peca.comprimento)} × {mm(p.peca.largura)}{p.girada ? " (girada)" : ""}{varios ? ` · ${p.peca.modulo}` : ""}</small>
                      </li>
                    ))}
                  </ol>
                </details>
              </div>
            );
          });
        })}
        {botao("chapas")}
      </Secao>

      <Secao titulo={`Peças para cortar (${nPecas})`}>
        <p className="note">
          A lista de corte: cada peça com material, medida acabada e medida de corte. A medida de corte já desconta a espessura da fita nas bordas que levam fita{compra.preFresagem ? ` e soma ${mm(compra.preFresagem)} mm de pré-fresagem por borda` : ""}. Bordas: C1 e C2 são as do comprimento, L1 e L2 as das pontas (largura). ↕ marca as peças com veio no comprimento.
        </p>
        <table className="mc-tabela">
          <thead>
            <tr>
              <th>Qtd</th>
              <th>Peça</th>
              <th>Corte (mm)</th>
              <th>Fita</th>
            </tr>
          </thead>
          <tbody>
            {linhas.map((l, i) => (
              <tr key={i} title={`${l.material} · acabada ${mm(l.comprimento)} × ${mm(l.largura)} × ${mm(l.espessura)}${l.fita ? ` · fita ${l.fita}` : ""}`}>
                <td className="mc-num">{l.quantidade}</td>
                <td>
                  {l.peca}
                  {l.veio ? " ↕" : ""}
                  {varios ? <small> · {l.modulo}</small> : null}
                  <br />
                  <small>{l.material}</small>
                </td>
                <td className="mc-num">
                  {mm(l.comprimentoCorte)} × {mm(l.larguraCorte)}
                  <br />
                  <small>esp. {mm(l.espessura)}</small>
                </td>
                <td>{bordas(l.fitas)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {botao("corte")}
      </Secao>

      <Secao titulo={`Cortecloud (${plural(cc.json.parts.length, "linha", "linhas")}${cc.avisos.length ? ` · ⚠ ${cc.avisos.length}` : ""})`}>
        <p className="note">
          O arquivo para importar no Cortecloud ("Serviço Completo" → "Carregar arquivo Cortecloud"): cada peça com a medida acabada, as fitas de cada borda, a furação de face e de borda e os rasgos, já prontos para a produção. Peças iguais (mesma medida, fitas e furação) vão numa linha só, com a quantidade. Na importação, o Cortecloud pede para ligar cada material ("{enc[0]?.material ?? "Branco 15mm"}") e cada fita às chapas e fitas dele. A função de cada peça é uma das do Cortecloud (Lateral Direita, Base, Porta...; frentes de gaveta vão como Porta e fundos como Divisória, que lá não têm função própria) e o complemento diz o móvel e a aplicação ("Armário [mv5] · Gaveta"). A face interna de cada peça é a das ferragens; os rasgos ficam do lado C2.
        </p>
        {cc.avisos.length ? (
          <>
            <p className="note">O que o formato do Cortecloud não representa e foi levado de outro jeito (ou deixado de fora):</p>
            <ul className="mc-lista">
              {cc.avisos.map((a, i) => (
                <li key={i}>
                  <small>{a}</small>
                </li>
              ))}
            </ul>
          </>
        ) : null}
        <button type="button" className="mc-ir" disabled={!rs.length} onClick={() => void paraCortecloud()}>
          Baixar o .json
        </button>
      </Secao>

      <Secao titulo={`Furação (${nFuros} furos)`}>
        <p className="note">
          Onde furar cada peça: a face (superior, inferior ou uma das bordas C1, C2, L1, L2), a posição medida a partir do canto da peça, o diâmetro da broca, a profundidade e para que é o furo. Abra a peça para ver os furos dela. No modelo, a furação aparece em escuro na camada Móvel · Furação (use o raio X).
        </p>
        {furacao.map((g) => (
          <FurosDoMovel key={g.prefixo} titulo={varios ? g.prefixo : null} furos={g.furos} />
        ))}
        {botao("furacao")}
      </Secao>

      <Secao titulo={`Usinagens (${nUsin})`}>
        <p className="note">Rasgos e rebaixos feitos com serra ou tupia, quase sempre para o fundo ou para o fundo da gaveta entrar, e recortes na borda para outra peça passar (o batente pela base do maleiro, por exemplo). Medidas em mm; a posição é a partir do canto da peça.</p>
        {nUsin ? (
          <table className="mc-tabela">
            <thead>
              <tr>
                <th>Peça</th>
                <th>Tipo</th>
                <th>Comp × larg × prof</th>
              </tr>
            </thead>
            <tbody>
              {usinagens.flatMap((g) =>
                g.lista.map((u, i) => (
                  <tr key={g.prefixo + i} title={`posição x ${mm(u.x)}, y ${mm(u.y)}, z ${mm(u.z)} · ${u.obs}`}>
                    <td>
                      {u.nomePeca}
                      {varios ? <small> · {g.prefixo}</small> : null}
                    </td>
                    <td>
                      {u.tipo}
                      <br />
                      <small>para {u.para}</small>
                    </td>
                    <td className="mc-num">
                      {mm(u.comprimento)} × {mm(u.largura)} × {mm(u.profundidade)}
                    </td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        ) : (
          <p className="note">Nenhuma usinagem.</p>
        )}
        {botao("usinagens")}
      </Secao>

      <Secao titulo={nCols ? `⚠ Colisões (${nCols})` : "Colisões (nenhuma)"} aberta={nCols > 0}>
        <p className="note">Conferência antes de cortar: ferragens que batem uma na outra, furos de juntas diferentes que se cruzam na mesma peça e peças sobrepostas. A lista de cada móvel fica na aba Móvel; no modelo, cada colisão tem um cubo vermelho.</p>
        {cols
          .filter((g) => g.colisoes.length)
          .map((g) => (
            <div key={g.prefixo}>
              {varios ? <b>{g.prefixo}</b> : null}
              <ul className="mc-lista">
                {g.colisoes.map((c, i) => (
                  <li key={i}>
                    {c.a} <span className="mc-x">×</span> {c.b}
                    {c.peca ? <small> · na peça {c.peca}</small> : null}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        {botao("colisoes")}
      </Secao>
    </div>
  );
}

/** A furação de um móvel, peça por peça (cada peça abre a lista dos furos dela). */
function FurosDoMovel({ titulo, furos }: { titulo: string | null; furos: FuroLocal[] }) {
  const porPeca = new Map<string, FuroLocal[]>();
  for (const f of furos) {
    if (!porPeca.has(f.peca)) porPeca.set(f.peca, []);
    porPeca.get(f.peca)!.push(f);
  }
  return (
    <div>
      {titulo ? <b>{titulo}</b> : null}
      {[...porPeca.values()].map((fs) => {
        const diam = [...new Set(fs.map((f) => f.diametro))].sort((a, b) => a - b);
        return (
          <details key={fs[0].peca} className="mc-sub">
            <summary>
              {fs[0].nomePeca} <small>· {fs.length} furos · ø {diam.map(mm).join(", ")}</small>
            </summary>
            <table className="mc-tabela">
              <thead>
                <tr>
                  <th>Face</th>
                  <th>Posição</th>
                  <th>ø × prof</th>
                  <th>Para</th>
                </tr>
              </thead>
              <tbody>
                {fs.map((f, i) => (
                  <tr key={i} title={`${f.u} ao longo do ${f.eixoU}, ${f.v} ao longo da ${f.eixoV} · ${f.origem}`}>
                    <td>{f.face}</td>
                    <td className="mc-num">
                      {mm(f.u)} / {mm(f.v)}
                    </td>
                    <td className="mc-num">
                      {mm(f.diametro)} × {f.passante ? "passante" : mm(f.profundidade)}
                    </td>
                    <td>{f.ferragem}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Peças de formulário

function Secao({ titulo, aberta, children }: { titulo: string; aberta?: boolean; children: ReactNode }) {
  return (
    <details className="mc-secao" open={aberta}>
      <summary>{titulo}</summary>
      {children}
    </details>
  );
}

/** Tamanho, veio e preço da chapa de um material, e os retalhos dele. */
function ChapaDoMaterial({ c, m, mudar }: { c: Compra; m: EncaixeMaterial; mudar: (f: (c: Compra) => void) => void }) {
  const ch = chapaDe(c, m.material);
  const proprio = !!c.chapas[m.material];
  const [novo, setNovo] = useState({ comprimento: 0, largura: 0, quantidade: 1 });
  const por = (k: "comprimento" | "largura" | "veio" | "preco", v: number | boolean) => mudar((x) => void (x.chapas[m.material] = { ...x.chapas[m.material], [k]: v }));
  const retalhos = c.retalhos.map((r, i) => ({ r, i })).filter(({ r }) => r.material === m.material);
  return (
    <div>
      <Campo rot="Comprimento">
        <NumeroMm valor={ch.comprimento} aoMudar={(v) => por("comprimento", v)} />
      </Campo>
      <Campo rot="Largura">
        <NumeroMm valor={ch.largura} aoMudar={(v) => por("largura", v)} />
      </Campo>
      <Campo rot="Tem veio no comprimento">
        <input type="checkbox" checked={ch.veio} onChange={(e) => por("veio", e.target.checked)} />
      </Campo>
      <Campo rot="Preço da chapa">
        <Numero valor={ch.preco} unidade="R$" casas={2} aoMudar={(v) => por("preco", v)} />
      </Campo>
      {proprio ? (
        <button type="button" className="mc-ir" onClick={() => mudar((x) => void delete x.chapas[m.material])}>
          ↺ Usar a chapa padrão da oficina
        </button>
      ) : null}
      <p className="note">
        Retalhos de {m.material} que você tem (entram antes de abrir chapa nova){m.retalhosUsados ? `; este plano usa ${m.retalhosUsados}` : ""}:
      </p>
      {retalhos.length ? (
        <ul className="mc-lista">
          {retalhos.map(({ r, i }) => (
            <li key={i}>
              {r.quantidade} × {mm(r.comprimento)} × {mm(r.largura)}{" "}
              <button type="button" className="mc-ir" title="Tirar da lista" onClick={() => mudar((x) => void x.retalhos.splice(i, 1))}>
                ✕
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="mc-retalho">
        <Numero valor={novo.quantidade} unidade="×" casas={0} aoMudar={(v) => setNovo({ ...novo, quantidade: v })} />
        <NumeroMm valor={novo.comprimento} aoMudar={(v) => setNovo({ ...novo, comprimento: v })} />
        <NumeroMm valor={novo.largura} aoMudar={(v) => setNovo({ ...novo, largura: v })} />
        <button
          type="button"
          disabled={!(novo.comprimento > 0 && novo.largura > 0 && novo.quantidade > 0)}
          onClick={() => {
            mudar((x) => void x.retalhos.push({ material: m.material, ...novo }));
            setNovo({ comprimento: 0, largura: 0, quantidade: 1 });
          }}
        >
          Adicionar retalho
        </button>
      </div>
    </div>
  );
}

/** Um campo com rótulo (e uma explicação ao passar o mouse). */
function Campo({ rot, dica, children }: { rot: string; dica?: string; children: ReactNode }) {
  return (
    <label className="mc-campo" title={dica}>
      <span>
        {rot}
        {dica ? <small className="mc-dica">?</small> : null}
      </span>
      {children}
    </label>
  );
}

/** Uma lista de números escrita com vírgulas ("22, 35, 45"). */
function TextoLista({ valor, aoMudar }: { valor: number[]; aoMudar: (v: number[]) => void }) {
  const [txt, setTxt] = useState<string | null>(null);
  const confirmar = () => {
    if (txt === null) return;
    const v = txt
      .split(/[;,\s]+/)
      .map(Number)
      .filter((n) => Number.isFinite(n) && n > 0);
    setTxt(null);
    if (v.length) aoMudar(v);
  };
  return (
    <span className="mc-mm">
      <input value={txt ?? valor.join(", ")} onChange={(e) => setTxt(e.target.value)} onBlur={confirmar} onKeyDown={(e) => e.key === "Enter" && confirmar()} />
      mm
    </span>
  );
}

function NumeroMm(props: { valor: number; aoMudar: (v: number) => void; desativado?: boolean }) {
  return <Numero {...props} unidade="mm" />;
}

function Numero({ valor, aoMudar, desativado, unidade, casas = 1 }: { valor: number; aoMudar: (v: number) => void; desativado?: boolean; unidade: string; casas?: number }) {
  const [txt, setTxt] = useState<string | null>(null);
  const confirmar = () => {
    if (txt === null) return;
    const v = Number(txt.replace(",", "."));
    setTxt(null);
    if (Number.isFinite(v) && v !== valor) aoMudar(v);
  };
  return (
    <span className="mc-mm">
      <input
        inputMode="decimal"
        disabled={desativado}
        value={txt ?? String(Math.round(valor * 10 ** casas) / 10 ** casas)}
        onChange={(e) => setTxt(e.target.value)}
        onBlur={confirmar}
        onKeyDown={(e) => {
          if (e.key === "Enter") confirmar();
          if (e.key === "Escape") setTxt(null);
        }}
      />
      {unidade}
    </span>
  );
}

function Parametro({ D, valor, alterado, herdado, aoMudar, aoVoltar }: { D: any; valor: any; alterado: boolean; herdado?: string; aoMudar: (v: any) => void; aoVoltar: () => void }) {
  const rot = texto(D.nome) || "?";
  const opcoes = ((D.opcoes ?? []) as any[]).filter((o) => o && o.valor !== undefined);
  let controle: ReactNode;
  if (opcoes.length) {
    const lista = opcoes.some((o) => JSON.stringify(o.valor) === JSON.stringify(valor)) ? opcoes : [{ nome: String(valor), valor }, ...opcoes];
    controle = (
      <select value={JSON.stringify(valor)} onChange={(e) => aoMudar(JSON.parse(e.target.value))}>
        {lista.map((o) => (
          <option key={JSON.stringify(o.valor)} value={JSON.stringify(o.valor)}>
            {texto(o.nome) || String(o.valor)}
          </option>
        ))}
      </select>
    );
  } else if (typeof valor === "number") controle = D.tipo === "medida" ? <NumeroMm valor={valor} aoMudar={aoMudar} /> : <NumeroMm valor={valor} aoMudar={aoMudar} />;
  else if (typeof valor === "boolean") controle = <input type="checkbox" checked={valor} onChange={(e) => aoMudar(e.target.checked)} />;
  else controle = <input value={valor == null ? "" : String(valor)} onChange={(e) => aoMudar(e.target.value)} />;
  return (
    <label className={`mc-campo${alterado ? " mc-alterado" : ""}`}>
      <span>
        {rot}
        {herdado ? <small className="mc-herdado"> {herdado}</small> : null}
        {alterado ? (
          <button
            type="button"
            className="mc-voltar"
            title="Voltar ao padrão"
            onClick={(e) => {
              e.preventDefault();
              aoVoltar();
            }}
          >
            ↺
          </button>
        ) : null}
      </span>
      {controle}
    </label>
  );
}
