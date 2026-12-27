# Roteiro: v1.1 e v1.2

## Decisões confirmadas

| # | Tema | Decisão |
|---|---|---|
| 1 | Nomes dos pontos | **Ponto meia** = o ponto básico (o "V" no lado direito). **Ponto tricô** = o verso do ponto meia. Jersey = meia no direito e tricô no avesso |
| 2 | Numeração | **Carreira 0** = a montagem (os pontos que entram na agulha). **Carreira 1** = a primeira depois dela. No plano, lado direito e avesso alternam (1 = direito, 2 = avesso…) |
| 3 | Desenho | **2D plano**, sem 3D: o contorno de cada peça em escala, agrupado em vistas (frente, costas, mangas) |
| 4 | Ponto fantasia | Um ponto diferente aplicado a um **trecho de pontos** dentro das carreiras. Ex.: carreira de 20 pts = 5 meia + 5 tricô + 5 fantasia + 5 meia. A usuária seleciona na grade onde vai cada um. Aparece como símbolo/cor, não como textura |
| 5 | Medidas | Digitadas **em cm**; o app calcula pontos e carreiras pela amostra |
| 6 | Adaptação | **Cópia independente** com link para o original |
| 7 | Peças repetidas | **Duplicar peça** (ex.: a outra manga). Espelhamento automático fica para a v1.2 |
| 8 | Acompanhamento | Carreira atual por peça, com o que muda na próxima carreira e "repetição 3 de 6" calculado sozinho |
| 9 | Crochê | Entra junto na v1.1 |
| 10 | Importação | Receitas em **português e inglês** (v1.2) |
| 11 | Telas | Celular, iPad e computador: grade com zoom por pinça e seleção por toque/arraste; painéis lado a lado em telas largas |
| 12 | Nome | **Knit Project** |

## Modelo de dados (formato do documento: versão 2)

A tabela `trico_modelos` não muda: o modelo continua inteiro em `documento`.

- Modelos v1 são lidos sem alteração (molde base: retângulo).
- Construtor livre = `molde: { tipo: 'livre' }` + `pecas[]`.
- Um app desatualizado que encontra um documento mais novo **ignora aquele modelo e avisa**, em vez de travar a sincronização.

```
pecas: [{ id, nome, vista: frente | costas | corpo | manga | outra, direcao, emRedondo, amostraId,
          carreiras: [{ pontos, ponto, vezes, diminuir?: [2, 9], aumentar?: [...] }],   ← v3
          arrematar,
          zonas:   [{ ponto, carreiras: {de, ate}, colunas: {de, ate} }] }]   ← intervalos, não células
fantasias: [{ id, nome, simbolo, cor, legenda, multiplo? }]
derivadoDe: { modeloId, nome, em }                            ← adaptação
```

- **Zonas** guardam retângulos em colunas da grade desenhada: ficam onde foram selecionadas,
  mesmo quando a peça estreita. Uma peça de 100 × 300 tem 30 mil células na tela e umas 10 zonas
  guardadas.
- **A grade, a tabela carreira a carreira e o contorno 2D são calculados**, nunca guardados.
- **v3 (carreira a carreira)** substituiu os blocos em cm da v2: cada grupo diz com quantos
  pontos a carreira começa, o ponto, quantas carreiras iguais e as posições (contadas do começo da
  carreira) onde diminuir ou aumentar. A migração 2 → 3 converte os blocos com o mesmo resultado.
  Repetida, uma posição da segunda metade acompanha o fim da carreira (a penúltima continua
  penúltima). Peça em redondo = tubo: "Corpo" (frente e costas juntas) e o esquema mostra o tubo
  deitado, com a volta inteira anotada.
- **Frente aberta** (`abertaNoMeio`): a peça é desenhada inteira e dividida na coluna do meio só na hora de
  tricotar (instrução e progresso por metade). Montagem ímpar avisa e oferece ±1 ponto.
- **Padrões** (`padroes[]`): motivos desenhados ponto a ponto com as cores/pontos fantasia (`Fantasia.tipo`), repetidos
  numa área da peça (`ZonaPonto.padrao`: espaço entre repetições e alternado). A imagem de referência do editor fica só
  na tela, nunca é salva.
  O editor exclui/insere colunas e linhas no meio, copia/recorta/cola/espelha um pedaço (`core/padrao.ts`), tem zoom e
  desfazer (um arrasto = um passo). Padrões de outros projetos podem ser trazidos (cópia, com as cores que usam).
- **Novo projeto** (`#/novo`): do zero (técnica + formato em redondo ou no plano, cria a primeira peça) ou a partir de
  uma receita em texto. O leitor (`core/receita.ts`, sem IA e sem custo) reconhece amostra, agulha, fio, tamanhos,
  peças, montagem, trechos em cm/carreiras/"até medir", arremates de cava, diminuições/aumentos repetidos ou
  distribuídos e arremate; mostra linha a linha o que entendeu. `montarPecas` monta as peças em qualquer amostra
  (adaptar: larguras pela proporção de pontos, alturas em cm, diminuições redistribuídas na mesma altura) e
  `equivalencias` compara as amostras, sugere agulha e estima novelos. O texto fica em `receitaOriginal` para
  recalcular depois (aba Setup).
- **Galeria de pontos fantasia** (`#/pontos`, `#/pontos/<id>`): as fantasias do tipo "ponto" do registro da galeria. No editor da peça, os pontos da galeria aparecem na lista; ao escolher, entram no projeto como cópia (`trazerDaGaleria`). "Padrões" passou a se chamar "Padronagens" na interface (rotas e dados continuam `padroes`).
- **Tela inicial em abas**: Projetos (`#/`), Padrões (`#/padroes`, abre um desenho em `#/padroes/<id>`; `#/galeria` ainda funciona) e TEX (`#/tex`). Conta, status da nuvem e backup ficam num botão no canto; as ações de cada projeto, num menu ⋯.
- **Galeria de padrões** (`#/galeria`): registro especial da conta (`galeria: true`, sincroniza como os projetos e não
  aparece na lista). A aba Padrões do projeto traz da galeria (cópia com as cores, `origemId`) e aplica numa peça com
  prévia (peça inteira, sem a barra ou por carreiras).
- **Esquema com textura**: cada peça é desenhada ponto a ponto (barra, tricô, cores do padrão), recortada no contorno.
- **Progresso** ("estou na carreira 57") vai numa tabela à parte, `trico_progresso`, para não
  disputar com as edições do modelo.

## v1.1 (MVP: casaco com barra + ponto meia/tricô + zona de fantasia + diminuição): feito

1. Base: leitura tolerante na sincronização, formato v2, nome Knit Project, nomes dos pontos.
2. Núcleo: compilar peça → carreiras (contagem de pontos, lado, eventos, avisos) e contorno em cm.
3. Construtor: projeto livre com várias peças, blocos em cm, duplicar peça, tricô e crochê.
4. Grade com símbolos: zoom, seleção de retângulo, aplicar ponto (meia, tricô, fantasia) e
   marcar aumento/diminuição numa carreira.
5. Esquema 2D em escala com vistas (frente, costas, mangas).
6. Acompanhamento: carreira atual por peça, sincronizado.
7. Adaptação: "Criar adaptação" com outro fio, agulha e amostra, recalculando tudo.

### Como ficou

- Núcleo em `src/core/livre.ts`: `compilarPeca` gera as carreiras (pontos antes/depois, lado,
  eventos com "3ª de 6", coluna inicial na grade), `celula` resolve o ponto de cada célula
  (trecho + zonas), `instrucaoCarreira` escreve a carreira na ordem de trabalho (no avesso, meia e
  tricô trocam), `contorno` dá o polígono em cm e `textoPeca` o passo a passo do resumo.
- Aumentar/diminuir até uma largura: os eventos ficam espaçados por igual e, no plano, com
  intervalo par para caírem sempre no lado direito.
- Barra sanfona: aviso quando a contagem não fecha o múltiplo (1x1: 2 + 1; 2x2: 4 + 2 no plano).
- Telas: Setup · Peças (lista, pontos fantasia, comparação da adaptação) · editor da peça (blocos +
  grade, lado a lado a partir de 1000 px) · Esquema · Tricotar · Resumo.
- Desfazer/refazer (50 passos): cada clique é um passo; digitar no mesmo campo conta como um.

## v1.2

- Importar receita: formulário (amostra original + trechos em pontos/carreiras) com "como fica
  com o meu fio" e "versão adaptada"; extração simples de texto em português e inglês
  ("18 sts and 24 rows = 10 cm", "k2tog", "dim 1 pt de cada lado a cada 4 carr 6x") com revisão
  manual dos campos.
- Espelhamento (frente esquerda ↔ direita) e centralização de zonas.
- Junção de peças; top-down com separação de mangas no construtor.
- Leitura de receita com IA (opcional, via função no servidor).
