# Revisão de layout e tamanho das janelas

> Levantamento de 2026-12-22, a pedido do usuário: o que melhorar, modernizar, deixar mais limpo, e
> a revisão do tamanho das janelas. **Nada foi implementado e nenhum item foi aprovado ainda.** As
> etapas 2 a 5 mudam o design que hoje é a especificação: cada item precisa do aval do usuário.
> O andamento fica no fim.

## Como foi medido

App inteiro em Chromium, IPC do Tauri simulado, SQLite em memória com dados fictícios. Seis telas em
1100×700, 800×600, 640×480 e 1600×900, nos modos claro e escuro (só no acento azul), mais popup e
overlay compacto. Integrações só em 1100×700.

Para refazer: `node scripts/layout-preview.mjs 1100x700 920x560` (capturas em `.visual/layout/`). O
script é uma versão enxuta do que gerou estas medidas: tem menos dados e não calcula contraste.

**Não verificado:** Windows/WebView2 real, modais, toast, rail e detalhes das integrações, acentos
verde, roxo e âmbar.

## 1. Defeitos

| # | Problema | Correção |
|---|---|---|
| D1 | Controles nativos claros no modo escuro: caixas de seleção brancas em Dados, relógio dos campos de hora invisível. Só `select` recebe `color-scheme: dark` (`src/index.css:373`) | `color-scheme: dark` na raiz. Testado por injeção de CSS: resolve os dois casos |
| D2 | O total de hoje ignora a tarefa em execução: 28 min rodando e a tela segue em `05:00:00` (`src/domain/usecases/tasks/GetTodayTotals.ts:15`) | Somar o tempo corrente ou escrever "+28m em curso". **Perguntar antes:** não há regra documentada que diga se é intencional |
| D3 | O `⋯` não alinha entre linhas (x de 897 a 918 em Tarefas): a largura do chip e da duração varia. A skill `design-system` afirma que ele cai sempre no mesmo x | Largura fixa para chip e duração |

## 2. Tamanho das janelas

| Janela | Hoje | Sugestão |
|---|---|---|
| Principal, mínimo | não existe | 920×560 |
| Principal, inicial | 1100×700 fixo | 1100×700, limitado à área útil do monitor |
| Principal, ao reabrir | lembra só a posição, sem validar contra os monitores | lembrar tamanho e maximizado; validar a posição |
| Popup | 288×380 | 320×440 |
| Compacto | 68×44 | manter |
| Toast | 320×88 | não avaliado |

- **Largura mínima.** O cabeçalho do Planejamento cabe em 860 px e corta em 800; Configurações corta
  em 760. Somados os 52 px do rail de integrações, ausente na medição, dá 912. **A altura de 560 é
  julgamento, não medida.**
- **Tamanho inicial.** Full HD em 150% são 1280×720 lógicos, menos a barra de tarefas; 1366×768 em
  125% são ~1093×614. Os 700 px não cabem em nenhum dos dois. É conta, não teste no Windows.
- **Popup.** Em 288 px "Atualizar documentação" e quase todos os subtítulos truncam. Em 320×440 os
  nomes da lista couberam e apareceu uma planejada a mais.
- **Tela larga.** Em 1600 px o nome fica a ~1.000 px da duração: limitar Tarefas e Histórico a
  ~1200 px centrados.
- **Onde mexer:** `src-tauri/tauri.conf.json`, `src/presentation/hooks/useStartupWindow.ts`
  (`MAIN_WINDOW_SIZE`; posição salva nas linhas 24-31 e 72) e `src/shared/utils/windowPosition.ts`
  (`POPUP_SIZE`). Os tamanhos se repetem entre o conf e o TypeScript e precisam concordar.

## 3. Deixar mais limpo

- **L1. Billable só na exceção.** O chip verde aparece em quase toda linha e chama mais atenção que
  o nome. Mostrar só "Non-billable" e trocar pelo menu `⋯`. **Reverte decisão registrada**
  (`BillableChip` sempre escrito).
- **L2. Total repetido.** `05:00:00` aparece três vezes em Tarefas: saudação, cartão e cabeçalho da
  lista. Manter só o cartão.
- **L3. Formatos de duração.** Convivem `05:00:00`, `05:00`, `2h55m`, `12h45` e `5h de 8h`. Usar
  `HH:MM:SS` só no cronômetro e `1h45` no resto.
- **L4. Histórico.** Quatro faixas antes da primeira tarefa, que começa em 315 dos 700 px. Juntar
  "Selecionar tarefas" aos filtros e remover a faixa "Entradas".
- **L5. Formulário do Planejamento.** "Ações ao iniciar" ocupa três campos sempre abertos. Recolher
  em "+ Adicionar ação". Em 1093×574 o botão "Adicionar" fica abaixo da dobra.
- **L6. Dias vazios no Planejamento.** Cinco cartões "Nenhuma tarefa planejada". Uma linha fina por
  dia, com "+ Planejar".

Observações menores, sem proposta fechada: "Selecionar tarefas" tem três desenhos (Manual,
Planejamento, Histórico); no Manual, a lista de planejadas é cortada no meio da linha pela alça de
redimensionar; "Parar" é vermelho no omnibox e acento no popup; a faixa de períodos do Histórico
começa em x=84 e o resto em 88; o nome da página aparece na barra de título e no cabeçalho.

## 4. Modernizar

- **M1. Menos bordas, mais superfície.** No escuro, `surface` sobre `canvas` contrasta 1,08:1 e
  `raised`, 1,14:1; tudo depende de linhas. Clarear um pouco os dois e tirar parte dos divisores.
- **M2. Texto pequeno.** Sidebar em 9 px e metadados em 10,5 px: subir para 10–11 e 11,5. `fg-muted`
  sobre `raised` dá 4,47:1 no escuro e 4,40:1 no claro, abaixo de 4,5:1.
- **M3. Botão primário no escuro.** Branco sobre o acento azul dá 3,72:1 (claro: 4,97:1). Escurecer
  um pouco o acento do botão.
- **M4. Sidebar.** "Receber" é ação no meio das páginas: levar ao rodapé, com Feedback e Config.
- **M5. Nomes diferentes para a mesma tela.** "Planos" abre "Planejamento"; "Manual" é uma tela e
  também o botão de ajuda em Configurações. Usar "Planejar", "Lançar" e "Ajuda".
- **M6. Estados vazios.** Só uma frase; incluir uma ação, como "Lançar horas" ou "Ver ontem".

## Andamento

| Etapa | Conteúdo | Status |
|---|---|---|
| 1 | D1, D2, D3 e a janela principal: mínimo, limite à área útil, memória de tamanho | pendente, aguarda o OK do usuário |
| 2 | Linha de tarefa: L1 e L3 | pendente, exige aval |
| 3 | Popup em 320×440 | pendente, exige aval |
| 4 | Histórico e Planejamento: L4, L5, L6 | pendente, exige aval |
| 5 | Cores e tipografia: M1, M2, M3 (2 modos × 4 acentos) | pendente, exige aval |

L2, M4, M5, M6 e a largura máxima em tela larga ainda não têm etapa.

**Próximo passo:** confirmar a etapa 1 com o usuário, com a pergunta do D2, e implementá-la numa
branch nova.
