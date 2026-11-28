import { useDraggable } from "@dnd-kit/core";
import { CalendarRange, RefreshCw } from "lucide-react";
import type { PointerEvent, ReactNode } from "react";
import type { Category } from "@domain/entities/Category";
import type { CustomField } from "@domain/entities/CustomField";
import type { PlannedTask } from "@domain/entities/PlannedTask";
import type { Project } from "@domain/entities/Project";
import { kanbanCardId, kanbanDragRule, movingLabel } from "@presentation/components/kanbanBoard";
import { PlannedPlaySlot } from "@presentation/components/PlannedPlaySlot";
import { PlannedRowPopups } from "@presentation/components/PlannedRowPopups";
import type { PlayBlock } from "@presentation/components/playAction";
import {
  CompleteToggle,
  ExecutionDot,
  RowMenuTrigger,
  type RowExecution,
} from "@presentation/components/ui";
import { usePlannedRowControls } from "@presentation/hooks/usePlannedRowControls";
import type { EditPlannedTaskInput } from "@presentation/modals/EditPlannedTaskModal";
import { getProjectColor } from "@shared/utils/projectColor";

/** O que o `@dnd-kit` carrega do card arrastado até o `onDragEnd`. */
export interface KanbanDragData {
  taskId: string;
  day: string;
}

const CARD_BOX = "rounded-control border p-2 flex flex-col gap-1";

const EXECUTION_TONE: Record<RowExecution, string> = {
  running: "bg-accent/7 border-accent/35",
  paused: "bg-paused/7 border-paused/35",
};

/**
 * O controle de dentro do card não pode começar arraste: o sensor escuta o
 * `pointerdown` do card, e sem a barreira um clique trêmulo no ▶ viraria
 * mudança de data.
 */
function stopDrag(e: PointerEvent) {
  e.stopPropagation();
}

interface KanbanCardFaceProps {
  task: PlannedTask;
  project: Project | undefined;
  completed: boolean;
  execution?: RowExecution;
  /** O círculo de concluir, na última linha, antes do ▶. */
  leading: ReactNode;
  /** O ⋯, à direita na linha do nome. */
  menu: ReactNode;
  /** O ▶, à direita na última linha; na concluída, o slot vazio que o reserva. */
  play: ReactNode;
}

/**
 * A anatomia do card, comum ao card da coluna e ao que segue o cursor. Parte do
 * `kanban.dc.html` com uma divergência declarada (decisão do usuário em
 * 2026-11-28): o círculo de concluir e o ▶ descem para a última linha, e o
 * nome fica com a largura deles e sem recuo. Três linhas: nome · execução · ⋯;
 * projeto sozinho; marcas e horário à esquerda, [concluir][▶] à direita.
 */
function KanbanCardFace({
  task,
  project,
  completed,
  execution,
  leading,
  menu,
  play,
}: KanbanCardFaceProps) {
  const mark =
    task.scheduleType === "recurring" ? (
      <RefreshCw size={14} role="img" aria-label="Recorrente" />
    ) : task.scheduleType === "period" ? (
      <CalendarRange size={14} role="img" aria-label="Período" />
    ) : null;

  return (
    <>
      <div className="flex items-start gap-2">
        <span
          className={`flex-1 min-w-0 line-clamp-2 text-sm ${
            completed ? "line-through text-fg-muted" : "text-fg font-medium"
          }`}
        >
          {task.name}
        </span>
        {execution && (
          <span className="mt-1.25 flex shrink-0">
            <ExecutionDot execution={execution} />
          </span>
        )}
        {/* O botão mede mais que a linha do nome; a margem negativa o deixa
            centrado nela sem empurrar a linha de baixo. */}
        <span className="-my-1 flex shrink-0 items-center" onPointerDown={stopDrag}>
          {menu}
        </span>
      </div>

      {project && (
        <div
          title={project.name}
          className="flex min-w-0 items-center gap-1.5 text-xs text-fg-muted"
        >
          <span
            className="h-1.5 w-1.5 shrink-0 rounded-full"
            style={{ backgroundColor: getProjectColor(project) }}
            aria-hidden
          />
          <span className="min-w-0 truncate">{project.name}</span>
        </div>
      )}

      {/* Sempre presente: o círculo de concluir mora aqui. */}
      <div className="flex min-w-0 items-center justify-between gap-1.5 text-xs text-fg-muted">
        <span className="flex shrink-0 items-center gap-1">
          {mark}
          {task.startTime && (
            <span className="font-mono text-micro tabular-nums">{task.startTime}</span>
          )}
        </span>
        {/* Margem negativa como a do ⋯: o ▶ de 28 px não alonga o card. */}
        <span className="-my-1 flex shrink-0 items-center gap-1" onPointerDown={stopDrag}>
          {leading}
          {play}
        </span>
      </div>
    </>
  );
}

interface KanbanCardProps {
  task: PlannedTask;
  dateISO: string;
  projects: Project[];
  categories: Category[];
  customFields: CustomField[];
  playBlock: PlayBlock;
  execution?: RowExecution;
  /**
   * O dia sobre o qual a tarefa está sendo arrastada, quando é outro — o espaço
   * deixado na origem o anuncia.
   */
  movingTo: string | null;
  onPlay: (task: PlannedTask) => void;
  onUpdate: (id: string, input: EditPlannedTaskInput) => Promise<void>;
  onComplete: (id: string, date: string) => void;
  onUncomplete: (id: string, date: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
}

/**
 * Uma tarefa num dia do Kanban. Os gestos são os da linha da Lista
 * (`usePlannedRowControls`); o que é só daqui é o arraste, que muda a data da
 * tarefa de data única.
 */
export function KanbanCard({
  task,
  dateISO,
  projects,
  categories,
  customFields,
  playBlock,
  execution,
  movingTo,
  onPlay,
  onUpdate,
  onComplete,
  onUncomplete,
  onDuplicate,
  onDelete,
}: KanbanCardProps) {
  const controls = usePlannedRowControls({
    task,
    dateISO,
    projects,
    categories,
    customFields,
    playBlock,
    onPlay,
    onComplete,
    onUncomplete,
    onDuplicate,
    onDelete,
  });
  const rule = kanbanDragRule(task, dateISO);
  const data: KanbanDragData = { taskId: task.id, day: dateISO };
  const { setNodeRef, listeners, isDragging } = useDraggable({
    id: kanbanCardId(dateISO, task.id),
    data,
    disabled: !rule.draggable,
  });
  const project = projects.find((p) => p.id === task.projectId);

  // O card continua montado durante o arraste, só que como o espaço que ele
  // deixa: desmontado, o `@dnd-kit` perderia o nó de origem no meio do gesto.
  if (isDragging) {
    return (
      <div
        ref={setNodeRef}
        className="flex min-h-12.5 items-center justify-center rounded-control border border-dashed border-border text-xs text-fg-muted"
      >
        {movingTo && movingLabel(movingTo)}
      </div>
    );
  }

  const tone = execution ? EXECUTION_TONE[execution] : "bg-surface border-border-subtle";

  return (
    <>
      <div
        ref={setNodeRef}
        {...listeners}
        title={rule.hint}
        tabIndex={0}
        onClick={controls.openEdit}
        onContextMenu={controls.menu.openAtPointer}
        onKeyDown={controls.handleKeyDown}
        className={`${CARD_BOX} ${tone} ${
          rule.draggable ? "cursor-grab" : "cursor-pointer"
        } outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent`}
      >
        <KanbanCardFace
          task={task}
          project={project}
          completed={controls.isCompleted}
          execution={execution}
          leading={
            <CompleteToggle completed={controls.isCompleted} onToggle={controls.toggleComplete} />
          }
          menu={<RowMenuTrigger menu={controls.menu} />}
          // Concluída, o slot do ▶ fica reservado vazio: sem ele o círculo
          // recém-clicado andaria para a direita e sairia de baixo do cursor.
          play={
            <PlannedPlaySlot
              playBlock={playBlock}
              onPlay={controls.play}
              empty={controls.isCompleted}
            />
          }
        />
      </div>

      <PlannedRowPopups
        controls={controls}
        task={task}
        projects={projects}
        categories={categories}
        onUpdate={onUpdate}
      />
    </>
  );
}

interface KanbanCardPreviewProps {
  task: PlannedTask;
  project: Project | undefined;
  playBlock: PlayBlock;
  execution?: RowExecution;
}

const noop = () => {};
const INERT_MENU = { fromTrigger: false, toggleFrom: noop };

/**
 * O card que segue o cursor no `DragOverlay`. Só se arrasta a pendente de data
 * única, então ele nasce sem conclusão; os controles são desenho, não ação.
 */
export function KanbanCardPreview({ task, project, playBlock, execution }: KanbanCardPreviewProps) {
  return (
    <div
      inert
      className={`${CARD_BOX} -rotate-[1.5deg] cursor-grabbing border-accent bg-raised shadow-(--shadow-overlay)`}
    >
      <KanbanCardFace
        task={task}
        project={project}
        completed={false}
        execution={execution}
        leading={<CompleteToggle completed={false} onToggle={noop} />}
        menu={<RowMenuTrigger menu={INERT_MENU} />}
        play={<PlannedPlaySlot playBlock={playBlock} onPlay={noop} />}
      />
    </div>
  );
}
