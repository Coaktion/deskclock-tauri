import { describe, it, expect, vi } from "vitest";
import type { ITaskRepository } from "@domain/repositories/ITaskRepository";
import type { IPlannedTaskRepository } from "@domain/repositories/IPlannedTaskRepository";
import type { PlannedTask } from "@domain/entities/PlannedTask";
import type { Task } from "@domain/entities/Task";
import { undoTaskSwitch } from "@domain/usecases/tasks/UndoTaskSwitch";
import { localISO } from "../../../helpers/localTime";

const START_A = localISO(2026, 12, 20, 9);
const SWITCH = localISO(2026, 12, 20, 10);
const NOW = localISO(2026, 12, 20, 10, 2);

function task(id: string, overrides: Partial<Task> = {}): Task {
  return {
    id,
    workspaceId: "ws-1",
    name: `Tarefa ${id}`,
    projectId: null,
    categoryId: null,
    billable: true,
    startTime: START_A,
    endTime: null,
    durationSeconds: null,
    status: "running",
    createdAt: START_A,
    updatedAt: START_A,
    customValues: {},
    ...overrides,
  };
}

/** Repositório em memória: o desfazer lê e escreve, e a asserção é sobre o que sobrou. */
function memoryRepo(tasks: Task[]) {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const repo: ITaskRepository = {
    save: vi.fn(async (t: Task) => void byId.set(t.id, t)),
    update: vi.fn(async (t: Task) => void byId.set(t.id, t)),
    findById: vi.fn(async (id: string) => byId.get(id) ?? null),
    findByStatus: vi.fn(async () => []),
    findByDateRange: vi.fn(async () => []),
    findLastDayWithCompletedTasks: vi.fn(async () => null),
    delete: vi.fn(async (id: string) => void byId.delete(id)),
    deleteMany: vi.fn(async (ids: string[]) => ids.forEach((id) => byId.delete(id))),
  };
  return { repo, byId };
}

function plannedRepo(completedDates: string[] = []): IPlannedTaskRepository {
  return {
    findById: vi.fn(async () => ({ id: "p1", completedDates }) as unknown as PlannedTask),
    uncomplete: vi.fn(async () => {}),
  } as unknown as IPlannedTaskRepository;
}

describe("undoTaskSwitch", () => {
  it("restaura a anterior em execução, com o início original, e apaga a nova", async () => {
    const snapshot = task("a");
    const stopped = task("a", { status: "completed", endTime: SWITCH, durationSeconds: 3600 });
    const b = task("b", { startTime: SWITCH });
    const { repo, byId } = memoryRepo([stopped, b]);

    const result = await undoTaskSwitch(repo, plannedRepo(), {
      previousSnapshot: snapshot,
      newTaskId: "b",
      currentTask: b,
      plannedCompletedBySwitch: null,
      previousWasSent: false,
      nowISO: NOW,
    });

    expect(result).toEqual(snapshot);
    expect(byId.get("a")).toEqual(snapshot);
    expect(byId.has("b")).toBe(false);
    expect(repo.update).toHaveBeenCalledWith(snapshot);
  });

  it("restaura a anterior pausada como estava", async () => {
    const snapshot = task("a", { status: "paused", endTime: SWITCH, durationSeconds: 1800 });
    const stopped = { ...snapshot, status: "completed" as const };
    const b = task("b", { startTime: SWITCH });
    const { repo, byId } = memoryRepo([stopped, b]);

    await undoTaskSwitch(repo, plannedRepo(), {
      previousSnapshot: snapshot,
      newTaskId: "b",
      currentTask: b,
      plannedCompletedBySwitch: null,
      previousWasSent: false,
      nowISO: NOW,
    });

    expect(byId.get("a")?.status).toBe("paused");
    expect(byId.get("a")?.durationSeconds).toBe(1800);
  });

  it("regrava a anterior que o arredondamento alterou", async () => {
    const snapshot = task("a");
    const rounded = task("a", {
      status: "completed",
      startTime: localISO(2026, 12, 20, 8, 45),
      endTime: localISO(2026, 12, 20, 10, 15),
      durationSeconds: 5400,
    });
    const b = task("b", { startTime: SWITCH });
    const { repo, byId } = memoryRepo([rounded, b]);

    await undoTaskSwitch(repo, plannedRepo(), {
      previousSnapshot: snapshot,
      newTaskId: "b",
      currentTask: b,
      plannedCompletedBySwitch: null,
      previousWasSent: false,
      nowISO: NOW,
    });

    expect(byId.get("a")).toEqual(snapshot);
  });

  it("reinsere a anterior descartada por durar menos de 1 min", async () => {
    const snapshot = task("a", { plannedTaskId: "p1", continuesTaskId: "a0" });
    const b = task("b", { startTime: SWITCH });
    const { repo, byId } = memoryRepo([b]);

    await undoTaskSwitch(repo, plannedRepo(), {
      previousSnapshot: snapshot,
      newTaskId: "b",
      currentTask: b,
      plannedCompletedBySwitch: null,
      previousWasSent: false,
      nowISO: NOW,
    });

    expect(repo.save).toHaveBeenCalledWith(snapshot);
    expect(byId.get("a")).toEqual(snapshot);
  });

  it("apaga todos os trechos da nova quando ela foi pausada e retomada", async () => {
    const b1 = task("b1", { status: "completed", startTime: SWITCH });
    const b2 = task("b2", { continuesTaskId: "b1" });
    const { repo, byId } = memoryRepo([task("a", { status: "completed" }), b1, b2]);

    await undoTaskSwitch(repo, plannedRepo(), {
      previousSnapshot: task("a"),
      newTaskId: "b1",
      currentTask: b2,
      plannedCompletedBySwitch: null,
      previousWasSent: false,
      nowISO: NOW,
    });

    expect(repo.deleteMany).toHaveBeenCalledWith(["b1", "b2"]);
    expect(byId.has("b1") || byId.has("b2")).toBe(false);
  });

  it("reabre a planejada só quando a troca a concluiu", async () => {
    const b = task("b");
    const planned = plannedRepo();
    const { repo } = memoryRepo([task("a", { status: "completed" }), b]);

    await undoTaskSwitch(repo, planned, {
      previousSnapshot: task("a"),
      newTaskId: "b",
      currentTask: b,
      plannedCompletedBySwitch: { plannedTaskId: "p1", date: "2026-12-20" },
      previousWasSent: false,
      nowISO: NOW,
    });
    expect(planned.uncomplete).toHaveBeenCalledWith("p1", "2026-12-20");

    const untouched = plannedRepo();
    const again = memoryRepo([task("a", { status: "completed" }), b]);
    await undoTaskSwitch(again.repo, untouched, {
      previousSnapshot: task("a"),
      newTaskId: "b",
      currentTask: b,
      plannedCompletedBySwitch: null,
      previousWasSent: false,
      nowISO: NOW,
    });
    expect(untouched.uncomplete).not.toHaveBeenCalled();
  });

  it("não faz nada quando o ativo já não é a nova (parada ou outra iniciada)", async () => {
    const stoppedA = task("a", { status: "completed" });
    const c = task("c");
    const { repo, byId } = memoryRepo([stoppedA, c]);
    const planned = plannedRepo();

    const other = await undoTaskSwitch(repo, planned, {
      previousSnapshot: task("a"),
      newTaskId: "b",
      currentTask: c,
      plannedCompletedBySwitch: { plannedTaskId: "p1", date: "2026-12-20" },
      previousWasSent: false,
      nowISO: NOW,
    });
    const none = await undoTaskSwitch(repo, planned, {
      previousSnapshot: task("a"),
      newTaskId: "b",
      currentTask: null,
      plannedCompletedBySwitch: null,
      previousWasSent: false,
      nowISO: NOW,
    });

    expect(other).toBeNull();
    expect(none).toBeNull();
    expect(byId.get("a")).toEqual(stoppedA);
    expect(byId.has("c")).toBe(true);
    expect(repo.deleteMany).not.toHaveBeenCalled();
    expect(planned.uncomplete).not.toHaveBeenCalled();
  });
});

describe("undoTaskSwitch — a troca já enviou a anterior", () => {
  it("mantém o trecho enviado e continua a anterior num trecho novo, desde o fim gravado dele", async () => {
    const snapshot = task("a", { plannedTaskId: "p1", customValues: { f1: "x" } });
    const sentA = task("a", {
      status: "completed",
      endTime: SWITCH,
      durationSeconds: 3600,
      plannedTaskId: "p1",
      customValues: { f1: "x" },
    });
    const b = task("b", { startTime: SWITCH });
    const { repo, byId } = memoryRepo([sentA, b]);

    const result = await undoTaskSwitch(repo, plannedRepo(), {
      previousSnapshot: snapshot,
      newTaskId: "b",
      currentTask: b,
      plannedCompletedBySwitch: null,
      previousWasSent: true,
      nowISO: NOW,
    });

    expect(byId.get("a")).toEqual(sentA);
    expect(byId.has("b")).toBe(false);
    expect(result).toMatchObject({
      status: "running",
      startTime: SWITCH,
      endTime: null,
      continuesTaskId: "a",
      plannedTaskId: "p1",
      name: "Tarefa a",
      customValues: { f1: "x" },
    });
    expect(result!.id).not.toBe("a");
    expect(byId.get(result!.id)).toEqual(result);
  });

  it("arredondado para cima, o trecho novo começa agora, não no futuro", async () => {
    const roundedUp = task("a", {
      status: "completed",
      endTime: localISO(2026, 12, 20, 10, 15),
      durationSeconds: 4500,
    });
    const b = task("b", { startTime: SWITCH });
    const { repo, byId } = memoryRepo([roundedUp, b]);

    const result = await undoTaskSwitch(repo, plannedRepo(), {
      previousSnapshot: task("a"),
      newTaskId: "b",
      currentTask: b,
      plannedCompletedBySwitch: null,
      previousWasSent: true,
      nowISO: NOW,
    });

    expect(result).toMatchObject({ status: "running", startTime: NOW, continuesTaskId: "a" });
    expect(byId.get("a")).toEqual(roundedUp);
  });

  it("reabre a planejada pela mesma regra de sempre", async () => {
    const b = task("b");
    const planned = plannedRepo();
    const { repo } = memoryRepo([task("a", { status: "completed", endTime: SWITCH }), b]);

    await undoTaskSwitch(repo, planned, {
      previousSnapshot: task("a"),
      newTaskId: "b",
      currentTask: b,
      plannedCompletedBySwitch: { plannedTaskId: "p1", date: "2026-12-20" },
      previousWasSent: true,
      nowISO: NOW,
    });

    expect(planned.uncomplete).toHaveBeenCalledWith("p1", "2026-12-20");
  });

  it("a anterior pausada volta a ser o trecho pausado, sem trecho novo", async () => {
    const snapshot = task("a", { status: "paused", endTime: SWITCH, durationSeconds: 1800 });
    const sentA = { ...snapshot, status: "completed" as const, durationSeconds: 1800 };
    const b = task("b", { startTime: SWITCH });
    const { repo, byId } = memoryRepo([sentA, b]);

    const result = await undoTaskSwitch(repo, plannedRepo(), {
      previousSnapshot: snapshot,
      newTaskId: "b",
      currentTask: b,
      plannedCompletedBySwitch: null,
      previousWasSent: true,
      nowISO: NOW,
    });

    expect(result).toMatchObject({ id: "a", status: "paused", endTime: SWITCH });
    expect(repo.save).not.toHaveBeenCalled();
    expect([...byId.keys()]).toEqual(["a"]);
  });

  it("descartada por <1 min não foi enviada: volta pelo snapshot", async () => {
    const snapshot = task("a2", { continuesTaskId: "a1" });
    const b = task("b", { startTime: SWITCH });
    const { repo, byId } = memoryRepo([task("a1", { status: "completed" }), b]);

    const result = await undoTaskSwitch(repo, plannedRepo(), {
      previousSnapshot: snapshot,
      newTaskId: "b",
      currentTask: b,
      plannedCompletedBySwitch: null,
      previousWasSent: true,
      nowISO: NOW,
    });

    expect(result).toEqual(snapshot);
    expect(byId.get("a2")).toEqual(snapshot);
  });
});
