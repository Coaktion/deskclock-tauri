import { useMemo, useState } from "react";
import type { Project } from "@domain/entities/Project";
import { occurrencesByDay } from "@domain/utils/plannedOccurrence";
import { allocationMonthGrid, projectDaySummary } from "@presentation/components/allocationGrid";
import { AllocationSummary } from "@presentation/components/AllocationSummary";
import { AllocationWeekRow } from "@presentation/components/AllocationWeekRow";
import { dayGridColumns, weekdayShort } from "@presentation/components/planningDay";
import { usePlannedTasksForWeek } from "@presentation/hooks/usePlannedTasks";
import type { WeekStart } from "@shared/types/appConfig";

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
      <AllocationSummary summary={summary} />

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-card border border-border-subtle">
        {/* Fora do contêiner que rola: os dias da semana ficam fixos acima. */}
        <div className={`grid shrink-0 border-b border-border-subtle bg-surface ${columns}`}>
          {grid.weeks[0].map((day) => (
            <span key={day.iso} className="px-2.5 py-1.5 text-overline uppercase text-fg-muted">
              {weekdayShort(day.iso)}
            </span>
          ))}
        </div>
        {/* Cada semana divide a área por igual (`flex-1`) mas nunca fica abaixo
            do próprio conteúdo — o `min-height: auto` do item flex —, então a
            semana cheia cresce, empurra as de baixo e a grade rola. Era uma
            grade com linhas `minmax(%, auto)`, e o WebKit não resolvia o
            percentual dentro do contêiner que rola: as semanas ficavam presas
            na fração e as faixas vazavam por cima da seguinte. */}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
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
