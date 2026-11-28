import type { DriveStep } from "driver.js";

export const planningTourSteps: DriveStep[] = [
  {
    element: '[data-tour="planning-header"]',
    popover: {
      title: "Planejamento",
      description:
        "As setas navegam pela semana — ou pelo mês, na Alocação. A pílula 'Semana atual' ('Mês atual' na Alocação) fica acesa quando você está no período de hoje e traz você de volta a ele de qualquer outro. O contador mostra quantas tarefas da semana já foram concluídas. Fora da Lista, o botão 'Nova tarefa' abre o formulário num modal.",
      side: "bottom",
      align: "start",
    },
  },
  {
    element: '[data-tour="planning-views"]',
    popover: {
      title: "Três visões",
      description:
        "Lista: o formulário à esquerda e a semana em cartões por dia. Kanban: a semana em colunas — arrastar um cartão muda o dia da tarefa de data única, e 'Nova tarefa' e 'Planejar' abrem o formulário num modal. Alocação: o mês em grade, com os períodos como faixas e as recorrentes num contador; clicar no número de um dia abre a Lista naquele dia. A visão escolhida fica salva.",
      side: "bottom",
      align: "start",
    },
  },
  {
    element: '[data-tour="planning-day-filter"]',
    popover: {
      title: "Filtro por dia",
      description:
        "Clique em um dia da semana para focar nele. O formulário de criação preencherá a data automaticamente.",
      side: "bottom",
      align: "start",
    },
  },
  {
    element: '[data-tour="planning-form"]',
    popover: {
      title: "Criar tarefa planejada",
      description:
        "Adicione tarefas com nome, projeto, categoria e campos personalizados. Escolha entre data única, recorrente (dias da semana) ou período com início e fim. A coluna se recolhe quando você precisa de espaço para a lista.",
      side: "right",
      align: "start",
    },
  },
  {
    element: '[data-tour="planning-task-list"]',
    popover: {
      title: "Lista de tarefas",
      description:
        "Cada tarefa pode ser iniciada, concluída, duplicada ou excluída. Tarefas recorrentes aparecem em todos os dias configurados. Use 'Selecionar tarefas', acima da lista, para excluir várias de uma vez.",
      side: "left",
      align: "start",
    },
  },
  {
    popover: {
      title: "A semana não precisa ser digitada",
      description:
        "Pelo rail de integrações, na lateral, você importa os eventos da sua Agenda do Google e os itens atribuídos a você no Monday — todos viram tarefas planejadas, com horário quando o evento tem. Reimportar não duplica.",
    },
  },
];
