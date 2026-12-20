import { describe, it, expect } from "vitest";
import type { ITaskRepository } from "@domain/repositories/ITaskRepository";
import type { Task } from "@domain/entities/Task";
import { startTask } from "@domain/usecases/tasks/StartTask";
import { pauseTask } from "@domain/usecases/tasks/PauseTask";
import { resumeTask } from "@domain/usecases/tasks/ResumeTask";
import { stopTask } from "@domain/usecases/tasks/StopTask";
import { localISO } from "../../../helpers/localTime";

/**
 * O cenário que motivou o T1, com os use cases reais e um repositório em
 * memória: antes, 9h–12h + 13h–14h aparecia como 13:00–17:00.
 */
function memoryRepo(): ITaskRepository & { all(): Task[] } {
  const rows = new Map<string, Task>();
  return {
    all: () => [...rows.values()].sort((a, b) => a.startTime.localeCompare(b.startTime)),
    save: async (t) => void rows.set(t.id, { ...t }),
    update: async (t) => {
      const current = rows.get(t.id);
      // Como o UPDATE do repositório real: origem e trecho anterior são imutáveis.
      rows.set(t.id, {
        ...t,
        plannedTaskId: current?.plannedTaskId,
        continuesTaskId: current?.continuesTaskId,
      });
    },
    findById: async (id) => (rows.has(id) ? { ...rows.get(id)! } : null),
    findByStatus: async (status) => [...rows.values()].filter((t) => t.status === status),
    findByDateRange: async () => [...rows.values()],
    findLastDayWithCompletedTasks: async () => null,
    delete: async (id) => void rows.delete(id),
    deleteMany: async (ids) => ids.forEach((id) => rows.delete(id)),
  };
}

const at = (hour: number) => localISO(2026, 12, 21, hour);

async function startAt9(repo: ITaskRepository) {
  return startTask(
    repo,
    {
      workspaceId: "ws-1",
      name: "Relatório",
      projectId: "p-1",
      categoryId: "c-1",
      billable: true,
      plannedTaskId: "pt-1",
      customValues: { f1: "x" },
    },
    at(9)
  );
}

describe("pausa com intervalo real", () => {
  it("9h–12h, pausa, retoma 13h, para 14h: dois registros com os horários que aconteceram", async () => {
    const repo = memoryRepo();
    const first = await startAt9(repo);
    await pauseTask(repo, first.id, at(12));
    const second = await resumeTask(repo, first.id, at(13));
    await stopTask(repo, second.id, at(14));

    const [a, b] = repo.all();
    expect(repo.all()).toHaveLength(2);
    expect(a).toMatchObject({
      id: first.id,
      status: "completed",
      startTime: at(9),
      endTime: at(12),
      durationSeconds: 3 * 3600,
    });
    expect(b).toMatchObject({
      status: "completed",
      startTime: at(13),
      endTime: at(14),
      durationSeconds: 3600,
      continuesTaskId: first.id,
    });
  });

  it("o trecho novo herda dados, origem e campos personalizados", async () => {
    const repo = memoryRepo();
    const first = await startAt9(repo);
    await pauseTask(repo, first.id, at(12));
    const second = await resumeTask(repo, first.id, at(13));

    expect(second).toMatchObject({
      workspaceId: "ws-1",
      name: "Relatório",
      projectId: "p-1",
      categoryId: "c-1",
      billable: true,
      plannedTaskId: "pt-1",
      customValues: { f1: "x" },
      status: "running",
      durationSeconds: 0,
      endTime: null,
    });
    expect(second.id).not.toBe(first.id);
  });

  it("retomar conclui o trecho pausado sem mexer no fim nem na duração", async () => {
    const repo = memoryRepo();
    const first = await startAt9(repo);
    await pauseTask(repo, first.id, at(12));
    await resumeTask(repo, first.id, at(13));

    expect(await repo.findById(first.id)).toMatchObject({
      status: "completed",
      endTime: at(12),
      durationSeconds: 3 * 3600,
    });
  });

  it("pausada às 12h e parada às 14h: um registro só, 09:00–12:00", async () => {
    const repo = memoryRepo();
    const first = await startAt9(repo);
    await pauseTask(repo, first.id, at(12));
    await stopTask(repo, first.id, at(14));

    expect(repo.all()).toHaveLength(1);
    expect(repo.all()[0]).toMatchObject({
      startTime: at(9),
      endTime: at(12),
      durationSeconds: 3 * 3600,
    });
  });

  it("iniciar outra com a pausada ativa a encerra na hora da pausa", async () => {
    const repo = memoryRepo();
    const first = await startAt9(repo);
    await pauseTask(repo, first.id, at(12));
    await startTask(repo, { workspaceId: "ws-1", billable: true }, at(14));

    expect(await repo.findById(first.id)).toMatchObject({
      status: "completed",
      endTime: at(12),
      durationSeconds: 3 * 3600,
    });
  });
});

describe("pausada de antes da migration 019 (sem endTime)", () => {
  const legacy = (): Task => ({
    id: "legacy",
    workspaceId: "ws-1",
    name: "Antiga",
    projectId: null,
    categoryId: null,
    billable: true,
    // O início já foi regravado para a hora da pausa — o real se perdeu.
    startTime: at(12),
    endTime: null,
    durationSeconds: 3 * 3600,
    status: "paused",
    createdAt: at(9),
    updatedAt: at(12),
    customValues: {},
  });

  it("retoma no lugar, como sempre fez", async () => {
    const repo = memoryRepo();
    await repo.save(legacy());
    const resumed = await resumeTask(repo, "legacy", at(13));

    expect(resumed).toMatchObject({ id: "legacy", status: "running", startTime: at(13) });
    expect(repo.all()).toHaveLength(1);
  });

  it("parar mantém o fim pedido", async () => {
    const repo = memoryRepo();
    await repo.save(legacy());
    const stopped = await stopTask(repo, "legacy", at(14));
    expect(stopped).toMatchObject({ endTime: at(14), durationSeconds: 3 * 3600 });
  });
});
