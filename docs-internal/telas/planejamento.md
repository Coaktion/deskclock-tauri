# 5.3 Tela de Planejamento

> Extraído da §5.3 do CLAUDE.md em 2026-08-10, verbatim; estendido em 2026-11-28 com as visões
> Kanban e Alocação. As decisões do usuário sobre essas duas — e o porquê de cada uma — estão no
> spec `docs-internal/specs/planejamento-kanban-alocacao.md`; aqui fica o que a tela é.

### 5.3 Tela de Planejamento

> **Decisão de produto:** A visão "Hoje" foi removida. A visão Semana já permite selecionar qualquer data (incluindo hoje) e é suficiente para todos os fluxos de planejamento.

A tela tem **três visões** — **Lista**, **Kanban** e **Alocação** — sob um header comum. A casca é o
`WeekPlanningView`: ela guarda só o que o header controla (a semana e o mês navegados, o contador, o
filtro de dia que a Alocação passa para a Lista, o modal de nova tarefa e o desfazer da exclusão), e
as visões são componentes irmãos (`PlanningListView`, `PlanningKanbanView`,
`PlanningAllocationView`). Nenhuma delas instancia `infra/`.

#### Header comum

- **Título, alternador e o resto à direita.** `Planejamento` · alternador `SegmentedControl`
  (Lista | Kanban | Alocação) · à direita: ← período →, pílula "Semana atual" / "Mês atual",
  contador de concluídas e, fora da Lista, o botão primário **Nova tarefa**. O alternador é o
  primitivo do design system (selecionado em acento cheio), não o `surface` + anel do quadro —
  divergência mantida pelo usuário.
- **A visão escolhida é persistida** (`planningView`, via `usePersistedConfigValue`, como
  `planningFormCollapsed`): quem trabalha no Kanban não quer voltar a ele a cada abertura.
- **Semana e mês têm deslocamentos independentes.** Lista e Kanban navegam por semana
  (`weekOffset`); a Alocação, por mês (`monthOffset`). Ir e voltar entre as visões não faz uma perder
  o lugar da outra. As setas têm nome acessível ("Semana anterior" / "Mês anterior").
- **Contador em pílula mono** (`Badge` neutro, `font-mono tabular-nums`): `3/12 concluídas`, os
  pares tarefa×dia da semana visível. Na Alocação ele some — ela é do mês, e o contador contaria o
  que a tela não mostra.
- **Nova tarefa só fora da Lista**: na Lista quem cria é a coluna do formulário; no Kanban e na
  Alocação a coluna some (com ela aberta cada coluna de dia ficava com ~127 px) e a criação vai para
  o modal, aberto com a data de hoje.
- **A pílula "Semana atual" é botão e indicador ao mesmo tempo** (na Alocação, "Mês atual"), no lugar que era do botão de importar da Agenda. Navegadas algumas semanas, o intervalo em dd/mm não responde sozinho "esta é a de hoje?" — a pílula **acesa** é a resposta, e **apagada** é o caminho de volta em um clique. Fica sempre visível, e não desabilita na semana atual. É o **último atalho desse tipo**: a pílula "Hoje" do campo Data única saiu (ver abaixo), e ali quem responde "que dia é" é o próprio campo, sempre preenchido. Volta também o filtro de dia para "Todos", como as setas.
- **Tour.** O passo do header descreve setas, pílula, contador e Nova tarefa; um passo próprio
  aponta para o alternador (`data-tour="planning-views"`, numa casca em volta do
  `SegmentedControl`, que não repassa atributos) e explica as três visões. Os passos seguintes
  apontam para alvos que só existem na Lista, então **o "?" fora da Lista troca para ela antes de
  começar** e espera 400 ms para ela montar — o mesmo prazo do tour automático da primeira visita,
  que já cai na Lista por ser a visão padrão.

#### Lista

A visão original da tela, e a padrão: o formulário e a semana em cartões por dia.

- **Layout em duas colunas (só na Lista):** formulário fixo à esquerda (`PlannedTaskForm`), semana à direita — o mesmo arranjo do Lançamento Manual (§5.8). As duas telas de entrada compartilham o vocabulário visual dos campos em `presentation/components/fieldStyles.ts`; **não duplicar essas classes**, ou um ajuste numa tela desalinha a outra em silêncio.
- **A coluna do formulário recolhe** (`CollapsibleFormColumn`, o mesmo componente do Lançamento Manual): sobra uma faixa de 36 px com o rótulo de pé, e a lista fica com a tela inteira. O estado é **persistido** por tela (`planningFormCollapsed`, `retroactiveFormCollapsed`) — quem recolheu quer espaço para trabalhar, e reabrir a cada navegação desfaria o pedido. Não há toggle em Configurações: o controle é o próprio botão da coluna. O `data-tour` vive na casca, não no formulário, para o tour ter alvo mesmo com a coluna recolhida.
- **E ela é arrastável**, pelo divisor à direita (`useResizablePanel` + `ResizeHandle`), entre 224 e 560 px, com o padrão em 256 px — a largura que ela tinha fixa, então quem nunca arrastar não vê diferença. A largura mora em **outra chave** (`planningFormWidth`, `retroactiveFormWidth`), e é isso que faz a coluna reabrir na largura de antes.

> **O divisor é a borda, e a base é reaproveitável.** O `formColumnShellClass` deixou de trazer
> `w-64` e `border-r`: a largura é escolha do usuário (classe do Tailwind é estática e não a
> expressa) e a linha passou a ser o próprio `ResizeHandle`, ou haveria linha dupla. A área de
> clique é 4 px para cada lado de um traço de 1 px — traço grosso o bastante para pegar seria um
> risco permanente no meio da tela.
>
> Três decisões do hook: o arraste usa **pointer capture**, não listener no `document`, então sair
> da janela no meio do gesto não o perde e não há par de listeners para remover em cada caminho de
> saída; **persistir é no soltar**, porque `config.set` grava no SQLite e um `UPDATE` por quadro é
> o custo mais fácil de evitar; e **arrastar 40 px abaixo do mínimo recolhe** — a folga existe
> porque o mínimo é o destino mais procurado do arraste, e recolher ali sem querer seria comum.
> Recolher assim **não** persiste a largura encolhida: o gesto pediu para sumir, não para reabrir
> espremido.
>
> **A geometria é uma prop só, `anchor` (`left` | `right` | `top` | `bottom`)**, e dela saem o
> eixo, o sinal (crescer é para longe da borda), o cursor, quais setas respondem e a orientação
> ARIA. Duas props — eixo e sentido — abririam a chance de combiná-las ao contrário. O
> `ResizeHandle` lê o eixo do **próprio `aria-orientation`**, que já vem no `handleProps`: não
> existe um segundo lugar onde errar o eixo, e o desenho não tem como discordar do gesto.
>
> Teclado e leitor de tela vêm junto: `role="separator"` com os limites, setas **do próprio eixo**
> ajustando de 16 em 16 px (consumir a seta do eixo alheio roubaria a tecla de quem navega a tela),
> `Home` e duplo clique voltando ao padrão.

- **Dias úteis por padrão, semana inteira sob configuração.** Sábado e domingo não aparecem no planejamento a menos que **Exibir fim de semana** (`showWeekend`, na seção Jornada das Configurações) esteja ligada — desligada é o padrão. `recurringDays` continua na escala do `Date` (0=Dom…6=Sáb): a lista de dias da recorrência oferece 1 a 5, ou 0 a 6 com a config ligada, mas **não** reindexe os valores, ou toda tarefa recorrente já gravada muda de dia. A lista sai de `weekdayOptions(showWeekend, weekStartsOn)` (`shared/utils/weekdays.ts`), fonte única dos quatro editores de planejada — copiá-la de volta deixa um deles oferecendo cinco dias em silêncio, e há trava de convenção (`weekdayLists.test.ts`) reprovando a quinta cópia. **A ordem segue `weekStartsOn`**, a mesma das pílulas de dia: duas ordens na mesma tela fariam a lista parecer duas semanas diferentes. Com o fim de semana desligado a escolha não muda nada — sem sábado e domingo, sobra segunda a sexta nos dois modos.

> **A regra vale também na entrada, e o import da Agenda era o único lugar que ainda não a
> cumpria.** Ele listava a semana inteira e oferecia os sete dias na recorrência, então o evento de
> sábado nascia planejada sem dia onde aparecer. Com **Exibir fim de semana** ligada o import passa
> a cobrir os sete dias — a semana da barra lateral, o rótulo do período e o descarte na origem
> leem a mesma config. O descarte é **na origem** — a lista de eventos
> logo depois da busca —, não só na renderização dos dias: escondido mas presente na lista, o evento
> continuava selecionado por padrão, entrava na contagem do botão e era importado do mesmo jeito. Os
> dias sugeridos pela recorrência do Google são aparados pela mesma régua, ou a série que repete às
> segundas e aos sábados guardaria um `6` que a lista de dias não mostra nem permite desmarcar.

- **Botões rápidos de dia:** Todos | Seg | Ter | Qua | Qui | Sex — mais Sáb e Dom com o fim de semana ligado —, no topo da coluna da direita. Ao clicar em um dia, filtra a lista e preenche o campo Data do formulário automaticamente.
- **Barra de seleção:** "Selecionar tarefas" fica na **mesma linha dos botões de dia**, encostado à direita (`ml-auto`) — não no header, e só aparece havendo ao menos uma tarefa. Uma linha só para a barra custava altura que é da lista. Com o fim de semana ligado são sete pílulas e o grupo rola horizontalmente; a rolagem fica no grupo das pílulas, não na linha: na linha, os botões de seleção sairiam da tela junto com os dias.
- **Formulário inline:** Nome, Projeto (autocomplete), Categoria (autocomplete), Billable, campos personalizados, agendamento e ações — empilhados na coluna.
- **Campo Data única já nasce preenchido, e não tem atalho "Hoje".** O botão dizia duas coisas ao mesmo tempo — "a data é hoje" e "leve a data para hoje" —, e aceso lia como filtro. No lugar dele, o campo abre com o dia navegado (ou com hoje, sem um) nesta coluna, e com hoje nos dois formulários de edição quando a tarefa não tem data gravada (`usePlannedTaskEditor`). **Data já gravada não é sobrescrita**: alternar para "Recorrente" e voltar devolve o dia escolhido.
- **Tipos de agendamento:**
  - `specific_date`: Dia único. Campo data preenchido de saída.
  - `recurring`: Seleção de dias da semana. Sem data de término. Aparece até ser excluída.
  - `period`: Data início + Data fim. Aparece durante todo o período.
- **Ações por tarefa:** Array de `{ type: "open_url" | "open_file", value: string, label?: string }`. URL auto-completa `https://` se ausente. N ações por tarefa. As ações não são disparadas automaticamente ao iniciar. Elas se alcançam **sem iniciar a tarefa e sem abrir a edição**, pela seção que abre o menu ⋯ da própria linha — e o clique direito (aqui e na lista do popup): uma ação é o item, clicável direto; duas ou mais viram o submenu "Ações". Continuam disponíveis como chips durante a execução — no card do popup, no omnibox e no `RunningTaskEditSheet` (ver §6.5). **O ⚡ que ficava na linha saiu na H1** do spec `acoes-da-linha-planejada.md`, e com ele a disputa de largura com o chip e a duração. **No modo de seleção o menu some**, pelo mesmo motivo que o Play: ali a linha inteira é alvo de marcar, e um controle que engole o clique faria a tarefa recusar a seleção justamente enquanto se escolhe o que excluir em lote.
- **O sub-formulário de ação tem uma grafia só**, o `PlannedActionsField`, e é ele que serve as três telas que editam ações: esta coluna, o `EditPlannedTaskModal` e o `PlannedTaskEditSheet` do popup. Estava escrito três vezes e as três já discordavam (`text-purple-400` cru no glifo de arquivo em duas, três controles de remover, três de adicionar), mas o que cobrava caro era outra coisa: acrescentar um campo custava três edições em **dois** donos de estado, porque o `PlannedTaskForm` guardava o seu próprio par `newActionType`/`newActionValue` em vez do `usePlannedTaskEditor` — que hoje expõe só `actions`/`setActions`. O `compact` empilha o tipo acima do valor para as duas colunas estreitas (280 px aqui, 264 no painel), no mesmo eixo do `CustomFieldInputs`; **o rótulo da seção fica no call site**, porque os três dizem coisas diferentes e aqui ele carrega junto o divisor que quebra a coluna em blocos. A ordem dos campos é a da leitura — que tipo é, como se chama, para onde aponta —, com o acrescentar encostado no último, que é onde o Enter cai depois de digitar o valor.
- **Tecla Enter:** Se autocomplete fechado → cria a tarefa. Se autocomplete aberto → seleciona item.
- **Edição:** abre modal completo, pelo **clique na linha** (fora do modo de seleção) ou pelo item Editar do menu.
- **Ações da linha:** círculo de concluir à esquerda, **Play fixo** na última coluna (vazia, mas reservada, na concluída do dia e no modo de seleção; com outra tarefa ativa ele **troca** — "Trocar para esta tarefa", com Desfazer no toast, §6.1 —, e só na linha da própria execução fica desabilitado), e só o **⋯**, sempre visível (H2). O ⋯ e o clique direito abrem o mesmo menu (Editar, Duplicar, Copiar link, Excluir), e a linha focada aceita atalhos. Excluir continua sem confirmação, mas o toast traz **Desfazer** (e `Ctrl+Z`). O desenho, os gestos, o teclado e o desfazer estão em `docs-internal/specs/acoes-da-linha-planejada.md`; **leia antes de mexer na linha**, porque ali estão também as divergências declaradas do wireframe 3e.
- **Copiar link não abre nada.** Monta o `deskclock://task/share` da tarefa (`plannedTaskToSharePayload` + `buildShareLink`), escreve na área de transferência e avisa por toast: é uma ação de um clique só, e um modal para mostrar o endereço só acrescentaria o clique de fechar. Até 2026-09-18 se chamava "Compartilhar". O que o link leva e o que ele deliberadamente deixa para trás (agendamento, recorrência, data, ações, ids) está em `docs-internal/specs/compartilhar-tarefa.md`; a linha da planejada é a **única** origem de link no app, e a chegada não é aqui — é o modal que o deeplink abre, de qualquer tela.
- **O chip de faturamento fica parado.** A ordem da direita é `⋯ · chip · duração · ▶` (H2): o ⋯ tem coluna própria e **sempre visível** antes do chip, e o Play fica por último, numa coluna reservada mesmo na tarefa concluída. Nada ali cresce no hover, então nada anda — antes a célula do ⋯ abria em largura, e com o chip à frente dela ele saltava no instante em que o cursor entrava na linha. Desde que o chip virou controle (`bbb4a1b`), posição estável é requisito, não acabamento.
- **Importar Google Agenda:** **não se entra por aqui.** O botão que ficava ao lado da navegação de semana foi removido — o modal abre pelo rail de integrações e pela tela de Integrações, que é onde está o seletor de workspace que governa o destino do import (§5.7). Ter dois caminhos para o mesmo modal era justamente o que fazia o import nascer num workspace diferente do que o Planejamento mostra na tela.

#### Realce da tarefa em execução (Lista e Kanban)

- **A linha que está rodando se acende**, e o realce é um par: um ponto de 6px **ao lado do nome**,
  na mesma fileira das marcas de recorrência e do sino (a de execução vem primeiro), e a faixa
  inteira tingida. Nenhum dos dois basta sozinho — o fundo em 5% não se lê como estado por quem não
  distingue o tom, e o ponto sozinho some numa lista cheia.
- **Em execução e pausada são estados distintos, não um mais fraco que o outro.** Em execução: ponto
  em `accent` **pulsando**, faixa `bg-accent/5`. Pausada: ponto em `paused`, **sem pulso**, faixa
  `bg-paused/5`. É a mesma língua do chip da barra de título e do omnibox rodando. O ponto carrega
  `title` ("Em execução" / "Pausada"), que é a única coisa que anuncia o estado sem ser cor.
- **A seleção vence o fundo.** Marcada, a linha volta ao `bg-accent/10` da seleção — é o gesto que o
  usuário está fazendo agora —, e o ponto continua lá. Fosse o contrário, a linha em execução
  sumiria no meio das outras justamente enquanto se escolhe o que excluir.
- **O sinal é o que já existia**: `playBlock === "self"`, a mesma leitura que decide se o ▶ desta
  linha está bloqueado por ela mesma (o `other` não bloqueia mais: troca, T2). `executionOf` (em
  `components/playAction.ts`, ao lado do `resolvePlayBlock`) traduz esse `self` mais o status da
  tarefa em curso no realce; quem deriva é a Lista (`PlanningListView`), porque o `PlannedTaskItem`
  só conhece o id da planejada. O realce em si é do `TaskRow`, então toda lista que passar a prop o
  ganha idêntico.

#### Lógica de Concluir/Pendente

- **Concluir:** Adiciona a data atual ao array `completed_dates`. Tarefa deixa de aparecer na lista de planejadas na Tela de Tarefas para aquele dia, mas permanece no planejamento.
- **Pendente:** Remove a data do array `completed_dates`. Tarefa volta a aparecer como planejada.

#### Kanban

- **A semana em colunas, uma por dia visível** (`showWeekend`, `weekStartsOn`), na casca do
  `SectionCard` sem alterar o primitivo (18 consumidores): dia em 600 e data em mono no `leading`,
  contador (`DayCountBadge`) no `action`, como na Lista. A lista de cards rola por dentro da coluna;
  **Planejar** (ghost) fica no pé, sempre à vista, e abre o modal com a data daquele dia.
- **Largura mínima de coluna, e o quadro rola na horizontal.** As colunas são
  `minmax(172px, 1fr)` (`kanbanGridColumns`, em `kanbanBoard.ts`): 172 px é a coluna do desenho
  (~170 px nas cinco colunas do `kanban.dc.html`). Com o fim de semana ligado, sete colunas divididas
  na largura da janela espremiam o card; agora o quadro rola. A classe é literal por coluna — o
  Tailwind não vê classe montada. O `dayGridColumns` de `planningDay.ts` ficou só com a Alocação,
  que não rola na horizontal.
- **Hoje leva o realce do destino do arraste**: borda em acento e corpo da coluna em `accent/6`,
  com dia e data em `accent-text`. Até 2026-11-28 era o tom `accent` do `SectionCard` (faixa do
  cabeçalho tingida); o usuário preferiu o realce do desenho. A coluna de destino do arraste recebe o
  mesmo realce — durante o gesto, hoje e o destino ficam acesos juntos. A borda vem por
  `border-accent!` no `className`: o `!` vence a borda que o primitivo já põe.
- **Card em três linhas — divergência declarada do desenho** (decisão do usuário em 2026-11-28):
  **1)** nome (até 2 linhas, desde a borda interna do card, sem recuo) · ponto de execução · ⋯ à
  direita; **2)** ponto e nome do projeto, sozinho na linha (truncado, nome inteiro no `title`);
  **3)** ícone de recorrente ou de período e horário em mono à esquerda, e à direita o grupo
  [círculo de concluir][▶]. O desenho põe o círculo e o ▶ na linha do nome e recua as linhas de
  baixo até ele (`.r2`, 22 px); o círculo ali comia ~22 px do nome e forçava esse recuo, então ele
  desceu, e as três linhas alinham à esquerda. Sem projeto, a linha 2 some; a 3 existe sempre,
  porque o círculo mora nela. Na concluída sai o ▶, mas o slot dele fica reservado vazio
  (`PlannedPlaySlot empty`): sem isso, o círculo recém-clicado andaria ~32 px para a direita e
  sairia de baixo do cursor que quer desfazer. O ▶ é o `PlannedPlaySlot` compartilhado com a Lista e o popup, de 28 px;
  o desenho tem 20 px, mas o primitivo não aceita tamanho nem classe, e mudá-lo mexeria nas outras
  duas telas — uma margem negativa impede que ele alongue o card. Pausada tinge em `paused`, como o
  `TaskRow`; o sino de reunião não aparece no card. Menu ⋯ e clique direito são os da Lista
  (`usePlannedRowControls`, `PlannedRowPopups`), e o clique no card abre a edição.
- **Só a data única arrasta.** Recorrente e período não têm um dia que seja só daquela ocorrência —
  mudar um mexeria em todas as semanas —, e a concluída também não: a conclusão é gravada **por
  data**, e mover a tarefa a perderia calada. Cada um diz por quê no `title` (`kanbanDragRule`), e o
  card que não arrasta tem `cursor-pointer`, porque o clique dele edita.
- **O gesto:** o card arrastado vira um `DragOverlay` com a sombra de overlay; na origem fica um
  espaço tracejado o tempo todo, que diz "Movendo para …" sobre outra coluna; no destino, uma linha
  de 2 px marca onde a tarefa cai — a posição da ordem da semana (`sort_order, created_at`), que
  mudar a data não altera (`kanbanInsertionIndex`). Soltar grava `scheduleDate` (o
  `update_planned_task` da API). Sem animação de volta: ela levaria o card à origem antes de a
  recarga o pôr no destino.
- **Erro no drop vira toast** ("Não foi possível mover a tarefa."). Falhando o `update`, a recarga
  não acontece e o card fica na origem — sem o aviso, pareceria que o arraste não pegou.
- **`@dnd-kit`, não drag-and-drop HTML5:** o webview do Tauri no Windows intercepta o HTML5 para o
  drop de arquivos. `PointerSensor` com `distance: 5`, para o clique continuar abrindo a edição; os
  controles do card param o `pointerdown`. O autoscroll do `@dnd-kit` rola o quadro quando o card
  chega perto da borda.

#### Alocação

O mês numa grade de dias, **só leitura**: responde "o que está planejado em cada dia", não mede
horas (a planejada não tem duração). Editar e arrastar ficam na Lista e no Kanban. É a variante A
do spec.

- **Grade de semanas × dias** (cinco, ou sete com o fim de semana), da semana que contém o dia 1 à
  que contém o último (`allocationMonthGrid`). A semana entra se **qualquer** dos sete dias é do
  mês, mesmo oculto — por isso um mês que começa no domingo abre com uma linha inteira do mês
  anterior em dias úteis. Dias de fora do mês esmaecem peça a peça, não a célula. Carrega o próprio
  intervalo (`usePlannedTasksForWeek(grid.start, grid.end)`), e as mutações de qualquer lugar a
  recarregam pelo evento `PLANNED_TASKS_CHANGED`.
- **A semana cresce com o conteúdo, e a grade rola na vertical.** A grade do mês é uma coluna flex
  e cada semana é `flex-1`: divide a área por igual quando cabe, e o `min-height: auto` do item flex
  não a deixa ficar abaixo do conteúdo — a semana cheia cresce até caber **tudo** (todas as faixas e
  todas as tarefas de data única), empurra as de baixo e a grade rola. **Não volte a um grid com
  linhas `minmax(%, auto)`:** o webview (WebKit) não resolvia o percentual dentro do contêiner que
  rola, e as semanas ficavam presas na fração, com as faixas vazando sobre a seguinte. Os dias da
  semana ficam num cabeçalho fixo acima do contêiner que rola. Até 2026-11-28 a semana tinha altura fixa, o excedente virava "+N mais" (com a
  altura medida por `useElementHeight`) e as faixas sem teto vazavam sobre a semana seguinte — o
  usuário preferiu ver tudo e rolar.
- **Período** vira faixa contínua atravessando os dias da semana, na cor do projeto a 24%; faixas
  sobrepostas empilham em lanes (`allocationWeekBars`: cada uma na primeira lane livre, na ordem de
  início). A faixa que continua de/para outra semana perde o raio daquele lado, inclusive a que
  começa em dia oculto. Quais dias ela cobre é o `occursOn`, a mesma regra da Lista.
- **Data única**: uma linha por tarefa (ponto + nome truncado, nome inteiro no `title`), riscada se
  foi concluída naquele dia **e** o dia já passou — o passado mostra o planejado, não o registrado.
- **Recorrentes num contador**: "↻ N recorrentes" no pé da célula, sempre abaixo dos itens, abre um
  popover com a lista do dia (nome + projeto). A recorrente não ocupa linha na célula para não
  disputar espaço com as pontuais (a variante B, todas listadas, foi descartada por isso). **Ela só
  aparece a partir do `createdAt`** (dia local) — sem isso preencheria os meses anteriores à sua
  existência; a regra vale só aqui (`occurrencesByDay` com `respectCreatedAt`).
- **O popover vai para o `body` por portal, em posição fixa** tirada do gatilho na abertura: dentro
  do contêiner que rola, um painel absoluto seria cortado na primeira e na última semana. Abre para
  cima (como o desenho) quando há mais espaço acima, para baixo senão, com a altura limitada ao
  espaço daquele lado; na última coluna, ancora pela direita. Rolar a grade ou redimensionar a
  janela fecha (a posição descolaria do dia); um aberto por vez; fecha com clique fora e com ESC,
  consumido **e parado** na captura da `window` — sem o `stopPropagation`, o `useGlobalShortcuts`
  esconderia a janela do app.
- **Hoje** é o número do dia em `bg-accent text-white` — um dos três `text-white` sobre acento do
  app (a skill `design-system` lista os três).
- **Resumo em uma linha.** Acima da grade, "Dias planejados no mês": por projeto, quantos dias do
  mês têm ao menos uma planejada dele (recorrentes incluídas), do maior para o menor; sem projeto não
  entra. Os chips têm nome truncado (largura máxima, nome inteiro no `title`) e ficam numa linha só;
  o que não cabe vira **+N projetos**, que expande a faixa quebrando linha, e expandida ela oferece
  **Mostrar menos**. Quantos cabem é medido (`AllocationSummary`): uma cópia invisível dá a largura
  natural de cada chip e do botão, um `ResizeObserver` acompanha a largura da linha, e a conta é pura
  (`summaryChipsThatFit`). Com nomes longos a faixa chegava a quatro linhas, roubando altura da grade.
- **Clicar no número do dia abre a Lista** na semana daquele dia, com o filtro no dia — sem passar
  pelo `goToWeek`, que zeraria o filtro.

#### Modal de nova tarefa

Fora da Lista, **Nova tarefa** (header) e **Planejar** (pé da coluna do Kanban) abrem o
`NewPlannedTaskModal`: casca `Modal` `md`, título "Nova tarefa planejada", Cancelar/Adicionar no
rodapé. O corpo é o **mesmo** `PlannedTaskForm` da coluna da Lista, não uma cópia — o formulário
ganhou `renderFrame`, e o modal passa a moldura dele, com o `useSubmitOnEnter` no painel. A data
inicial vem de quem abriu (hoje, ou o dia da coluna). **Depois de Adicionar o modal fecha**; a coluna
da Lista segue resetando e devolvendo o foco. O formulário fica em coluna única — o quadro põe
Projeto+Categoria e as Ações em duas colunas, e o usuário manteve a coluna única.

---
