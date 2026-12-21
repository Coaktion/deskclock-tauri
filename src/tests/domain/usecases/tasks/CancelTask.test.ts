import { describe, it, expect, vi } from "vitest";
import { cancelTask } from "@domain/usecases/tasks/CancelTask";
import type { ITaskRepository } from "@domain/repositories/ITaskRepository";
import type { ITaskIntegrationLogRepository } from "@domain/repositories/ITaskIntegrationLogRepository";
import type { Task } from "@domain/entities/Task";

function seg(id: string, continuesTaskId: string | null, status: Task["status"]): Task {
  return { id, continuesTaskId, status, name: "Daily" } as unknown as Task;
}

function makeRepo(tasks: Task[]): ITaskRepository {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  return {
    save: vi.fn(),
    update: vi.fn(),
    findById: vi.fn(async (id: string) => byId.get(id) ?? null),
    findByStatus: vi.fn(async () => []),
    findByDateRange: vi.fn(async () => []),
    findLastDayWithCompletedTasks: vi.fn(async () => null),
    delete: vi.fn(async () => undefined),
    deleteMany: vi.fn(async () => undefined),
  };
}

function makeLog(sent: string[] = []): ITaskIntegrationLogRepository {
  return {
    markSent: vi.fn(),
    findSentIds: vi.fn(async () => []),
    findSentAmong: vi.fn(async (ids: string[]) => ids.filter((id) => sent.includes(id))),
  };
}

// a → b → c: pausar e retomar duas vezes; c é o trecho ativo.
const A = seg("a", null, "completed");
const B = seg("b", "a", "completed");
const C = seg("c", "b", "running");

describe("cancelTask", () => {
  it("apaga a execução inteira e devolve os snapshots do mais antigo ao ativo", async () => {
    const repo = makeRepo([A, B, C]);
    const result = await cancelTask(repo, makeLog(), "c");
    expect(repo.deleteMany).toHaveBeenCalledWith(["a", "b", "c"]);
    expect(result).toEqual([A, B, C]);
  });

  it("tarefa de um trecho só apaga só ela", async () => {
    const single = seg("x", null, "running");
    const repo = makeRepo([single]);
    expect(await cancelTask(repo, makeLog(), "x")).toEqual([single]);
    expect(repo.deleteMany).toHaveBeenCalledWith(["x"]);
  });

  it("tarefa pausada volta no snapshot como pausada", async () => {
    const paused = seg("c", "b", "paused");
    const repo = makeRepo([A, B, paused]);
    const result = await cancelTask(repo, makeLog(), "c");
    expect(result.at(-1)?.status).toBe("paused");
  });

  it("corta a cadeia depois do último trecho enviado", async () => {
    const repo = makeRepo([A, B, C]);
    const log = makeLog(["a", "b"]);
    const result = await cancelTask(repo, log, "c");
    expect(log.findSentAmong).toHaveBeenCalledWith(["a", "b", "c"]);
    expect(repo.deleteMany).toHaveBeenCalledWith(["c"]);
    expect(result).toEqual([C]);
  });

  it("enviado no meio da cadeia protege também os anteriores", async () => {
    const repo = makeRepo([A, B, C]);
    await cancelTask(repo, makeLog(["b"]), "c");
    expect(repo.deleteMany).toHaveBeenCalledWith(["c"]);
  });

  it("trecho ativo já enviado não apaga nada", async () => {
    const repo = makeRepo([A, B, C]);
    expect(await cancelTask(repo, makeLog(["c"]), "c")).toEqual([]);
    expect(repo.deleteMany).not.toHaveBeenCalled();
  });

  it("id inexistente devolve vazio sem apagar", async () => {
    const repo = makeRepo([]);
    expect(await cancelTask(repo, makeLog(), "nada")).toEqual([]);
    expect(repo.deleteMany).not.toHaveBeenCalled();
  });
});
