import { useCallback, useEffect, useRef } from "react";
import { listen } from "@tauri-apps/api/event";
import type { Task } from "@domain/entities/Task";
import { restoreTasks } from "@domain/usecases/tasks/RestoreTasks";
import { useRepositories } from "@presentation/contexts/RepositoriesContext";
import { useRunningTask } from "@presentation/hooks/useRunningTask";
import { UNDO_WINDOW_MS } from "@presentation/hooks/useUndoableDelete";
import { useUndoShortcut } from "@presentation/hooks/useUndoShortcut";
import type { ClaimUndoSlot } from "@presentation/hooks/useUndoSlot";
import { OVERLAY_EVENTS, type TaskCancelRequestedPayload } from "@shared/types/overlayEvents";
import { showToast } from "@shared/utils/toast";

interface PendingCancel {
  /** A execução apagada, do trecho mais antigo ao ativo. */
  snapshots: Task[];
  /** O vínculo com a planejada de origem no momento do cancelar. */
  plannedTaskId: string | null;
}

export function cancelledMessage(task: Task): string {
  const name = task.name?.trim();
  return name ? `Tarefa cancelada: ${name}` : "Tarefa cancelada";
}

/**
 * Cancelar com desfazer (§6.1): apaga a execução ativa inteira e oferece
 * desfazer pelo toast ou Ctrl+Z por `UNDO_WINDOW_MS`, sem confirmação. O
 * desfazer reinsere os snapshots com os mesmos ids — a tarefa volta a correr
 * desde o início original, ou pausada como estava.
 *
 * Mora com a troca no `RunningTaskUndoProvider` e divide a vaga de desfazer com
 * ela: só a última das duas ações se desfaz. Atende também o cancelar do popup,
 * que o pede por evento.
 */
export function useTaskCancelController(claimUndoSlot: ClaimUndoSlot) {
  const running = useRunningTask();
  const { taskRepo } = useRepositories();
  const pendingRef = useRef<PendingCancel | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Só o último pedido: a entrega duplicada do StrictMode chega logo atrás dele.
  const lastRequestIdRef = useRef<string | null>(null);
  // Em ref para `cancelTask` e `undo` ficarem estáveis e não refazerem os `listen`.
  const depsRef = useRef({ running, taskRepo });
  useEffect(() => {
    depsRef.current = { running, taskRepo };
  });

  const clearPending = useCallback(() => {
    pendingRef.current = null;
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
  }, []);

  const undo = useCallback(async () => {
    const pending = pendingRef.current;
    if (!pending) return;
    // Limpa antes do await: a segunda entrega do evento precisa encontrar nada.
    clearPending();
    const { running, taskRepo } = depsRef.current;
    if (running.runningTask) {
      void showToast("info", "Não é possível desfazer: já há uma tarefa em execução.");
      return;
    }
    try {
      await restoreTasks(taskRepo, pending.snapshots);
      const active = pending.snapshots[pending.snapshots.length - 1];
      await running.restoreRunning(active, pending.plannedTaskId);
      void showToast("success", "Cancelamento desfeito.");
    } catch {
      void showToast("error", "Não foi possível desfazer.");
    }
  }, [clearPending]);

  const cancelTask = useCallback(async (): Promise<void> => {
    const { running } = depsRef.current;
    const active = running.runningTask;
    if (!active) return;
    const plannedTaskId = running.activePlannedTaskId;
    let snapshots: Task[];
    try {
      snapshots = await running.cancelTask();
    } catch {
      void showToast("error", "Não foi possível cancelar.");
      return;
    }
    if (snapshots.length === 0) {
      void showToast("info", "Não é possível cancelar: a tarefa ativa já foi enviada.");
      return;
    }
    claimUndoSlot(clearPending);
    pendingRef.current = { snapshots, plannedTaskId };
    timerRef.current = setTimeout(clearPending, UNDO_WINDOW_MS);
    void showToast(
      "success",
      cancelledMessage(active),
      UNDO_WINDOW_MS,
      "Desfazer",
      OVERLAY_EVENTS.TASK_CANCEL_UNDO
    );
  }, [clearPending, claimUndoSlot]);

  useEffect(() => {
    const unlisten = listen(OVERLAY_EVENTS.TASK_CANCEL_UNDO, () => void undo());
    return () => {
      unlisten.then((fn) => fn());
    };
  }, [undo]);

  useEffect(() => {
    const unlisten = listen<TaskCancelRequestedPayload>(
      OVERLAY_EVENTS.TASK_CANCEL_REQUESTED,
      ({ payload }) => {
        if (lastRequestIdRef.current === payload.requestId) return;
        lastRequestIdRef.current = payload.requestId;
        void cancelTask();
      }
    );
    return () => {
      unlisten.then((fn) => fn());
    };
  }, [cancelTask]);

  useUndoShortcut(
    () => pendingRef.current !== null,
    () => void undo()
  );

  useEffect(() => clearPending, [clearPending]);

  return { cancelTask };
}
