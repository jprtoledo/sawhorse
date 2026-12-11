# Este fork

`jprtoledo/sawhorse` é um fork de `sawhorse3d/sawhorse` com ferramentas de marcenaria. Para
sincronizar com o original sem conflito, tudo o que é do fork fica em `marcenaria/`, e o código
do Sawhorse só é tocado nos pontos listados aqui.

## Branches

- `main`: igual ao `upstream/main`. Nunca receber commits do fork.
- `marcenaria`: o fork. Recebe o original com merge.

```sh
git fetch upstream
git checkout main && git merge --ff-only upstream/main && git push origin main
git checkout marcenaria && git merge main
```

## Pontos de costura no código do Sawhorse

Cada linha tocada leva o comentário `fork: marcenaria` (`git grep "fork: marcenaria"` acha
todas). Num conflito de merge, mantenha a versão do original e ponha a linha de volta.

| Arquivo | O quê |
|---|---|
| `src/App.tsx` | importa `useMarcenaria` (marcenaria/app) e chama logo depois de `usePlugins` (usa a mesma ponte dos plugins e o armazenamento de documento deles, com a chave `marcenaria`, que vai no .shz); o painel da direita recebe `marcenaria={marcenaria.pane}` |
| `src/components/SidePanel.tsx` | `PaneId` ganha `"marcenaria"`; a aba "Marcenaria"; a prop `marcenaria` e a seção que a mostra |
| `src/App.test.tsx` | as duas listas de abas esperadas ganham "Marcenaria" |
| `src/viewport/engine.ts` | correção de um bug do original (vale mandar para lá): em `updateStyledEdges`, a chave de "nada a desenhar" passa de `""` para `"none"`; com `""` ela batia com o valor de reinício e, ao esvaziar o modelo, os contornos das superfícies suaves (os cilindros das ferragens) ficavam na tela |

Todo o resto está em `marcenaria/`: `core/` (o motor, JavaScript puro), `app/` (o painel em
React e a montagem no modelo, em TypeScript, verificados pelo `tsc` do
Sawhorse porque o App os importa) e `tools/`.

Depois de mudar os JSDoc de `core/`, gere de novo as declarações de tipo:
`sh marcenaria/tools/tipos.sh`.

## A biblioteca

`marcenaria/biblioteca` é outro repositório, privado (`jprtoledo/moveis-biblioteca`), e está no
`.gitignore` do fork: os módulos vieram do Hellomob e são só para uso pessoal; nunca vão para
o fork público.

```sh
git clone https://github.com/jprtoledo/moveis-biblioteca.git marcenaria/biblioteca
```
