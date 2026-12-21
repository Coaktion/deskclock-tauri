import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { invoke } from "@tauri-apps/api/core";
import type { Task } from "@domain/entities/Task";
import { useReminderActions } from "@presentation/hooks/useReminderActions";
import { OVERLAY_EVENTS } from "@shared/types/overlayEvents";

// Registro de ouvintes no lugar do barramento do Tauri: `fire` faz o papel do
// Rust, que emite o clique depois de validar o nonce.
const handlers = new Map<string, Set<(e: { payload: unknown }) => void>>();
function fire(event: string, payload: unknown) {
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

const running = {
  runningTask: null as Task | null,
  resumeTask: vi.fn(async () => null),
  stopTask: vi.fn(async () => null),
};
vi.mock("@presentation/hooks/useRunningTask", () => ({ useRunningTask: () => running }));

function task(id: string, status: Task["status"]): Task {
  return { id, status } as unknown as Task;
}

async function click(action: string, ctx: string | null, nonce = "n1") {
  await act(async () => {
    fire(OVERLAY_EVENTS.REMINDER_ACTION, { action, ctx, nonce });
    await Promise.resolve();
  });
}

async function mount(onStart = vi.fn()) {
  const view = renderHook(() => useReminderActions(onStart));
  await act(async () => {
    await Promise.resolve();
  });
  return { ...view, onStart };
}

beforeEach(() => {
  handlers.clear();
  vi.clearAllMocks();
  vi.mocked(invoke).mockResolvedValue(null);
  running.runningTask = null;
});

describe("useReminderActions", () => {
  it("iniciar tarefa sem nada ativo pede a tela de Tarefas com o omnibox", async () => {
    const { onStart } = await mount();
    await click("start", null);
    expect(onStart).toHaveBeenCalledOnce();
  });

  it("retomar a mesma pausada retoma; com outra, só abre", async () => {
    running.runningTask = task("t1", "paused");
    await mount();
    await click("resume", "t2", "n1");
    expect(running.resumeTask).not.toHaveBeenCalled();
    await click("resume", "t1", "n2");
    expect(running.resumeTask).toHaveBeenCalledOnce();
  });

  it("parar a mesma tarefa para sem concluir", async () => {
    running.runningTask = task("t1", "running");
    await mount();
    await click("stop", "t1");
    expect(running.stopTask).toHaveBeenCalledWith(false);
  });

  it("lê o estado de agora, não o do mount", async () => {
    const { rerender } = await mount();
    running.runningTask = task("t1", "running");
    rerender();
    await click("stop", "t1");
    expect(running.stopTask).toHaveBeenCalledOnce();
  });

  it("a mesma entrega duas vezes age uma vez só", async () => {
    running.runningTask = task("t1", "running");
    await mount();
    await click("stop", "t1", "n1");
    await click("stop", "t1", "n1");
    expect(running.stopTask).toHaveBeenCalledOnce();
  });

  it("executa o clique pendente de quando o webview não ouvia", async () => {
    vi.mocked(invoke).mockResolvedValue({ action: "start", ctx: null, nonce: "n9" });
    const { onStart } = await mount();
    expect(invoke).toHaveBeenCalledWith("get_pending_reminder_action");
    expect(onStart).toHaveBeenCalledOnce();
    // O evento da mesma entrega, que chega também, não repete.
    await click("start", null, "n9");
    expect(onStart).toHaveBeenCalledOnce();
  });
});
