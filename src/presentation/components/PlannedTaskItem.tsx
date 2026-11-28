import { RefreshCw } from "lucide-react";
import type { PlannedTask } from "@domain/entities/PlannedTask";
import type { Project } from "@domain/entities/Project";
import type { Category } from "@domain/entities/Category";
import type { CustomField } from "@domain/entities/CustomField";
import type { EditPlannedTaskInput } from "@presentation/modals/EditPlannedTaskModal";
import { selectionBoxClass } from "@presentation/components/selectionStyles";
import {
  CompleteToggle,
  RowMenuTrigger,
  TaskRow,
  type RowExecution,
} from "@presentation/components/ui";
import { PlannedPlaySlot } from "@presentation/components/PlannedPlaySlot";
import { PlannedRowPopups } from "@presentation/components/PlannedRowPopups";
import { TrackedMeetingMark } from "@presentation/components/TrackedMeetingMark";
import type { PlayBlock } from "@presentation/components/playAction";
import { usePlannedRowControls } from "@presentation/hooks/usePlannedRowControls";
import { getProjectColor } from "@shared/utils/projectColor";

interface PlannedTaskItemProps {
  task: PlannedTask;
  dateISO: string;
  projects: Project[];
  categories: Category[];
  /**
   * O catálogo inteiro, arquivados inclusive: o link traduz id de campo em
   * rótulo, e valor já gravado num campo arquivado continua valendo.
   * Desce por prop porque a linha é renderizada uma vez por tarefa do dia —
   * `useCustomFields` aqui seria uma carga por linha.
   */
  customFields: CustomField[];
  /** Se a execução em curso impede este ▶ — e, quando ela é esta mesma tarefa, quem o diz. */
  playBlock?: PlayBlock;
  /**
   * O realce da linha em execução, derivado **pela tela**: aqui não há acesso à
   * tarefa em curso, só ao id desta planejada.
   */
  execution?: RowExecution;
  /** true quando o rastreamento automático está acompanhando esta reunião para notificar. */
  tracked?: boolean;
  onPlay: (task: PlannedTask) => void;
  onUpdate: (id: string, input: EditPlannedTaskInput) => Promise<void>;
  onComplete: (id: string, date: string) => void;
  onUncomplete: (id: string, date: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  selectMode?: boolean;
  selected?: boolean;
  onToggleSelect?: (id: string) => void;
}

export function PlannedTaskItem({
  task,
  dateISO,
  projects,
  categories,
  customFields,
  playBlock = "none",
  execution,
  tracked = false,
  onPlay,
  onUpdate,
  onComplete,
  onUncomplete,
  onDuplicate,
  onDelete,
  selectMode = false,
  selected = false,
  onToggleSelect,
}: PlannedTaskItemProps) {
  const project = projects.find((p) => p.id === task.projectId);
  const category = categories.find((c) => c.id === task.categoryId);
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
    disabled: selectMode,
  });
  const { isCompleted, menu } = controls;

  /*
   * O ⚡ saiu da linha (H1) e a ação virou seção do menu: a guarda não olha
   * `task.actions`, ou a tarefa que só tem ações desenharia um subtítulo vazio.
   */
  const subtitle = (project || category) && (
    <span className="inline-flex items-center gap-1.5">
      {[project?.name, category?.name].filter(Boolean).join(" · ")}
      {task.scheduleType === "period" && task.periodEnd && <span>até {task.periodEnd}</span>}
    </span>
  );

  return (
    <>
      <TaskRow
        title={task.name}
        completed={isCompleted}
        execution={execution}
        titleMarks={
          (task.scheduleType === "recurring" || tracked) && (
            <>
              {task.scheduleType === "recurring" && (
                <span className="shrink-0 flex items-center text-accent-text/70">
                  <RefreshCw size={14} />
                </span>
              )}
              {tracked && <TrackedMeetingMark />}
            </>
          )
        }
        subtitle={subtitle || undefined}
        dotColor={getProjectColor(project)}
        billable={task.billable}
        /* `onUpdate` é o `update` do usePlannedTasks: recarrega e emite
           PLANNED_TASKS_CHANGED, então o popup acompanha sem nada a mais. */
        onToggleBillable={() => void onUpdate(task.id, { billable: !task.billable })}
        leading={
          selectMode ? (
            <input
              type="checkbox"
              checked={selected}
              onChange={() => onToggleSelect?.(task.id)}
              onClick={(e) => e.stopPropagation()}
              className={selectionBoxClass}
            />
          ) : (
            <CompleteToggle completed={isCompleted} onToggle={controls.toggleComplete} />
          )
        }
        selected={selected}
        onClick={selectMode ? () => onToggleSelect?.(task.id) : controls.openEdit}
        onContextMenu={selectMode ? undefined : menu.openAtPointer}
        onKeyDown={selectMode ? undefined : controls.handleKeyDown}
        /* Sempre visível e antes do chip (H2): escondido no repouso, ele era um
           alvo que só aparecia depois de o cursor já estar sobre a linha. */
        actions={!selectMode && <RowMenuTrigger menu={menu} />}
        /* Sempre presente, e da largura do Play mesmo vazia: na concluída e no
           modo de seleção a coluna fica, ou o chip saltaria a largura dela a
           cada conclusão e a cada entrada no modo. */
        trailing={
          <PlannedPlaySlot
            playBlock={playBlock}
            onPlay={controls.play}
            empty={selectMode || isCompleted}
          />
        }
      />

      <PlannedRowPopups
        controls={controls}
        task={task}
        projects={projects}
        categories={categories}
        onUpdate={onUpdate}
        disabled={selectMode}
      />
    </>
  );
}
