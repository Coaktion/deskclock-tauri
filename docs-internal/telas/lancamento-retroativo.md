# 5.8 Tela de Lançamento Retroativo

> Extraído da §5.8 do CLAUDE.md em 2026-08-10, verbatim.

### 5.8 Tela de Lançamento Retroativo

> **Decisão de produto:** O lançamento retroativo era originalmente especificado como um modal na Tela de Tarefas. Foi convertido em tela dedicada acessível pela sidebar para permitir entrada rápida em sequência de múltiplas tarefas sem fechar e reabrir o fluxo.

- **Acesso:** Ícone `FileClock` na sidebar.
- **Navegação de data:** Setas ← → e DatePickerInput. Não é possível avançar além de hoje.
- **Layout em duas colunas:** formulário fixo à esquerda (`RetroactiveEntryForm`, coluna estreita e rolável), lista do dia à direita. Empilhados, os campos personalizados faziam o formulário crescer sem limite e empurravam os apontamentos para fora da tela. A coluna **recolhe e é arrastável** como a do Planejamento (§5.3) — e **reabre sozinha** quando algo pré-preenche o formulário (deeplink de lançamento, botão de uma planejada sem horário): preencher campo escondido não mostraria nada.
- **Formulário de criação inline:** Nome, Projeto (autocomplete), Categoria (autocomplete), Billable, Hora início, Hora fim, Duração e os campos personalizados ativos. Criação sem modal; edição de registros existentes abre `EditTaskModal`.
- **Abas Formulário | IA no topo da coluna** (2026-11-27, spec `docs-internal/specs/iniciar-tarefa-por-texto.md`, item 11), num `SegmentedControl`. A aba IA troca os campos do *quê* — nome, projeto, categoria, billable e campos personalizados — pela instrução com os campos na ordem de digitar, um campo de texto curto e a prévia (`retroactive/RetroactiveTextFields`, `useRetroactiveTextEntry`). O desvio do Enter é o do omnibox (`hooks/taskTextEntry.ts`): analisa, abre a prévia, o segundo Enter (ou o Adicionar) lança; só com nome lança direto; com erro, lança o texto como nome. ESC fecha a prévia.
  - **Os horários são os mesmos nas duas abas**: Duração, Início, Fim, o erro e o Adicionar vêm do mesmo `useRetroactiveForm` (`retroactive/RetroactiveTimeFields`), e é isso que mantém a cadeia de horários ao trocar de aba. Confirmar a prévia escreve a interpretação nos campos do formulário (`applyInterpretation`) e chama o `handleAdd` de sempre.
  - **A IA não lê horário nem duração** (decisão (b) da spec): eles ficam nos campos da aba. Pelo mesmo motivo, o `startTime` do primeiro envio que o desvio comum entrega **não** vale aqui — o lançamento é retroativo, e o início é o da cadeia.
  - **A aba é memorizada** em `retroactiveEntryMode` (`"form" | "ai"`, padrão `"form"` — o comportamento de antes), pelo mesmo motivo do `retroactiveFormCollapsed`: quem lança pelo texto quer reabrir no texto. Não é segredo nem aparece em Configurações; o controle são as próprias abas (`useRetroactiveEntryMode`, que mora na página).
  - **Pré-preencher força a aba Formulário** — deeplink de lançamento ou botão de uma planejada sem horário. Os campos que o pré-preenchimento escreve só existem nela, e preenchê-los na aba IA não mostraria nada (o mesmo raciocínio de reabrir a coluna recolhida).
- **Rótulo flutuante nos campos personalizados:** o rótulo começa dentro do campo, como placeholder, e sobe para a borda ao focar ou quando há valor — parando na mesma posição do rótulo encaixado de Início/Fim/Duração. Vale só para os campos personalizados, porque são os únicos dinâmicos: "Project Stage" não se explica pela posição no formulário como Nome e Projeto se explicam, então precisa continuar legível depois de preenchido. Os dois modos anteriores (`labelsAsPlaceholder` e rótulo-acima) foram removidos: o flutuante serve à coluna estreita e ao modal. O checkbox é a exceção — não há onde flutuar, o rótulo fica ao lado da caixa.
- **Modo de duração:** Toggle "Hora fim" / "Duração". Na duração, aceita `HH:MM:SS`, `MM:SS` ou inteiro (minutos).
- **Overnight:** Se hora fim < hora início, considera-se que a tarefa cruzou meia-noite — end é atribuído ao dia seguinte.
- **Cadeia de horários:** Após adicionar uma tarefa, o campo "Início" da próxima é automaticamente preenchido com o fim da tarefa recém-criada.
- **Tecla Enter:** Cria a tarefa (exceto quando autocomplete está aberto — nesse caso, seleciona o item).
- **Lista de tarefas do dia:** Tarefas completadas do dia selecionado, em **ordem crescente** (a mais antiga no topo) — decisão D7 da T7 de `specs/fechamento-do-periodo.md`, 2026-12-20; antes era da mais recente para a mais antiga. A lista mostra **só apontamentos**: lacuna como linha da lista foi testada e rejeitada (parecia registro já lançado, e ninguém lança uma lacuna de 8h de uma vez).
- **Faixa do dia** (T7, `retroactive/RetroactiveDayStrip`), acima da lista: a jornada (`workdayStart`–`workdayEnd`, ampliada até a hora cheia para caber registro fora dela) com os apontamentos como blocos na cor do projeto e as **lacunas** ≥ 15 min (`MIN_GAP_SECONDS`, fixo) hachuradas. A lacuna entre dois apontamentos conta mesmo fora da jornada; a jornada só limita as pontas. Hoje, o depois de agora fica esmaecido e nunca é lacuna.
  - **Clique** numa lacuna seleciona ela inteira; **arrastar dentro dela** escolhe um trecho em passos de 15 min, preso às bordas da lacuna (a borda vence a grade). **Enquanto arrasta, a duração do trecho (`1h30`) acompanha o cursor**, num rótulo em portal (o trilho é `overflow-hidden`) que vira para a esquerda perto da borda direita da janela. Começar num bloco não faz nada. Soltar preenche Início/Fim/Duração, reabre a coluna recolhida, mantém a aba e foca o nome. Lacuna recebe Tab; Enter/Espaço a seleciona inteira.
  - A faixa **espelha o formulário**: o Início–Fim atual é a banda de seleção, então editar os campos ou o Adicionar da cadeia a move.
  - A matemática é pura e testada em `domain/usecases/tasks/DayTimeline.ts` e `DayStrip.ts`; o ponteiro, em `useDayStripDrag` (pointer events com captura, não DnD do HTML5).
- **Início sugerido ao abrir um dia** (`suggestFirstStart`): hoje é agora; dia passado é o fim do último apontamento, ou o início da jornada se vazio. Só na **troca** de dia — a cadeia do Adicionar e o deeplink de lançamento (`claimStart`) vencem a sugestão.
- **Aviso de sobreposição** abaixo de Início/Fim, nas duas abas: "Sobrepõe Nome (09:00–10:00)" ou "Sobrepõe N apontamentos". Não bloqueia; encostar não é sobrepor.
- **A lista "Planejadas para este dia" é redimensionável na vertical** (`anchor: "top"`), pelo divisor que substituiu o `border-b` da seção. O valor gravado (`retroactivePlannedHeight`, padrão 144 px — o antigo `max-h-36`) é **teto, não altura**: com duas planejadas a seção continua encolhendo até o conteúdo, e altura fixa deixaria espaço vazio todo dia.

> **O teto do arraste é o conteúdo medido**, não o limite duro de 480 px. Passado o fim da lista
> não há mais nada a revelar, e deixar o divisor seguir o cursor no vazio faz o gesto parecer
> quebrado: arrasta-se 200 px, nada se move, e o caminho de volta só responde depois de recuperar
> os mesmos 200 px. Parar onde a lista acaba é a mesma resposta de bater no máximo. A medição é o
> `scrollHeight` num `useLayoutEffect`, e o `max` passa por um `Math.max(min, …)` porque com uma
> planejada só o conteúdo fica **abaixo** do mínimo e inverteria os dois limites do clamp.
>
> A preferência gravada **não** é re-clampada quando o conteúdo encolhe: 400 px escolhidos num dia
> cheio de reuniões voltam a valer no próximo dia cheio, mesmo tendo passado por dias de duas
> planejadas.

  - A linha é o `DayEntryRow`, o mesmo do Histórico: **Editar** (abre `EditTaskModal`) e
    **Excluir** no ⋯ e no clique direito, clique na linha edita fora do modo de seleção e marca
    dentro dele, `E` e `Del` com o foco na linha. Sem ▶ e sem círculo. Excluir não pede
    confirmação e **se desfaz** (toast com Desfazer e `Ctrl+Z`), a linha e o lote pelo mesmo
    `removeWithUndo`. Ver `docs-internal/specs/acoes-da-linha-planejada.md` (G5).
  - **Seleção múltipla** pela barra "Selecionar tarefas", acima da lista: excluir em massa e **Mover para workspace**, este só com mais de um workspace (`MoveToWorkspaceModal`, o mesmo do Histórico e das entradas de hoje). O mover estava nas outras duas listas de tarefas e faltava só aqui — a barra idêntica à do Histórico fazia a ausência parecer feature desativada.
- **Total do dia contra a meta:** o header mostra "6h30 de 8h" (`formatDurationShort` + `dailyGoalHours`), sempre, inclusive "0m de 8h".

---
