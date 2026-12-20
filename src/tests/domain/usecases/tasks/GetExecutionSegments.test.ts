import { describe, it, expect, vi } from "vitest";
import type { ITaskRepository } from "@domain/repositories/ITaskRepository";
import type { Task } from "@domain/entities/Task";
import {
  getExecutionSegments,
  getPriorSegmentsSeconds,
} from "@domain/usecases/tasks/GetExecutionSegments";

function seg(id: string, continuesTaskId: string | null, durationSeconds = 60): Task {
  return {
    id,
    workspaceId: "ws-1",
    name: null,
    projectId: null,
    categoryId: null,
    billable: true,
    startTime: "2026-12-21T12:00:00.000Z",
    endTime: null,
    durationSeconds,
    status: "completed",
    createdAt: "2026-12-21T12:00:00.000Z",
    updatedAt: "2026-12-21T12:00:00.000Z",
    continuesTaskId,
    customValues: {},
  };
}

function repoOf(tasks: Task[]): ITaskRepository {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  return {
    save: vi.fn(),
    update: vi.fn(),
    findById: vi.fn(async (id: string) => byId.get(id) ?? null),
    findByStatus: vi.fn(async () => []),
    findByDateRange: vi.fn(async () => []),
    findLastDayWithCompletedTasks: vi.fn(async () => null),
    delete: vi.fn(),
    deleteMany: vi.fn(),
  };
}

describe("getExecutionSegments", () => {
  it("devolve os trechos do mais antigo ao mais novo", async () => {
    const a = seg("a", null);
    const b = seg("b", "a");
    const c = seg("c", "b");
    const result = await getExecutionSegments(repoOf([a, b, c]), c);
    expect(result.map((t) => t.id)).toEqual(["a", "b", "c"]);
  });

  it("sem continuesTaskId é a própria tarefa, sem consultar o repositório", async () => {
    const repo = repoOf([]);
    const result = await getExecutionSegments(repo, seg("a", null));
    expect(result.map((t) => t.id)).toEqual(["a"]);
    expect(repo.findById).not.toHaveBeenCalled();
  });

  it("para no elo que falta", async () => {
    const b = seg("b", "apagado");
    const c = seg("c", "b");
    const result = await getExecutionSegments(repoOf([b, c]), c);
    expect(result.map((t) => t.id)).toEqual(["b", "c"]);
  });

  it("termina num ciclo", async () => {
    const a = seg("a", "c");
    const b = seg("b", "a");
    const c = seg("c", "b");
    const result = await getExecutionSegments(repoOf([a, b, c]), c);
    expect(result.map((t) => t.id)).toEqual(["a", "b", "c"]);
  });
});

describe("getPriorSegmentsSeconds", () => {
  it("soma a duração dos trechos anteriores", async () => {
    const a = seg("a", null, 3 * 3600);
    const b = seg("b", "a", 1800);
    expect(await getPriorSegmentsSeconds(repoOf([a, b]), "b")).toBe(3 * 3600 + 1800);
  });

  it("é zero sem trecho anterior ou com o elo apagado", async () => {
    expect(await getPriorSegmentsSeconds(repoOf([]), null)).toBe(0);
    expect(await getPriorSegmentsSeconds(repoOf([]), "apagado")).toBe(0);
  });
});
