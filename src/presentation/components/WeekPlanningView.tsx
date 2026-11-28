import { occursOn } from "@domain/utils/plannedOccurrence";
import { PlanningListView, type DayFilter } from "@presentation/components/PlanningListView";
import { Button, FilterPill, PageHeader, SegmentedControl } from "@presentation/components/ui";
import { NewPlannedTaskModal } from "@presentation/modals/NewPlannedTaskModal";
import { useCategories } from "@presentation/hooks/useCategories";
import { usePlannedTasksForWeek } from "@presentation/hooks/usePlannedTasks";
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

/** `AAAA-MM-DD` → `DD/MM`. */
function dayMonthLabel(dateISO: string): string {
  return `${dateISO.slice(8, 10)}/${dateISO.slice(5, 7)}`;
}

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
  const [dayFilter, setDayFilter] = useState<DayFilter>("all");
  const [creating, setCreating] = useState(false);
  const { start, end, label } = getWeekBounds(weekOffset, weekStartsOn);
  const days = getDaysOfWeek(start);
  const today = todayISO();

  const { projects } = useProjects();
  const { categories } = useCategories();
  const week = usePlannedTasksForWeek(start, end);
  const { tasks } = week;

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

  useEffect(() => {
    if (!hasSeenTour) {
      const t = setTimeout(() => startTour(), 400);
      return () => clearTimeout(t);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function goToWeek(next: (offset: number) => number) {
    setWeekOffset(next);
    setDayFilter("all");
  }

  return (
    <div className="h-full flex flex-col">
      <PageHeader
        title="Planejamento"
        tourId="planning-header"
        onStartTour={startTour}
        tabs={
          <SegmentedControl
            ariaLabel="Visão"
            value={view}
            onChange={setView}
            options={VIEW_OPTIONS}
          />
        }
        actions={
          <>
            <button
              onClick={() => goToWeek((o) => o - 1)}
              className="p-1.5 text-fg-muted hover:text-fg hover:bg-raised rounded-control transition-colors shrink-0"
            >
              <ChevronLeft size={14} />
            </button>

            <span className="text-sm font-medium text-fg whitespace-nowrap">{label}</span>

            <button
              onClick={() => goToWeek((o) => o + 1)}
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
              active={weekOffset === 0}
              onClick={() => goToWeek(() => 0)}
              title="Voltar para a semana atual"
            >
              Semana atual
            </FilterPill>

            {/* A Alocação é do mês, e o contador é da semana: lá ele contaria o
                que a tela não mostra. */}
            {view !== "allocation" && (
              <span className="text-xs text-fg-secondary whitespace-nowrap">
                {completedCount} de {totalCount} concluídas
              </span>
            )}

            {/* Na Lista quem cria é a coluna da esquerda; fora dela a coluna some
                (decisão 6 da spec) e a criação vai para o modal. */}
            {view !== "list" && (
              <Button variant="primary" icon={<Plus size={14} />} onClick={() => setCreating(true)}>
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
        />
      ) : (
        // Provisório: o Kanban e a Alocação entram nas fases 3 e 4.
        <div className="flex-1 min-h-0 flex items-center justify-center">
          <p className="text-sm text-fg-muted">
            {view === "kanban" ? "Kanban — em construção" : "Alocação — em construção"}
          </p>
        </div>
      )}

      {creating && (
        <NewPlannedTaskModal
          projects={projects}
          categories={categories}
          defaultDate={today}
          onSubmit={week.create}
          onClose={() => setCreating(false)}
        />
      )}
    </div>
  );
}
