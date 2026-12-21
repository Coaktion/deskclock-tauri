import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Task } from "@domain/entities/Task";
import type { ITaskRepository } from "@domain/repositories/ITaskRepository";
import { useForgetfulnessReminders } from "@presentation/hooks/useForgetfulnessReminders";
import type { AppConfig, ConfigContextValue } from "@shared/types/appConfig";
import { WORKWEEK_DAYS } from "@shared/utils/weekdays";

function makeConfig(values: Partial<AppConfig> = {}, isLoaded = true): ConfigContextValue {
  const store: Partial<AppConfig> = {
    workdayStart: "09:00",
    workdayEnd: "18:00",
    workdayDays: [...WORKWEEK_DAYS],
    longTimerReminderEnabled: true,
    longTimerReminderHours: 4,
    idleReminderEnabled: true,
    idleReminderMinutes: 30,
    ...values,
  };
  return {
    isLoaded,
    loadError: null,
    get: ((key: keyof AppConfig) => store[key]) as ConfigContextValue["get"],
    set: (async () => {}) as ConfigContextValue["set"],
  };
}

function makeRepo(tasks: Partial<Task>[] = []): ITaskRepository {
  return { findByDateRange: vi.fn(async () => tasks as Task[]) } as unknown as ITaskRepository;
}

function runningTask(startTime: string): Task {
  return {
    id: "t1",
    workspaceId: "w",
    name: "Revisar",
    projectId: null,
    categoryId: null,
    billable: false,
    startTime,
    endTime: null,
    durationSeconds: null,
    status: "running",
    createdAt: startTime,
    updatedAt: startTime,
    customValues: {},
  };
}

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

describe("useForgetfulnessReminders", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // Segunda, 10:00 local: o app abre com uma hora de jornada sem nada registrado.
    vi.setSystemTime(new Date("2026-12-21T10:00:00"));
  });
  afterEach(() => vi.useRealTimers());

  it("conta o ocioso da abertura do app e avisa uma vez por episódio", async () => {
    const notify = vi.fn(async () => {});
    renderHook(() => useForgetfulnessReminders(makeConfig(), null, makeRepo(), () => ({ notify })));
    await advance(29 * 60_000);
    expect(notify).not.toHaveBeenCalled();
    await advance(60_000);
    expect(notify).toHaveBeenCalledOnce();
    expect(notify).toHaveBeenCalledWith(
      "Nada rodando há 30m",
      "Inicie uma tarefa ou lance o tempo no DeskClock.",
      {
        actions: [
          { id: "start", label: "Iniciar tarefa" },
          { id: "dismiss", label: "Agora não" },
        ],
        context: null,
      }
    );
    await advance(5 * 60_000);
    expect(notify).toHaveBeenCalledOnce();
  });

  it("a tarefa que passa a pausada conta como nada rodando, desde a pausa", async () => {
    const notify = vi.fn(async () => {});
    const running = runningTask(new Date("2026-12-21T09:00:00").toISOString());
    const { rerender } = renderHook(
      ({ task }) => useForgetfulnessReminders(makeConfig(), task, makeRepo(), () => ({ notify })),
      { initialProps: { task: running as Task } }
    );
    await advance(10 * 60_000);
    const paused: Task = {
      ...running,
      status: "paused",
      endTime: new Date("2026-12-21T10:10:00").toISOString(),
    };
    rerender({ task: paused });
    await advance(29 * 60_000);
    expect(notify).not.toHaveBeenCalled();
    await advance(60_000);
    expect(notify).toHaveBeenCalledOnce();
    expect(notify).toHaveBeenCalledWith(
      "Tarefa pausada há 30m",
      '"Revisar" — retomar ou parar no DeskClock.',
      expect.objectContaining({ context: "t1" })
    );
  });

  it("não avisa enquanto a config não carregou", async () => {
    const notify = vi.fn(async () => {});
    renderHook(() =>
      useForgetfulnessReminders(makeConfig({}, false), null, makeRepo(), () => ({ notify }))
    );
    await advance(3 * 60_000);
    expect(notify).not.toHaveBeenCalled();
  });

  it("avisa o timer longo quando o trecho passa do limite", async () => {
    const notify = vi.fn(async () => {});
    const task = runningTask(new Date("2026-12-21T06:30:00").toISOString());
    renderHook(() => useForgetfulnessReminders(makeConfig(), task, makeRepo(), () => ({ notify })));
    await advance(0);
    expect(notify).not.toHaveBeenCalled();
    await advance(31 * 60_000);
    expect(notify).toHaveBeenCalledOnce();
    expect(notify).toHaveBeenCalledWith(
      "Timer rodando há 4h",
      '"Revisar" — parar ou ajustar no DeskClock.',
      expect.objectContaining({ context: "t1" })
    );
  });

  it("desligado, não lê o banco nem avisa", async () => {
    const notify = vi.fn(async () => {});
    const repo = makeRepo();
    renderHook(() =>
      useForgetfulnessReminders(makeConfig({ idleReminderEnabled: false }), null, repo, () => ({
        notify,
      }))
    );
    await advance(2 * 60_000);
    expect(notify).not.toHaveBeenCalled();
    expect(repo.findByDateRange).not.toHaveBeenCalled();
  });

  it("um trecho encerrado depois da abertura recomeça a contagem", async () => {
    const notify = vi.fn(async () => {});
    const repo = makeRepo([{ endTime: new Date("2026-12-21T10:10:00").toISOString() }]);
    renderHook(() => useForgetfulnessReminders(makeConfig(), null, repo, () => ({ notify })));
    await advance(39 * 60_000);
    expect(notify).not.toHaveBeenCalled();
    await advance(60_000);
    expect(notify).toHaveBeenCalledWith(
      "Nada rodando há 30m",
      expect.any(String),
      expect.anything()
    );
  });
});
