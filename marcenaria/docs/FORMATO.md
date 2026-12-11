# Formato da biblioteca de móveis (versão 1)

A biblioteca (`marcenaria/biblioteca`, repositório privado `jprtoledo/moveis-biblioteca`) é
lida só do disco. A importação única do Hellomob gerou a primeira versão dela; daqui para a
frente ela é sua: dá para ajustar, criar e apagar módulos sem depender de ninguém.

## Arquivos

| Arquivo | O que é |
|---|---|
| `catalogo.json` | `{ formato, categorias: [{ nome, subcategorias }], itens: { <id>: Item } }` |
| `modulos/<id>.json` | um módulo ou submódulo (abaixo) |
| `imagens/<id>.png` | a capa |
| `preferencias.json` | os parâmetros globais (`{ parametros: { <nome>: { nome, categoria, valor, tipo, opcoes } } }`): a lista do que a oficina pode fixar |
| `ferragens.json` | `{ fabricantes: { <tipo de ferragem>: <fabricante> }, mantidos }` |
| `ajustes/oficina.json` | **seu**: valores padrão para todos os módulos (`parametros`, `materiais`) |
| `ajustes/modulos/<id>.json` | **seu**: valores padrão de um módulo (`nome`, `parametros`, `materiais`, `medidas`) |
| `meus/<id>.json`, `meus/catalogo.json` | **seus**: módulos novos, no mesmo formato |
| `original/` | os pacotes como foram importados (arquivo; só a reconversão lê) |

Um `Item` do catálogo: `nome`, `tipo` (`modulo` ou `submodulo`), `categoria`, `sub`
(subcategorias), `trava` (a medida que o módulo não deixa mudar), `descricao`, `palavras`
(para a busca), `imagem`, `encaixe` (submódulos: `interno`, `externo` ou `interno_externo`),
`emTeste` (o original ainda não tinha liberado).

Os ajustes não mexem nos módulos: são aplicados ao carregar (`core/biblioteca.js`), então uma
reconversão não apaga nada seu.

## Um módulo

Cabeçalho: `formato` (1), `id`, `nome`, `submodulo`, `encaixe`, `desativar` (medida travada),
`submodulosPadrao` (ids que ele usa sem ninguém escolher).

O corpo é paramétrico: valores e expressões que o motor (`core/engine.js`) avalia. As
expressões são JavaScript restrito (`core/expr.js`): `d.largura - 2 * m.espessura_chapa_corpo`.

| Seção | Nas expressões | O que é |
|---|---|---|
| `m` | `m.*` | dados do módulo: medidas (`lenx` largura, `leny` profundidade, `lenz` altura), chapas, fitas e acabamentos por aplicação (`espessura_chapa_corpo`, `textura_chapa_corpo`...) |
| `d` | `d.*` | parâmetros editáveis: nome, categoria (o grupo no painel), valor, opções, `ocultar`, `heranca` (o submódulo herda do módulo onde está) |
| `r` | `r.*` | variáveis derivadas |
| `a` | `a.*` | caixas auxiliares (referências que não viram peça) |
| `p` | `p.*` | peças de chapa: caixa, aplicação (corpo, fundo, frentes...), veio, fitas por face, furação (componentes) |
| `e` | | ferragens posicionadas (dobradiças, corrediças, puxadores) |
| `o` | | componentes avulsos (pés, tubo de cabideiro) |
| `t` | | tratamentos (perfil de LED, puxador cava...) |
| `v` | | vãos, onde entram submódulos internos (`submodulo`: o padrão) |
| `g` | | grupos de frentes (variantes; `agrupamentos[].submodulo`: o padrão) |
| `i`, `n` | | informações e avisos para o painel |
| `s` | | a ordem de avaliação |
| `c`, `f` | | aplicações de chapa e de fita (espessuras possíveis) |
| `C` | | ferragens usadas pelas peças, cada uma guardada uma vez (as peças citam a chave) |

O detalhe de cada campo está em `modulo.schema.json` (JSON Schema). Coordenadas em
milímetros: X largura (a direita do móvel em x = 0), Y profundidade a partir da frente, Z
altura. Os ângulos dos furos seguem `CONV` em `core/geom.js` (conferido em
`tools/conferir-furacao.mjs`).
