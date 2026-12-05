# Changelog

All notable changes to this project will be documented in this file. See [standard-version](https://github.com/conventional-changelog/standard-version) for commit guidelines.

## [2.7.0](https://github.com/Coaktion/deskclock-tauri/compare/v2.6.0...v2.7.0) (2026-12-05)


### Features

* **histórico:** os totais do período ficam numa faixa compacta no topo, sempre à vista, no lugar das abas — billable e não billable aparecem também como parte do total
* **histórico:** a linha do tempo e a distribuição por projeto abrem num modal, pelo último cartão da faixa
* **histórico:** o resumo do dia por IA saiu da tela do Histórico; ele continua disponível pelo Claude e pela API local

## [2.6.0](https://github.com/Coaktion/deskclock-tauri/compare/v2.5.0...v2.6.0) (2026-11-28)


### Features

* **planejamento:** a tela ganhou três visões, escolhidas no alternador ao lado do título: Lista (a de sempre), Kanban e Alocação. A visão escolhida fica salva para a próxima vez
* **planejamento:** no Kanban, a semana vira colunas, uma por dia, e arrastar um cartão para outra coluna muda o dia da tarefa. Só a tarefa de data única arrasta: recorrente, período e tarefa concluída dizem o motivo ao passar o cursor
* **planejamento:** na Alocação, o mês inteiro aparece numa grade, com os períodos em faixas na cor do projeto, as tarefas de data única listadas e as recorrentes num contador que abre a lista do dia. Clicar no número de um dia abre a Lista naquele dia
* **planejamento:** acima da grade da Alocação, "Dias planejados no mês" mostra em quantos dias do mês cada projeto tem tarefa planejada
* **planejamento:** no Kanban e na Alocação, "Nova tarefa" abre o formulário num modal, e o "Planejar" no pé de cada coluna do Kanban já traz a data daquele dia

## [2.5.0](https://github.com/Coaktion/deskclock-tauri/compare/v2.4.1...v2.5.0) (2026-11-27)


### Features

* **tarefas:** diga a tarefa inteira num texto só, no campo de início — o nome e depois os campos, na ordem, separados por vírgula (ex.: "Revisão, Tech interno, Development, nb"), podendo pular campo. A instrução abaixo do Play mostra a ordem e um exemplo do seu catálogo
* **tarefas:** antes de iniciar, uma prévia mostra o que foi entendido: quando mais de um projeto ou categoria combina, você escolhe entre os candidatos; o que não foi encontrado fica para completar ali mesmo, e o próximo Enter inicia com o horário do primeiro
* **tarefas:** não precisa digitar o nome inteiro nem acertar o plural — "tech interno" acha "Tech Atividades Internas", e "reunião interna" acha "Reuniões internas"
* **IA:** com um provedor de IA conectado, o texto também pode ser escrito livremente, sem a ordem. Só o texto e os nomes dos campos vão ao provedor: seus projetos e categorias nunca saem do computador
* **popup:** novo botão "Iniciar com IA", ao lado de "Nova tarefa", com o mesmo texto e a mesma prévia
* **lançamento manual:** nova aba IA para lançar por texto, e a aba escolhida fica lembrada
* **mcp:** pelo Claude, agora dá para fazer tudo o que a tela faz — editar e excluir tarefas e planejadas, cadastrar projetos, categorias, campos personalizados e workspaces, enviar às integrações, importar da Agenda, do Zendesk e do Monday, exportar, gerar o resumo por IA, fazer backup no Drive, mudar as configurações e interpretar o texto de uma tarefa
* **api local:** as mesmas ações ganharam rotas na API local, com as regras da tela


### Bug Fixes

* **exportação:** o arquivo traz só as tarefas do workspace ativo — antes, tarefas de outros workspaces entravam com projeto e categoria em branco
* **monday:** editar uma atividade não tenta mais gravar um Status que o board não tem, o que fazia o Monday recusar a edição
* **api local:** editar uma planejada de período sem data de fim deixou de ser recusado

### [2.4.1](https://github.com/Coaktion/deskclock-tauri/compare/v2.4.0...v2.4.1) (2026-09-21)


### Features

* **monday:** depois de atualizar o app, os dados dos boards se repovoam sozinhos na primeira abertura — antes era preciso abrir Integrações e clicar em "Atualizar" para o envio voltar a preencher tudo


### Bug Fixes

* **monday:** o envio de horas voltou a funcionar nos boards cuja coluna Status mudou de rótulos — o app insistia num rótulo que não existe mais lá, e o Monday recusava o envio inteiro do dia, não só aquela coluna
* **monday:** a atividade criada no Monday nasce como "Done" — o rótulo que os boards usam hoje; board que não tiver nenhum rótulo de conclusão recebe a atividade com o status padrão dele, em vez de ter o envio recusado

## [2.4.0](https://github.com/Coaktion/deskclock-tauri/compare/v2.3.0...v2.4.0) (2026-09-20)


### Features

* **linhas de tarefa:** a linha foi reorganizada em todas as listas — um círculo à esquerda conclui ou reabre a tarefa com um clique, o ▶ fica sempre visível à direita, e o que se usa de vez em quando (Editar, Duplicar, Copiar link, Excluir) mora no menu ⋯, que também abre com o clique direito, no ponto onde você clicou
* **linhas de tarefa:** o ⋯ e o ▶ não somem mais quando o cursor sai da linha, e a duração deixou de ser encoberta pelos botões no Histórico e nas entradas de hoje
* **linhas de tarefa:** com o foco numa linha, o teclado opera tudo: Enter inicia, Espaço conclui ou reabre, E edita, D duplica, L copia o link, Del exclui, e ↑ ↓ andam entre as linhas do dia
* **listas:** o nome de tarefa que não cabe na linha mostra o texto inteiro ao passar o cursor, sem precisar abrir a edição — vale também no popup, onde o espaço é menor
* **tarefas:** a planejada de hoje pode ser concluída direto pelo círculo no campo de início, sem ir ao Planejamento
* **planejamento:** exclusão de planejadas com desfazer — um aviso aparece logo após a exclusão, e Ctrl+Z também restaura
* **planejamento:** exclusão em lote das planejadas selecionadas, com o mesmo desfazer
* **tarefas:** a exclusão de lançamentos também pode ser desfeita
* **planejamento:** "Exibir fim de semana" voltou às configurações — quem já tinha a opção ligada a encontra ligada
* **compartilhar:** o que se chamava "Compartilhar" agora se chama "Copiar link", em todo o app — a ação sempre foi copiar um endereço, e o nome antigo sugeria que ela abria algo


### Bug Fixes

* **planejamento:** o primeiro dia da semana escolhido nas configurações agora vale também onde o fim de semana aparece
* **menus:** o menu de ações não pula mais o primeiro item ao ser aberto pelo teclado

## [2.3.0](https://github.com/Coaktion/deskclock-tauri/compare/v2.2.0...v2.3.0) (2026-09-18)


### Features

* **mcp:** use o DeskClock pelo Claude, em linguagem natural — com a API local ligada, peça para iniciar, pausar ou parar a tarefa, planejar, lançar trabalho passado e consultar o histórico e os totais, sem abrir o app
* **mcp:** o MCP só lê e registra: não edita nem exclui histórico, projetos, categorias, workspaces ou campos personalizados, porque no app excluir é imediato
* **configurações:** novo cartão "Conectar ao Claude" na aba API, com o comando pronto para ligar o Claude Code ao DeskClock na porta em uso e um botão para copiá-lo
* **api:** o status da API local passa a informar a data de hoje, o dia da semana e o fuso


### Bug Fixes

* **api:** a API local recusa chamadas feitas por páginas abertas no navegador — antes, um site podia ler o histórico e iniciar ou parar tarefas enquanto a API estava ligada
* **segurança:** Tauri atualizado para a 2.11, que corrige uma falha em que, no Windows, uma página remota podia chamar comandos do app

## [2.2.0](https://github.com/Coaktion/deskclock-tauri/compare/v2.1.0...v2.2.0) (2026-09-18)


### Features

* **planejamento:** compartilhe uma tarefa planejada por link — o botão na linha copia um link com nome, projeto, categoria e campos personalizados, para mandar no Slack ou onde quiser
* **compartilhar:** quem abre o link vê a tarefa preenchida e editável, com aviso quando projeto, categoria ou campo não existem no app dele, e escolhe entre iniciar agora ou guardar como planejada de hoje
* **compartilhar:** novo item na barra lateral para colar um link do DeskClock à mão, para quando ele chega em lugar que não vira link clicável, como a descrição de um evento do Google Meet
* **agenda:** ignore eventos pelo nome, com regras "Igual" e "Contém" — evento que é só lembrete deixa de virar planejada toda semana; as regras se criam em Configurações ou direto no "Importar eventos"
* **configurações:** escolha o primeiro dia da semana — vale para o total e a meta semanal, os atalhos de período, o calendário e o Planejamento
* **overlay:** novo botão "Mostrar / Ocultar overlay" em Configurações, com a mesma ação do atalho
* **overlay:** o popup não abre mais sozinho ao iniciar ou parar uma tarefa; a opção "Mostrar ao iniciar tarefa" saiu

## [2.1.0](https://github.com/Coaktion/deskclock-tauri/compare/v2.0.1...v2.1.0) (2026-09-16)


### Features

* **barra de título:** a tarefa em execução aparece no topo da janela, em qualquer tela — clique no nome para abrir Tarefas, e pause, pare ou cancele dali mesmo
* **tarefas:** a tarefa em execução fica destacada nas listas do Planejamento, das entradas de hoje e do popup
* **ações da planejada:** o raio executa as ações da tarefa planejada (abrir link, reunião etc.) sem precisar iniciá-la nem abrir a edição — no Planejamento, nas abas Planejadas e Executadas do popup, no Histórico e no chip da barra de título
* **histórico:** nova aba com um resumo por IA dos dias buscados, gerado só quando a aba é aberta
* **histórico:** novo filtro "Último trabalhado", e o filtro personalizado virou um campo de período
* **integrações:** conecte um provedor de IA (Groq, OpenAI, OpenRouter, Gemini, Anthropic, modelos locais e outros) e veja no card a cota que ele informa
* **integrações:** o Zendesk ganhou atalho no rail de integrações para importar tickets como planejadas
* **integrações:** logos atuais do Google, Google Agenda, Google Sheets e Google Drive, e o backup do banco passa a exibir o logo do Drive
* **integrações:** o rail ficou mais limpo — sem o ponto verde, já que só aparecem ali as integrações conectadas, e com todas as placas no mesmo fundo
* **atualizações:** a aba Atualizações mostra as novidades da versão instalada
* **calendário:** novo seletor de datas, com data digitável, salto direto por mês e ano, e um campo de período com atalhos
* **planejamento:** uma tarefa de período pode ficar sem data de fim
* **integrações:** o período dos apontamentos e dos envios fica numa caixa só
* **bandeja:** o timer ao vivo no ícone da bandeja fica sempre ligado
* **API local:** a API local cobre tarefas planejadas, histórico, lançamento retroativo, totais, workspaces e catálogo


### Bug Fixes

* **zendesk:** conectar de novo depois de abandonar uma autorização falhava sempre, mesmo com credenciais válidas; agora funciona, e os erros de conexão mostram o motivo real em vez de uma mensagem genérica
* **tarefas:** mover tarefas entre workspaces não gravava o workspace de destino
* **tarefas:** unificar as tarefas de um grupo podia encurtar o registro, porque nem sempre usava o horário de fim mais tardio
* **overlay:** o popup fechava sozinho cerca de 1 segundo depois de abrir no Linux
* **linux:** o AppImage não abria no Arch, no Fedora e no Ubuntu 24.04 ou mais novo
* **API local:** uma mesma requisição podia ser executada duas vezes
* **configurações:** a descrição da porta da API local quebrava uma palavra por linha

### [2.0.1](https://github.com/Coaktion/deskclock-tauri/compare/v2.0.0...v2.0.1) (2026-08-20)


### Features

* **tarefas:** as tarefas planejadas para hoje voltaram para a caixa de tarefa — clique no campo para vê-las, digite para filtrar, e escolher uma já inicia a tarefa
* **tarefas:** sem o bloco de planejadas ocupando a tela, os indicadores do dia ocupam a linha inteira e a lista de registros de hoje mostra quase o dobro de tarefas sem rolar
* **tours:** o tour do Monday passa a explicar o envio automático

### Bug Fixes

* **integrações:** o envio automático diário do Monday ignorava o horário configurado — ele só subia de carona quando outra integração vencia
* **integrações:** o horário de uma integração deixa de arrastar as outras; o Clockify marcado para as 18h subia às 9h se o Sheets estivesse em "ao abrir o app"
* **monday:** o envio diário informava mais tarefas do que tinha enviado — a contagem passa a ser só do que de fato foi gravado no Monday
* **overlay:** o cronômetro e o contador do overlay compacto ficaram com o mesmo peso do popup

## [2.0.0](https://github.com/Coaktion/deskclock-tauri/compare/v1.11.0...v2.0.0) (2026-08-14)


### BREAKING CHANGES

* **aparência:** o tema virou dois eixos — modo (claro/escuro) e cor de destaque. Quem estava no tema `escuro` legado perde o tom e escolhe de novo. O seletor de tamanho de fonte saiu.
* **google:** quem já conectou o Google precisa reconectar. O backup no Drive depende de uma permissão nova, que só entra num consentimento novo.
* o command palette saiu, e com ele o atalho global que o abria — o app passa a sempre abrir na janela principal.
* **overlay:** a escolha entre overlay grande e pequeno saiu; o overlay tem um tamanho só.
* **planejamento:** sábado e domingo saíram da semana — o planejamento é só de dias úteis.

### Features

* **workspaces:** o app passa a separar projetos, categorias e apontamentos em workspaces independentes — o ativo se troca pela tela de Dados
* **workspaces:** mova ou copie tarefas entre workspaces, inclusive pelo lançamento manual
* **workspaces:** cada integração escolhe em qual workspace do DeskClock trabalha, e excluir um workspace avisa quais integrações param junto
* **monday:** nova integração — as horas viram atividades no quadro do projeto, e os itens do quadro viram tarefas planejadas
* **monday:** os projetos vêm do quadro de Portfólio e os catálogos do de Report, que semeiam categorias e campos personalizados
* **monday:** a lista de projetos se atualiza sozinha uma vez por dia, e as atividades já enviadas se gerenciam pelo app
* **backup:** o banco vai sozinho para o Google Drive quando o backup vence, com poda das cópias antigas
* **campos personalizados:** campos por projeto em tarefas e planejadas, editáveis também durante a execução
* **dados:** associe categorias ao projeto — o autocomplete de categoria passa a recortar por ele
* **dados:** exclusão em massa de projetos e categorias
* **projetos:** a cor do projeto é atribuída, e a paleta vai a 24
* **agenda:** o alerta de reunião leva projeto, categoria e os campos personalizados da planejada
* **agenda:** iniciar a reunião à mão também passa a rastreá-la
* **aparência:** o app foi redesenhado — modo e cor de destaque como eixos separados, tipografia própria (Source Sans 3 e Source Code Pro) e as sete telas sobre os mesmos componentes
* **planejamento:** a semana vira um cartão por dia, com hoje em destaque, e o formulário em coluna recolhível
* **planejamento:** pílula "Semana atual" para voltar de qualquer semana, e chip de faturamento na linha da tarefa
* **lançamento manual:** lance de uma vez as planejadas que já trazem horário
* **overlay:** edite a tarefa em execução e as planejadas sem sair do popup, com typeahead nos chips de projeto e categoria
* **overlay:** contador de planejadas no centro do compact, as ações no próprio card, e o workspace ativo nas bordas
* **formulários:** Enter submete o formulário a partir de qualquer campo
* **integrações:** painéis redimensionáveis por arraste, e o tooltip do ícone mostra a causa técnica do erro
* **primeira execução:** o onboarding sugere integrações em vez de pedir cadastro de catálogo
* **tours:** o Monday e a tela de Dados ganham tour, e os demais alcançam os workspaces, o backup no Drive e os campos personalizados

### Bug Fixes

* **agenda:** o import criava uma tarefa por série do Google, não por reunião
* **agenda:** o import trazia sábado e domingo
* **agenda:** a planejada adotada não recebia o horário do evento
* **agenda:** o aviso de reunião iniciava sem projeto nem categoria
* **agenda:** reunião iniciada à mão era re-perguntada a cada 5 minutos
* **agenda:** reunião rastreada nunca virava tarefa planejada
* **tarefas:** a hora de fim da lista não batia com a duração
* **tarefas:** a edição trazia a duração do intervalo, não a registrada
* **tarefas:** o vínculo com a tarefa planejada se perdia ao pausar, reexecutar ou reabrir o app
* **tarefas:** parar uma tarefa não avisava as outras telas
* **tarefas:** o faturamento passa a valer para o grupo, não só para a linha clicada
* **tempo:** o total da semana usava meia-noite UTC como limite do dia
* **overlay:** não voltava a abrir na última posição salva
* **overlay:** o aviso de reunião não aparecia sozinho, e quando aparecia tirava o foco de quem digitava
* **overlay:** projetos e categorias criados depois da abertura do app não apareciam
* **integrações:** marcava como enviado o que a integração não tinha confirmado
* **planejadas:** o campo de data nasce preenchido
* **planejadas:** a edição saía do padrão dos outros formulários
* **lançamento manual:** a lista de apontamentos do dia voltou a rolar, e a tela reflete o que muda em outras janelas
* **autocomplete:** a lista deixou de ficar presa à largura do campo
* **banco:** as migrações passam a rodar no boot do app, antes da primeira tela

## [1.11.0](https://github.com/Coaktion/deskclock-tauri/compare/v1.10.0...v1.11.0) (2026-07-17)


### Features

* **edição de tarefa:** o modal de edição agora permite informar a duração diretamente, além dos horários de início e fim


### Bug Fixes

* **reuniões:** os avisos de início de reunião passam a respeitar remarcações — reuniões movidas de horário, movidas para outro dia ou canceladas deixam de disparar o aviso no horário antigo. A agenda passou a ser verificada a cada 2 minutos (antes, 30)
* **atalhos:** o acesso rápido (Command Palette) deixa de vir com um atalho global padrão — defina o atalho que preferir em Configurações → Atalhos
* **logs:** reduzido o excesso de registros de SQL no console; o modo detalhado agora é ativado apenas sob demanda

## [1.10.0](https://github.com/Coaktion/deskclock-tauri/compare/v1.9.0...v1.10.0) (2026-07-02)


### Features

* **reuniões:** o rastreamento de reuniões agora permite adiar (soneca) o aviso, enviar reuniões manualmente para a integração e exibe um indicador visual das tarefas originadas de reuniões


### Bug Fixes

* **inicialização:** o app não falha mais quando várias janelas abrem ao mesmo tempo — conflitos de acesso ao banco de dados são reprocessados automaticamente
* **overlay:** o overlay compacto volta a encostar corretamente nas bordas da tela ao ser restaurado
* **overlay:** as ações de uma tarefa planejada aparecem no popup mesmo quando ela é iniciada automaticamente (por exemplo, ao começar uma reunião)
* **segurança:** dependências atualizadas para corrigir alertas de vulnerabilidade; o formato de exportação XLSX, que dependia de uma biblioteca vulnerável e sem correção disponível, foi descontinuado — use CSV ou JSON

## [1.9.0](https://github.com/Coaktion/deskclock-tauri/compare/v1.8.2...v1.9.0) (2026-07-01)


### Features

* **Google Agenda:** rastreamento automático de reuniões. Com a conta conectada e a opção ligada no card do Google, o app busca os eventos com horário do dia (ao abrir e a cada 30 minutos), importa como tarefas planejadas e avisa junto ao overlay para iniciar cada reunião no horário — encerrando a tarefa anterior, se houver. Ao fim do evento, pergunta se ainda está em andamento, sem parar sozinho. Projeto e categoria são preenchidos a partir da descrição do evento
* **Google Agenda:** blocos de foco (focus time) passam a ser importados como tarefas, tanto na importação manual quanto no rastreamento automático — antes eram ignorados


### Bug Fixes

* **overlay:** o overlay compacto volta a abrir na última posição definida por você — deixou de reaparecer numa posição padrão ao iniciar o app

### [1.8.3](https://github.com/Coaktion/deskclock-tauri/compare/v1.8.2...v1.8.3) (2026-06-23)


### Features

* **overlay:** as tarefas do popup agora ficam organizadas em abas com altura fixa, facilitando a navegação quando há muitos itens
* **overlay:** o popup passa a exibir também as tarefas já executadas no dia, não só as planejadas
* as alterações em registros de tarefa são refletidas imediatamente nas demais janelas abertas, sem precisar recarregar


### Bug Fixes

* **janela:** "Abrir App" reabre a janela principal no estado em que estava, em vez de voltar sempre para a primeira tela
* **overlay:** o overlay compacto volta a aparecer corretamente ao iniciar o app
* **planejamento:** ao iniciar uma tarefa planejada pelo Play, ela é marcada como concluída no dia automaticamente

### [1.8.2](https://github.com/Coaktion/deskclock-tauri/compare/v1.8.1...v1.8.2) (2026-06-10)


### Bug Fixes

* **integrações:** envio diário automático não mescla mais tarefas de dias diferentes com o mesmo nome — cada dia gera seu próprio registro, com a data e a duração corretas (vale para Google Sheets e Clockify)
* **integrações:** durações já enviadas não são somadas de novo nos envios diários seguintes, o que inflava o total na planilha
* **sheets:** célula de duração não fica mais exibindo número decimal (ex.: 0,0417 em vez de 1:00:00) quando a formatação falha — o app tenta aplicar o formato novamente

### [1.8.1](https://github.com/Coaktion/deskclock-tauri/compare/v1.4.1...v1.8.1) (2026-06-09)


### Bug Fixes

* **Clockify:** importação de projetos agora preserva o nome do cliente, evitando que projetos de clientes diferentes com o mesmo nome sejam mesclados em um só

## [1.8.0](https://github.com/Coaktion/deskclock-tauri/compare/v1.4.1...v1.8.0) (2026-05-26)


### Features

* **integrações:** nova barra lateral direita com atalhos para as integrações conectadas (Sheets, Google Agenda, Clockify) — passe o cursor sobre um ícone para abrir o envio ou importação direto, sem precisar entrar na tela de Integrações
* **planejamento:** botão "Concluir" disponível direto no popup do overlay para tarefas planejadas do dia
* **popup:** ao parar uma tarefa pelo popup, agora é possível ajustar a hora de término — útil quando você esqueceu de parar o timer no momento certo
* **planejamento:** ações de tarefas planejadas (URLs e arquivos) agora aparecem como chips clicáveis no popup durante a execução, em vez de serem disparadas automaticamente ao iniciar


### Bug Fixes

* **sheets:** sincronização diária reescrita para rodar de forma confiável após inicialização e em horários agendados
* **sheets:** envio manual fica bloqueado enquanto a sincronização automática diária está rodando, evitando envios duplicados
* **sheets:** avisos de validação de tarefas aparecem ao fazer envio manual, indicando o que precisa ser corrigido
* **sheets:** o dia atual passa a ser incluído no intervalo da sincronização diária
* **overlay:** janela de notificação volta a respeitar o "sempre no topo" ao aparecer
* **planejamento:** a tela reflete imediatamente mudanças feitas em outras janelas, sem precisar recarregar

## [1.7.0](https://github.com/Coaktion/deskclock-tauri/compare/v1.6.0...v1.7.0) (2026-05-12)


### Features

* suporte a deep links `deskclock://` para abrir o app a partir de outros aplicativos ou scripts

## [1.6.0](https://github.com/EduardoMeira/deskclock-tauri/compare/v1.4.1...v1.6.0) (2026-05-12)


### Features

* **calendar:** importação por período personalizado com pré-mapeamento de projeto e categoria; eventos importados ficam disponíveis para lançamento retroativo direto pela tela de retroativo
* **overlay:** nova opção de tamanho para o overlay compacto; badge de planejadas pendentes ajustado


### Bug Fixes

* **calendar:** paginação corrigida na busca de eventos — agendas com mais de 250 eventos agora carregam completamente
* **windows:** overlays mantidos acima da barra de tarefas após pressionar Win+D

## [1.5.0](https://github.com/EduardoMeira/deskclock-tauri/compare/v1.4.1...v1.5.0) (2026-05-11)


### Features

* **tour:** tour interativo de onboarding nas telas de Tarefas, Planejamento, Retroativo e Integrações
* **planejamento:** editor de ações, campo cobrável e validação de agendamento disponíveis ao criar tarefa planejada
* **tarefas:** edição em grupo nas tarefas agrupadas de hoje
* **calendar:** importação do Google Agenda com detecção e prevenção de duplicatas


### Bug Fixes

* **overlay:** popup não abre automaticamente quando a janela principal já está visível
* **overlay:** dados da tarefa planejada preservados ao parar via popup
* **janela:** janela principal não fecha ao interagir internamente com o pin ativo
* **retroativo:** tarefa com início e fim iguais não avança para o dia seguinte
* **retroativo:** seleção de datas futuras bloqueada no calendário
* **histórico:** comportamento dos filtros avançados e placeholder de busca corrigidos
* **bandeja:** timer exibido antes do nome no tooltip do ícone
* **tour:** tour não reaparece após já ter sido concluído


### Performance Improvements

* inicialização mais rápida com carregamento em lote dos dados do banco

### [1.4.1](https://github.com/EduardoMeira/deskclock-tauri/compare/v1.4.0...v1.4.1) (2026-05-05)


### Features

* adds gitnexus to the project ([e7903ab](https://github.com/EduardoMeira/deskclock-tauri/commit/e7903ab183bbb16f45e4d80d6b0e0cf46a6926a3))
* **bulk-delete:** exclusão em massa no planejamento, retroativo e histórico ([d8e022a](https://github.com/EduardoMeira/deskclock-tauri/commit/d8e022ad5a1af79abe0c12f3d55b4533e3efd6d1))
* **calendar:** abre URL do evento ao iniciar tarefa importada do Google Calendar ([f6c9ccc](https://github.com/EduardoMeira/deskclock-tauri/commit/f6c9cccb8f158d8c0452cda0f279a441cc6a4989))
* **calendar:** prefere link de videoconferência ao link do evento no Google Calendar ([4ef063a](https://github.com/EduardoMeira/deskclock-tauri/commit/4ef063a09089590bd3f49641572d70bdcadedff2))
* **updater:** exibe notas de versão estruturadas na tela de atualizações ([dbe9036](https://github.com/EduardoMeira/deskclock-tauri/commit/dbe9036031a6ea49d9e1e8488f729fd4e87cc298))

## [1.4.0](https://github.com/EduardoMeira/deskclock-tauri/compare/v1.3.1...v1.4.0) (2026-05-01)


### Features

* **clockify:** add AutoSyncRunner, Clockify auto-sync, and refactor daily sync ([48e86de](https://github.com/EduardoMeira/deskclock-tauri/commit/48e86dea81d0b99aa2f945acc61c412b100a0904))
* **clockify:** add Clockify card and connect modal with API key flow ([d8002bb](https://github.com/EduardoMeira/deskclock-tauri/commit/d8002bb04cc2bfd5b4e5964833e20fde59bb78f5))
* **clockify:** add ClockifyClient HTTP layer with typed errors ([37a5be2](https://github.com/EduardoMeira/deskclock-tauri/commit/37a5be265ac4b4ba2f1bab72c63675a36020d712))
* **clockify:** add ClockifySendModal and manual send button ([3870399](https://github.com/EduardoMeira/deskclock-tauri/commit/3870399a5d29eeb8dc3eb5a0725bbb9139041dd5))
* **clockify:** add ClockifyTaskSender implementing ITaskSender ([aa7ac9e](https://github.com/EduardoMeira/deskclock-tauri/commit/aa7ac9e7decbb9ac764314a918f986342eacdaa5))
* **clockify:** add config keys and types for Clockify integration ([1a8472a](https://github.com/EduardoMeira/deskclock-tauri/commit/1a8472ad3d04f7ea20b9dd82125a80e706d74a3b))
* **clockify:** add import, project/category mappings and default tags UI ([f3194ce](https://github.com/EduardoMeira/deskclock-tauri/commit/f3194ce124809d1795990826ed9469d7de1e043e))
* **clockify:** add workspace picker with refresh ([d3202a1](https://github.com/EduardoMeira/deskclock-tauri/commit/d3202a19844967282bb83b90fc90d7ed00120ec2))
* **clockify:** adiciona ClockifyEntriesModal read-only com filtros e agrupamento ([c21a61e](https://github.com/EduardoMeira/deskclock-tauri/commit/c21a61ef5de5a1757d0697eb741a00444c219972))
* **clockify:** adiciona criação de apontamentos no ClockifyEntriesModal ([12467f1](https://github.com/EduardoMeira/deskclock-tauri/commit/12467f1c8288d388dc43c8073aadff6a8acf0101))
* **clockify:** adiciona exclusão de apontamentos no ClockifyEntriesModal ([78befa1](https://github.com/EduardoMeira/deskclock-tauri/commit/78befa17584173387e2dcec4eca87705613e249f))
* **clockify:** adiciona métodos list/update/delete time entries no ClockifyClient ([e8b2924](https://github.com/EduardoMeira/deskclock-tauri/commit/e8b29246e0d24cd82692483c5402c846c5979e73))
* **clockify:** edição inline de apontamentos no ClockifyEntriesModal ([a725b22](https://github.com/EduardoMeira/deskclock-tauri/commit/a725b22fcf218f56f438cd5d32c5f2f8ab030566))
* **integrations:** drill-down navigation e homogeneidade de inputs ([9c5ae61](https://github.com/EduardoMeira/deskclock-tauri/commit/9c5ae61efca1ce81aae82ef952a6e33098a33c5b))
* **validation:** aplica obrigatoriedades por integração ([db88261](https://github.com/EduardoMeira/deskclock-tauri/commit/db882617216a3c84520e5ca437bedcf4499033ff))
* **validation:** notifica usuário via toast quando tarefa é ignorada por campos faltantes ([d015843](https://github.com/EduardoMeira/deskclock-tauri/commit/d015843631f4563472682ec597d17ef2070ac5a2))
* **zendesk:** adiciona integração OAuth e importação de tickets ([af7271e](https://github.com/EduardoMeira/deskclock-tauri/commit/af7271eefdd76119b17c2a11288809bd65078741))


### Bug Fixes

* **clockify:** autocomplete no mapeamento, sort alfabético e dropdown via portal ([21ca79a](https://github.com/EduardoMeira/deskclock-tauri/commit/21ca79ae7f504ed58da290810fa4c36a3a8adbc4))
* **clockify:** modal de apontamentos respeita 8px de margem em todos os lados ([6ac3714](https://github.com/EduardoMeira/deskclock-tauri/commit/6ac3714fc30c3080738614193509c32cbef6e087))
* **clockify:** ui adjustments — clientName concat, mapping accordions, dropdown position ([042d6b6](https://github.com/EduardoMeira/deskclock-tauri/commit/042d6b657adc5668495062a5fe0d2b1951c68211))
* **validation:** unifica toasts de sucesso e aviso num único toast ([7582dc5](https://github.com/EduardoMeira/deskclock-tauri/commit/7582dc58181b1c03dd9939386668c8e146473209))
* **zendesk:** adapta cor do logo ao tema atual ([327ec92](https://github.com/EduardoMeira/deskclock-tauri/commit/327ec9221d5e78461287b5a8f547d35e1659cebf)), closes [#03363](https://github.com/EduardoMeira/deskclock-tauri/issues/03363)
* **zendesk:** restaura SVG oficial e adiciona instruções de OAuth client ([60cb751](https://github.com/EduardoMeira/deskclock-tauri/commit/60cb7514a353b492a0deefcb13be4b4610cdc4bc)), closes [#03363](https://github.com/EduardoMeira/deskclock-tauri/issues/03363)

### [1.3.1](https://github.com/EduardoMeira/deskclock-tauri/compare/v1.3.0...v1.3.1) (2026-04-30)


### Bug Fixes

* **db:** retry Database.load on migration race condition at startup ([03d1fb9](https://github.com/EduardoMeira/deskclock-tauri/commit/03d1fb9b165e5fead3ecaf23690f224f6117d332))
* **oauth:** migrate Google OAuth to PKCE, remove client_secret ([8ec9e3c](https://github.com/EduardoMeira/deskclock-tauri/commit/8ec9e3cc44f0e9add16337d202ad8586f054103d))
* **oauth:** restore client_secret alongside PKCE for Google Desktop clients ([e57c45a](https://github.com/EduardoMeira/deskclock-tauri/commit/e57c45adf67dc749ff3f74376ff31a4678f613af))
* **shortcuts:** update overlay labels and save config after registration ([5b1c322](https://github.com/EduardoMeira/deskclock-tauri/commit/5b1c3227310c5d1cf7a68cf277a15291db9b7145))

## [1.3.0](https://github.com/EduardoMeira/deskclock-tauri/compare/v1.2.0...v1.3.0) (2026-04-24)

## [1.2.0](https://github.com/EduardoMeira/deskclock-tauri/compare/v1.1.0...v1.2.0) (2026-04-23)


### Features

* edição inline por campo no popup overlay da tarefa em execução ([420de40](https://github.com/EduardoMeira/deskclock-tauri/commit/420de4080315c517579fc35d4a6abd46fed36f1b))
* overlay split-windows — compact + popup flyout com edição inline ([8da9a3c](https://github.com/EduardoMeira/deskclock-tauri/commit/8da9a3c03802d99914532157e35785d9d3fe0136))
* redesenho do compact overlay com estado pausado e grip bar ([b7c5831](https://github.com/EduardoMeira/deskclock-tauri/commit/b7c583105e8f6ab2760a457b615c6f0d25b8c92f))
* redesign compact overlay com timer MM:SS pulsante + popup focado em execução + fix snap off-screen ([9a000ee](https://github.com/EduardoMeira/deskclock-tauri/commit/9a000ee754d74f0171be421c8ba0eeea19947836))
* separar overlay em 3 janelas independentes (compact, execution, planning) ([8c5815b](https://github.com/EduardoMeira/deskclock-tauri/commit/8c5815b03bd0be71a7e2be2f5a26481984f45825))


### Bug Fixes

* corrigir capabilities e tamanho dos overlays no GTK ([01a6399](https://github.com/EduardoMeira/deskclock-tauri/commit/01a639978e98a92471293e53af938b4fbcb85af1))
* corrigir restore de posição do compact overlay e clamping de snap ([fb33507](https://github.com/EduardoMeira/deskclock-tauri/commit/fb335079297c72f0209a08e9b32f442218d0aa09))
* emitir PLANNED_TASKS_CHANGED após importação do Google Calendar ([51bc387](https://github.com/EduardoMeira/deskclock-tauri/commit/51bc387cac6d40e75e8252762b06ad3ac2c08f9d))
* múltiplos polimentos de UI e infraestrutura ([68944f3](https://github.com/EduardoMeira/deskclock-tauri/commit/68944f34463c3fcdc46ed5bbd57c75bbcb6b9c81))
* pulso do anel do compact overlay usa inset box-shadow (glow interno) ([6d1a00c](https://github.com/EduardoMeira/deskclock-tauri/commit/6d1a00cfd3c7bf3a8e72197a689d778d917c7164))

## [1.1.0](https://github.com/EduardoMeira/deskclock-tauri/compare/v1.0.0...v1.1.0) (2026-04-22)

### [1.0.1](https://github.com/EduardoMeira/deskclock-tauri/compare/v1.0.0...v1.0.1) (2026-04-20)

## [1.0.0](https://github.com/EduardoMeira/deskclock-tauri/compare/v0.7.0...v1.0.0) (2026-04-19)


### Features

* API local — CRUD planned-tasks, cancel, fix null body e startup do CP ([30e083d](https://github.com/EduardoMeira/deskclock-tauri/commit/30e083d6498c657c22789acff2faba4231709f8f))
* campos início/fim/duração simultâneos + parser de linguagem natural ([52cd36d](https://github.com/EduardoMeira/deskclock-tauri/commit/52cd36de2c665e3a2032e36e4379ebbca8b45ef8))
* exibir início, fim e duração simultaneamente no lançamento retroativo ([a4e499c](https://github.com/EduardoMeira/deskclock-tauri/commit/a4e499c4a1ab00690b8880fc2518c5166f6547b7))
* fuzzy search no Autocomplete ([ec6867c](https://github.com/EduardoMeira/deskclock-tauri/commit/ec6867c7471517810ea8585954c53f84c7c80654))
* implementar API REST local com Swagger UI ([009c6f9](https://github.com/EduardoMeira/deskclock-tauri/commit/009c6f93381b7f9fc3dfed5f7488ab58655b76d5))
* layout v2 — omnibox, command palette e melhorias visuais ([2462d0a](https://github.com/EduardoMeira/deskclock-tauri/commit/2462d0a2e707c17e855b30448f09cdd0a6340aba))
* merge feat/edit-planned-task-modal — modal de edição de tarefas planejadas ([7cabb22](https://github.com/EduardoMeira/deskclock-tauri/commit/7cabb22560424290d78d550d7154059da0851c67))
* merge feat/local-rest-api — API REST local com CRUD completo e Command Palette ([ec5877c](https://github.com/EduardoMeira/deskclock-tauri/commit/ec5877cea04cafa1350b2e31001500a8a3e26fd8))
* merge feat/v2-layout — layout v2, command palette global e melhorias visuais ([573e9b8](https://github.com/EduardoMeira/deskclock-tauri/commit/573e9b81220f11b52bfd19472f0e8ddc2eeb3d3f))
* modal de edição completa para tarefas planejadas ([bc255ef](https://github.com/EduardoMeira/deskclock-tauri/commit/bc255efc18d137135c7376a9a2d8dbf9260d3a3c))
* substituir checkboxes e botões de texto billable por botão com ícone DollarSign ([8b1f5d8](https://github.com/EduardoMeira/deskclock-tauri/commit/8b1f5d88fd3430c3962e68aeed1a6d7d0286c682))
* substituir indicador billable por ícone de cifrão ([5d024d9](https://github.com/EduardoMeira/deskclock-tauri/commit/5d024d96b2842e775cc24f69438449fa851eb988))
* substituir welcome overlay por command palette global ([6ea5367](https://github.com/EduardoMeira/deskclock-tauri/commit/6ea53677c4f503d856b08d01975659d2985cc4ed))
* tela de setup inicial ao primeiro uso ([b45fc01](https://github.com/EduardoMeira/deskclock-tauri/commit/b45fc01960a870af0083b499a8076c4bd98413a6))
* toggle de API local nas configurações com feedback visual ([2068633](https://github.com/EduardoMeira/deskclock-tauri/commit/2068633a9fdf5834b39d2e2d1f99fb21fb43cf2e))


### Bug Fixes

* adicionar permissões set-min-size e set-max-size nas capabilities ([addf2d1](https://github.com/EduardoMeira/deskclock-tauri/commit/addf2d1417f0e1edcc1d7d2b367b7ba6f5bb82d1))
* corrigir comportamentos no Linux (overlay size, posição, Wayland) ([171e3af](https://github.com/EduardoMeira/deskclock-tauri/commit/171e3afffb8c1591b9a97fb0be0dc1cf863e56d9))
* Enter no campo duração salva com a duração digitada, não a anterior ([6b33e34](https://github.com/EduardoMeira/deskclock-tauri/commit/6b33e34b87c5d4ddf20189684f9f374b4066503f))
* ESC com modal aberto não fecha a janela principal ([b934986](https://github.com/EduardoMeira/deskclock-tauri/commit/b9349860dd71f664506b4b99ff2da06c0d7edc5c))
* ESC fecha o modal corretamente sem fechar a janela ([fc7edca](https://github.com/EduardoMeira/deskclock-tauri/commit/fc7edcab0b75cf5558598193f496acd3d6f3aee2))
* ESC no modal de edição fecha apenas o modal sem fechar a janela ([388226f](https://github.com/EduardoMeira/deskclock-tauri/commit/388226fc36848a4a083b7a344c9195fcf6a60f16))
* exibir tela de erro com código ao falhar carregamento das configurações ([d32f869](https://github.com/EduardoMeira/deskclock-tauri/commit/d32f869a5b6eb3ea0a1b258b8eb2984f5dc031e3))
* merge fix/config-load-error-screen — tela de erro ao falhar config ([90a14c2](https://github.com/EduardoMeira/deskclock-tauri/commit/90a14c23e0a0a5aa468f505d92a4643a228665f0))
* merge fix/linux-behaviors — comportamentos Linux ([5f571cc](https://github.com/EduardoMeira/deskclock-tauri/commit/5f571cc098a8b54822d61363c02e782b0e5fb14b))
* posicionamento de janelas e persistência de posição no Linux ([380ed2c](https://github.com/EduardoMeira/deskclock-tauri/commit/380ed2ccc4711b241dc22b309f747f353760523f))
* resolver conflito de merge — integrar API Local na SettingsPage com abas ([b704743](https://github.com/EduardoMeira/deskclock-tauri/commit/b70474300ed1ade1b5336ccc8e83354234afcc7c))
* travar resize manual dos overlays no Linux/GTK ([0cf1e47](https://github.com/EduardoMeira/deskclock-tauri/commit/0cf1e471453fe124f9ffd3f1b8cba5ab54342422))
* usar setMinSize/setMaxSize para travar resize dos overlays ([62715f0](https://github.com/EduardoMeira/deskclock-tauri/commit/62715f07be474cc7df15a47308a2f54c42ebe1c8))

## [0.7.0](https://github.com/EduardoMeira/deskclock-tauri/compare/v0.6.0...v0.7.0) (2026-04-17)


### Bug Fixes

* bloquear play se tarefa já está rodando e corrigir ações na tela de planejamento ([81017a2](https://github.com/EduardoMeira/deskclock-tauri/commit/81017a2710ed280efd0c8a2a07eabb2d9f8c3239))
* corrigir layout de tarefa individual no modo de envio e toggle por clique na linha ([35fa681](https://github.com/EduardoMeira/deskclock-tauri/commit/35fa681379c1bcbba2484a03f2ac2b4270744b5f))
* corrigir race condition ao abrir main window pelo execution overlay ([3261d1d](https://github.com/EduardoMeira/deskclock-tauri/commit/3261d1d6c32fa8a37c832016b6ebabf534ce6cda))
* emitir PLANNED_TASKS_CHANGED após importação do Google Calendar ([06ac324](https://github.com/EduardoMeira/deskclock-tauri/commit/06ac324c2a107d37493ca7bd6a233577c21a9639))
* emitir PLANNED_TASKS_CHANGED após importação do Google Calendar ([9c74102](https://github.com/EduardoMeira/deskclock-tauri/commit/9c74102be6a956da281cf656a571202dab4c7ec4))
* ESC cancela edição inline sem fechar a janela ([533190f](https://github.com/EduardoMeira/deskclock-tauri/commit/533190ff514fe32480882347b77c7bc7792cb7c4))
* executar ações antes do startTask e guard contra duplo-clique ([0d3c2b3](https://github.com/EduardoMeira/deskclock-tauri/commit/0d3c2b351dd2868ace6722e3fb0cd0c14d3185e9))
* ignorar nós desconectados no handleOutside do PlannedTaskItem ([7bf2f4e](https://github.com/EduardoMeira/deskclock-tauri/commit/7bf2f4e7ce3e53281448519309a1758fb900fd7b))
* tratar formato HH:MM como horas:minutos no parseDurationInput ([444de22](https://github.com/EduardoMeira/deskclock-tauri/commit/444de229f0a5c178b2830cb56b6b22e86850a8dd))

## [0.6.0](https://github.com/EduardoMeira/deskclock-tauri/compare/v0.2.0...v0.6.0) (2026-04-15)


### Features

* adds app icons ([c64fa22](https://github.com/EduardoMeira/deskclock-tauri/commit/c64fa22aaa3a4282353e3521781075d9d9a35daf))
* regenerate all app icons ([1805669](https://github.com/EduardoMeira/deskclock-tauri/commit/180566961d2a9836e120ec47f20249f8889b3d0c))


### Bug Fixes

* adicionar logs detalhados no updater para diagnóstico ([72548ac](https://github.com/EduardoMeira/deskclock-tauri/commit/72548acef07992e1dd3009158be621194a9e7dd0))
* corrigir overlays e sincronização de tarefas planejadas ([1107619](https://github.com/EduardoMeira/deskclock-tauri/commit/11076192fa8d96bfc139a17de2fef76d53fedd25))
* exibir versão real do app na seção de atualizações ([3755775](https://github.com/EduardoMeira/deskclock-tauri/commit/375577541970c87edc32d9ae102a4dd6a597b0bb))
* **overlay:** generalizar HWND_TOPMOST para overlay, toast e welcome ([27f7ed6](https://github.com/EduardoMeira/deskclock-tauri/commit/27f7ed6788645dc8d3c78058236164bcb0684e56))
* **overlay:** usar SetWindowPos síncrono em vez de set_always_on_top ([487ff02](https://github.com/EduardoMeira/deskclock-tauri/commit/487ff02a726f1f2dae5c0435223c54e5231ce6d8))
* **sheets:** aplicar numberFormat [h]:mm:ss após envio ao Sheets e descartar tarefas < 1 min ([5873958](https://github.com/EduardoMeira/deskclock-tauri/commit/58739583ca3952b03968ff8fff17c2d4a488302e))

## [0.5.0](https://github.com/EduardoMeira/deskclock-tauri/compare/v0.2.0...v0.5.0) (2026-04-15)


### Features

* adds app icons ([c64fa22](https://github.com/EduardoMeira/deskclock-tauri/commit/c64fa22aaa3a4282353e3521781075d9d9a35daf))


### Bug Fixes

* **overlay:** generalizar HWND_TOPMOST para overlay, toast e welcome ([27f7ed6](https://github.com/EduardoMeira/deskclock-tauri/commit/27f7ed6788645dc8d3c78058236164bcb0684e56))
* **overlay:** usar SetWindowPos síncrono em vez de set_always_on_top ([487ff02](https://github.com/EduardoMeira/deskclock-tauri/commit/487ff02a726f1f2dae5c0435223c54e5231ce6d8))
* **sheets:** aplicar numberFormat [h]:mm:ss após envio ao Sheets e descartar tarefas < 1 min ([5873958](https://github.com/EduardoMeira/deskclock-tauri/commit/58739583ca3952b03968ff8fff17c2d4a488302e))

## [0.4.0](https://github.com/EduardoMeira/deskclock-tauri/compare/v0.2.0...v0.4.0) (2026-04-14)


### Features

* adds app icons ([c64fa22](https://github.com/EduardoMeira/deskclock-tauri/commit/c64fa22aaa3a4282353e3521781075d9d9a35daf))

## [0.4.0](https://github.com/EduardoMeira/deskclock-tauri/compare/v0.2.0...v0.4.0) (2026-04-14)


### Features

* adds app icons ([c64fa22](https://github.com/EduardoMeira/deskclock-tauri/commit/c64fa22aaa3a4282353e3521781075d9d9a35daf))

## [0.3.0](https://github.com/EduardoMeira/deskclock-tauri/compare/v0.2.0...v0.3.0) (2026-04-14)
