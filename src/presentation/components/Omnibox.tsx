import { useCallback, useEffect, useMemo, useRef } from "react";
import type { Category } from "@domain/entities/Category";
import type { PlannedTask } from "@domain/entities/PlannedTask";
import type { Project } from "@domain/entities/Project";
import { actionsOfPlanned, indexPlannedById } from "@domain/utils/plannedActions";
import { useRunningTask } from "@presentation/hooks/useRunningTask";
import { useTaskCancel } from "@presentation/hooks/useTaskCancel";
import { useTaskTimer } from "@presentation/hooks/useTaskTimer";
import { useOmniboxDraft } from "@presentation/hooks/useOmniboxDraft";
import { useTaskTextInterpretation } from "@presentation/hooks/useTaskTextInterpretation";
import {
  useOmniboxRunningEdit,
  type OmniboxFocus,
} from "@presentation/hooks/useOmniboxRunningEdit";
import { OmniboxIdle } from "./OmniboxIdle";
import { OmniboxRunning } from "./OmniboxRunning";

interface OmniboxProps {
  plannedTasks: PlannedTask[];
  /** O dia de que a lista de sugestões é recortada. */
  today: string;
  projects: Project[];
  categories: Category[];
  onStarted?: () => void;
  omniboxFocus?: OmniboxFocus;
  onOmniboxFocusHandled?: () => void;
  catalogsLoading?: boolean;
  onTogglePlannedBillable: (task: PlannedTask) => void;
  /** Conclui a planejada do dia pelo círculo da lista de sugestões. */
  onCompletePlanned: (task: PlannedTask) => void;
  onNavigatePlanning?: () => void;
}

export function Omnibox({
  plannedTasks,
  today,
  projects,
  categories,
  onStarted,
  omniboxFocus,
  onOmniboxFocusHandled,
  catalogsLoading,
  onTogglePlannedBillable,
  onCompletePlanned,
  onNavigatePlanning,
}: OmniboxProps) {
  const {
    runningTask,
    activePlannedTaskId,
    startTask,
    pauseTask,
    resumeTask,
    stopTask,
    updateActiveTask,
  } = useRunningTask();
  const { cancelTask } = useTaskCancel();
  const seconds = useTaskTimer(runningTask);
  const containerRef = useRef<HTMLDivElement>(null);
  const plannedIndex = useMemo(() => indexPlannedById(plannedTasks), [plannedTasks]);

  const taskText = useTaskTextInterpretation();
  const draft = useOmniboxDraft({
    plannedTasks,
    today,
    startTask,
    onStarted,
    interpreter: taskText,
  });

  const edit = useOmniboxRunningEdit({
    runningTask,
    projects,
    categories,
    omniboxFocus,
    onOmniboxFocusHandled,
    catalogsLoading,
    updateActiveTask,
    stopTask,
    pauseTask,
    resumeTask,
  });

  // "Iniciar tarefa" da notificação: com tarefa ativa não há campo vazio para
  // focar, e o pedido é consumido mesmo assim — pendurado, focaria o campo
  // sozinho quando a tarefa parasse.
  const draftInputRef = draft.inputRef;
  useEffect(() => {
    if (omniboxFocus !== "start") return;
    if (!runningTask) draftInputRef.current?.focus();
    onOmniboxFocusHandled?.();
  }, [omniboxFocus, runningTask, draftInputRef, onOmniboxFocusHandled]);

  // Stable refs to reset functions so the effect only registers once
  const resetDraft = draft.reset;
  const resetEditing = edit.resetEditing;

  const handleOutsideClick = useCallback(
    (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        resetDraft();
        resetEditing();
      }
    },
    [resetDraft, resetEditing]
  );

  useEffect(() => {
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [handleOutsideClick]);

  if (runningTask) {
    const runningActions = actionsOfPlanned(plannedIndex, activePlannedTaskId);
    return (
      <OmniboxRunning
        {...edit}
        runningTask={runningTask}
        projects={projects}
        categories={categories}
        seconds={seconds}
        cancelTask={cancelTask}
        containerRef={containerRef}
        actions={runningActions}
      />
    );
  }

  return (
    <OmniboxIdle
      {...draft}
      projects={projects}
      categories={categories}
      containerRef={containerRef}
      onToggleBillable={onTogglePlannedBillable}
      onCompletePlanned={onCompletePlanned}
      onNavigatePlanning={onNavigatePlanning}
      taskText={taskText}
    />
  );
}
