import { useMemo, useState } from "react";
import type { Project } from "@domain/entities/Project";
import { occurrencesByDay } from "@domain/utils/plannedOccurrence";
import { allocationMonthGrid, projectDaySummary } from "@presentation/components/allocationGrid";
import { AllocationWeekRow } from "@presentation/components/AllocationWeekRow";
import { dayGridColumns, weekdayShort } from "@presentation/components/planningDay";
import { usePlannedTasksForWeek } from "@presentation/hooks/usePlannedTasks";
import type { WeekStart } from "@shared/types/appConfig";
import { getProjectColor } from "@shared/utils/projectColor";

interface PlanningAllocationViewProps {
  /** O mês navegado; `month` é 0–11, como no `Date`. */
  year: number;
  month: number;
  weekStartsOn: WeekStart;
  showWeekend: boolean;
  today: string;
  projects: Project[];
  /** O clique no número do dia: a casca leva à Lista naquela semana, filtrada no dia. */
  onOpenDay: (dateISO: string) => void;
}

/**
 * A visão Alocação do Planejamento: o mês numa grade de dias, com o que está
 * planejado em cada um (`docs-internal/specs/planejamento-kanban-alocacao.md`,
 * seção Alocação, variante A). Só leitura: editar e arrastar ficam na Lista e
 * no Kanban.
 *
 * Carrega o próprio intervalo, e não a semana da casca: assim só busca o mês
 * enquanto a visão está montada, e as mutações de qualquer lugar já emitem o
 * evento que a recarrega.
 */
export function PlanningAllocationView({
  year,
  month,
  weekStartsOn,
  showWeekend,
  today,
  projects,
  onOpenDay,
}: PlanningAllocationViewProps) {
  const grid = useMemo(
    () => allocationMonthGrid(year, month, weekStartsOn, showWeekend),
    [year, month, weekStartsOn, showWeekend]
  );
  const { tasks } = usePlannedTasksForWeek(grid.start, grid.end);
  const [openDay, setOpenDay] = useState<string | null>(null);

  const byDay = useMemo(
    () => occurrencesByDay(tasks, grid.start, grid.end, { respectCreatedAt: true }),
    [tasks, grid.start, grid.end]
  );
  const periods = useMemo(() => tasks.filter((t) => t.scheduleType === "period"), [tasks]);
  const projectsById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  const summary = useMemo(
    () => projectDaySummary(byDay, grid.weeks, projects),
    [byDay, grid.weeks, projects]
  );
  const columns = dayGridColumns(grid.weeks[0].length);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 px-5 pt-4 pb-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 text-overline uppercase text-fg-muted">Dias planejados no mês</span>
        {summary.length === 0 ? (
          <span className="text-xs text-fg-muted">Nenhuma tarefa com projeto neste mês</span>
        ) : (
          summary.map(({ project, days }) => (
            <span
              key={project.id}
              className="inline-flex items-center gap-1.5 rounded-chip border border-border-subtle bg-surface px-2 py-0.75 text-sm text-fg"
            >
              <span
                className="size-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: getProjectColor(project) }}
              />
              {project.name}
              <span className="font-mono text-micro tabular-nums text-fg-secondary">{days}</span>
            </span>
          ))
        )}
      </div>

      <div className="flex min-h-0 flex-1 flex-col rounded-card border border-border-subtle">
        <div className={`grid rounded-t-card border-b border-border-subtle bg-surface ${columns}`}>
          {grid.weeks[0].map((day) => (
            <span key={day.iso} className="px-2.5 py-1.5 text-overline uppercase text-fg-muted">
              {weekdayShort(day.iso)}
            </span>
          ))}
        </div>
        <div
          className="grid min-h-0 flex-1"
          style={{ gridTemplateRows: `repeat(${grid.weeks.length}, minmax(0, 1fr))` }}
        >
          {grid.weeks.map((days) => (
            <AllocationWeekRow
              key={days[0]?.iso}
              days={days}
              byDay={byDay}
              periods={periods}
              projectsById={projectsById}
              today={today}
              openDay={openDay}
              setOpenDay={setOpenDay}
              onOpenDay={onOpenDay}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
