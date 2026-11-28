import { occursOn } from "@domain/utils/plannedOccurrence";
import { monthLabel, shiftMonth, weekOffsetOf } from "@presentation/components/allocationGrid";
import { dayMonthLabel, type DayFilter } from "@presentation/components/planningDay";
import { PlanningAllocationView } from "@presentation/components/PlanningAllocationView";
import { PlanningKanbanView } from "@presentation/components/PlanningKanbanView";
import { PlanningListView } from "@presentation/components/PlanningListView";
import {
  Badge,
  Button,
  FilterPill,
  PageHeader,
  SegmentedControl,
} from "@presentation/components/ui";
import { NewPlannedTaskModal } from "@presentation/modals/NewPlannedTaskModal";
import { useCategories } from "@presentation/hooks/useCategories";
import { usePlannedTasksForWeek } from "@presentation/hooks/usePlannedTasks";
import { usePlannedTaskUndo } from "@presentation/hooks/usePlannedTaskUndo";
import { usePlanningView } from "@presentation/hooks/usePlanningView";
import { useProjects } from "@presentation/hooks/useProjects";
import { useTour } from "@presentation/hooks/useTour";
import { useShowWeekend } from "@presentation/hooks/useShowWeekend";
import { isWeekendDay } from "@shared/utils/weekdays";
import { useWeekStart } from "@presentation/hooks/useWeekStart";
import type { PlanningView, WeekStart } from "@shared/types/appConfig";
import { addDaysISO, todayISO, weekBoundsOf } from "@shared/utils/time";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

const VIEW_OPTIONS: readonly { value: PlanningView; label: string }[] = [
  { value: "list", label: "Lista" },
  { value: "kanban", label: "Kanban" },
  { value: "allocation", label: "Alocação" },
];

/** O tempo para a tela montar antes de o `driver` procurar os alvos do tour. */
const TOUR_START_DELAY_MS = 400;

function getWeekBounds(
  offset: number,
  weekStartsOn: WeekStart
): { start: string; end: string; label: string } {
  const { start, end } = weekBoundsOf(addDaysISO(todayISO(), offset * 7), weekStartsOn);
  return {
    start,
    end,
    label: `${dayMonthLabel(start)} — ${dayMonthLabel(end)}/${end.slice(0, 4)}`,
  };
}

function getDaysOfWeek(start: string): string[] {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() + i);
    return d.toISOString().slice(0, 10);
  });
}

/**
 * Casca do Planejamento: o header com o alternador Lista | Kanban | Alocação e
 * a visão escolhida embaixo (`docs-internal/specs/planejamento-kanban-alocacao.md`).
 * As visões são irmãs; a casca guarda só o que o header controla — a semana
 * navegada, o contador e o modal de nova tarefa.
 */
export function WeekPlanningView() {
  const weekStartsOn = useWeekStart();
  const showWeekend = useShowWeekend();
  const { view, setView } = usePlanningView();
  const [weekOffset, setWeekOffset] = useState(0);
  // A Alocação navega por mês, com o próprio deslocamento: ir e voltar entre
  // as visões não faz uma perder o lugar da outra.
  const [monthOffset, setMonthOffset] = useState(0);
  const [dayFilter, setDayFilter] = useState<DayFilter>("all");
  // A data com que o modal de nova tarefa abre; `null` é fechado.
  const [creatingDate, setCreatingDate] = useState<string | null>(null);
  const { start, end, label } = getWeekBounds(weekOffset, weekStartsOn);
  const days = getDaysOfWeek(start);
  const today = todayISO();
  const isAllocation = view === "allocation";
  const allocationMonth = shiftMonth(today, monthOffset);

  const { projects } = useProjects();
  const { categories } = useCategories();
  const week = usePlannedTasksForWeek(start, end);
  const { tasks } = week;
  // Na casca porque as duas visões excluem, e o desfazer é um só: o Ctrl+Z e o
  // toast não podem depender de qual visão está montada.
  const { removeWithUndo } = usePlannedTaskUndo(week.syncAfterMutation);

  // Sábado e domingo só aparecem com "Exibir fim de semana" ligada. Desligada —
  // o padrão —, a tarefa recorrente gravada no fim de semana continua no banco
  // mas não tem dia onde aparecer; ligar a config a traz de volta.
  const visibleDays = showWeekend
    ? days
    : days.filter((d) => !isWeekendDay(new Date(d + "T12:00:00Z").getUTCDay()));

  // Stats: total task-day pairs + completed ones for the visible week
  const { totalCount, completedCount } = useMemo(() => {
    let total = 0;
    let completed = 0;
    for (const day of visibleDays) {
      for (const task of tasks) {
        if (occursOn(task, day)) {
          total++;
          if (task.completedDates.includes(day)) completed++;
        }
      }
    }
    return { totalCount: total, completedCount: completed };
  }, [tasks, visibleDays]);

  const { startTour, hasSeenTour } = useTour("planning");
  // O tour pedido fora da Lista espera ela montar: os passos depois do header
  // apontam para alvos que só existem nela, e o `driver` os procura ao começar.
  const [tourPending, setTourPending] = useState(false);

  function startTourInList() {
    if (view === "list") {
      startTour();
      return;
    }
    setView("list");
    setTourPending(true);
  }

  useEffect(() => {
    if (!hasSeenTour) {
      const t = setTimeout(() => startTourInList(), TOUR_START_DELAY_MS);
      return () => clearTimeout(t);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!tourPending) return;
    // Saiu da Lista antes de o tour começar: o pedido caduca, ou ele abriria
    // sozinho na próxima vez que a Lista aparecesse.
    if (view !== "list") {
      setTourPending(false);
      return;
    }
    const t = setTimeout(() => {
      setTourPending(false);
      startTour();
    }, TOUR_START_DELAY_MS);
    return () => clearTimeout(t);
  }, [tourPending, view, startTour]);

  function goToWeek(next: (offset: number) => number) {
    setWeekOffset(next);
    setDayFilter("all");
  }

  /** As setas e a pílula do header: por mês na Alocação, por semana nas outras. */
  function navigate(step: -1 | 0 | 1) {
    if (isAllocation) setMonthOffset((o) => (step === 0 ? 0 : o + step));
    else goToWeek((o) => (step === 0 ? 0 : o + step));
  }

  // Sem o `goToWeek`, que zera o filtro de dia — justamente o que este clique põe.
  function openDayInList(day: string) {
    setView("list");
    setWeekOffset(weekOffsetOf(day, today, weekStartsOn));
    setDayFilter(day);
  }

  return (
    <div className="h-full flex flex-col">
      <PageHeader
        title="Planejamento"
        tourId="planning-header"
        onStartTour={startTourInList}
        tabs={
          // A casca leva o alvo do tour: o primitivo não repassa atributos.
          <div data-tour="planning-views">
            <SegmentedControl
              ariaLabel="Visão"
              value={view}
              onChange={setView}
              options={VIEW_OPTIONS}
            />
          </div>
        }
        actions={
          <>
            <button
              onClick={() => navigate(-1)}
              aria-label={isAllocation ? "Mês anterior" : "Semana anterior"}
              title={isAllocation ? "Mês anterior" : "Semana anterior"}
              className="p-1.5 text-fg-muted hover:text-fg hover:bg-raised rounded-control transition-colors shrink-0"
            >
              <ChevronLeft size={14} />
            </button>

            <span className="text-sm font-medium text-fg whitespace-nowrap">
              {isAllocation ? monthLabel(allocationMonth.year, allocationMonth.month) : label}
            </span>

            <button
              onClick={() => navigate(1)}
              aria-label={isAllocation ? "Próximo mês" : "Próxima semana"}
              title={isAllocation ? "Próximo mês" : "Próxima semana"}
              className="p-1.5 text-fg-muted hover:text-fg hover:bg-raised rounded-control transition-colors shrink-0"
            >
              <ChevronRight size={14} />
            </button>

            {/* Volta para a semana atual e, ao mesmo tempo, diz quando se está nela:
                navegando algumas semanas, o intervalo em dd/mm não responde sozinho
                "é esta?". Aceso, é a resposta; apagado, é o caminho de volta. É o
                último atalho desse tipo: a pílula "Hoje" do formulário saiu, porque
                ali o campo de data já diz que dia é. */}
            <FilterPill
              size="sm"
              active={isAllocation ? monthOffset === 0 : weekOffset === 0}
              onClick={() => navigate(0)}
              title={isAllocation ? "Voltar para o mês atual" : "Voltar para a semana atual"}
            >
              {isAllocation ? "Mês atual" : "Semana atual"}
            </FilterPill>

            {/* A Alocação é do mês, e o contador é da semana: lá ele contaria o
                que a tela não mostra. */}
            {!isAllocation && (
              <Badge className="font-mono tabular-nums">
                {completedCount}/{totalCount} concluídas
              </Badge>
            )}

            {/* Na Lista quem cria é a coluna da esquerda; fora dela a coluna some
                (decisão 6 da spec) e a criação vai para o modal. */}
            {view !== "list" && (
              <Button
                variant="primary"
                icon={<Plus size={14} />}
                onClick={() => setCreatingDate(today)}
              >
                Nova tarefa
              </Button>
            )}
          </>
        }
      />

      {view === "list" ? (
        <PlanningListView
          start={start}
          visibleDays={visibleDays}
          today={today}
          dayFilter={dayFilter}
          setDayFilter={setDayFilter}
          totalCount={totalCount}
          projects={projects}
          categories={categories}
          week={week}
          onDelete={removeWithUndo}
        />
      ) : view === "kanban" ? (
        <PlanningKanbanView
          visibleDays={visibleDays}
          today={today}
          projects={projects}
          categories={categories}
          week={week}
          onDelete={removeWithUndo}
          onPlan={setCreatingDate}
        />
      ) : (
        <PlanningAllocationView
          year={allocationMonth.year}
          month={allocationMonth.month}
          weekStartsOn={weekStartsOn}
          showWeekend={showWeekend}
          today={today}
          projects={projects}
          onOpenDay={openDayInList}
        />
      )}

      {creatingDate !== null && (
        <NewPlannedTaskModal
          projects={projects}
          categories={categories}
          defaultDate={creatingDate}
          onSubmit={week.create}
          onClose={() => setCreatingDate(null)}
        />
      )}
    </div>
  );
}
