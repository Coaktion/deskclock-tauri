import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import type { PlannedTask } from "@domain/entities/PlannedTask";
import type { Task } from "@domain/entities/Task";
import { usePlannedPlay } from "@presentation/hooks/usePlannedPlay";

const running = {
  runningTask: null as Task | null,
  activePlannedTaskId: null as string | null,
};
const switcher = { switchTask: vi.fn(() => Promise.resolve(null)) };

vi.mock("@presentation/hooks/useRunningTask", () => ({ useRunningTask: () => running }));
vi.mock("@presentation/hooks/useTaskSwitch", () => ({ useTaskSwitch: () => switcher }));

function makePlanned(id: string): PlannedTask {
  return {
    id,
    workspaceId: "ws-1",
    name: `Planejada ${id}`,
    projectId: "p1",
    categoryId: "c1",
    billable: false,
    scheduleType: "specific_date",
    scheduleDate: "2026-11-27",
    recurringDays: null,
    periodStart: null,
    periodEnd: null,
    completedDates: [],
    actions: [],
    sortOrder: 0,
    createdAt: "2026-11-20T12:00:00.000Z",
    customValues: { f1: "x" },
  };
}

function runningTask(status: Task["status"]): Task {
  return { id: "run", status, plannedTaskId: null } as unknown as Task;
}

beforeEach(() => {
  running.runningTask = null;
  running.activePlannedTaskId = null;
  switcher.switchTask.mockClear();
});

describe("usePlannedPlay", () => {
  it("inicia com os dados da planejada e relê a semana", async () => {
    const reload = vi.fn();
    const { result } = renderHook(() => usePlannedPlay(reload));
    await act(() => result.current.play(makePlanned("a")));
    expect(switcher.switchTask).toHaveBeenCalledWith({
      name: "Planejada a",
      projectId: "p1",
      categoryId: "c1",
      billable: false,
      plannedTaskId: "a",
      customValues: { f1: "x" },
    });
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("com outra execução em curso troca para a planejada e relê", async () => {
    running.runningTask = runningTask("running");
    running.activePlannedTaskId = "b";
    const reload = vi.fn();
    const { result } = renderHook(() => usePlannedPlay(reload));
    await act(() => result.current.play(makePlanned("a")));
    expect(switcher.switchTask).toHaveBeenCalledWith(
      expect.objectContaining({ plannedTaskId: "a" })
    );
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("o ▶ da própria execução não troca nem relê", async () => {
    running.runningTask = runningTask("running");
    running.activePlannedTaskId = "a";
    const reload = vi.fn();
    const { result } = renderHook(() => usePlannedPlay(reload));
    await act(() => result.current.play(makePlanned("a")));
    expect(switcher.switchTask).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });

  it("sem execução, nada bloqueia nem se realça", () => {
    const { result } = renderHook(() => usePlannedPlay(vi.fn()));
    expect(result.current.playStateOf("a")).toEqual({ playBlock: "none", execution: undefined });
  });

  it("a planejada em execução é self e se realça; as outras trocam", () => {
    running.runningTask = runningTask("paused");
    running.activePlannedTaskId = "a";
    const { result } = renderHook(() => usePlannedPlay(vi.fn()));
    expect(result.current.playStateOf("a")).toEqual({ playBlock: "self", execution: "paused" });
    expect(result.current.playStateOf("b")).toEqual({ playBlock: "other", execution: undefined });
  });
});
