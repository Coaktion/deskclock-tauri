# Planejamento: Kanban e Alocação

> Pedido do usuário em 2026-11-27: "uma visão melhor da minha alocação" — a semana em kanban e uma
> visão simples do que estava e do que está planejado nos meses em volta. Este documento é o
> contrato da feature; o andamento fica no fim.

## O que é

O Planejamento ganha um alternador **Lista | Kanban | Alocação** no header. A Lista é a tela de
hoje, sem mudança. As outras duas são novas:

- **Kanban** — a semana navegada em colunas, uma por dia.
- **Alocação** — o mês navegado numa grade de dias, mostrando o que está planejado em cada um.

## Decisões do usuário (2026-11-27)

1. **Alocação não mede horas.** Ela responde "o que está planejado em cada dia". A planejada não
   tem estimativa de duração e não vai ganhar uma por causa disto.
2. **O passado mostra só o planejado**, não o registrado. O que foi concluído aparece riscado.
3. **Colunas do Kanban são dias da semana**, não status. Arrastar muda a data só da tarefa de
   **data única**; recorrente e período não arrastam (mudar o dia de uma recorrente mexeria em todas
   as semanas) e dizem por quê no `title`.
4. **A Alocação é uma aba do Planejamento**, não página nova.
5. **Recorrentes na Alocação: variante A.** A célula do dia lista só data única e período; as
   recorrentes viram um contador ("↻ 2 recorrentes") que abre a lista do dia num popover. A variante
   B (todas listadas, recorrentes esmaecidas) foi descartada: na semana com duas faixas de período
   ela escondia justamente as tarefas pontuais atrás do "+N mais".
6. **No Kanban e na Alocação o formulário da esquerda some.** Com ele aberto cada coluna de dia
   ficava com ~127 px (e ~85 com o fim de semana ligado). Criar tarefa nessas visões abre um
   **modal** — botão **Nova tarefa** no header, e **Planejar** no pé de cada coluna do Kanban, que
   abre o modal com a data daquele dia.

## Desenho

O desenho é a especificação (ver memória do projeto). Os três quadros estão versionados ao lado
deste arquivo, em `planejamento-kanban-alocacao/` — são arquivos do canvas de design (`.dc.html`),
legíveis como HTML de referência: `kanban.dc.html`, `nova-tarefa-modal.dc.html` e
`alocacao.dc.html`. Os dados neles são fictícios.

### Header (as três visões)

`Planejamento` · alternador `SegmentedControl` (Lista | Kanban | Alocação) · à direita: ← período →,
pílula "Semana atual" / "Mês atual", contador de concluídas (Lista e Kanban) e, no Kanban e na
Alocação, o botão primário **Nova tarefa**. A escolha da visão é persistida (`planningView`), como
`planningFormCollapsed`.

### Kanban

- Uma coluna por dia visível (`showWeekend`, `weekStartsOn`), `SectionCard`-like: cabeçalho com dia,
  data em mono e contador; hoje em `accent-text`.
- Card: concluir · nome (até 2 linhas) · ponto de execução · ▶ ; segunda linha: ponto e nome do
  projeto, ícone ↻ (recorrente) ou de período, horário em mono quando há `startTime`.
- Estados: em execução (`accent/7` + borda acento + ponto), concluída (riscada, sem ▶), arrastando
  (sombra `--shadow-overlay`, coluna de destino com borda acento e fundo `accent/6`, linha de 2 px
  marcando onde cai, espaço tracejado na origem).
- Menu ⋯ e clique direito: os mesmos da linha da Lista (Editar, Duplicar, Copiar link, Excluir).
- Pé da coluna: **Planejar** (ghost) → modal com a data do dia.

### Modal de nova tarefa

Casca `Modal` `md` (460 px), título "Nova tarefa planejada", rodapé Cancelar/Adicionar. O corpo é o
**mesmo** `PlannedTaskForm` da coluna da Lista — não uma cópia —, com a data inicial vinda de quem
abriu. O véu cobre a janela inteira, como todo `Modal`; um véu só sobre o quadro seria uma segunda
forma de modal.

### Alocação (variante A)

- Grade de semanas × dias úteis (sete com `showWeekend`), começando na semana que contém o dia 1 e
  terminando na que contém o último dia. Dias de fora do mês esmaecidos.
- **Faixa de resumo** acima da grade: por projeto, quantos dias do mês têm ao menos uma planejada
  dele (recorrentes incluídas), ordenado do maior para o menor.
- **Período** vira faixa contínua atravessando os dias da semana, com a cor do projeto a 24%;
  sobrepostas empilham em lanes; faixa que continua de/para outra semana perde o raio daquele lado.
- **Data única**: uma linha por tarefa (ponto + nome), riscada se concluída naquele dia e o dia já
  passou. ~~O que não cabe vira "+N mais".~~ Desde a Fase 5 a semana cresce com o conteúdo e a
  grade rola — tudo aparece (ver `telas/planejamento.md`).
- **Recorrentes**: link "↻ N recorrente(s)" que abre popover com a lista (nome + projeto). Uma
  recorrente **só aparece a partir do `createdAt`** — sem isso ela preencheria os meses anteriores à
  sua existência. A regra vale só aqui; a Lista e o Kanban continuam como hoje.
- Clicar no número do dia vai para a **Lista** na semana daquele dia, com o filtro no dia.

## Limites aceitos

- Planejada excluída some também do passado — o app não guarda histórico do plano.
- Recorrente não tem fim, então ocupa todos os meses futuros.
- Mover uma ocorrência de recorrente/período para outro dia não existe (não há instância por dia).

## API e MCP

A leitura já tem paridade: `GET /planned-tasks?from=&to=` (`list_planned_tasks`) devolve as
planejadas que podem ocorrer no intervalo, e a expansão por dia é a mesma regra de domínio que a tela
usa. O arraste do Kanban é `update_planned_task` com `scheduleDate`. Nenhum `op` novo é necessário;
se a expansão por dia virar pedido de quem consome a API, ela entra como campo do DTO, não como rota.

## Arquitetura

- `domain/utils/plannedOccurrence.ts` — `occursOn(task, dateISO)` (o `isTaskOnDate` que hoje mora
  no `WeekPlanningView`) e `occurrencesByDay(tasks, startISO, endISO, opts)`; a opção
  `respectCreatedAt` liga a regra das recorrentes da Alocação.
- Presentation: o `WeekPlanningView` vira a casca com o alternador; Lista, Kanban e Alocação são
  componentes irmãos. Nenhum deles instancia `infra/`.
- Testes: Vitest só na lógica (domínio e hooks). Verificação visual em `pnpm tauri dev`, 2 modos ×
  4 acentos.

## Fases

| Fase | Entrega                                                                                 |
| ---- | --------------------------------------------------------------------------------------- |
| 1    | `plannedOccurrence.ts` + testes; `WeekPlanningView` passa a usá-lo                      |
| 2    | Alternador persistido + `NewPlannedTaskModal` (formulário some fora da Lista)           |
| 3    | Kanban, com arraste de data única                                                       |
| 4    | Alocação (variante A)                                                                   |
| 5    | Docs de tela (`telas/planejamento.md`), manual do usuário se couber, verificação visual |

## Andamento

- 2026-11-27 — desenho aprovado e decisões registradas. Branch `feat/planejamento-kanban-alocacao`
  (de `develop`).
- 2026-11-27 — **Fase 1 concluída.** `domain/utils/plannedOccurrence.ts` com `occursOn` (o antigo
  `isTaskOnDate` do `WeekPlanningView`) e `occurrencesByDay`. Duas regras acertadas na revisão:
  `respectCreatedAt` compara com o **dia local** do `createdAt` (o dia UTC punha a recorrente criada
  depois das 21h no dia seguinte), e período **sem início** não ocorre — igual ao SQL do
  `findForWeek`, que já descarta essas linhas, então a Lista não muda.
  Pendência registrada, fora desta feature: `PlannedTaskRepository.findForDate` repete a regra da
  recorrente depois do `hydrate` e pode passar a usar `occursOn` num `refactor` próprio.
- 2026-11-28 — **Fase 2 concluída.** `planningView` na config (`usePlanningView`), alternador
  `SegmentedControl` no slot `tabs` do `PageHeader`. O `WeekPlanningView` virou a casca (header,
  semana navegada, contador, modal) e o corpo da Lista foi para `PlanningListView`, com a coluna do
  formulário só nela. Kanban e Alocação são placeholder. Decisões e achados:
  - **Um formulário só:** `PlannedTaskForm` ganhou `renderFrame` — a moldura padrão é a coluna (o
    `<form>` com Adicionar embaixo); o `NewPlannedTaskModal` passa a dele, com Cancelar/Adicionar no
    rodapé do `Modal` e o `useSubmitOnEnter` do formulário no `onKeyDown` do painel (um handler, um
    Enter). **Depois de Adicionar o modal fecha**; a coluna segue resetando e devolvendo o foco.
  - `usePersistedConfigValue` é a base de `usePersistedFlag`, `useRetroactiveEntryMode` e
    `usePlanningView` — era o mesmo efeito escrito três vezes.
  - A navegação de semana, "Semana atual", o contador e **Nova tarefa** foram para a **direita** do
    header, como o desenho e a seção Header pedem (antes ficavam à esquerda). O contador some na
    Alocação; Nova tarefa aparece só em Kanban e Alocação, abrindo o modal com a data de hoje.
  - **Divergências do desenho mantidas, a decidir na verificação visual:** o modal usa o formulário
    em coluna única (o quadro põe Projeto+Categoria e as Ações em duas colunas); o alternador usa o
    `SegmentedControl` do design system (selecionado em acento cheio, o quadro desenha `surface` +
    anel); o contador segue "X de Y concluídas" em texto, não a pílula mono do quadro.
  - Pendências para fases seguintes: o tour do Planejamento aponta para alvos que só existem na
    Lista (fora dela os passos viram popover sem destaque) e não menciona o alternador — revisar na
    Fase 5. O desfazer da exclusão (`usePlannedTaskUndo`) mora na `PlanningListView`; o Kanban vai
    precisar dele na Fase 3 — subir para a casca quando houver o segundo consumidor. Na mesma hora,
    dar nome ao tipo da semana (hoje `ReturnType<typeof usePlannedTasksForWeek>`) e tirar o
    `DayFilter` de dentro da `PlanningListView`, para a casca não depender de uma visão.
  - Verificação visual pendente: o rótulo da semana passou de `truncate` a `whitespace-nowrap` no
    grupo da direita — conferir o header em janela estreita, além dos 2 modos × 4 acentos.
- 2026-11-28 — **Fase 3 concluída.** `PlanningKanbanView` (grade `grid-cols-5`/`-7`, `DndContext`
  do `@dnd-kit/core`), `KanbanColumn`, `KanbanCard` e a lógica pura do arraste em
  `components/kanbanBoard.ts` (quem arrasta e o `title`, destino, índice de inserção). As pendências
  da Fase 2 foram fechadas: o desfazer (`usePlannedTaskUndo`) subiu para a casca, o tipo da semana
  é `PlannedTasksWeek` e o `DayFilter` mora em `components/planningDay.ts`, com os rótulos de dia.
  Lista e Kanban compartilham `usePlannedPlay` (▶ e realce da execução), `usePlannedRowControls`
  (menu ⋯, clique direito, atalhos, concluir, edição, copiar link), `PlannedRowPopups` e
  `DayCountBadge` — o `PlannedTaskItem` passou a usá-los sem mudar comportamento. Decisões e achados:
  - **Coluna (decisão do usuário):** casca do `SectionCard` sem alterar o primitivo (impacto
    CRITICAL, 18 consumidores diretos). O cabeçalho do desenho — dia 600 + data mono — vai no
    `leading`, e o contador no `action`, como na Lista. Hoje usa o tom `accent` do `SectionCard`
    (faixa tingida), não só o texto em `accent-text` do quadro. A borda de destino vence a do tom
    com `border-accent!`.
  - **Concluída não arrasta** ("Concluída: desmarque para mover"): a conclusão é gravada por data, e
    mover a tarefa a perderia calada. A recorrente/período concluída mostra o aviso do tipo.
  - `@dnd-kit` e não DnD HTML5: o drag-drop nativo do webview do Tauri intercepta o HTML5 no
    Windows. `PointerSensor` com `distance: 5` para o clique continuar abrindo a edição; os
    controles do card param o `pointerdown`.
  - O espaço tracejado fica na origem o arraste inteiro e diz "Movendo para …" só sobre outra
    coluna; a linha de 2 px cai na posição da ordem da semana (`sort_order, created_at`), que mudar
    a data não altera.
  - **Divergências do desenho, a decidir na verificação visual:** o ▶ é o `PlannedPlaySlot` de 28 px
    (o quadro desenha 20); a pausada tinge em `paused`, coerente com o `TaskRow`; o card que não
    arrasta tem `cursor-pointer` (o clique edita); o contador da coluna de origem inclui a tarefa
    durante o gesto; sem projeto, a segunda linha mostra só ícone e horário, ou some; o sino de
    reunião rastreada não aparece no card.
  - Pendência menor: o `update` do drop não tem caminho de erro — falhando, o card fica no dia de
    origem sem aviso. É o mesmo tratamento que concluir e duplicar já têm nos hooks.
  - Verificação visual pendente (2 modos × 4 acentos, e o arraste no Windows), somando-se à da Fase 2.
- 2026-11-28 — **Fase 4 concluída.** `PlanningAllocationView` (faixa de resumo + grade),
  `AllocationWeekRow` (uma semana: fundo, número, faixas, itens e rodapé), `RecurringDayLink` (o
  "↻ N recorrentes" e o popover) e as contas puras em `components/allocationGrid.ts` (grade do mês,
  `shiftMonth`/`monthLabel`, `weekOffsetOf`, faixas em lanes, resumo por projeto, capacidade da
  célula). `useElementHeight` mede a altura real de cada semana — é ela que decide o "+N mais". O
  `grid-cols-5`/`-7` virou `dayGridColumns` em `planningDay.ts` (eram três cópias). Decisões e achados:
  - **A Alocação carrega o próprio intervalo** (`usePlannedTasksForWeek(grid.start, grid.end)`, que
    aceita qualquer intervalo), então só busca o mês com a visão montada. A casca segue carregando a
    semana para o contador e o modal; a criação pelo **Nova tarefa** recarrega a Alocação pelo evento
    `PLANNED_TASKS_CHANGED` — **conferir no app** que o `emit` chega ao `listen` da própria janela.
  - **Navegação por mês** com `monthOffset` próprio: trocar de visão não faz uma perder o lugar da
    outra. Clicar no número do dia muda para a Lista, ajusta o `weekOffset` (`weekOffsetOf`) e põe o
    filtro no dia, sem passar pelo `goToWeek`, que zeraria o filtro. As setas ganharam nome acessível.
  - **Só leitura:** itens e faixas não editam nem arrastam (YAGNI); editar é na Lista e no Kanban.
  - Semana entra na grade se **qualquer** dos sete dias é do mês, mesmo oculto — novembro de 2026 em
    dias úteis começa com uma linha toda de outubro, como no desenho. Faixa que começa em dia oculto
    perde o raio da esquerda (critério do desenho).
  - **Resumo:** planejada sem projeto (ou com projeto excluído) não entra; sem nenhum, a faixa diz
    "Nenhuma tarefa com projeto neste mês" — estado que o desenho não tem.
  - **Popover:** um aberto por vez; fecha com clique fora e com ESC, consumido **e parado**
    (`stopPropagation`) na captura da `window` — o `data-modal-open` sozinho não segura o
    `useGlobalShortcuts`, porque o React desmonta o painel num microtask antes de o evento chegar ao
    `document` e a janela do app sumia (achado do reviewer; é o mesmo motivo do `Menu`). O atributo
    fica como segunda guarda e suspende o Ctrl+Z enquanto aberto, como qualquer menu. Na última
    coluna abre para a esquerda. O dia fora do mês esmaece cada peça, não a célula — na célula o
    popover herdaria a opacidade. O clique-fora repete ~6 linhas do `useAnchoredPanel` (que é portal
    e abre para baixo): extrair um `useDismissOnOutsideClick` quando houver um terceiro chamador.
  - **Capacidade da célula** desconta o padding vertical dos itens (6 px); sem isso, em quase metade
    das alturas de janela a última linha vazava sobre o número do dia da semana seguinte. As faixas
    usam `occursOn` (mesma regra da Lista), sem segunda sentinela de fim nulo.
  - **Hoje** é `bg-accent text-white`, como no desenho — é o terceiro `text-white` sobre acento,
    junto do botão primário e do ✓ do `CompleteToggle` (a skill `design-system` diz "os únicos";
    atualizar lá se ficar).
  - Fundo fora do mês é `bg-surface/55` (o desenho escreve o `color-mix` à mão; renderiza igual).
  - O número do dia mede ~23 px contra os 22 da conta de capacidade, como no desenho (linha `auto`).
  - O `pnpm lint` acusa 18 erros em `.gitnexus/run.cjs`, artefato local do GitNexus ignorado pelo
    git — não existe no CI; o lint do código passa.
  - Verificação visual pendente (2 modos × 4 acentos), somando-se às das Fases 2 e 3; em especial o
    popover perto das bordas e a grade com o fim de semana ligado.
- 2026-11-28 — **Fase 5 concluída — a feature está completa.** `telas/planejamento.md` reescrito com
  as três visões, o manual (`docs/index.html`) ganhou "Três visões", "Kanban" e "Alocação", e o tour
  ganhou o passo do alternador (o "?" fora da Lista troca para ela antes de começar). Verificação
  visual feita com o usuário em `pnpm tauri dev`; as divergências registradas nas Fases 2–4 foram
  decididas assim:
  - **Mantidas como estão:** modal em coluna única (D1); alternador é o `SegmentedControl` do design
    system (D2); pausada em `paused`, `cursor-pointer` no card que não arrasta, segunda linha sem
    projeto e sem sino (D6); o `text-white` do dia de hoje na Alocação (D8) — a skill
    `design-system` agora cita três `text-white` sobre acento.
  - **Seguido o desenho:** contador do header na pílula mono (`Badge`, D3). O ▶ de 20 px (D4) só sai
    alterando o `PlannedPlaySlot` compartilhado, e o usuário pediu para não alterá-lo: segue 28 px.
  - **Coluna de hoje no Kanban** (D5): sem a faixa tingida; leva o realce do destino do arraste (borda
    acento + `bg-accent/6`). Durante o arraste, hoje e o destino ficam realçados juntos.
  - **Drop com erro** (D7): toast "Não foi possível mover a tarefa."
  - **Achados da verificação, decididos pelo usuário:** Kanban com largura mínima de coluna (172 px,
    `kanbanGridColumns`) e scroll horizontal, gap de 8 px entre colunas; card do Kanban em três
    linhas — nome e ⋯; projeto; marcas/horário à esquerda e [concluir][▶] à direita —, divergência
    declarada do desenho (o círculo na linha do nome comia ~22 px dela). Alocação: a semana cresce com
    o conteúdo e a grade do mês rola (saíram `cellCapacity`, o "+N mais" e `useElementHeight`); o
    resumo por projeto cabe numa linha, com "+N projetos" que expande (`AllocationSummary`,
    `summaryChipsThatFit`); o popover de recorrentes vai por portal com posição fixa, para o
    contêiner que rola não o cortar.
  - **Armadilha do WebKit:** linhas `minmax(%, auto)` num grid que rola não cresciam no webview — as
    semanas ficavam presas na fração e as faixas vazavam por cima da seguinte. A grade do mês virou
    coluna flex com semanas `flex-1` (o `min-height: auto` do item flex segura o conteúdo).
  - Fica sem verificar: o arraste do Kanban no Windows (`@dnd-kit`, escolhido justamente pelo
    webview do Windows) — conferir num build Windows (skill `windows-build`) antes ou logo depois da
    release.
  **Próximo passo:** integrar e publicar — merge da branch em `develop`, release (minor: feature
  nova), PR para `main`, tag e publicação da release.
- 2026-11-28 — **Publicada na v2.6.0.** Merge `--no-ff` em `develop`, manual com v2.6.0 na barra
  lateral, CHANGELOG reescrito, tag re-apontada após o amend; `main` = `develop` = tag `v2.6.0`
  (`cedbb86`), empurrados por fast-forward direto (o PR #28 fechou como mergeado sozinho). Os builds
  de Windows e Linux do `release.yml` passaram e a release foi publicada.
  **Próximo passo:** verificar o arraste do Kanban no Windows com o instalador da v2.6.0 (ou um
  build local pela skill `windows-build`): arrastar entre colunas, a linha de destino, o tracejado
  da origem, o cartão que não arrasta e o toast de erro. Se falhar, abrir `fix/` a partir de
  `develop` e sair num patch.
