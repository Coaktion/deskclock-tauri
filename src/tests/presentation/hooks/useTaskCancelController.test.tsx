import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import type { Task } from "@domain/entities/Task";
import type { TaskSwitch } from "@presentation/contexts/RunningTaskContext";
import {
  cancelledMessage,
  useTaskCancelController,
} from "@presentation/hooks/useTaskCancelController";
import { useTaskSwitchController } from "@presentation/hooks/useTaskSwitchController";
import { useUndoSlot } from "@presentation/hooks/useUndoSlot";
import { UNDO_WINDOW_MS } from "@presentation/hooks/useUndoableDelete";
import { restoreTasks } from "@domain/usecases/tasks/RestoreTasks";
import { undoTaskSwitch } from "@domain/usecases/tasks/UndoTaskSwitch";
import { OVERLAY_EVENTS } from "@shared/types/overlayEvents";
import { showToast } from "@shared/utils/toast";

// Registro de ouvintes no lugar do barramento do Tauri: `fire` faz o papel do
// botão do toast e do popup, que emitem de outra janela.
const handlers = new Map<string, Set<(e: { payload: unknown }) => void>>();
function fire(event: string, payload: unknown = {}) {
  handlers.get(event)?.forEach((cb) => cb({ payload }));
}

vi.mock("@tauri-apps/api/event", () => ({
  listen: (event: string, cb: (e: { payload: unknown }) => void) => {
    const set = handlers.get(event) ?? new Set();
    set.add(cb);
    handlers.set(event, set);
    return Promise.resolve(() => set.delete(cb));
  },
  emit: vi.fn(() => Promise.resolve()),
}));
vi.mock("@shared/utils/toast", () => ({ showToast: vi.fn(() => Promise.resolve()) }));
vi.mock("@domain/usecases/tasks/RestoreTasks", () => ({ restoreTasks: vi.fn() }));
vi.mock("@domain/usecases/tasks/UndoTaskSwitch", () => ({ undoTaskSwitch: vi.fn() }));
vi.mock("@presentation/contexts/RepositoriesContext", () => ({
  useRepositories: () => ({ taskRepo: {}, plannedTaskRepo: {} }),
}));

function task(id: string, name: string | null, continuesTaskId: string | null = null): Task {
  return { id, name, status: "running", continuesTaskId } as unknown as Task;
}

// Execução de dois trechos: a pausa e a retomada deixaram `a1` e o ativo `a2`.
const A1 = { ...task("a1", "Daily"), status: "completed" } as Task;
const A2 = task("a2", "Daily", "a1");
const B = task("b", "Revisar PR");

const running = {
  runningTask: null as Task | null,
  activePlannedTaskId: null as string | null,
  cancelTask: vi.fn(),
  switchTask: vi.fn(),
  restoreRunning: vi.fn(async () => {}),
};
vi.mock("@presentation/hooks/useRunningTask", () => ({ useRunningTask: () => running }));

beforeEach(() => {
  handlers.clear();
  vi.clearAllMocks();
  running.runningTask = A2;
  running.activePlannedTaskId = "p-a";
  running.cancelTask.mockImplementation(async () => {
    running.runningTask = null;
    return [A1, A2];
  });
  vi.mocked(restoreTasks).mockResolvedValue([A1, A2]);
});

function mount() {
  return renderHook(() => useTaskCancelController(() => {}));
}

async function cancel(result: ReturnType<typeof mount>["result"]) {
  await act(async () => {
    await result.current.cancelTask();
  });
}

describe("useTaskCancelController", () => {
  it("cancela e oferece desfazer no toast", async () => {
    const { result } = mount();
    await cancel(result);
    expect(running.cancelTask).toHaveBeenCalledTimes(1);
    expect(showToast).toHaveBeenCalledWith(
      "success",
      "Tarefa cancelada: Daily",
      UNDO_WINDOW_MS,
      "Desfazer",
      OVERLAY_EVENTS.TASK_CANCEL_UNDO
    );
  });

  it("sem tarefa ativa não faz nada", async () => {
    running.runningTask = null;
    const { result } = mount();
    await cancel(result);
    expect(running.cancelTask).not.toHaveBeenCalled();
    expect(showToast).not.toHaveBeenCalled();
  });

  it("nada apagado (trecho ativo já enviado) avisa e não oferece desfazer", async () => {
    running.cancelTask.mockResolvedValue([]);
    const { result } = mount();
    await cancel(result);
    expect(showToast).toHaveBeenCalledWith(
      "info",
      "Não é possível cancelar: a tarefa ativa já foi enviada."
    );
    await act(async () => fire(OVERLAY_EVENTS.TASK_CANCEL_UNDO));
    expect(restoreTasks).not.toHaveBeenCalled();
  });

  it("o Desfazer reinsere a execução e devolve o último trecho à execução com o vínculo", async () => {
    const { result } = mount();
    await cancel(result);
    await act(async () => fire(OVERLAY_EVENTS.TASK_CANCEL_UNDO));
    expect(restoreTasks).toHaveBeenCalledWith({}, [A1, A2]);
    expect(running.restoreRunning).toHaveBeenCalledWith(A2, "p-a");
    expect(showToast).toHaveBeenLastCalledWith("success", "Cancelamento desfeito.");
  });

  it("Ctrl+Z desfaz, uma vez só, mesmo com o evento entregue junto", async () => {
    const { result } = mount();
    await cancel(result);
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "z", ctrlKey: true }));
      fire(OVERLAY_EVENTS.TASK_CANCEL_UNDO);
      fire(OVERLAY_EVENTS.TASK_CANCEL_UNDO);
    });
    expect(restoreTasks).toHaveBeenCalledTimes(1);
  });

  it("depois do prazo não desfaz", async () => {
    vi.useFakeTimers();
    try {
      const { result } = mount();
      await cancel(result);
      act(() => vi.advanceTimersByTime(UNDO_WINDOW_MS + 1));
      await act(async () => fire(OVERLAY_EVENTS.TASK_CANCEL_UNDO));
      expect(restoreTasks).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("com outra tarefa ativa, recusa o desfazer", async () => {
    const { result } = mount();
    await cancel(result);
    running.runningTask = B;
    await act(async () => fire(OVERLAY_EVENTS.TASK_CANCEL_UNDO));
    expect(restoreTasks).not.toHaveBeenCalled();
    expect(running.restoreRunning).not.toHaveBeenCalled();
    expect(showToast).toHaveBeenLastCalledWith(
      "info",
      "Não é possível desfazer: já há uma tarefa em execução."
    );
  });

  it("atende o pedido de cancelar do popup uma vez por requestId", async () => {
    mount();
    await act(async () => {
      fire(OVERLAY_EVENTS.TASK_CANCEL_REQUESTED, { requestId: "r1" });
      fire(OVERLAY_EVENTS.TASK_CANCEL_REQUESTED, { requestId: "r1" });
    });
    expect(running.cancelTask).toHaveBeenCalledTimes(1);
  });
});

describe("vaga de desfazer dividida entre troca e cancelar", () => {
  function mountBoth() {
    return renderHook(() => {
      const claim = useUndoSlot();
      return {
        switchCtl: useTaskSwitchController(claim),
        cancelCtl: useTaskCancelController(claim),
      };
    });
  }

  const switched: TaskSwitch = {
    task: B,
    previous: A2,
    previousPlannedTaskId: "p-a",
    plannedCompletedBySwitch: null,
    previousDiscarded: null,
  };

  it("trocar e depois cancelar: Ctrl+Z desfaz só o cancelar", async () => {
    running.switchTask.mockResolvedValue(switched);
    running.cancelTask.mockImplementation(async () => {
      running.runningTask = null;
      return [B];
    });
    vi.mocked(restoreTasks).mockResolvedValue([B]);
    const { result } = mountBoth();
    await act(async () => {
      await result.current.switchCtl.switchTask({ name: "Revisar PR", billable: true });
    });
    running.runningTask = B;
    await act(async () => {
      await result.current.cancelCtl.cancelTask();
    });

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "z", ctrlKey: true }));
    });
    expect(restoreTasks).toHaveBeenCalledWith({}, [B]);
    expect(undoTaskSwitch).not.toHaveBeenCalled();

    // O Desfazer da troca, já descartado, também não age.
    await act(async () => fire(OVERLAY_EVENTS.TASK_SWITCH_UNDO));
    expect(undoTaskSwitch).not.toHaveBeenCalled();
  });

  it("cancelar e depois trocar: o desfazer do cancelar é descartado", async () => {
    running.switchTask.mockResolvedValue(switched);
    vi.mocked(undoTaskSwitch).mockResolvedValue(A2);
    const { result } = mountBoth();
    await act(async () => {
      await result.current.cancelCtl.cancelTask();
    });
    // Uma troca com "anterior" (cenário artificial): só importa que registra desfazer.
    running.runningTask = A2;
    await act(async () => {
      await result.current.switchCtl.switchTask({ name: "Revisar PR", billable: true });
    });
    running.runningTask = B;

    await act(async () => fire(OVERLAY_EVENTS.TASK_CANCEL_UNDO));
    expect(restoreTasks).not.toHaveBeenCalled();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "z", ctrlKey: true }));
    });
    expect(undoTaskSwitch).toHaveBeenCalledTimes(1);
  });
});

describe("mensagem do cancelar", () => {
  it("leva o nome, e sem nome fica só 'Tarefa cancelada'", () => {
    expect(cancelledMessage(task("x", "Daily"))).toBe("Tarefa cancelada: Daily");
    expect(cancelledMessage(task("x", null))).toBe("Tarefa cancelada");
    expect(cancelledMessage(task("x", "   "))).toBe("Tarefa cancelada");
  });
});
