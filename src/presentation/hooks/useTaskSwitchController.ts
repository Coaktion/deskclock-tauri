import { useCallback, useEffect, useRef } from "react";
import { emit, listen } from "@tauri-apps/api/event";
import type { Task } from "@domain/entities/Task";
import type { PlannedCompletion } from "@domain/usecases/plannedTasks/PlannedCompletion";
import { undoTaskSwitch } from "@domain/usecases/tasks/UndoTaskSwitch";
import type { StartInput } from "@presentation/contexts/RunningTaskContext";
import { useRepositories } from "@presentation/contexts/RepositoriesContext";
import { useRunningTask } from "@presentation/hooks/useRunningTask";
import { UNDO_WINDOW_MS } from "@presentation/hooks/useUndoableDelete";
import { useUndoShortcut } from "@presentation/hooks/useUndoShortcut";
import type { ClaimUndoSlot } from "@presentation/hooks/useUndoSlot";
import { OVERLAY_EVENTS, type TaskSwitchRequestedPayload } from "@shared/types/overlayEvents";
import { showToast } from "@shared/utils/toast";
import type { SyncOutcome } from "@presentation/hooks/usePostStopLogic";
import { switchedMessage, undoneMessage } from "@presentation/hooks/taskSwitchMessages";

interface PendingSwitch {
  previous: Task;
  previousPlannedTaskId: string | null;
  newTaskId: string;
  plannedCompletedBySwitch: PlannedCompletion | null;
  sentTo: string[];
}

/**
 * A troca de tarefa em um clique (§6.1): o ▶ de outra linha com uma tarefa
 * ativa conclui a ativa e inicia a nova, com desfazer pelo toast ou Ctrl+Z por
 * `UNDO_WINDOW_MS`. Só a última troca se desfaz — por isso há uma instância por
 * janela, no `RunningTaskUndoProvider`, e não uma por tela; a vaga de desfazer
 * é dividida com o cancelar (`useUndoSlot`).
 *
 * Atende também o ▶ do popup, que pede a troca por evento: as regras de parada
 * e o envio automático só vivem nesta janela.
 */
export function useTaskSwitchController(claimUndoSlot: ClaimUndoSlot) {
  const running = useRunningTask();
  const { taskRepo, plannedTaskRepo } = useRepositories();
  const pendingRef = useRef<PendingSwitch | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Só o último pedido: a entrega duplicada do StrictMode chega logo atrás dele.
  const lastRequestIdRef = useRef<string | null>(null);
  // Em ref para `switchTask` e `undo` ficarem estáveis: as funções do contexto
  // mudam a cada troca de tarefa, e cada mudança refaria os `listen`.
  const depsRef = useRef({ running, taskRepo, plannedTaskRepo });
  useEffect(() => {
    depsRef.current = { running, taskRepo, plannedTaskRepo };
  });

  const clearPending = useCallback(() => {
    pendingRef.current = null;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
  }, []);

  const undo = useCallback(async () => {
    const pending = pendingRef.current;
    if (!pending) return;
    // Limpa antes do await, como o `useUndoableDelete`: a segunda entrega do
    // evento chega com o desfazer ainda rodando e precisa encontrar nada.
    clearPending();
    const { running, taskRepo, plannedTaskRepo } = depsRef.current;
    try {
      const restored = await undoTaskSwitch(taskRepo, plannedTaskRepo, {
        previousSnapshot: pending.previous,
        newTaskId: pending.newTaskId,
        currentTask: running.runningTask,
        plannedCompletedBySwitch: pending.plannedCompletedBySwitch,
        previousWasSent: pending.sentTo.length > 0,
        nowISO: new Date().toISOString(),
      });
      if (!restored) {
        void showToast("info", "Não é possível desfazer: a tarefa nova já não está em execução.");
        return;
      }
      await running.restoreRunning(restored, pending.previousPlannedTaskId);
      if (pending.plannedCompletedBySwitch) await emit(OVERLAY_EVENTS.PLANNED_TASKS_CHANGED, {});
      void showToast("success", undoneMessage(pending.sentTo));
    } catch {
      void showToast("error", "Não foi possível desfazer.");
    }
  }, [clearPending]);

  /** Sem tarefa ativa, só inicia — e não há o que desfazer nem toast. */
  const switchTask = useCallback(
    async (input: StartInput): Promise<Task | null> => {
      // Passar `onSynced` cala os toasts da parada: o desta troca diz tudo.
      const synced: { outcome: SyncOutcome | null } = { outcome: null };
      const result = await depsRef.current.running.switchTask(input, {
        onSynced: (outcome) => {
          synced.outcome = outcome;
        },
      });
      if (!result?.previous) return result?.task ?? null;
      claimUndoSlot(clearPending);
      pendingRef.current = {
        previous: result.previous,
        previousPlannedTaskId: result.previousPlannedTaskId,
        newTaskId: result.task.id,
        plannedCompletedBySwitch: result.plannedCompletedBySwitch,
        sentTo: synced.outcome?.sentTo ?? [],
      };
      timerRef.current = setTimeout(clearPending, UNDO_WINDOW_MS);
      const problems = synced.outcome?.problems ?? [];
      void showToast(
        problems.length > 0 ? "warning" : "success",
        switchedMessage(result.previous, result.task, problems, result.previousDiscarded),
        UNDO_WINDOW_MS,
        "Desfazer",
        OVERLAY_EVENTS.TASK_SWITCH_UNDO
      );
      return result.task;
    },
    [clearPending, claimUndoSlot]
  );

  useEffect(() => {
    const unlisten = listen(OVERLAY_EVENTS.TASK_SWITCH_UNDO, () => void undo());
    return () => {
      unlisten.then((fn) => fn());
    };
  }, [undo]);

  useEffect(() => {
    const unlisten = listen<TaskSwitchRequestedPayload>(
      OVERLAY_EVENTS.TASK_SWITCH_REQUESTED,
      ({ payload }) => {
        if (lastRequestIdRef.current === payload.requestId) return;
        lastRequestIdRef.current = payload.requestId;
        void switchTask(payload.input);
      }
    );
    return () => {
      unlisten.then((fn) => fn());
    };
  }, [switchTask]);

  useUndoShortcut(
    () => pendingRef.current !== null,
    () => void undo()
  );

  useEffect(() => clearPending, [clearPending]);

  return { switchTask };
}
