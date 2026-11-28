import {
  DndContext,
  DragOverlay,
  PointerSensor,
  pointerWithin,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { useMemo, useState } from "react";
import type { Category } from "@domain/entities/Category";
import type { Project } from "@domain/entities/Project";
import { occursOn } from "@domain/utils/plannedOccurrence";
import { kanbanDropTarget, kanbanInsertionIndex } from "@presentation/components/kanbanBoard";
import { completedOn } from "@presentation/components/planningDay";
import {
  KanbanCard,
  KanbanCardPreview,
  type KanbanDragData,
} from "@presentation/components/KanbanCard";
import { KanbanColumn } from "@presentation/components/KanbanColumn";
import { useCustomFields } from "@presentation/hooks/useCustomFields";
import { usePlannedPlay } from "@presentation/hooks/usePlannedPlay";
import type { PlannedTasksWeek } from "@presentation/hooks/usePlannedTasks";

interface PlanningKanbanViewProps {
  /** Os dias da semana que a tela mostra (com ou sem o fim de semana). */
  visibleDays: string[];
  today: string;
  projects: Project[];
  categories: Category[];
  /** As planejadas da semana, carregadas uma vez na casca. */
  week: PlannedTasksWeek;
  /** A exclusão com desfazer, que mora na casca. */
  onDelete: (ids: string[]) => Promise<void>;
  /** O **Planejar** do pé da coluna: abre o modal com a data daquele dia. */
  onPlan: (dateISO: string) => void;
}

/**
 * Classes literais: o Tailwind lê a classe no código-fonte, e `grid-cols-${n}`
 * montada não geraria utilitário nenhum.
 */
const GRID_COLUMNS: Record<number, string> = { 5: "grid-cols-5", 7: "grid-cols-7" };

/**
 * A visão Kanban do Planejamento: a semana em colunas, uma por dia visível
 * (`docs-internal/specs/planejamento-kanban-alocacao.md`, seção Kanban).
 * Arrastar muda a data só da tarefa de data única (decisão 3).
 */
export function PlanningKanbanView({
  visibleDays,
  today,
  projects,
  categories,
  week,
  onDelete,
  onPlan,
}: PlanningKanbanViewProps) {
  const { tasks, reload, update, complete, uncomplete, duplicate } = week;
  const { fields: customFields } = useCustomFields();
  const { play, playStateOf } = usePlannedPlay(reload);
  const [dragging, setDragging] = useState<KanbanDragData | null>(null);
  const [overDay, setOverDay] = useState<string | null>(null);

  // A distância deixa o clique ser clique: sem ela, todo clique no card que
  // abre a edição começaria um arraste parado.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const columns = useMemo(
    () => visibleDays.map((day) => ({ day, tasks: tasks.filter((t) => occursOn(t, day)) })),
    [tasks, visibleDays]
  );
  const orderedIds = useMemo(() => tasks.map((t) => t.id), [tasks]);

  const target = dragging ? kanbanDropTarget(dragging.day, overDay) : null;
  const draggedTask = dragging ? tasks.find((t) => t.id === dragging.taskId) : undefined;

  function handleDragStart(e: DragStartEvent) {
    setDragging((e.active.data.current as KanbanDragData | undefined) ?? null);
  }

  function handleDragOver(e: DragOverEvent) {
    setOverDay(e.over ? String(e.over.id) : null);
  }

  function endDrag() {
    setDragging(null);
    setOverDay(null);
  }

  function handleDragEnd(e: DragEndEvent) {
    const data = e.active.data.current as KanbanDragData | undefined;
    const to = data ? kanbanDropTarget(data.day, e.over ? String(e.over.id) : null) : null;
    endDrag();
    if (data && to) void update(data.taskId, { scheduleDate: to });
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={pointerWithin}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={endDrag}
    >
      <div
        className={`grid min-h-0 flex-1 grid-rows-1 gap-3 p-5 ${
          GRID_COLUMNS[visibleDays.length] ?? "grid-cols-7"
        }`}
      >
        {columns.map(({ day, tasks: dayTasks }) => {
          const isTarget = target === day;
          return (
            <KanbanColumn
              key={day}
              day={day}
              isToday={day === today}
              completed={completedOn(dayTasks, day)}
              total={dayTasks.length}
              dropActive={isTarget}
              dropIndex={
                isTarget && dragging
                  ? kanbanInsertionIndex(
                      orderedIds,
                      dayTasks.map((t) => t.id),
                      dragging.taskId
                    )
                  : null
              }
              onPlan={onPlan}
              cards={dayTasks.map((task) => {
                const { playBlock, execution } = playStateOf(task.id);
                return (
                  <KanbanCard
                    key={task.id}
                    task={task}
                    dateISO={day}
                    projects={projects}
                    categories={categories}
                    customFields={customFields}
                    playBlock={playBlock}
                    execution={execution}
                    movingTo={target}
                    onPlay={play}
                    onUpdate={update}
                    onComplete={complete}
                    onUncomplete={uncomplete}
                    onDuplicate={duplicate}
                    onDelete={(id) => void onDelete([id])}
                  />
                );
              })}
            />
          );
        })}
      </div>

      {/* Sem animação de volta: soltar em outro dia grava a data, e a animação
          levaria o card até a origem antes de a recarga o pôr no destino. */}
      <DragOverlay dropAnimation={null}>
        {draggedTask && (
          <KanbanCardPreview
            task={draggedTask}
            project={projects.find((p) => p.id === draggedTask.projectId)}
            {...playStateOf(draggedTask.id)}
          />
        )}
      </DragOverlay>
    </DndContext>
  );
}
