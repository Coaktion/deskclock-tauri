import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import type { Task } from "@domain/entities/Task";
import type { TaskSwitch } from "@presentation/contexts/RunningTaskContext";
import { switchedMessage, undoneMessage } from "@presentation/hooks/taskSwitchMessages";
import { useTaskSwitchController } from "@presentation/hooks/useTaskSwitchController";
import type { StopRulesOptions, SyncOutcome } from "@presentation/hooks/usePostStopLogic";
import { UNDO_WINDOW_MS } from "@presentation/hooks/useUndoableDelete";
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
vi.mock("@domain/usecases/tasks/UndoTaskSwitch", () => ({ undoTaskSwitch: vi.fn() }));
vi.mock("@presentation/contexts/RepositoriesContext", () => ({
  useRepositories: () => ({ taskRepo: {}, plannedTaskRepo: {} }),
}));

function task(id: string, name: string | null = `Tarefa ${id}`): Task {
  return { id, name, status: "running" } as unknown as Task;
}

const A = task("a", "Daily");
const B = task("b", "Revisar PR");

const running = {
  runningTask: null as Task | null,
  switchTask: vi.fn(),
  restoreRunning: vi.fn(async () => {}),
};
vi.mock("@presentation/hooks/useRunningTask", () => ({ useRunningTask: () => running }));

/** A troca do contexto entrega o resultado do envio pelo `onSynced` de quem chama. */
function switchedWithSync(outcome: SyncOutcome, overrides: Partial<TaskSwitch> = {}) {
  running.switchTask.mockImplementation(async (_input: unknown, options?: StopRulesOptions) => {
    options?.onSynced?.(outcome);
    return switched(overrides);
  });
}

function switched(overrides: Partial<TaskSwitch> = {}): TaskSwitch {
  return {
    task: B,
    previous: A,
    previousPlannedTaskId: "p-a",
    plannedCompletedBySwitch: null,
    previousDiscarded: null,
    ...overrides,
  };
}

beforeEach(() => {
  handlers.clear();
  vi.clearAllMocks();
  running.runningTask = A;
  running.switchTask.mockResolvedValue(switched());
  vi.mocked(undoTaskSwitch).mockResolvedValue(A);
});

function mount() {
  return renderHook(() => useTaskSwitchController(() => {}));
}

async function switchToB(result: ReturnType<typeof mount>["result"]) {
  await act(async () => {
    await result.current.switchTask({ name: "Revisar PR", billable: true });
  });
  running.runningTask = B;
}

describe("useTaskSwitchController", () => {
  it("troca e oferece desfazer no toast", async () => {
    const { result } = mount();
    await switchToB(result);
    expect(showToast).toHaveBeenCalledWith(
      "success",
      "Trocado de Daily para Revisar PR",
      UNDO_WINDOW_MS,
      "Desfazer",
      OVERLAY_EVENTS.TASK_SWITCH_UNDO
    );
  });

  it("cala os toasts da parada e anuncia problema e descarte no toast da troca", async () => {
    switchedWithSync(
      { sentTo: [], problems: ["Falha no Clockify."] },
      { previousDiscarded: "segment" }
    );
    const { result } = mount();
    await switchToB(result);
    expect(running.switchTask).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ onSynced: expect.any(Function) })
    );
    expect(showToast).toHaveBeenCalledWith(
      "warning",
      "Trocado de Daily para Revisar PR. O último trecho da anterior foi descartado (menos de 1 minuto). Falha no Clockify.",
      UNDO_WINDOW_MS,
      "Desfazer",
      OVERLAY_EVENTS.TASK_SWITCH_UNDO
    );
  });

  it("sem tarefa ativa só inicia, sem toast", async () => {
    running.runningTask = null;
    running.switchTask.mockResolvedValue(switched({ previous: null }));
    const { result } = mount();
    let started: Task | null = null;
    await act(async () => {
      started = await result.current.switchTask({ billable: true });
    });
    expect(started).toBe(B);
    expect(showToast).not.toHaveBeenCalled();
  });

  it("o Desfazer do toast chama o use case e restaura a anterior com o vínculo", async () => {
    const { result } = mount();
    await switchToB(result);
    await act(async () => fire(OVERLAY_EVENTS.TASK_SWITCH_UNDO));
    expect(undoTaskSwitch).toHaveBeenCalledWith(
      {},
      {},
      expect.objectContaining({
        previousSnapshot: A,
        newTaskId: "b",
        currentTask: B,
        plannedCompletedBySwitch: null,
        previousWasSent: false,
      })
    );
    expect(running.restoreRunning).toHaveBeenCalledWith(A, "p-a");
    expect(showToast).toHaveBeenLastCalledWith("success", "Troca desfeita.");
  });

  it("Ctrl+Z desfaz, uma vez só", async () => {
    const { result } = mount();
    await switchToB(result);
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "z", ctrlKey: true }));
      fire(OVERLAY_EVENTS.TASK_SWITCH_UNDO);
    });
    expect(undoTaskSwitch).toHaveBeenCalledTimes(1);
  });

  it("depois do prazo não desfaz", async () => {
    vi.useFakeTimers();
    try {
      const { result } = mount();
      await switchToB(result);
      act(() => vi.advanceTimersByTime(UNDO_WINDOW_MS + 1));
      await act(async () => fire(OVERLAY_EVENTS.TASK_SWITCH_UNDO));
      expect(undoTaskSwitch).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("quando o ativo já não é a nova, avisa e não restaura", async () => {
    vi.mocked(undoTaskSwitch).mockResolvedValue(null);
    const { result } = mount();
    await switchToB(result);
    running.runningTask = task("c");
    await act(async () => fire(OVERLAY_EVENTS.TASK_SWITCH_UNDO));
    expect(running.restoreRunning).not.toHaveBeenCalled();
    expect(showToast).toHaveBeenLastCalledWith(
      "info",
      "Não é possível desfazer: a tarefa nova já não está em execução."
    );
  });

  it("com envio, o desfazer diz ao use case e avisa que o enviado fica", async () => {
    switchedWithSync({ sentTo: ["Monday"], problems: [] });
    const { result } = mount();
    await switchToB(result);
    await act(async () => fire(OVERLAY_EVENTS.TASK_SWITCH_UNDO));
    expect(undoTaskSwitch).toHaveBeenCalledWith(
      {},
      {},
      expect.objectContaining({ previousWasSent: true })
    );
    expect(showToast).toHaveBeenLastCalledWith(
      "success",
      "Troca desfeita. O que já foi enviado para Monday fica como está."
    );
  });

  it("atende o pedido de troca do popup uma vez por requestId", async () => {
    mount();
    const payload = { requestId: "r1", input: { name: "Revisar PR", billable: true } };
    await act(async () => {
      fire(OVERLAY_EVENTS.TASK_SWITCH_REQUESTED, payload);
      fire(OVERLAY_EVENTS.TASK_SWITCH_REQUESTED, payload);
    });
    expect(running.switchTask).toHaveBeenCalledTimes(1);
    expect(running.switchTask).toHaveBeenCalledWith(payload.input, expect.anything());

    await act(async () =>
      fire(OVERLAY_EVENTS.TASK_SWITCH_REQUESTED, { ...payload, requestId: "r2" })
    );
    expect(running.switchTask).toHaveBeenCalledTimes(2);
  });
});

describe("mensagens da troca", () => {
  it("tarefa sem nome vira 'Sem nome', e os problemas do envio vêm junto", () => {
    expect(switchedMessage(task("x", null), B, [])).toBe("Trocado de Sem nome para Revisar PR");
    expect(switchedMessage(A, B, ["Falha no Monday."])).toBe(
      "Trocado de Daily para Revisar PR. Falha no Monday."
    );
  });

  it("o descarte da anterior entra na mensagem", () => {
    expect(switchedMessage(A, B, [], "task")).toBe(
      "Trocado de Daily para Revisar PR. A anterior foi descartada (menos de 1 minuto)."
    );
  });

  it("o envio para mais de uma integração é listado", () => {
    expect(undoneMessage(["Monday", "Clockify"])).toBe(
      "Troca desfeita. O que já foi enviado para Monday e Clockify fica como está."
    );
  });
});
