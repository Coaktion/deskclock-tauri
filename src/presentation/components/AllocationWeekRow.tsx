import { useCallback, useMemo } from "react";
import type { PlannedTask } from "@domain/entities/PlannedTask";
import type { Project } from "@domain/entities/Project";
import {
  allocationWeekBars,
  type AllocationBar,
  type AllocationDay,
} from "@presentation/components/allocationGrid";
import { dayGridColumns } from "@presentation/components/planningDay";
import { RecurringDayLink } from "@presentation/components/RecurringDayLink";
import { getProjectColor } from "@shared/utils/projectColor";

interface AllocationWeekRowProps {
  /** Os dias visíveis da semana. */
  days: AllocationDay[];
  /** O que ocorre em cada dia, com a regra do `createdAt` das recorrentes. */
  byDay: ReadonlyMap<string, readonly PlannedTask[]>;
  /** Os períodos do intervalo — as faixas saem deles. */
  periods: readonly PlannedTask[];
  projectsById: ReadonlyMap<string, Project>;
  today: string;
  /** O dia cujo popover de recorrentes está aberto — um por vez na grade toda. */
  openDay: string | null;
  setOpenDay: (day: string | null) => void;
  onOpenDay: (dateISO: string) => void;
}

/**
 * Uma semana da Alocação. A linha é uma grade só: o fundo de cada dia ocupa
 * todas as linhas, o número fica na primeira, cada lane de período numa linha
 * própria e as tarefas de data única na última — é o que deixa a faixa
 * atravessar os dias sem quebrar a coluna. A semana cresce com o conteúdo
 * (todas as faixas e todas as tarefas aparecem); quem rola é a grade do mês.
 */
export function AllocationWeekRow({
  days,
  byDay,
  periods,
  projectsById,
  today,
  openDay,
  setOpenDay,
  onOpenDay,
}: AllocationWeekRowProps) {
  const { bars, laneCount } = useMemo(() => allocationWeekBars(periods, days), [periods, days]);
  const itemsRow = 2 + laneCount;
  // Estável: o popover reinscreve os ouvintes de clique fora e ESC a cada
  // `onClose` novo.
  const closePopover = useCallback(() => setOpenDay(null), [setOpenDay]);

  return (
    <div
      className={`relative grid flex-1 border-b border-border-subtle last:border-b-0 ${dayGridColumns(
        days.length
      )}`}
      // A última linha (as tarefas) fica com a sobra quando a semana é mais
      // alta que o conteúdo — é o que leva o rodapé das recorrentes ao pé.
      style={{ gridTemplateRows: `auto ${"auto ".repeat(laneCount)}1fr` }}
    >
      {days.map((day, i) => (
        <div
          key={`bg-${day.iso}`}
          className={`${i < days.length - 1 ? "border-r border-border-subtle" : ""} ${
            day.outside ? "bg-surface/55" : ""
          }`}
          style={{ gridColumn: i + 1, gridRow: "1 / -1" }}
        />
      ))}

      {days.map((day, i) => (
        <button
          key={`num-${day.iso}`}
          type="button"
          title="Ver o dia na lista"
          onClick={() => onOpenDay(day.iso)}
          className="relative z-10 mt-1 mb-0.5 ml-1.5 justify-self-start"
          style={{ gridColumn: i + 1, gridRow: 1 }}
        >
          <span
            className={`block rounded-full px-1.25 py-px font-mono text-micro tabular-nums ${
              day.iso === today
                ? "bg-accent font-medium text-white"
                : day.outside
                  ? "text-fg-muted hover:bg-raised"
                  : "text-fg-secondary hover:bg-raised"
            }`}
          >
            {day.day}
          </span>
        </button>
      ))}

      {bars.map((bar) => (
        <PeriodBar key={bar.task.id} bar={bar} projectsById={projectsById} />
      ))}

      {days.map((day, i) => (
        <DayItems
          key={`items-${day.iso}`}
          day={day}
          column={i + 1}
          row={itemsRow}
          tasks={byDay.get(day.iso) ?? []}
          isLastColumn={i === days.length - 1}
          projectsById={projectsById}
          today={today}
          open={openDay === day.iso}
          onToggle={() => setOpenDay(openDay === day.iso ? null : day.iso)}
          onClose={closePopover}
        />
      ))}
    </div>
  );
}

function PeriodBar({
  bar,
  projectsById,
}: {
  bar: AllocationBar;
  projectsById: ReadonlyMap<string, Project>;
}) {
  const color = getProjectColor(bar.task.projectId ? projectsById.get(bar.task.projectId) : null);
  const shape = [
    bar.continuesBefore ? "ml-0 rounded-l-none" : "ml-1",
    bar.continuesAfter ? "mr-0 rounded-r-none" : "mr-1",
    bar.dim ? "opacity-55" : "",
  ].join(" ");
  return (
    <div
      title={bar.task.name}
      className={`relative z-10 my-px flex h-4 min-w-0 items-center gap-1.5 overflow-hidden rounded-chip px-1.5 text-xs font-medium whitespace-nowrap text-fg ${shape}`}
      style={{
        gridColumn: `${bar.startCol + 1} / ${bar.endCol + 2}`,
        gridRow: 2 + bar.lane,
        background: `color-mix(in oklch, ${color} 24%, transparent)`,
      }}
    >
      <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
      <span className="min-w-0 truncate">{bar.task.name}</span>
    </div>
  );
}

interface DayItemsProps {
  day: AllocationDay;
  column: number;
  row: number;
  tasks: readonly PlannedTask[];
  /** Na última coluna o popover abre para a esquerda, ou passaria da borda da grade. */
  isLastColumn: boolean;
  projectsById: ReadonlyMap<string, Project>;
  today: string;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
}

/**
 * As tarefas de data única do dia, todas, e o rodapé com as recorrentes — no
 * pé da célula e sempre abaixo dos itens, nunca por cima deles.
 */
function DayItems({
  day,
  column,
  row,
  tasks,
  isLastColumn,
  projectsById,
  today,
  open,
  onToggle,
  onClose,
}: DayItemsProps) {
  const singles = tasks.filter((t) => t.scheduleType === "specific_date");
  const recurring = tasks.filter((t) => t.scheduleType === "recurring");
  const past = day.iso < today;
  // O esmaecido vai em cada peça, não na célula: na célula ele passaria ao
  // popover das recorrentes, que ficaria translúcido sobre a grade.
  const dim = day.outside ? "opacity-55" : "";

  return (
    <div
      className="relative z-20 flex min-w-0 flex-col px-1.5 pt-0.5 pb-1"
      style={{ gridColumn: column, gridRow: row }}
    >
      {singles.map((task) => {
        const done = past && task.completedDates.includes(day.iso);
        const project = task.projectId ? projectsById.get(task.projectId) : undefined;
        return (
          <div
            key={task.id}
            title={task.name}
            className={`flex h-3.75 min-w-0 items-center gap-1.5 text-xs text-fg ${dim}`}
          >
            <span
              className="size-1.5 shrink-0 rounded-full"
              style={{ backgroundColor: getProjectColor(project) }}
            />
            <span className={`min-w-0 truncate ${done ? "text-fg-muted line-through" : ""}`}>
              {task.name}
            </span>
          </div>
        );
      })}
      {recurring.length > 0 && (
        <div className="mt-auto flex h-3.75 min-w-0 shrink-0 items-center text-micro">
          <RecurringDayLink
            dateISO={day.iso}
            tasks={recurring}
            projectsById={projectsById}
            open={open}
            dimmed={day.outside}
            alignEnd={isLastColumn}
            onToggle={onToggle}
            onClose={onClose}
          />
        </div>
      )}
    </div>
  );
}
