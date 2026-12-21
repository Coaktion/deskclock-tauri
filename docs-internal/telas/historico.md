# 5.4 Tela de Histórico

> Extraído da §5.4 do CLAUDE.md em 2026-08-10, verbatim.

### 5.4 Tela de Histórico

#### Filtros
- **Rápidos:** Hoje | Último trabalhado | 7 dias | 30 dias | Este mês.

> **"Último trabalhado" não é "ontem" — é a pergunta que alguém vai fazer olhando o rótulo.**
> Ele resolve para o **último dia com tarefa concluída antes de hoje**, e é justamente por isso
> que atravessa fim de semana, feriado e férias: na segunda de manhã, o dia anterior de trabalho
> é a sexta, não o domingo vazio. E continua sendo a sexta mesmo depois de hoje ganhar registros —
> o corte é por dia, não pelo que já foi lançado.
>
> Quem resolve é `findLastDayWithCompletedTasks(workspaceId, { before: todayISO() })`
> (`ITaskRepository`). O `before` é opcional para não quebrar os mocks espalhados pelos testes, e
> o corte entra na query como o **instante local** em que o dia de corte começa (`startOfDayISO`):
> `start_time` é texto ISO em UTC, e compará-lo cru contra um `AAAA-MM-DD` recortaria o dia errado
> em todo fuso diferente de UTC.
>
> **O rótulo já foi "Dia anterior", e mudou por isso mesmo**: ele prometia *ontem*, e quando o
> filtro saltava para a sexta — ou não trazia nada — parecia defeito. A chave do tipo continua
> sendo `lastDay`; só o texto exibido mudou.
>
> Sem nenhum dia anterior com registro, a busca não encontra nada e o vazio tem **mensagem
> própria**: "Nenhum dia trabalhado antes de hoje". O genérico "Nenhum registro encontrado" não
> serve aqui — sobre um filtro que ninguém preencheu, ele lê como defeito do app em vez de
> resposta. Quem escolhe é `emptyResultMessage` (`sections/history/emptyResultMessage.ts`), a
> partir do `searchedQuick` — **o filtro da busca que rodou**, e não o que está na tela: o painel
> avançado muda `filters.quick` sem buscar. A mensagem chega ao `HistoryTasksTab` por prop, porque
> a aba foi extraída justamente para não guardar estado de filtro.
- **Busca por nome enquanto digita** (T10, 2026-12-21): a busca roda **300 ms depois da última
  tecla** no campo de nome, com os filtros como estão no disparo; apagar o campo também busca. Enter
  segue imediato e descarta a busca agendada, e trocar de pílula também — senão a mesma busca
  rodaria duas vezes. O adiamento é o `useDebouncedCallback` (`presentation/hooks`), que dispara a
  versão mais recente do callback e limpa o timer ao desmontar. Os outros filtros continuam
  esperando Enter ou "Buscar".
- **Avançados:** Período início/fim, Nome, Projeto, Categoria, Billable.
- **Botões:** Buscar | Exportar resultados.
- **Os dois blocos de filtro rolam com o resultado.** Só o `PageHeader` fica fixo: a tela tem um
  rolador único, e as pílulas de período, a busca e o painel avançado são os primeiros filhos
  dele. Antes eram irmãos `shrink-0` da área de resultado, presos ao topo.

#### Resumo por IA — fora da tela

**A aba Resumo saiu em 2026-12-04**, junto com as abas do resultado (§ abaixo). Foi decisão do
usuário, e o escopo foi **só a UI**: `HistorySummarySection`, `useDaySummaries` e o
`summaryProgressLabel` foram apagados; a rodada (`runDaySummaries`), o use case, a tabela
`day_summaries`, a rota `/day-summaries` e as tools `generate_day_summaries`/`list_day_summaries`
continuam de pé. Gerar resumo hoje é pedido pela API local ou pelo MCP.

As regras da geração — teto de 5 dias, cache por dia, hoje regerado, erro por dia, parada na cota —
moram no use case e estão em `docs-internal/integracoes/llm.md`. O que esta seção descrevia e
morreu com a aba: o disparo ao abrir a aba, a chave `workspace|dias` contra o recarregamento por
`TASKS_CHANGED` e o botão "Tentar novamente". Se o resumo voltar à tela, os três voltam juntos —
sem a chave, cada tarefa salva pagaria de novo pelos mesmos dias.

> **Andamento (2026-12-04):** mergeado local em `develop` e `main` (`a9cfb94`), **sem push**.
> A pendência menor do reviewer foi resolvida em seguida (branch `refactor/summary-scope-note-location`):
> `summaryScopeNote` saiu de `presentation/hooks/daySummaries.ts`, que não tinha hook nenhum, e
> mora junto de `runDaySummaries` em `presentation/integrations/daySummaries.ts` — o único
> consumidor é o handler da API local. Nada pendente nesta seção.

#### Totalizadores e linha do tempo
**Não há mais abas** (2026-12-04, decisão do usuário). No lugar do `SegmentedControl`, grudada no
topo do rolador (`sticky top-0`, fundo `bg-canvas`, `z-10`), fica a faixa
`sections/history/HistoryTotalsBar.tsx`: cinco `KpiCard compact` lado a lado, na altura que era do
seletor de abas. Abaixo dela, direto, a lista de entradas (`HistoryTasksTab`).

- **Total** · **Billable** · **Non-billable** · **Registros** — rótulo e valor, sem trilho nem
  dica. Billable e Non-billable trazem ao lado das horas o **percentual do total** (`aside`,
  `shareOfTotal`), que some quando o total é zero.
- **Linha do tempo** — o quinto cartão, que só cabe na linha porque os outros encolheram. Mostra
  quantos **projetos distintos** o resultado tem (`countProjects`; tarefa sem projeto não conta) e
  é um botão: abre `HistoryTimelineModal` (`Modal size="xl"`), com a linha do tempo e a
  distribuição por projeto que eram a aba KPIs. É consulta ocasional, e por isso não disputa a tela
  com as entradas.

> **A linha do tempo tem uma pista por dia** (T10, 2026-12-21, forma decidida pelo usuário). Uma
> pista fina por **dia com registro** — dia sem registro não vira pista vazia —, na ordem da lista,
> com o dia à esquerda (`Seg 15`) e o total do dia à direita (`1h30`). O eixo de horas é um só,
> embaixo, **ajustado aos dados**: da hora cheia do início mais cedo à do fim mais tarde do
> resultado, para nada ser cortado; rótulos de hora em hora até 8h de faixa, senão de duas em duas,
> com a faixa fechando num múltiplo do passo. Tarefa que atravessa a meia-noite para no fim da
> pista do dia em que começou; tarefa sem fim não desenha barra. Com muitos dias o corpo do modal
> rola e o eixo fica grudado no pé (`sticky bottom-0`). A conta mora em
> `sections/history/timelineLayout.ts`, pura e testada. Antes era uma pista só, de 6h a 22h fixos,
> com as tarefas de todos os dias sobrepostas.

> **Já foram três abas** (Tarefas · KPIs · Resumo, de 2026-08-28 a 2026-12-04). A aba KPIs
> escondia os totalizadores atrás de um clique, e eles são o número que se quer ver sempre; a
> linha do tempo e a distribuição, não. A inversão foi essa: o número sobe para o topo, o detalhe
> desce para o modal.

#### Resultados
- **Totalizadores:** Total | Billable | Non-billable | Registros — na faixa compacta do topo (§ acima).
- **Agrupamento por dia:** Header do grupo = "Ter. 7 de abr de 2026 — 8:00" (dia da semana abreviado + data + total de horas do dia).
- **Por grupo-dia:** Botão exportar individual.
- **Por tarefa:** a linha é o `DayEntryRow` — **Editar** (modal) e **Excluir** no ⋯ e no clique
  direito, clique na linha edita fora do modo de seleção e marca dentro dele, `E` e `Del` com o
  foco na linha. Sem ▶ e sem círculo: lançamento passado não inicia nem se conclui. Excluir não
  pede confirmação e **se desfaz** (toast com Desfazer e `Ctrl+Z`), a linha e o lote da seleção
  pelo mesmo caminho. O desenho e o porquê estão em
  `docs-internal/specs/acoes-da-linha-planejada.md` (G5).
- **A ação da origem fica no menu, não na linha:** a tarefa que veio de uma planejada lista a ação
  **atual** da origem (`actionsOfPlanned`, sobre as planejadas do workspace ativo) na seção que
  abre o ⋯ e o clique direito — uma ação é o item, duas ou mais viram o submenu "Ações". A `Task`
  não guarda cópia, e a origem excluída não mostra nada. Some no modo de seleção junto com o menu
  inteiro. **O ⚡ que morava ao lado do chip saiu na H1** do spec
  `acoes-da-linha-planejada.md`: era o segundo controle disputando a faixa com o chip e a duração.

---
