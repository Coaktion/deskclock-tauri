import { describe, it, expect, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import type { Task } from "@domain/entities/Task";
import type { IPlannedTaskRepository } from "@domain/repositories/IPlannedTaskRepository";
import type { ITaskRepository } from "@domain/repositories/ITaskRepository";
import { RepositoriesProvider } from "@presentation/contexts/RepositoriesContext";
import { useExecutionPriorSeconds } from "@presentation/hooks/useExecutionPriorSeconds";

function seg(overrides: Partial<Task>): Task {
  return {
    id: "x",
    workspaceId: "ws-1",
    name: null,
    projectId: null,
    categoryId: null,
    billable: true,
    startTime: "2026-12-21T12:00:00.000Z",
    endTime: null,
    durationSeconds: 0,
    status: "running",
    createdAt: "2026-12-21T12:00:00.000Z",
    updatedAt: "2026-12-21T12:00:00.000Z",
    customValues: {},
    ...overrides,
  };
}

const paused = seg({ id: "seg-1", status: "paused", durationSeconds: 3 * 3600 });

function wrapperFor(findById: ITaskRepository["findById"]) {
  const taskRepo = { findById } as unknown as ITaskRepository;
  const plannedTaskRepo = {} as IPlannedTaskRepository;
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <RepositoriesProvider value={{ taskRepo, plannedTaskRepo }}>{children}</RepositoriesProvider>
    );
  };
}

describe("useExecutionPriorSeconds", () => {
  it("é zero para execução sem pausa", () => {
    const findById = vi.fn();
    const { result } = renderHook(() => useExecutionPriorSeconds(seg({})), {
      wrapper: wrapperFor(findById),
    });
    expect(result.current).toBe(0);
    expect(findById).not.toHaveBeenCalled();
  });

  it("soma os trechos anteriores lidos do banco", async () => {
    const findById = vi.fn(async () => ({ ...paused, status: "completed" as const }));
    const { result } = renderHook(
      () => useExecutionPriorSeconds(seg({ id: "seg-2", continuesTaskId: "seg-1" })),
      { wrapper: wrapperFor(findById) }
    );
    await waitFor(() => expect(result.current).toBe(3 * 3600));
  });

  it("ao retomar parte do total da pausada, sem piscar em zero", () => {
    // O banco nunca responde: o valor vem só do que a janela já sabia.
    const findById = vi.fn(() => new Promise<Task | null>(() => {}));
    const { result, rerender } = renderHook(({ task }) => useExecutionPriorSeconds(task), {
      wrapper: wrapperFor(findById),
      initialProps: { task: paused },
    });
    rerender({ task: seg({ id: "seg-2", continuesTaskId: "seg-1" }) });
    expect(result.current).toBe(3 * 3600);
  });
});
