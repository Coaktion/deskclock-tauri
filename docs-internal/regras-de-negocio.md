# Regras de negócio — DeskClock

> Extraído da §6 do CLAUDE.md em 2026-08-10, verbatim. Leia ao mexer em tarefa em
> execução, billable, agrupamento, autocomplete, data de referência, workspace ou
> recorrência.

### 6.1 Tarefa em execução
- Apenas uma tarefa pode estar em execução por vez.
- **`startTask` não inicia nada havendo tarefa ativa** — com uma em execução ou pausada, ele devolve
  `null` sem tocar no banco. É a guarda dos caminhos que só existem sem tarefa ativa: o rascunho do
  omnibox (e as sugestões dele), o "Nova tarefa" e o "Iniciar com IA" do popup. **Revogada para o
  gesto de troca** (T2 de `specs/fechamento-do-periodo.md`, 2026-12-20): o ▶ de uma linha não fica
  mais bloqueado por outra tarefa ativa — ele troca (abaixo).
- **Existe o caminho explícito de troca, `switchToTask`**, e ele não é exceção à regra acima: é a
  outra operação. Ele encerra a tarefa ativa no instante do clique **aplicando as regras de parada**
  (`applyStopRules`: descarte da tarefa curta, arredondamento, conclusão da planejada de origem, envio
  automático) e só então inicia a nova — a anterior fica salva como concluída; o único jeito de ela
  sumir é ela mesma cair na regra da tarefa curta, que valeria igual se tivesse sido parada à mão. Os
  dois compartilham a mesma trava de reentrância, então dois cliques seguidos não abrem duas tarefas.
- Quem chama `switchToTask`: o rastreamento automático de reuniões (`useMeetingTracker`), o `start` da
  API REST local — que sempre teve essa semântica — e o modal de tarefa recebida por link
  (`ShareTaskModal`, em "Iniciar agora"). Nos três a troca é intencional e anunciada antes do clique —
  nenhum deles pergunta "tem certeza?" (§1 do CLAUDE.md).
- **Troca em um clique, com desfazer** (T2). O ▶ de outra tarefa com uma ativa — Planejamento (Lista e
  Kanban), Entradas de hoje, popup (planejadas e "Repetir" das Executadas) — troca por
  `useTaskSwitch` (`switchTask` do contexto): a anterior termina **Concluída**, como em todo
  `switchToTask`, com as regras de parada e o envio automático por tarefa. Só o ▶ da **própria**
  execução continua desabilitado ("Esta tarefa já está em execução"); o das outras diz "Trocar para
  esta tarefa". O toast "Trocado de A para B" (nome vazio → "Sem nome") traz **Desfazer**, e `Ctrl+Z`
  na janela principal, por 6 s; só a última troca se desfaz. Os toasts do envio da troca são
  calados (`onSynced`): erros e avisos dele vão no toast da troca.
- **Desfazer a troca** (`undoTaskSwitch`) **apaga a nova** — todos os trechos dela, se foi pausada e
  retomada — e devolve a anterior à execução. **Sem envio**, regrava a anterior pelo snapshot, em
  execução (ou pausada) desde o início original, como se a troca não tivesse acontecido: vale igual
  para a anterior arredondada (regrava) e para a descartada por <1 min (reinsere com o mesmo id).
  **Se a troca enviou a anterior**, o registro enviado fica como está — regravá-lo com o mesmo id o
  deixaria marcado como enviado, e no Parar final Sheets e Clockify o pulariam, sem nunca mandar a
  duração final. Em execução, a anterior **continua num trecho novo** desde o fim real do enviado,
  encadeado por `continuesTaskId` como no retomar (o cronômetro soma a cadeia desde o início
  original, e o Parar final envia só o trecho novo); pausada, o enviado volta a ser o trecho pausado,
  sem trecho novo — o retomar abre. O toast diz "Troca desfeita. O que já foi enviado para Monday
  fica como está.". A planejada é reaberta só se foi a troca que a concluiu. Se o ativo já não for a
  nova (parada ou outra iniciada depois), o desfazer recusa com aviso: nunca deixa duas tarefas em
  execução.
- **O popup não troca sozinho.** O ▶ dele, com tarefa ativa, emite `TASK_SWITCH_REQUESTED` e a janela
  principal faz a troca — as regras de parada, o envio e o desfazer só vivem lá. O pedido leva um
  `requestId`, e a principal ignora o repetido (o `listen` sob StrictMode pode entregar duas vezes).
  O `Ctrl+Z` do desfazer vale só na janela principal; no popup, o botão do toast.
- **Cancelar apaga a execução inteira, com desfazer** (T4 de `specs/fechamento-do-periodo.md`,
  2026-12-20). Sem confirmação: `cancelTask` apaga todos os trechos da cadeia `continuesTaskId`
  (antes da T1 era um registro só; depois dela, apagar só o ativo deixava os trechos anteriores
  salvos), menos o que já foi enviado — a cadeia é cortada no último trecho presente no
  `task_integration_log`. Se o próprio ativo já foi enviado, nada é apagado: a UI avisa e a API
  devolve 409. O toast "Tarefa cancelada: <nome>" traz **Desfazer** e `Ctrl+Z` por `UNDO_WINDOW_MS`;
  desfazer reinsere os snapshots com os mesmos ids (`restoreTasks`) e a tarefa volta correndo desde o
  início original, ou pausada, com o vínculo da planejada. Com outra tarefa ativa, o desfazer recusa.
  O popup pede o cancelar por `TASK_CANCEL_REQUESTED`, como a troca. **Trocar e cancelar dividem uma
  vaga de desfazer por janela** (`useUndoSlot`): só a última das duas se desfaz. API/MCP cancelam
  igual, sem desfazer. O descarte <1 min do Parar usa `deleteTask` (só o último trecho), não o
  `cancelTask`.
- Timer começa imediatamente ao clicar "Iniciar", sem exigir dados.
- **Pausar fecha o trecho; retomar abre outro registro** (T1 de `specs/fechamento-do-periodo.md`).
  Pausar grava `endTime` = hora da pausa e mantém o `startTime`; retomar conclui o trecho pausado e
  cria um registro novo, a partir de agora, com os mesmos dados (workspace, nome, projeto, categoria,
  billable, campos personalizados, planejada de origem) e `continuesTaskId` apontando para o pausado.
  Assim 9h–12h + 13h–14h vira dois registros com os horários que aconteceram — antes o `startTime`
  era regravado e aparecia `13:00–17:00`. Parar uma tarefa pausada a encerra na hora da pausa: o
  tempo parado não foi trabalhado. A tela Tarefas agrupa os trechos iguais (§6.3).
- **Os trechos ligados formam uma execução, e as regras de parada valem para ela, no Parar final.**
  Retomar conclui o trecho sem regra nenhuma. No Parar: descarte <1 min e arredondamento agem **só no
  último trecho**; a planejada é concluída uma vez; o envio automático (se Concluída) manda **todos os
  trechos ainda não enviados** — Sheets e Clockify um registro por trecho, pulando o que o envio diário
  já levou durante a pausa; o Monday faz um upsert só. Se o último trecho cai no descarte, os
  anteriores continuam valendo (planejada e envio seguem para eles), e o Parar devolve o trecho mais
  recente que sobrou. **O cronômetro mostra o total da execução**, não só o do trecho corrente.
- Iniciar outra tarefa com uma pausada ativa também a encerra na hora da pausa
  (`closeActiveTask`).
- **Pausada de antes da atualização** (status `paused` sem `endTime`) mantém o comportamento antigo:
  o `startTime` dela já foi regravado e o início real se perdeu, então ela retoma no lugar e não se
  inventa horário.

### 6.1.1 Avisos contra esquecimento

T8 de `specs/fechamento-do-periodo.md`. Notificação do sistema, **uma por episódio**, cada aviso
desligável em Configurações → Geral → Avisos. Regra pura em
`src/domain/usecases/tasks/forgetfulnessReminders.ts`; o tique (60 s e a cada mudança da tarefa
ativa) é o `useForgetfulnessReminders`, só na janela principal.

- **Timer rodando há muito tempo:** o trecho corrente (desde o último iniciar ou retomar) passou de
  N horas. Vale a qualquer hora, dentro ou fora da jornada; tarefa pausada não conta. Episódio = o
  trecho.
- **Nada rodando na jornada:** só nos dias da jornada, de `workdayStart` (inclusive) a `workdayEnd`
  (exclusive). O tempo parado conta do **mais tarde** entre o início da jornada, o fim do último
  trecho encerrado (para a pausada, o instante da pausa) e a **abertura do app** — quem acabou de
  abrir tem M minutos antes do primeiro aviso. **Pausada conta como nada rodando**, com texto
  próprio, e divide o episódio com o ocioso: parar a pausada mantém o fim na pausa, e com chaves
  separadas viriam dois avisos pelo mesmo intervalo.
- A marca de "já avisou" é em memória: reiniciar o app pode repetir o aviso do episódio em curso.
- **Windows:** a notificação sai pelo comando Rust `show_notification` (o `sendNotification` do
  pacote JS engole o erro) e só aparece com o AppUserModelID registrado — o app grava
  `HKCU\Software\Classes\AppUserModelId\com.deskclock.app` a cada boot
  (`src-tauri/src/notification_aumid.rs`), porque o instalador NSIS não refaz o atalho do Menu
  Iniciar numa atualização. Envio e falha ficam no log do app.
- **Botões** (`specs/notificacao-com-botoes.md`). Mapa em `forgetfulnessReminderMessages.ts`:
  - Ocioso: **Iniciar tarefa** (abre Tarefas com o omnibox focado) / **Agora não**.
  - Pausada: **Retomar** / **Parar**.
  - Timer longo: **Parar** / **Continuar**.
  - "Agora não" e "Continuar" só descartam e não abrem a janela. Clicar no **corpo** abre a janela
    principal. "Parar" para sem concluir, como o atalho global.
- **Clique tardio** (da Central de Ações, horas depois): a ação só vale se ainda descreve o estado
  de agora (`resolveReminderAction`, em `domain/usecases/tasks/reminderActions.ts`). "Retomar" exige
  o **mesmo registro** ainda pausado; "Parar", o mesmo registro ativo (rodando ou pausado);
  "Iniciar tarefa", nada ativo. Nos outros casos o clique só abre o app. Retomar abre registro novo
  (§6.1), então o botão de uma pausa antiga não age sobre uma pausa nova da mesma tarefa.
- **Segurança:** o `deskclock://reminder?action=…&n=<nonce>&ctx=<id>` é público. Cada aviso leva um
  nonce aleatório, em memória no Rust, que vale uma vez. Sem nonce válido (inclusive depois de
  reiniciar o app), o link só traz a janela para a frente.
- **Por SO:** Windows, toast montado à mão com ativação por protocolo (funciona no banner, na Central
  e com o app fechado); Linux, D-Bus do `notify-rust`, melhor esforço depois que o banner some;
  macOS, só o texto. Se o caminho com botões falha, sai a notificação só com texto.

### 6.2 Billable
- Ao selecionar uma Categoria, o campo billable é preenchido com `category.default_billable`.
- O usuário pode sobrescrever manualmente a qualquer momento.
- Na lista de entradas, um clique no indicador billable alterna o valor.

> **O faturamento é do grupo, não da tarefa solta.** `billable` não compõe a chave de agrupamento
> (§6.3), então irmãs podem divergir nele — e o cabeçalho do grupo, que mostra o valor da primeira,
> passa a mentir sobre as outras sem nada na tela avisando. Por isso alternar numa linha alterna em
> todas as irmãs (`setGroupBillable`), o chip do **cabeçalho** também alterna o grupo inteiro, e o
> `EditTaskModal` propaga para o grupo o valor que salvou — inclusive quando a edição mudou o nome e
> a tarefa passou a pertencer a outro grupo, cujo valor ela leva consigo. O recorte das irmãs é o dia
> e o workspace da tarefa, entre as **concluídas**: é onde o grupo existe, e uma execução em curso com
> o mesmo nome não está nele. Grupo já uniforme não gera escrita — a regra só age onde havia divergência.

### 6.3 Agrupamento de tarefas
- Critério: Nome + Projeto + Categoria idênticos.
- Agrupamento é apenas visual — os registros permanecem independentes no banco.
- Unificar: cria um registro com duração somada e exclui os originais. Início = o mais cedo do grupo;
  fim = o maior fim do grupo (não o instante do clique).

### 6.4 Autocomplete
- Filtra conforme digitação.
- Enter com dropdown aberto: seleciona o primeiro item filtrado.
- Enter com dropdown fechado (ou sem resultados): submete o formulário (§8.2). Havendo `onEnter`, dispara ele em vez disso.
- Dropdown fecha ao perder foco (`onBlur`).
- Permite texto livre se nenhum resultado — não cria projeto/categoria automaticamente.

> **A lista se dimensiona pelo conteúdo, não pelo campo.** Presa à largura do campo (`w-full`),
> ela espremia nomes de projeto e categoria a ponto de quebrá-los em duas ou três linhas — e os
> campos mais estreitos são justamente os das telas com mais opções a ler (os editores por linha
> dos modais de importação, a coluna do Planejamento, o popup de 264 px). Agora é `w-max` com
> `min-w-full`: cresce até o nome mais longo e nunca fica menor que o campo.
>
> **O teto é medido na abertura** (`measureListBox`), porque a lista é `absolute` e nada em CSS
> sabe a que distância ela está da borda da janela — é isso que impede um `min-width` de resolver
> sozinho: no campo encostado à direita ele a jogaria para fora da tela. Sobrando menos de 14rem à
> direita e havendo mais espaço à esquerda, ela **alinha à direita** e cresce para o outro lado;
> alinhar à esquerda continua sendo o padrão, ou o campo um pouco depois do meio da tela abriria a
> lista para o lado errado sem que faltasse espaço nenhum. O teto absoluto é 24rem — sem ele, uma
> única opção comprida abriria um painel da largura da janela.
>
> A medição é só na abertura: com a lista aberta, o clique fora a fecha, e o campo só se move com a
> janela sendo redimensionada.

> **O autocomplete de categoria depende do projeto escolhido.** Tendo o projeto ao menos uma
> associação em `project_categories` (§5.6), o campo oferece **só** as associadas; **conjunto vazio
> devolve o catálogo inteiro**, e é essa regra — em `resolveCategoriesForProject` — que torna o
> filtro duro seguro: projeto sem associação, que é o estado de todos até alguém popular a tabela,
> continua oferecendo tudo. Vale em **14 pontos de entrada**; o **Histórico fica de fora**, porque
> ali o campo é filtro de busca e restringi-lo esconderia tarefas já gravadas.
>
> **O recorte vale só para as `options`.** Toda busca que resolve um valor **já existente** — o nome
> exibido da categoria da tarefa em execução, o casamento por nome do import do Monday — continua no
> catálogo cheio: o filtro governa o que se pode escolher, nunca o que o app pode mostrar. Sem essa
> separação, desassociar uma categoria apagaria o nome dela das tarefas que já a usam.
>
> **Trocar o projeto zera a categoria** (escolha do usuário, por consistência). O reset vive no
> `onSelect` do autocomplete de projeto — e, onde o código já zerava o id, no campo esvaziado. Nunca
> num `useEffect` keyed em `projectId`: `prefill`, os três modais de importação e o reexecutar de uma
> entrada preenchem projeto e categoria **juntos**, e o efeito apagaria a categoria recém-chegada. E
> nunca no `onChange`, que dispara a cada tecla. No popup, onde editar o chip grava na hora, o reset
> vai no mesmo `onUpdateTask({ projectId, categoryId: null })`.
>
> O mapa é carregado **uma vez por tela** (`useProjectCategoryMap`), não por projeto: três dos pontos
> de entrada são modais de importação que renderizam um editor por item, e um hook por linha viraria
> dezenas de consultas para montar uma tela só. Ali o recorte desce como `categoryOptionsFor`.

### 6.5 Ações de tarefa planejada
- Ao iniciar uma tarefa planejada via Play, as ações configuradas **não são executadas automaticamente**. Elas ficam como chips clicáveis enquanto a tarefa estiver em execução, e o usuário dispara cada uma sob demanda (e mais de uma vez, se quiser). Onde os chips aparecem está em `docs-internal/telas/overlays.md` — a faixa que abre no hover do card.
- **A ação tem nome, e o nome é opcional** (`PlannedTaskAction.label`, 2026-08-13). Nome só de espaços não conta como nome. A coluna `actions` é JSON, então não houve migration e linha antiga lê com o campo ausente.
- **O chip escreve em três degraus** (`actionLabel`): o nome gravado; o **destino** por extenso quando o host é conhecido (o mesmo `actionDestinationLabel` da criação); e só então o rótulo cru do valor — hostname na URL, nome do arquivo no caminho. O degrau do meio entrou em 2026-08-14 e é o que atende o acervo antigo: a ação criada antes do campo **nunca** ganha `label` — nomear é escrita, e a lista de ações só cria e apaga —, então ela escrevia `meet.google.com` ao lado da nova escrevendo "Meet", na mesma tela. A derivação é **em tempo de desenho, nunca no banco**: a ação segue sem nome, e gravar um que a pessoa não escolheu tiraria dela o "sem nome" como estado. **A lista do editor não deriva** — ali a ação sem nome mostra o valor inteiro, que é o que identifica o que se vai apagar.
- **Integração nomeia pelo destino, nunca pela entidade de origem** (`actionDestinationLabel`): Meet, Zoom, Teams, Google Agenda, Monday e Zendesk, cobrindo subdomínio (`us02web.zoom.us`, `aktienow.monday.com`, `coaktion.zendesk.com`). **São três as integrações que criam ação** — Agenda, Monday e Zendesk —, e as três passam pelo `openUrlAction`, que traz junto a guarda de URL vazia. A razão é de tela e não de gosto — a planejada importada **já nasce com o nome do evento ou do item** (`name: event.title`, `name: item.name`), então nomear a ação com o mesmo texto faria o chip ecoar, uma linha acima, o nome que o card do popup mostra logo abaixo. "Meet" diz o que o nome da reunião não diz, e é o que separa na tela o par que o `conferenceLink ?? htmlLink` já separa no código — para o que a tabela precisa das **duas** formas do link da Agenda: o `htmlLink` real da API v3 é `www.google.com/calendar/event`, não `calendar.google.com`. A entrada larga (`google.com`) só vale com o prefixo de caminho `/calendar`, e vem **depois** das específicas: sem isso, todo link do Meet — que termina em `.google.com` — viraria "Google Agenda". **Host desconhecido não ganha nome**: sem destino reconhecido quem escreve o rótulo é o próprio valor, e inventar um aqui seria pior que não ter nenhum. A mesma função é chamada nos dois momentos — na criação, para gravar, e no desenho do chip, para a ação que nunca vai ser gravada —, então o nome do destino é o mesmo tenha a ação nascido antes ou depois do campo.
- Cada chip mostra um ícone (globo para URL, pasta para arquivo) e o rótulo, com teto de largura — nome escrito à mão é mais largo que o hostname que substitui, e o card do popup tem 264 px úteis. O valor inteiro fica no `title`.
- `open_url`: Abre URL no navegador padrão. Auto-prepend `https://` se não contiver `http://` ou `https://`.
- `open_file`: Abre arquivo/pasta no explorador de arquivos do SO.

### 6.6 Data de referência da tarefa
- A data de uma tarefa é sempre a **data local do `startTime`** (menor horário).
- Tarefas que cruzam meia-noite (início em um dia, fim no seguinte) pertencem ao dia de início.
- Toda lógica de agrupamento por dia (histórico, lançamento retroativo) extrai a data no fuso local do usuário — nunca faz `.slice(0, 10)` direto no ISO UTC.
- As funções `startOfDayISO(dateISO)` e `endOfDayISO(dateISO)` constroem limites UTC a partir do horário local: `new Date(dateISO + "T00:00:00").toISOString()`.

### 6.6.1 Fronteira da semana
- **Onde a semana começa é a config `weekStartsOn`** (Configurações → Geral → Jornada): `1` segunda, `0` domingo — os números do `Date.getDay()`. O padrão é segunda, que era o comportamento fixo até 2026-09-17.
- Vale para o **app inteiro**, e não só para a grade do calendário: total e meta semanal da tela de Tarefas, os atalhos "Esta semana / Semana passada / Próxima semana", a vista semanal do Planejamento, a janela de importação do Monday e o `/totals/week` da API local.
- Quem faz a conta é `weekBoundsOf(dateISO, weekStartsOn)`, e o parâmetro é **obrigatório de propósito**: com padrão, o chamador esquecido continuaria em segunda sem ninguém ver.
- Nas telas o valor vem do hook `useWeekStart()`, que acompanha a troca feita em outra janela pelo `OVERLAY_CONFIG_CHANGED` — sem ele o overlay contaria a semana antiga até ser reaberto. O `useMondayItemTracker` e a ponte da API local leem direto do `config.get`, e **podem**: os dois vivem na janela principal, cujo cache do `ConfigContext` é atualizado pelo próprio `config.set`. Tracker hospedado num overlay precisaria do hook.
- **A exceção da importação da Agenda encolheu**: o `getWeekKeyISO` do `ImportCalendarModal` segue `weekStartsOn` como todo o resto, **menos** quando o fim de semana está escondido — aí a chave é sempre a segunda, porque uma semana de segunda a sexta aberta no domingo começaria por um cartão que a tela não desenha. Quem decide isso é `effectiveWeekStart(showWeekend, weekStartsOn)`, e é a mesma função que ordena os dias da recorrência: duas origens diferentes agrupariam os mesmos eventos em cartões diferentes. A largura (cinco ou sete dias) é `weekSpan`, e é outra conta.
- **Não confundir com `recurringDays`**, da tarefa recorrente: ali o índice é sempre 0=domingo, é dado gravado, e a config não o toca.

### 6.7 Workspaces
- Todo registro nasce no **workspace ativo**, lido do `WorkspaceContext`. Nenhum hook recebe workspace por parâmetro — é isso que mantém as assinaturas públicas estáveis.
- `findAll(workspaceId?)` e afins tratam `undefined` como "todos os workspaces". **Nenhuma
  integração usa mais esse caminho:** cada uma escolhe o seu workspace do DeskClock em
  Integrações (`mondayDeskclockWorkspaceId` e irmãs) e escopa por ele, inclusive o
  `useTaskSendSelection`, que dependia do contrário de propósito. Vazio resolve para o "Padrão"
  na leitura (`resolveIntegrationWorkspaceId`), sem gravar nada — quem tem um workspace só não
  vê seletor nenhum e não percebe a mudança. A exceção é o rastreio automático de reuniões da
  Agenda, que continua criando no ativo (§5.7).
- `findByName(name, workspaceId)` exige o parâmetro: a unicidade de projeto e categoria é por workspace.
- **Trocar de workspace com tarefa em execução é bloqueado** — a UI oferece "parar e trocar" reusando a pergunta Concluída/Pendente. A guarda vive em `useWorkspaceSwitchGuard`, não em `switchTo`, porque o `RunningTaskContext` já consome o `WorkspaceContext` e o caminho inverso fecharia um ciclo.
- Cada janela tem seu próprio `WorkspaceProvider`; o evento `WORKSPACE_CHANGED` mantém todas em sincronia.
- **Exclusão de workspace exige confirmação**, contrariando o §1. É deliberada, e a regra que a
  justifica vale para as duas exceções que existem (a outra é apagar atividade no Monday, §5.7): o
  que se apaga não é do DeskClock ou não tem como ser refeito.
- **O modal de exclusão avisa quais integrações param junto** (`integrationsBoundToWorkspace`).
  Excluído o workspace, a chave da integração aponta para um id que não existe mais e ela **para
  em silêncio** — a busca não devolve nada e não há erro a exibir. O aviso **não impede**: quem
  quer excluir segue em frente e escolhe outro workspace em Integrações depois. Duas sutilezas que
  são o ponto do aviso: **integração não conectada fica de fora** (alarme falso ensina a ignorar o
  aviso) e **apagar o "Padrão" leva junto toda integração com a chave vazia**, que a tela de
  Integrações não mostra como vinculada — essas aparecem com a ressalva "usa o Padrão".

### 6.8 Tarefas recorrentes
- Sem data de término — aparecem indefinidamente nos dias configurados.
- Excluir remove a tarefa completamente de todos os dias futuros.
- Concluir afeta apenas o dia atual (adiciona data ao `completed_dates`).

---

