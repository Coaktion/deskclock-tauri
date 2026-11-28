import { useState } from "react";
import type { Category } from "@domain/entities/Category";
import type { CustomField } from "@domain/entities/CustomField";
import type { PlannedTask } from "@domain/entities/PlannedTask";
import type { Project } from "@domain/entities/Project";
import { copyPlannedTaskLink } from "@presentation/components/plannedShareLink";
import { PLANNED_ROW_KEYS } from "@presentation/components/plannedRowKey";
import { isPlayBlocked, type PlayBlock } from "@presentation/components/playAction";
import { rowKeyDownHandler } from "@presentation/components/rowKey";
import { usePlannedRowMenu } from "@presentation/hooks/usePlannedRowMenu";

export interface PlannedRowControlsArgs {
  task: PlannedTask;
  /** O dia em que a tarefa aparece — a conclusão é gravada por data. */
  dateISO: string;
  projects: Project[];
  categories: Category[];
  /** O catálogo inteiro, arquivados inclusive — é o que o link traduz em rótulo. */
  customFields: CustomField[];
  playBlock: PlayBlock;
  onPlay: (task: PlannedTask) => void;
  onComplete: (id: string, date: string) => void;
  onUncomplete: (id: string, date: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  /** O modo de seleção da Lista: o menu fecha e não abre, e a edição não abre. */
  disabled?: boolean;
}

/**
 * Os gestos de uma tarefa planejada na tela — menu ⋯ e clique direito, atalhos
 * da linha focada, conclusão, ▶ e o modal de edição. A linha da Lista e o card
 * do Kanban são dois desenhos da mesma tarefa, e com a fiação copiada o
 * primeiro atalho novo valeria só num deles.
 */
export function usePlannedRowControls({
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
  disabled = false,
}: PlannedRowControlsArgs) {
  const [editing, setEditing] = useState(false);
  const isCompleted = task.completedDates.includes(dateISO);
  const canPlay = !isCompleted && !isPlayBlocked(playBlock);

  const openEdit = () => setEditing(true);
  const duplicate = () => onDuplicate(task.id);
  const remove = () => onDelete(task.id);
  const copyLink = () => void copyPlannedTaskLink(task, projects, categories, customFields);

  function toggleComplete() {
    if (isCompleted) onUncomplete(task.id, dateISO);
    else onComplete(task.id, dateISO);
  }

  function play() {
    if (canPlay) onPlay(task);
  }

  const menu = usePlannedRowMenu({
    onEdit: openEdit,
    onDuplicate: duplicate,
    onCopyLink: copyLink,
    onDelete: remove,
    actions: task.actions,
    disabled,
  });

  const handleKeyDown = rowKeyDownHandler(PLANNED_ROW_KEYS, {
    play,
    toggleComplete,
    edit: openEdit,
    duplicate,
    copyLink,
    delete: remove,
  });

  return {
    isCompleted,
    /** O ▶ e o Enter passam pela mesma guarda: nem bloqueada, nem concluída. */
    play,
    menu,
    handleKeyDown,
    toggleComplete,
    /** Edição aberta — nunca no modo de seleção. */
    editing: editing && !disabled,
    openEdit,
    closeEdit: () => setEditing(false),
  };
}

export type PlannedRowControls = ReturnType<typeof usePlannedRowControls>;
