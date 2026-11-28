import type { Category } from "@domain/entities/Category";
import type { PlannedTask } from "@domain/entities/PlannedTask";
import type { Project } from "@domain/entities/Project";
import { runningPlannedTaskId } from "@domain/utils/plannedLink";
import { occursOn } from "@domain/utils/plannedOccurrence";
import { CollapsibleFormColumn } from "@presentation/components/CollapsibleFormColumn";
import { PlannedTaskForm } from "@presentation/components/PlannedTaskForm";
import { PlannedTaskItem } from "@presentation/components/PlannedTaskItem";
import { executionOf, resolvePlayBlock } from "@presentation/components/playAction";
import { selectionBoxClass } from "@presentation/components/selectionStyles";
import { Badge, FilterPill, SectionCard } from "@presentation/components/ui";
import { useCustomFields } from "@presentation/hooks/useCustomFields";
import { usePersistedFlag } from "@presentation/hooks/usePersistedFlag";
import type { usePlannedTasksForWeek } from "@presentation/hooks/usePlannedTasks";
import { usePlannedTaskUndo } from "@presentation/hooks/usePlannedTaskUndo";
import { useRunningTask } from "@presentation/hooks/useRunningTask";
import { useTrackedMeetingPlannedIds } from "@presentation/hooks/useTrackedMeetingPlannedIds";
import { useMemo, useState, type Dispatch, type SetStateAction } from "react";

const DAY_SHORT = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

/** `"all"` ou o dia `AAAA-MM-DD` escolhido nas pílulas. */
export type DayFilter = "all" | string;

interface PlanningListViewProps {
  /** Início da semana navegada — entra na `key` do formulário. */
  start: string;
  /** Os dias da semana que a tela mostra (com ou sem o fim de semana). */
  visibleDays: string[];
  today: string;
  /** Mora na casca porque a navegação de semana, no header, o reinicia. */
  dayFilter: DayFilter;
  setDayFilter: Dispatch<SetStateAction<DayFilter>>;
  /** Pares tarefa-dia da semana visível — a casca já os conta para o header. */
  totalCount: number;
  projects: Project[];
  categories: Category[];
  /** As planejadas da semana, carregadas uma vez na casca. */
  week: ReturnType<typeof usePlannedTasksForWeek>;
}

/**
 * A visão Lista do Planejamento: o formulário à esquerda e um cartão por dia à
 * direita. É a tela de antes do alternador, sem mudança; a casca
 * (`WeekPlanningView`) ficou com o header e a escolha da visão.
 */
export function PlanningListView({
  start,
  visibleDays,
  today,
  dayFilter,
  setDayFilter,
  totalCount,
  projects,
  categories,
  week,
}: PlanningListViewProps) {
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const { tasks, reload, syncAfterMutation, create, update, complete, uncomplete, duplicate } =
    week;

  // Uma carga por tela, não por linha: o catálogo é o mesmo para as sete
  // colunas do dia e é o `PlannedTaskItem` que o consome, um por tarefa.
  const { fields: customFields } = useCustomFields();
  const { removeWithUndo } = usePlannedTaskUndo(syncAfterMutation);
  const { startTask, runningTask, activePlannedTaskId } = useRunningTask();
  const { plannedIds: trackedIds, today: trackedToday } = useTrackedMeetingPlannedIds();
  const runningPlannedId = runningPlannedTaskId(activePlannedTaskId, runningTask);

  const formColumn = usePersistedFlag("planningFormCollapsed");

  async function handlePlay(task: PlannedTask) {
    if (runningTask) return;
    await startTask({
      name: task.name,
      projectId: task.projectId,
      categoryId: task.categoryId,
      billable: task.billable,
      plannedTaskId: task.id,
      customValues: task.customValues,
    });
    await reload();
  }

  function toggleSelectTask(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function exitSelectMode() {
    setSelectMode(false);
    setSelectedIds(new Set());
  }

  async function handleBulkDelete() {
    await removeWithUndo([...selectedIds]);
    exitSelectMode();
  }

  const filteredDays = useMemo(
    () => (dayFilter === "all" ? visibleDays : [dayFilter]),
    [dayFilter, visibleDays]
  );

  const allVisibleTaskIds = useMemo(() => {
    const ids = new Set<string>();
    for (const day of filteredDays) {
      for (const task of tasks) {
        if (occursOn(task, day)) ids.add(task.id);
      }
    }
    return ids;
  }, [tasks, filteredDays]);

  function toggleSelectAllForDay(dayTaskIds: string[]) {
    setSelectedIds((prev) => {
      // A decisão sai de `prev`, não do closure do render: o updater tem de
      // valer sozinho na fila do React.
      const todas = dayTaskIds.every((id) => prev.has(id));
      const next = new Set(prev);
      if (todas) dayTaskIds.forEach((id) => next.delete(id));
      else dayTaskIds.forEach((id) => next.add(id));
      return next;
    });
  }

  // Formulário à esquerda, semana à direita — mesmo arranjo do Lançamento
  // Manual, para as duas telas de entrada não parecerem coisas distintas.
  return (
    <div className="flex-1 min-h-0 flex">
      {/* A `key` remonta o formulário para ele reler o `defaultDate`. Os dois
          ramos são prefixados de propósito: sem isso, "all" usa a data de
          início da semana e filtrar por esse mesmo dia gera a chave igual, o
          formulário não remonta e o campo Data fica preso no valor anterior.
          O prefixo é o que mantém a colisão impossível nos dois modos —
          aparecia na segunda, e apareceria no domingo. */}
      <CollapsibleFormColumn
        collapsed={formColumn.value}
        onToggle={formColumn.toggle}
        label="Nova tarefa"
        widthKey="planningFormWidth"
        tourId="planning-form"
      >
        <PlannedTaskForm
          key={dayFilter === "all" ? `week-${start}` : `day-${dayFilter}`}
          projects={projects}
          categories={categories}
          showDateFields={true}
          defaultDate={dayFilter !== "all" ? dayFilter : today}
          onSubmit={create}
        />
      </CollapsibleFormColumn>

      <div className="flex-1 min-w-0 flex flex-col">
        {/* ── Dias da semana + seleção, na mesma linha ──────────────────────
            A barra de seleção sozinha numa linha custava altura que é da
            lista. A rolagem horizontal fica só no grupo das pílulas — com o
            fim de semana ligado são sete pílulas e a linha rola; arrastando a
            linha inteira, os botões de seleção sairiam da tela junto. */}
        <div
          data-tour="planning-day-filter"
          className="border-b border-border-subtle shrink-0 flex items-center gap-3 px-5 py-2.5"
        >
          {/* O padding de 2px acomoda o ponto de "hoje", que sai 2px para fora
              da pílula: sendo hoje o último dia visível, esses 2px viravam
              área rolável e a barra horizontal aparecia com a linha inteira
              cabendo na tela. A margem negativa devolve o espaço, então nada
              se desloca — e o padding no topo é o que impede o ponto de ser
              cortado pelo próprio overflow. */}
          <div className="flex gap-1.5 min-w-0 overflow-x-auto pt-0.5 pr-0.5 -mt-0.5 -mr-0.5">
            <FilterPill active={dayFilter === "all"} onClick={() => setDayFilter("all")}>
              Todos
            </FilterPill>
            {visibleDays.map((day) => {
              const isToday = day === today;
              const dow = new Date(day + "T12:00:00Z").getUTCDay();
              return (
                <FilterPill
                  key={day}
                  active={dayFilter === day}
                  highlighted={isToday}
                  marker={isToday}
                  onClick={() => setDayFilter((prev) => (prev === day ? "all" : day))}
                >
                  {DAY_SHORT[dow]}
                </FilterPill>
              );
            })}
          </div>

          {/* Age sobre a lista da semana, não sobre o header — que já disputa
              espaço com a navegação de semana e o contador de concluídas. */}
          {totalCount > 0 && (
            <div className="ml-auto shrink-0 flex items-center gap-3">
              {selectMode ? (
                <>
                  <button
                    onClick={() => {
                      const allSelected =
                        allVisibleTaskIds.size > 0 && selectedIds.size >= allVisibleTaskIds.size;
                      setSelectedIds(allSelected ? new Set() : new Set(allVisibleTaskIds));
                    }}
                    className="text-sm text-fg-muted hover:text-fg transition-colors"
                  >
                    {allVisibleTaskIds.size > 0 && selectedIds.size >= allVisibleTaskIds.size
                      ? "Desmarcar todas"
                      : "Selecionar todas"}
                  </button>
                  <button
                    onClick={() => void handleBulkDelete()}
                    disabled={selectedIds.size === 0}
                    className="text-sm text-danger hover:opacity-80 disabled:text-fg-muted/50 disabled:opacity-100 disabled:cursor-not-allowed transition-colors"
                  >
                    Excluir{selectedIds.size > 0 ? ` (${selectedIds.size})` : ""}
                  </button>
                  <button
                    onClick={exitSelectMode}
                    className="text-sm text-fg-muted hover:text-fg transition-colors"
                  >
                    Cancelar
                  </button>
                </>
              ) : (
                <button
                  onClick={() => setSelectMode(true)}
                  className="text-sm px-2.5 py-1 border border-border text-fg-muted hover:text-fg hover:border-fg-muted rounded-control transition-colors"
                >
                  Selecionar tarefas
                </button>
              )}
            </div>
          )}
        </div>

        {/* ── Um cartão por dia ────────────────────────────────────────────
            O corpo é o `p-5` de página com o degrau de 16 entre os cartões
            (spec `1/1/1/1/1` da 3e), e o dia corrente é o mesmo cartão no tom
            de acento. */}
        <div
          data-tour="planning-task-list"
          className="flex-1 min-h-0 overflow-y-auto p-5 flex flex-col gap-4"
        >
          {filteredDays.map((day) => {
            const dayTasks = tasks.filter((t) => occursOn(t, day));
            if (dayTasks.length === 0 && dayFilter !== "all") return null;

            const dayDate = new Date(day + "T12:00:00Z");
            const isToday = day === today;
            const dayLabel = `${DAY_SHORT[dayDate.getUTCDay()]}, ${String(dayDate.getUTCDate()).padStart(2, "0")}/${String(dayDate.getUTCMonth() + 1).padStart(2, "0")}`;
            const dayCompleted = dayTasks.filter((t) => t.completedDates.includes(day)).length;
            const dayTaskIds = dayTasks.map((t) => t.id);
            const allInDay = dayTaskIds.length > 0 && dayTaskIds.every((id) => selectedIds.has(id));
            const someInDay = dayTaskIds.some((id) => selectedIds.has(id));

            return (
              <SectionCard
                key={day}
                className="shrink-0"
                title={isToday ? `${dayLabel} · hoje` : dayLabel}
                tone={isToday ? "accent" : "default"}
                leading={
                  selectMode && dayTaskIds.length > 0 ? (
                    <input
                      type="checkbox"
                      checked={allInDay}
                      // Seleção parcial: traço em vez de vazio, senão o dia com
                      // metade das linhas marcadas lê como dia sem nada marcado.
                      ref={(el) => {
                        if (el) el.indeterminate = someInDay && !allInDay;
                      }}
                      onChange={() => toggleSelectAllForDay(dayTaskIds)}
                      aria-label={`Selecionar ${dayLabel}`}
                      className={selectionBoxClass}
                    />
                  ) : undefined
                }
                action={
                  dayTasks.length > 0 && (
                    <Badge tone={isToday ? "accent" : "neutral"} className="font-mono tabular-nums">
                      {dayCompleted > 0 ? `${dayCompleted}/${dayTasks.length}` : dayTasks.length}
                    </Badge>
                  )
                }
              >
                {dayTasks.length === 0 ? (
                  <p className="px-3 py-2.5 text-xs text-fg-muted">Nenhuma tarefa planejada</p>
                ) : (
                  dayTasks.map((task) => {
                    // A mesma leitura serve ao ▶ e ao realce: separadas, uma
                    // linha poderia bloquear o play sem se acender.
                    const playBlock = resolvePlayBlock(runningPlannedId, task.id);
                    return (
                      <PlannedTaskItem
                        key={task.id}
                        task={task}
                        dateISO={day}
                        projects={projects}
                        categories={categories}
                        customFields={customFields}
                        playBlock={playBlock}
                        execution={executionOf(playBlock, runningTask)}
                        tracked={day === trackedToday && trackedIds.has(task.id)}
                        onPlay={handlePlay}
                        onUpdate={update}
                        onComplete={complete}
                        onUncomplete={uncomplete}
                        onDuplicate={duplicate}
                        onDelete={(id) => void removeWithUndo([id])}
                        selectMode={selectMode}
                        selected={selectedIds.has(task.id)}
                        onToggleSelect={toggleSelectTask}
                      />
                    );
                  })
                )}
              </SectionCard>
            );
          })}
        </div>
      </div>
    </div>
  );
}
