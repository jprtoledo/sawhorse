# Marcenaria

Ferramentas de marcenaria deste fork: módulos de móveis paramétricos (caixas, vãos,
submódulos, frentes), plano de corte com fitas, furação por peça, usinagens e ferragens.

| Pasta | O quê |
|---|---|
| `app/` | dentro do Sawhorse: o painel Marcenaria (Adicionar, Móvel, Oficina, Plano de Corte) e a montagem das peças, ferragens e furação no modelo |
| `core/` | o motor, em JavaScript puro, sem depender do Sawhorse: `engine.js` (avalia um módulo), `expr.js` (as expressões), `geom.js` (ângulos dos furos), `plano.js` (corte, fitas, furação, usinagens, CSV), `colisoes.js` (ferragens, furos e peças que se chocam), `biblioteca.js` (lê a biblioteca e aplica os seus ajustes), `zip.js`, `converter.js` (só a importação) |
| `tools/` | ferramentas de linha de comando (abaixo) |
| `docs/` | `FORMATO.md` (a biblioteca e os módulos), `modulo.schema.json` |
| `biblioteca/` | a biblioteca de móveis: repositório privado à parte (ver `FORK.md`) |

## Rodar

```sh
. scripts/env.sh            # Rust e wasm-pack no PATH
npm run wasm                # o núcleo (uma vez, e quando o original mudar o kernel)
npm run dev                 # http://localhost:5173, aba Marcenaria no painel da direita
```

A biblioteca é servida do disco pelo servidor de desenvolvimento (`/marcenaria/biblioteca/...`).

## Editar um móvel

Na aba **Móvel** do painel Marcenaria: medidas, vãos (com o desenho de frente; clicar num vão
ocupado entra nele), frentes, todas as opções do móvel, chapas e fitas, ferragens, colisões,
visualização e peças. Cada submódulo (as prateleiras de um vão, a porta de uma frente) tem o
seu nível, com a trilha para voltar; os valores marcados "herdado" vêm do móvel onde ele está.

**Duplicar** (no fim da aba Móvel) põe ao lado um móvel com a mesma escolha (medidas, opções,
vãos, a oficina dele), girado igual. Use ele em vez de copiar e colar o componente no Sawhorse:
a cópia colada tem o mesmo nome "[mvN]" e o painel não a separa do original.

**Apagar móvel** guarda a escolha numa lixeira dentro do documento (os 20 últimos). Ctrl+Z traz
as peças e o móvel volta a ser editável; depois disso, a aba Adicionar mostra os "Apagados
recentemente", com Restaurar. Peças apagadas por fora do painel (borracha, Ctrl+Y) também
mandam o móvel para a lixeira.

A aba **Oficina** é o molde (fitas, dispositivos, folgas, fundo, rodapé...): cada móvel copia
esses valores ao ser inserido e guarda a cópia no documento, então mudar a Oficina depois só
vale para os móveis novos. Cada móvel mostra as mesmas opções (marcadas "da oficina" enquanto
seguem a cópia dele) e pode mudar qualquer uma. Em Móvel → Oficina deste móvel aparece o que
difere do molde de agora, com o botão para passar a usá-lo. Documentos de antes disso ganham a
cópia da oficina atual ao abrir.

Cada móvel vai para o modelo com as peças e, cada um num componente na sua camada e fora do
plano de corte: as **ferragens** (cilindros e cubos da geometria de cada uma: o minifix com o
tambor e o parafuso, cavilhas, dobradiças...), a **furação** (em escuro, um pouco mais larga que
a broca) e as **colisões** (cubos vermelhos). Veja com o estilo X-ray. Em Móvel → Visualização
dá para não desenhar algum deles, ou só esconder a camada.

A aba **Plano de Corte** junta tudo o que levar para a marcenaria ou para a bancada, em seções
explicadas: chapas e fitas, peças para cortar (medida de corte já sem a fita), ferragens,
furação por peça, usinagens e colisões; cada uma com a sua planilha CSV, e tudo num zip.

A edição arrastando faces no 3D foi deixada para depois: o código está em `rascunhos/`
(fora do build).

## Ferramentas

Na raiz do repositório:

```sh
node marcenaria/tools/testar-motor.mjs estrutura_balcao_dois_vaos --furos   # peças, furos, vãos
node marcenaria/tools/conferir-furacao.mjs                                    # furos coerentes na biblioteca toda
node marcenaria/tools/conferir-colisoes.mjs [ids] [--detalhes]                # colisões de cada módulo com os valores padrão
node marcenaria/tools/analisar-parametros.mjs [ids]                           # o que cada parâmetro muda (faces, peças, fitas, furos)
node marcenaria/tools/importar-hellomob.mjs --reconverter                     # reconverte os originais guardados (sem rede)
```

A importação do Hellomob foi feita uma vez (`importar-hellomob.mjs` sem opções); os pacotes
originais ficaram em `biblioteca/original/`, e a reconversão trabalha só com eles. Para manter
mais marcas de ferragem: `--reconverter --fabricantes hafele,blum,hettich`.
