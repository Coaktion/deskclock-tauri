import { describe, it, expect, vi } from "vitest";
import type { IPlannedTaskRepository } from "@domain/repositories/IPlannedTaskRepository";
import type { PlannedTask } from "@domain/entities/PlannedTask";
import {
  isPlannedCompletedOn,
  watchPlannedCompletion,
} from "@domain/usecases/plannedTasks/PlannedCompletion";

const DAY = "2026-12-20";

/** `completed` muda entre as leituras: é o que a operação observada faz. */
function repoReading(...completedPerRead: boolean[]): IPlannedTaskRepository {
  let read = 0;
  return {
    findById: vi.fn(async () => {
      const done = completedPerRead[Math.min(read++, completedPerRead.length - 1)];
      return { id: "p1", completedDates: done ? [DAY] : [] } as unknown as PlannedTask;
    }),
  } as unknown as IPlannedTaskRepository;
}

describe("isPlannedCompletedOn", () => {
  it("lê a conclusão do dia na planejada", async () => {
    expect(await isPlannedCompletedOn(repoReading(true), "p1", DAY)).toBe(true);
    expect(await isPlannedCompletedOn(repoReading(false), "p1", DAY)).toBe(false);
  });

  it("sem vínculo é falso, sem consultar o repositório", async () => {
    const repo = repoReading(true);
    expect(await isPlannedCompletedOn(repo, null, DAY)).toBe(false);
    expect(repo.findById).not.toHaveBeenCalled();
  });
});

describe("watchPlannedCompletion", () => {
  it("devolve a conclusão que aconteceu entre as duas leituras", async () => {
    const completedBy = await watchPlannedCompletion(repoReading(false, true), "p1", DAY);
    expect(await completedBy()).toEqual({ plannedTaskId: "p1", date: DAY });
  });

  it("a conclusão que já existia antes não é da operação", async () => {
    const completedBy = await watchPlannedCompletion(repoReading(true, true), "p1", DAY);
    expect(await completedBy()).toBeNull();
  });

  it("sem conclusão depois, nada", async () => {
    const completedBy = await watchPlannedCompletion(repoReading(false, false), "p1", DAY);
    expect(await completedBy()).toBeNull();
  });

  it("sem vínculo, nada", async () => {
    const completedBy = await watchPlannedCompletion(repoReading(true), null, DAY);
    expect(await completedBy()).toBeNull();
  });
});
