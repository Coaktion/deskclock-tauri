# Fechamento do período: confiança no dado, troca e fechamento

> Revisão de produto de 2026-12-20: leitura das quatro áreas centrais (overlay/acompanhamento,
> lançamento manual, histórico, planejamento) e uma rodada de crítica com um agente sem contexto do
> projeto. O usuário aprovou os achados e pediu para executar **todos**, numa branch só, **uma task
> por sessão**, em qualquer ordem. Este documento é o contrato; o andamento fica no fim.

## A tese

O app **captura bem e fecha mal**. Para quem aponta horas por cliente, o resultado que importa é o
período correto e enviado, não o cronômetro. Por isso o investimento vai para **confiança no dado**
(intervalos reais, nada esquecido), **troca de tarefa barata** e **fechamento** (o que falta, o que
já foi enviado, correção em lote). O Planejamento não ganha visão nova.

## Como cada sessão trabalha

1. Escolha uma task com status **pendente** na tabela do Andamento (o usuário pode indicar qual).
2. Se ela tiver **decisão em aberto**, pergunte ao usuário antes de planejar (as recomendações estão
   na própria task) e registre a resposta na task.
3. Leia os docs do gatilho (§5 do `CLAUDE.md`) que a task toca. Planeje curto e implemente — a
   implementação vai para sub-agente; a sessão principal orquestra e revisa.
4. Testes, `pnpm exec tsc --noEmit`, `pnpm test`, `pnpm lint`, `pnpm format:check`.
5. **Pare e entregue ao usuário: o que mudou e como testar** (roteiro passo a passo no app).
6. Com o OK dele: `code-quality-reviewer`, commit na branch `feat/fechamento-do-periodo`, atualize
   o Andamento (status, commit, achados) e o doc da tela afetado, e faça o handoff.

Restrições: tudo na branch `feat/fechamento-do-periodo` (saiu de `develop`). **Sem push e sem
merge** até o usuário pedir. Paridade UI ↔ API/MCP vale: comportamento novo de tarefa que a API
também executa (parar, trocar, editar em lote) precisa existir lá.

## Achados confirmados no código (2026-12-20)

- **Pausa grava intervalo falso.** `pauseTask` e `resumeTask` regravam `startTime`
  (`src/domain/usecases/tasks/PauseTask.ts`, `ResumeTask.ts`). Executado com os use cases reais:
  9h–12h, pausa, retoma 13h, para 14h → exibido `13:00–17:00`, 4h; pausada às 12h e parada às 14h
  → `12:00–15:00`, 3h. A duração está certa; o intervalo não, e pode terminar no futuro. A regra
  escrita em `regras-de-negocio.md` §6.1 ("retomar continua de onde parou") não cobre isso.
- **Parar tem três regras.** Tela Tarefas exige nome+projeto+categoria e não deixa ajustar o
  término; o popup não exige e deixa ajustar; atalho global e bandeja param direto como
  **Pendente** (`App.tsx`, `stopTask(false)`), sem envio por tarefa.
- **Pendente não dispara o envio por tarefa** (`usePostStopLogic`, só `completed`). O envio
  **diário** não olha isso — pega toda tarefa concluída no banco.
- **Cancelar não tem desfazer** — a única ação destrutiva de tarefa sem volta.
- **Trocar de tarefa custa parar + responder + iniciar.** `startTask` recusa com tarefa ativa; o
  caminho de troca (`switchToTask`) já existe, usado por reuniões, API e link compartilhado.
- **Selo "Enviado" das entradas de hoje só consulta o Google Sheets**
  (`TodayEntriesSection.tsx`, `findSentIds("google_sheets", …)`).
- **Editar depois de enviar não avisa nada.** `task_integration_log` guarda `sent_at`, mas nada
  compara com `updatedAt`; no envio diário de Sheets e Clockify a tarefa já marcada é pulada para
  sempre.
- **Histórico:** sem estado de envio, sem edição em lote além de excluir/mover, busca só no Enter,
  linha do tempo empilha todos os dias numa pista 6h–22h.
- **Lançamento manual:** primeiro início sugerido é a hora atual mesmo em dia passado; sem lacunas,
  sem aviso de sobreposição, total do dia sem meta, lista do mais recente ao mais antigo.
- **Planejada de data única não feita some** no dia seguinte; não há "atrasadas".
- **Overlay compacto não mostra o nome** da tarefa nem no tooltip.

## O que fica de fora (decidido)

Estimativa/capacidade do dia e planejado × realizado; captura automática de apps; desconto
automático por ociosidade (pode perguntar, nunca descontar); vários timers simultâneos; quarta visão
ou edição na Alocação; painel de gráficos; sincronização bidirecional; bloquear registro por
sobreposição ou dado faltante (avisa ao registrar, exige só ao enviar).

## Tasks

### T1 — Pausa com intervalo real

**Problema:** achado 1. **Entrega:** o registro mostra horários que aconteceram.
**Decisão em aberto (D1):** (a) **retomar cria um registro novo** (recomendado: a tela Tarefas já
agrupa iguais; atenção a arredondamento e descarte <1 min passarem a agir por trecho, e ao
`plannedTaskId`/reunião rastreada que a nova linha precisa herdar) ou (b) guardar os trechos dentro
da tarefa (mais fiel, exige migration e muda todo consumidor de intervalo e as integrações).
**Registros antigos:** não inventar horário; no máximo marcar. **Testar:** o cenário 9–12/13–14.

**Decidido (2026-12-20):** D1 = **(a), retomar cria registro novo**. Pausar fecha o trecho
(`endTime` = hora da pausa); retomar conclui o trecho **sem regra nenhuma** e abre um registro com
os mesmos dados. **Regras de parada só no Parar final:** arredondamento e descarte <1 min agem só
no último trecho; a planejada é concluída uma vez; o envio automático (se Concluída) manda todos os
trechos da execução ainda não enviados (Monday faz um upsert só). O vínculo entre trechos é a
coluna `continues_task_id` (migration 019) — aprovada pelo usuário, porque o popup pausa/retoma na
própria janela e um vínculo em memória não sobreviveria. O cronômetro mostra o total da execução.
Registro pausado antes da atualização (sem `endTime`) mantém o comportamento antigo.

### T2 — Trocar de tarefa em um clique

**Entrega:** ▶ de outra tarefa (popup, omnibox, Planejamento, Entradas de hoje) com uma ativa
encerra a atual e inicia a nova via `switchToTask`; toast "Trocado de A para B" com Desfazer
(restaura o timer anterior).
**Decisão em aberto (D2):** a anterior termina como **Pendente** (recomendado) ou Concluída? Revoga
a guarda "`startTask` não inicia nada havendo tarefa ativa" só para o gesto de troca — atualizar
§6.1. Atenção à guarda do "Nova tarefa" do popup, que hoje depende do botão não existir.

**Decidido (2026-12-20):** D2 = **Concluída**, como o `switchToTask` já faz hoje (regras de parada,
conclusão da planejada e envio automático por tarefa). **Desfazer** apaga a nova (todos os trechos,
se ela foi pausada e retomada) e retoma a anterior a partir do **início original**, como se a troca
não tivesse acontecido; reabre a planejada só se a troca a concluiu. **Desfazer vale mesmo depois do
envio automático**, e aí — decisão do usuário, "novo trecho se foi enviada" — o registro enviado
fica como está e a anterior continua num **trecho novo** encadeado (`continuesTaskId`, como no
retomar), desde o fim gravado do enviado (ou desde agora, se o arredondamento
o pôs no futuro); regravá-lo com o mesmo id o deixaria marcado como enviado, e
Sheets e Clockify pulariam a duração final. Pausada, o enviado volta a ser o trecho pausado, sem
trecho novo. O toast avisa que o que já foi enviado fica como está. O popup pede a troca à
janela principal por evento (`TASK_SWITCH_REQUESTED`), onde vivem as regras de parada, o envio e o
desfazer. API/MCP sem mudança: o `start` já trocava como Concluída.

### T3 — Uma regra para parar

**Entrega:** parar sempre salva; registro sem nome/projeto/categoria fica **incompleto**, com marca
visível nas listas; a cobrança vai para o envio. Ajustar término em toda superfície com espaço
(omnibox também); atalho e bandeja param direto com toast "Ajustar".
**Decisões em aberto (D3):** (a) parar deixa de exigir dados na tela Tarefas? (recomendado: sim);
(b) o envio automático por tarefa passa a depender de o registro estar completo, e não de
"Concluída"? (recomendado: sim — "Concluída" fica só para a planejada); (c) atalho/bandeja: como
Pendente (hoje) ou como Concluída?

### T4 — Cancelar com desfazer

**Entrega:** cancelar (popup, omnibox, barra de título) mostra toast com Desfazer e `Ctrl+Z`,
restaurando a tarefa em execução com o tempo correndo desde o início original. Reaproveitar o
padrão de `useTaskUndo`/`useUndoableDelete`. Sem confirmação.

**Decidido (2026-12-20):** depois da T1 a tarefa ativa é só o último trecho, e cancelar apagava só
ele. Decisão do usuário: cancelar apaga **a execução inteira** (todos os trechos da cadeia
`continuesTaskId`, como antes da T1), menos o que já foi enviado — a cadeia é cortada no último
trecho presente no `task_integration_log` (caso do desfazer de troca enviada da T2). Desfazer
restaura todos com os mesmos ids. Toast: **"Tarefa cancelada: <nome>"** ("Tarefa cancelada" sem
nome), com Desfazer e Ctrl+Z pelo `UNDO_WINDOW_MS`.

### T5 — Histórico como fechamento: estado de envio e pendências

**Entrega:** por registro, estado por integração ativa — não enviado · enviado em DD/MM ·
**alterado após o envio** (`updatedAt > sent_at`). Filtro "Pendências" (incompletos, não enviados,
alterados). Dizer "enviado em", nunca "sincronizado". Inclui corrigir o selo das Entradas de hoje
para todas as integrações ativas, não só Sheets.
**Atenção:** o envio diário de Sheets/Clockify pula tarefa já marcada; decidir com o usuário se
"alterado após o envio" volta a ser elegível ao reenvio (Monday é upsert; Clockify duplicaria).

### T6 — Edição em lote no Histórico

**Entrega:** na seleção, além de Excluir e Mover: definir projeto, categoria (respeitando
`project_categories`) e faturável, com Desfazer. Avisar quando a seleção tem registro já enviado.
Use case no domínio + rota na API/MCP.

### T7 — Lançamento manual que enxerga o dia

**Entrega:** (a) primeiro início sugerido em dia passado = fim do último registro do dia, ou início
de jornada se vazio; (b) lista em ordem cronológica com **lacunas como linhas clicáveis**
("11:00–13:00 sem registro") que preenchem o formulário; (c) aviso de sobreposição no formulário,
sem bloquear; (d) total do dia contra a meta diária.
**Decisão em aberto (D7):** ordem cronológica crescente substitui a atual (mais recente primeiro)?
Lacuna mínima para aparecer (ex.: 15 min)? Precisa de "início de jornada" em Configurações?

**Decidido (2026-12-20):** D7 = lista **crescente, sempre** (substitui a atual); lacuna mínima
**15 min, fixa**; **início e fim da jornada** entram já em Configurações → Geral → Jornada (com
API/MCP), e o fim delimita a lacuna depois do último registro. Os dias da jornada ficam para a T8.

**Revisto após o primeiro teste (2026-12-20):** lacuna como linha da lista foi rejeitada — parecia
registro já lançado, e "uma lacuna = um lançamento" não serve (ninguém lança 8h de uma vez). As
lacunas saem da lista (que fica só com apontamentos, crescente) e vão para uma **faixa do dia**
acima dela: apontamentos como blocos, lacunas vazias; clicar numa lacuna seleciona ela inteira,
**arrastar dentro dela seleciona um pedaço, encaixando em 15 min** e sem passar das bordas; a
seleção vai para Início/Fim do formulário.

### T8 — Rede contra esquecimento

**Entrega:** aviso (toast/notificação do SO) de timer rodando há mais que N horas, e de "nada
rodando" dentro da jornada; um aviso por episódio, limites configuráveis, desligável.
**Decisão em aberto (D8):** a jornada (início/fim, dias) entra em Configurações? Valores padrão?
Notificação do SO ou toast do app?

**Decidido (2026-12-21):** D8 = **notificação do SO** (entra o `tauri-plugin-notification`, oficial
do Tauri — aparece com a janela na bandeja); **dias da jornada** em Configurações → Geral → Jornada,
padrão **seg–sex**, com API/MCP; padrões **4h** de timer rodando e **30 min** sem nada rodando
dentro da jornada, os dois **ligados**. Forma: os dias como chips no card Jornada; os dois avisos
(toggle + limite) num card **Avisos** próprio, logo abaixo. Tarefa **pausada conta como nada
rodando**. Texto com chamada para ação — título com o tempo, corpo com o que fazer:
"Timer rodando há 4h" / "\"<nome>\" — parar ou ajustar no DeskClock."; "Nada rodando há 30m" /
"Inicie uma tarefa ou lance o tempo no DeskClock."; "Tarefa pausada há 30m" / "\"<nome>\" —
retomar ou parar no DeskClock.". Clicar na notificação não abre o app (o plugin não tem ação de
clique no desktop). *Revisto em `notificacao-com-botoes.md`: os avisos ganharam botões e o clique
no corpo abre o app.*

**Revisto no teste do Windows (2026-12-21):** o aviso de nada rodando saía na abertura do app
(jornada já começada, nada lançado); decisão do usuário: o tempo parado **conta também da abertura
do app** — quem abre tem M minutos antes do primeiro aviso. E a notificação não aparecia no Windows:
ver os achados da T8 e `regras-de-negocio.md` §6.1.1.

### T9 — Planejadas atrasadas

**Entrega:** data única não concluída de dias passados aparece numa seção **Atrasadas** (lista do
omnibox e popup; definir também no Planejamento), com Trazer para hoje · Reagendar · Descartar. Sem
transporte automático. Recorrente e período não acumulam.

### T10 — Ajustes pequenos

**Entrega:** nome da tarefa no tooltip do overlay compacto; busca do Histórico enquanto digita
(debounce); linha do tempo do Histórico com uma pista por dia.

**Forma (decidida pelo usuário em 2026-12-21):** uma pista fina por **dia com registro** (dia sem
registro não vira pista vazia), na ordem da lista, com o rótulo do dia à esquerda e o total do dia à
direita; um eixo de horas só, embaixo, **ajustado aos dados** (da hora cheia do início mais cedo à
do fim mais tarde do resultado), para nada ser cortado; o modal rola se houver muitos dias. Tooltip
do compacto: nome da tarefa ("Tarefa sem nome" se vazio) mais o workspace, como hoje. Busca: 300 ms
depois da última tecla no nome, campo vazio também busca, Enter segue imediato.

## Andamento

| Task                             | Status   | Commit  | Observação                                     |
| -------------------------------- | -------- | ------- | ---------------------------------------------- |
| T1 Pausa com intervalo real      | feito    | 56890c8 | D1=(a), migration 019; achados abaixo          |
| T2 Troca em um clique            | feito    | 30b1e3f | D2=Concluída; desfazer abre trecho se enviada  |
| T3 Uma regra para parar          | pendente | —       | D3 em aberto                                   |
| T4 Cancelar com desfazer         | feito    | b7ecb23 | execução inteira; vaga de desfazer com a troca |
| T5 Histórico: envio e pendências | pendente | —       | decisão sobre reenvio                          |
| T6 Edição em lote                | pendente | —       | melhor depois de T5                            |
| T7 Lançamento manual e lacunas   | feito    | cdee4a0 | D7 decidida; lacunas numa faixa do dia         |
| T8 Rede contra esquecimento      | feito    | 8fed602 | D8 decidida; notificação pelo Rust + AUMID     |
| T9 Planejadas atrasadas          | fora     | —       | descartada pelo usuário em 2026-12-21          |
| T10 Ajustes pequenos             | feito    | fb54c48 | forma decidida; eixo ajustado aos dados        |

**T1 (2026-12-20), achados e pendências:**

- Testado pelo usuário no app e aprovado (commit 56890c8).
- O `id` da tarefa ativa **muda ao retomar**: quem casa por `runningTask.id` quebra. O
  `useMeetingTracker` já foi corrigido; código novo deve seguir a cadeia (`getExecutionSegments`).
- A API/MCP não expõem `continuesTaskId`; `resume` devolve o registro novo (id diferente).
- Dívidas apontadas pelo reviewer e deixadas para depois: extrair o passo descarte/arredondamento
  de `applyStopRules` (já acima do limite antes da T1); expor o total anterior da execução uma vez
  pelo `RunningTaskContext` em vez de cada `useTaskTimer` ler a cadeia; testes de wiring de
  `SheetsSyncStrategy`/`ClockifySyncStrategy` (lacuna anterior à T1).
- Fora de escopo, anterior à T1: `startPlannedTask` não grava `plannedTaskId` na tarefa criada.

**T2 (2026-12-20), achados e pendências:**

- Testado pelo usuário no app e aprovado; três rodadas do reviewer (a última limpa).
- O ▶ de outra linha troca (`PlayBlock "other"` = "Trocar para esta tarefa"); só `self` bloqueia.
  O desfazer mora num `TaskSwitchProvider` por janela (renomeado `RunningTaskUndoProvider` na T4); o popup pede a troca por evento.
- `switchTask` devolve o que a troca fez (`TaskSwitch`); `switchToTask` é o mesmo sem desfazer, e
  API, link compartilhado e reuniões seguem com os toasts do envio. Só o controller da troca passa
  `onSynced`, que cala os toasts do envio e do descarte para juntá-los ao "Trocado de A para B".
- Ctrl+Z não desfaz a troca dentro do popup (só o botão do toast).
- Dívidas: `useTaskSwitchController` está com 143 linhas (limite 150); o desfazer de uma troca
  enviada deixa A marcada como enviada no log (o trecho novo é que leva o resto) — a T5 decide como
  mostrar isso; o ▶ das planejadas e o "Repetir" do popup não repassam `customValues` (anterior).

**T7 (2026-12-20), achados e pendências:**

- Testado pelo usuário no app e aprovado; três rodadas do reviewer (a última limpa).
- A primeira versão (lacuna como linha da lista) foi rejeitada no teste — ver "Revisto" na T7. A
  faixa do dia é `RetroactiveDayStrip` + `useDayStripDrag`; a matemática, `DayTimeline.ts` e
  `DayStrip.ts` (puros, testados).
- Duas armadilhas que derrubaram a tela ou mentiram: (1) montar ISO durante o render com dado ainda
  não carregado (data `""`) ou hora malformada do deeplink (`start=9`) lança `RangeError` — no
  render use os helpers que devolvem `NaN`/`null` (`localMs`, `formIntervalMs`), nunca
  `buildLocalISO`/`buildTaskInterval`; (2) tarefa do cronômetro tem segundos, e lacuna cortada no
  minuto acusava sobreposição falsa — bordas arredondadas para dentro do minuto.
- `workdayStart`/`workdayEnd` já existem (Configurações, API, MCP): a T8 só acrescenta os dias.
- Dívidas: `RetroactivePage.tsx` com 542 linhas (era 586; a seção "Planejadas para este dia" é a
  próxima a extrair); `GeralTab.tsx` no limite de 15 `useState`; hoje, o início sugerido é o
  minuto atual truncado — parar o timer às 15:42:30 e abrir a tela no mesmo minuto acusa 30 s de
  sobreposição; a lacuna de hoje só recorta o "agora" ao recarregar a lista; o deeplink de
  lançamento não valida `start`/`end` no Rust (`lib.rs`), só deixou de derrubar a tela.

**T4 (2026-12-20), achados e pendências:**

- Testado pelo usuário no app e aprovado; reviewer limpo (só achados menores, os baratos corrigidos).
- `cancelTask(taskRepo, logRepo, id)` apaga a cadeia e devolve os snapshots; a porta ganhou
  `findSentAmong`. O descarte <1 min do Parar passou a usar `deleteTask` (só o último trecho).
- Desfazer mora em `useTaskCancelController`, no `RunningTaskUndoProvider` (era `TaskSwitchProvider`,
  arquivo `RunningTaskUndoContext.tsx`), dividindo a vaga `useUndoSlot` com a troca. O popup pede o
  cancelar por `TASK_CANCEL_REQUESTED`; Ctrl+Z não desfaz dentro do popup (só o botão do toast).
- API/MCP: `cancel_task` devolve 409 se o trecho ativo já foi enviado — e também, por engano de
  mensagem, se o contexto estiver dessincronizado do banco (`findById` vazio); caso improvável.
- Dívidas: o esqueleto do desfazer (pendente, timer, listen do evento, dedup do pedido, Ctrl+Z) está
  copiado em `useTaskSwitchController`, `useTaskCancelController` e em parte do `useUndoableDelete` —
  extrair `usePendingUndo<T>` + `useDedupedRequest`; o `switchTask` do controller da troca não tem
  try/catch (o do cancelar ganhou); o `cancelTask` do `RunningTaskContext` não tem teste direto (não
  há harness do contexto).

**T8 (2026-12-21), achados e pendências:**

- Testado pelo usuário no build do Windows e aprovado; reviewer limpo (só menores; os baratos
  corrigidos). Regra, tique e decisões em `regras-de-negocio.md` §6.1.1; tela em
  `telas/configuracoes.md` (dias da jornada e card Avisos).
- **Notificação no Windows sumia calada, duas vezes.** (1) O `sendNotification` do pacote JS do
  plugin é `new window.Notification(...)`: não devolve erro, e o notificador ainda o engolia — nada no
  log. O envio passou para o comando Rust `show_notification`, que loga envio e falha, e o pacote npm
  saiu. (2) Com o log dizendo "enviada", o Windows descartava: o plugin envia com o AppUserModelID
  `com.deskclock.app`, e o atalho do Menu Iniciar instalado não tinha ID (o NSIS só grava o ID numa
  instalação **nova**; atualização não refaz o atalho). O app registra
  `HKCU\Software\Classes\AppUserModelId\com.deskclock.app` a cada boot
  (`src-tauri/src/notification_aumid.rs`). Vale para todo usuário que veio de versão antiga.
- Armadilha de versão: o npm do plugin entrou numa minor diferente do crate (2.8.1 × 2.4.0), o que o
  `tauri dev`/`build` recusa — some com a saída do pacote npm, mas vale para plugin novo.
- Paridade: `workdayDays`, `longTimerReminderEnabled/Hours` (1–12) e `idleReminderEnabled/Minutes`
  (5–240) em `/settings/general` e `get/update_general_settings`.
- Dívidas: os quatro `saveX` de `RemindersCard` repetem o padrão de `GeralTab` (estado local +
  `config.set`) — extrair um hook num refactor à parte; erro de `config.set` nesses componentes vira
  promise não tratada (igual ao resto das Configurações); `TauriNotifier` sem teste (só um `invoke`);
  `show_notification` e o registro do AUMID sem teste unitário (precisam de `AppHandle`/registro do
  Windows); `App.tsx` segue acima do limite (449 linhas, já estava).

**T10 (2026-12-21), achados e pendências:**

- Aprovado pelo usuário pelo roteiro (sem teste no build do Windows); reviewer PASS sem bloqueios.
  Forma decidida na própria task; telas em `telas/historico.md` e `telas/overlays.md`.
- A busca enquanto digita expôs uma corrida antiga: busca lenta e velha sobrescrevia a nova. O
  `search` do `useHistory` agora guarda um contador e só a última busca pedida escreve o resultado.
- `useDebouncedCallback` (`run`/`cancel`) é o primeiro hook de debounce do projeto; os timers
  inline de `useStartupWindow` e `useOverlayDrag` poderiam usá-lo (fora de escopo).
- Sem nenhuma tarefa encerrada no resultado, o eixo cai no 6h–22h antigo. O rótulo da pista é
  "Seg 15" (sem ponto), e o cabeçalho da lista segue "Seg.".
- Dívidas: o guarda de busca velha não tem teste (o `useHistory` não tem harness, lacuna anterior);
  `HistoryTimelineModal` usa `task.endTime!` confiando no filtro de `timelineLayout` (dá para levar
  início/fim já estreitados no `TimelineBar`); `startHour`/`endHour` do layout só servem aos testes;
  verificação visual nos 2 modos × 4 acentos e do eixo `sticky` com muitos dias não foi feita.

**T9 (2026-12-21):** descartada pelo usuário antes da implementação — não seguir com ela.

**Próximo passo:** escolher uma task pendente e seguir "Como cada sessão trabalha". T3 e T5 têm
decisão em aberto; T6 fica melhor depois da T5.
