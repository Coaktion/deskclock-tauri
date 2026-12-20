import type { ITaskRepository } from "@domain/repositories/ITaskRepository";
import type { Task } from "@domain/entities/Task";
import { DomainError } from "@shared/errors";
import { differenceInSeconds } from "./_helpers";

/**
 * Pausar fecha o trecho: o registro guarda o intervalo que aconteceu, de
 * `startTime` até a pausa. Antes o `startTime` era regravado para a hora da
 * pausa, e 9h–12h + 13h–14h aparecia como 13:00–17:00 — a duração certa num
 * intervalo que não existiu (§6.1).
 */
export async function pauseTask(repo: ITaskRepository, id: string, nowISO: string): Promise<Task> {
  const task = await repo.findById(id);
  if (!task) throw new DomainError(`Task ${id} not found`);
  if (task.status !== "running") throw new DomainError(`Task ${id} is not running`);

  const elapsed = differenceInSeconds(nowISO, task.startTime);
  const updated: Task = {
    ...task,
    status: "paused",
    endTime: nowISO,
    durationSeconds: (task.durationSeconds ?? 0) + Math.max(0, elapsed),
    updatedAt: nowISO,
  };
  await repo.update(updated);
  return updated;
}
