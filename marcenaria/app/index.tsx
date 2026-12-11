// A marcenaria no Sawhorse: o ponto de entrada que o App chama (ver FORK.md, "Pontos de
// costura"). Devolve o painel Marcenaria.
import { useEffect, useMemo, useRef } from "react";
import type { Entity, SceneData } from "../../src/kernel/types";
import type { DocStore } from "../../src/plugins/store";
import type { Ponte } from "./construir";
import { Marcenaria } from "./controle";
import { PainelMarcenaria } from "./Painel";

export interface UsarMarcenaria {
  /** A ponte do App para os plugins (aplicar lotes, cena, seleção, salvar arquivos). */
  ponte: Ponte;
  /** O armazenamento de documento (vai no .shz): a chave "marcenaria" é nossa. */
  doc: () => DocStore;
  scene: SceneData | null;
  selection: Entity[];
}

export function useMarcenaria({ ponte, doc, scene, selection }: UsarMarcenaria) {
  const ctlRef = useRef<Marcenaria | null>(null);
  if (!ctlRef.current) {
    ctlRef.current = new Marcenaria(ponte, doc);
    void ctlRef.current.iniciar();
  }
  const ctl = ctlRef.current;
  // Para depurar no console do navegador (só no servidor de desenvolvimento).
  if (import.meta.env.DEV) (window as unknown as { marcenaria?: Marcenaria }).marcenaria = ctl;

  // A seleção do modelo escolhe o móvel em edição.
  useEffect(() => {
    const uid = selection.map((e) => ctl.uidDe(e)).find((u) => u);
    if (uid) ctl.selecionar(uid);
  }, [selection, ctl]);
  // Desfazer, abrir outro documento ou um novo: o que está guardado pode ter mudado.
  const hash = scene?.state.stats.hash ?? "";
  useEffect(() => {
    ctl.sincronizar();
  }, [hash, ctl]);

  const pane = useMemo(() => <PainelMarcenaria ctl={ctl} />, [ctl]);
  return { ctl, pane };
}
