import type { Task } from "@domain/entities/Task";
import type { CustomValues } from "@domain/entities/CustomField";
import { cancelTask as cancelTaskUC } from "@domain/usecases/tasks/CancelTask";
import { getActiveTasks } from "@domain/usecases/tasks/GetActiveTasks";
import { pauseTask as pauseTaskUC } from "@domain/usecases/tasks/PauseTask";
import { resumeTask as resumeTaskUC } from "@domain/usecases/tasks/ResumeTask";
import { startTask as startTaskUC } from "@domain/usecases/tasks/StartTask";
import { stopTask as stopTaskUC } from "@domain/usecases/tasks/StopTask";
import { updateTask as updateTaskUC } from "@domain/usecases/tasks/UpdateTask";
import {
  watchPlannedCompletion,
  type PlannedCompletion,
} from "@domain/usecases/plannedTasks/PlannedCompletion";
import { applyRunningTaskEditToPlanned } from "@domain/usecases/plannedTasks/ApplyRunningTaskEditToPlanned";
import { resolveActivePlannedLink } from "@domain/utils/plannedLink";
import { useRepositories } from "@presentation/contexts/RepositoriesContext";
import { useActiveWorkspaceId } from "@presentation/contexts/WorkspaceContext";
import { usePostStopLogic, type StopRulesOptions } from "@presentation/hooks/usePostStopLogic";
import { useOverlaySync } from "@presentation/hooks/useOverlaySync";
import { useTraySync } from "@presentation/hooks/useTraySync";
import type { ConfigContextValue } from "@presentation/contexts/ConfigContext";
import { OVERLAY_EVENTS, type RunningTaskChangedPayload } from "@shared/types/overlayEvents";
import { notifyTasksChanged } from "@shared/utils/taskSync";
import { todayISO } from "@shared/utils/time";
import type { TaskStartInput } from "@shared/types/taskStart";
import { emit } from "@tauri-apps/api/event";
import { createContext, useCallback, useEffect, useRef, useState } from "react";

export type StartInput = TaskStartInput;

interface UpdateInput {
  name?: string | null;
  projectId?: string | null;
  categoryId?: string | null;
  billable?: boolean;
  startTime?: string;
  customValues?: CustomValues;
}

/** O que uma troca fez — o bastante para desfazê-la (`undoTaskSwitch`). */
export interface TaskSwitch {
  /** A tarefa nova. */
  task: Task;
  /** A anterior como estava antes de parar; null quando nada estava ativo. */
  previous: Task | null;
  /** O vínculo da anterior com a planejada de origem, para restaurá-lo junto. */
  previousPlannedTaskId: string | null;
  plannedCompletedBySwitch: PlannedCompletion | null;
  /** O descarte <1 min que a parada da anterior fez: a tarefa inteira ou só o último trecho. */
  previousDiscarded: "task" | "segment" | null;
}

export interface RunningTaskContextValue {
  runningTask: Task | null;
  reloadSignal: number;
  activePlannedTaskId: string | null;
  /** Retorna a nova tarefa, ou null quando já havia uma ativa ou outro início em curso. */
  startTask: (input: StartInput) => Promise<Task | null>;
  /**
   * Encerra a tarefa atual (se houver, como concluída, aplicando as regras de
   * pós-parada) e inicia uma nova. Usado pelo rastreamento de reuniões, onde a
   * troca é intencional — diferente de startTask, que é no-op quando há tarefa
   * em execução. Retorna a nova tarefa.
   */
  switchToTask: (input: StartInput, options?: StopRulesOptions) => Promise<Task | null>;
  /** O `switchToTask` com o que a troca fez, para quem oferece desfazer. Null como ele. */
  switchTask: (input: StartInput, options?: StopRulesOptions) => Promise<TaskSwitch | null>;
  /**
   * Põe de volta em execução uma tarefa que o desfazer (da troca ou do cancelar) regravou: estado,
   * vínculo com a planejada, as outras janelas e as listas.
   */
  restoreRunning: (task: Task, plannedTaskId: string | null) => Promise<void>;
  /** Retorna a tarefa pausada, ou null sem tarefa ativa. */
  pauseTask: () => Promise<Task | null>;
  /** Retorna o registro em execução — novo, salvo na pausada antiga (§6.1) —, ou null sem tarefa ativa. */
  resumeTask: () => Promise<Task | null>;
  /** Retorna a tarefa final (após arredondamento), ou null sem tarefa ativa ou quando descartada. */
  stopTask: (
    completed: boolean,
    endTimeISO?: string,
    options?: StopRulesOptions
  ) => Promise<Task | null>;
  /**
   * Apaga a execução ativa inteira (`cancelTask` do domínio) e devolve os
   * snapshots apagados, para quem oferece desfazer. Vazio sem tarefa ativa — ou
   * quando o trecho ativo já foi enviado, e aí nada muda.
   */
  cancelTask: () => Promise<Task[]>;
  updateActiveTask: (input: UpdateInput) => Promise<void>;
}

export const RunningTaskContext = createContext<RunningTaskContextValue | null>(null);

// plannedTaskId omitido (undefined) significa "não altere a referência do overlay" —
// usado por pause/resume/stop/cancel, que não mudam a tarefa planejada de origem.
async function notifyOverlay(task: Task | null, plannedTaskId?: string | null) {
  const payload: RunningTaskChangedPayload = { task, source: "main" };
  if (plannedTaskId !== undefined) payload.plannedTaskId = plannedTaskId;
  await emit(OVERLAY_EVENTS.RUNNING_TASK_CHANGED, payload);
}

interface RunningTaskProviderProps {
  children: React.ReactNode;
  config: ConfigContextValue;
}

export function RunningTaskProvider({ children, config }: RunningTaskProviderProps) {
  const { taskRepo, plannedTaskRepo, taskLogRepo } = useRepositories();
  const workspaceId = useActiveWorkspaceId();
  const [runningTask, setRunningTask] = useState<Task | null>(null);
  const [reloadSignal, setReloadSignal] = useState(0);
  const [activePlannedTaskId, setActivePlannedTaskId] = useState<string | null>(null);
  const mounted = useRef(true);
  const isStartingTaskRef = useRef(false);

  const triggerReload = useCallback(() => setReloadSignal((s) => s + 1), []);
  const { applyStopRules } = usePostStopLogic(config, triggerReload);

  useEffect(() => {
    mounted.current = true;
    getActiveTasks(taskRepo).then((tasks) => {
      if (!mounted.current) return;
      const running = tasks.find((t) => t.status === "running");
      const active = running ?? tasks[0] ?? null;
      setRunningTask(active);
      // Restaura a planejada de origem: sem isso, parar a tarefa depois de
      // reabrir o app não a marcava como concluída no dia (applyStopRules
      // recebia null) e ela voltava a aparecer pendente.
      setActivePlannedTaskId(active?.plannedTaskId ?? null);
    });
    return () => {
      mounted.current = false;
    };
  }, [taskRepo]);

  useOverlaySync({
    onTaskChanged: (task, plannedTaskId) => {
      setRunningTask(task);
      setActivePlannedTaskId((current) => resolveActivePlannedLink(current, task, plannedTaskId));
      triggerReload();
    },
    onTaskStopped: (task, plannedTaskId, completed) => {
      applyStopRules(task, plannedTaskId, completed);
    },
  });

  useTraySync(runningTask?.status);

  const startTask = useCallback(
    async (input: StartInput): Promise<Task | null> => {
      if (runningTask) return null;
      if (isStartingTaskRef.current) return null;
      isStartingTaskRef.current = true;
      try {
        const task = await startTaskUC(
          taskRepo,
          { ...input, workspaceId: input.workspaceId ?? workspaceId },
          new Date().toISOString()
        );
        setRunningTask(task);
        setActivePlannedTaskId(input.plannedTaskId ?? null);
        triggerReload();
        await notifyOverlay(task, input.plannedTaskId ?? null);
        return task;
      } finally {
        isStartingTaskRef.current = false;
      }
    },
    [taskRepo, runningTask, triggerReload, workspaceId]
  );

  const switchTask = useCallback(
    async (input: StartInput, options?: StopRulesOptions): Promise<TaskSwitch | null> => {
      if (isStartingTaskRef.current) return null;
      isStartingTaskRef.current = true;
      try {
        const nowISO = new Date().toISOString();
        const previous = runningTask;
        // O mesmo fallback do `applyStopRules`: o vínculo gravado na tarefa vale
        // quando ninguém o repassou (§4.1).
        const previousPlannedTaskId = activePlannedTaskId ?? previous?.plannedTaskId ?? null;
        let plannedCompletedBySwitch: PlannedCompletion | null = null;
        let previousDiscarded: TaskSwitch["previousDiscarded"] = null;
        if (previous) {
          const completedBySwitch = await watchPlannedCompletion(
            plannedTaskRepo,
            previousPlannedTaskId,
            todayISO()
          );
          const stopped = await stopTaskUC(taskRepo, previous.id, nowISO, nowISO);
          // As opções são de quem chama: só quem passa `onSynced` (a troca com
          // desfazer) cala os toasts da parada; API, link e reuniões os mantêm.
          const final = await applyStopRules(stopped, activePlannedTaskId, true, options);
          if (!final) previousDiscarded = "task";
          else if (final.id !== stopped.id) previousDiscarded = "segment";
          plannedCompletedBySwitch = await completedBySwitch();
        }
        const task = await startTaskUC(
          taskRepo,
          { ...input, workspaceId: input.workspaceId ?? workspaceId },
          nowISO
        );
        setRunningTask(task);
        setActivePlannedTaskId(input.plannedTaskId ?? null);
        triggerReload();
        await notifyOverlay(task, input.plannedTaskId ?? null);
        return {
          task,
          previous,
          previousPlannedTaskId,
          plannedCompletedBySwitch,
          previousDiscarded,
        };
      } finally {
        isStartingTaskRef.current = false;
      }
    },
    [
      taskRepo,
      plannedTaskRepo,
      runningTask,
      activePlannedTaskId,
      triggerReload,
      applyStopRules,
      workspaceId,
    ]
  );

  const switchToTask = useCallback(
    async (input: StartInput, options?: StopRulesOptions): Promise<Task | null> =>
      (await switchTask(input, options))?.task ?? null,
    [switchTask]
  );

  const restoreRunning = useCallback(
    async (task: Task, plannedTaskId: string | null) => {
      setRunningTask(task);
      setActivePlannedTaskId(plannedTaskId);
      triggerReload();
      await notifyOverlay(task, plannedTaskId);
      await notifyTasksChanged();
    },
    [triggerReload]
  );

  const pauseTask = useCallback(async (): Promise<Task | null> => {
    if (!runningTask) return null;
    const updated = await pauseTaskUC(taskRepo, runningTask.id, new Date().toISOString());
    setRunningTask(updated);
    await notifyOverlay(updated);
    return updated;
  }, [taskRepo, runningTask]);

  const resumeTask = useCallback(async (): Promise<Task | null> => {
    if (!runningTask) return null;
    const resumed = await resumeTaskUC(taskRepo, runningTask.id, new Date().toISOString());
    setRunningTask(resumed);
    // O id muda (retomar abre um registro novo, §6.1), mas a origem não: o
    // evento segue sem `plannedTaskId` e o vínculo das outras janelas fica.
    await notifyOverlay(resumed);
    // O trecho pausado virou registro concluído — as listas do dia precisam vê-lo.
    triggerReload();
    await notifyTasksChanged();
    return resumed;
  }, [taskRepo, runningTask, triggerReload]);

  const stopTask = useCallback(
    async (
      completed: boolean,
      endTimeISO?: string,
      options?: StopRulesOptions
    ): Promise<Task | null> => {
      if (!runningTask) return null;
      const nowISO = new Date().toISOString();
      const stoppedTask = await stopTaskUC(taskRepo, runningTask.id, endTimeISO ?? nowISO, nowISO);
      const plannedId = activePlannedTaskId;
      setRunningTask(null);
      setActivePlannedTaskId(null);
      triggerReload();
      await notifyOverlay(null);
      return applyStopRules(stoppedTask, plannedId, completed, options);
    },
    [taskRepo, runningTask, activePlannedTaskId, triggerReload, applyStopRules]
  );

  const cancelTask = useCallback(async (): Promise<Task[]> => {
    if (!runningTask) return [];
    const deleted = await cancelTaskUC(taskRepo, taskLogRepo, runningTask.id);
    if (deleted.length === 0) return deleted;
    setRunningTask(null);
    setActivePlannedTaskId(null);
    triggerReload();
    await notifyOverlay(null);
    // Os trechos anteriores eram registros concluídos nas listas das outras janelas.
    await notifyTasksChanged();
    return deleted;
  }, [taskRepo, taskLogRepo, runningTask, triggerReload]);

  const updateActiveTask = useCallback(
    async (input: UpdateInput) => {
      if (!runningTask) return;
      const updated = await updateTaskUC(taskRepo, runningTask.id, input, new Date().toISOString());
      setRunningTask(updated);
      await notifyOverlay(updated, activePlannedTaskId);
      // O vínculo também leva a edição de volta: configurar a tarefa depois de
      // iniciá-la deixa a planejada configurada para a próxima ocorrência. O
      // fallback na própria tarefa é o mesmo de `usePostStopLogic` (§4.1) — o
      // vínculo gravado é imutável e é a verdade quando ninguém o repassou.
      const plannedId = activePlannedTaskId ?? updated.plannedTaskId;
      if (!plannedId) return;
      const planned = await applyRunningTaskEditToPlanned(plannedTaskRepo, plannedId, input);
      if (planned) await emit(OVERLAY_EVENTS.PLANNED_TASKS_CHANGED, {});
    },
    [taskRepo, plannedTaskRepo, runningTask, activePlannedTaskId]
  );

  return (
    <RunningTaskContext.Provider
      value={{
        runningTask,
        reloadSignal,
        activePlannedTaskId,
        startTask,
        switchToTask,
        switchTask,
        restoreRunning,
        pauseTask,
        resumeTask,
        stopTask,
        cancelTask,
        updateActiveTask,
      }}
    >
      {children}
    </RunningTaskContext.Provider>
  );
}
