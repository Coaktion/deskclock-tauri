import type { ITaskRepository } from "@domain/repositories/ITaskRepository";
import type { Task } from "@domain/entities/Task";
import { DomainError } from "@shared/errors";
import { generateUUID } from "@shared/utils/uuid";
import { closeActiveTask, isClosedPausedSegment } from "./_helpers";

/**
 * Retomar abre um registro novo, que continua o trecho pausado (§6.1).
 *
 * O trecho pausado vira concluído **sem regra de parada nenhuma** — descarte,
 * arredondamento, conclusão da planejada e envio ficam para o Parar final, que
 * trata a execução inteira (`continuesTaskId`). Devolve o registro novo.
 *
 * Pausada sem `endTime` é de antes da migration 019: o `startTime` dela já foi
 * regravado para a hora da pausa e o início real se perdeu. Não há horário a
 * recuperar, então ela retoma no lugar, como sempre fez.
 */
export async function resumeTask(repo: ITaskRepository, id: string, nowISO: string): Promise<Task> {
  const task = await repo.findById(id);
  if (!task) throw new DomainError(`Task ${id} not found`);
  if (task.status !== "paused") throw new DomainError(`Task ${id} is not paused`);

  const running = await repo.findByStatus("running");
  await Promise.all(running.map((t) => repo.update(closeActiveTask(t, nowISO))));

  if (!isClosedPausedSegment(task)) {
    const resumed: Task = { ...task, status: "running", startTime: nowISO, updatedAt: nowISO };
    await repo.update(resumed);
    return resumed;
  }

  await repo.update({ ...task, status: "completed", updatedAt: nowISO });
  const next: Task = {
    id: generateUUID(),
    workspaceId: task.workspaceId,
    name: task.name,
    projectId: task.projectId,
    categoryId: task.categoryId,
    billable: task.billable,
    startTime: nowISO,
    endTime: null,
    durationSeconds: 0,
    status: "running",
    createdAt: nowISO,
    updatedAt: nowISO,
    plannedTaskId: task.plannedTaskId ?? null,
    continuesTaskId: task.id,
    customValues: { ...task.customValues },
  };
  await repo.save(next);
  return next;
}
