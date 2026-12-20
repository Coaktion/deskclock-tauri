import type { IPlannedTaskRepository } from "@domain/repositories/IPlannedTaskRepository";
import type { UUID } from "@shared/types";

/** A conclusão de uma planejada num dia. */
export interface PlannedCompletion {
  plannedTaskId: UUID;
  date: string;
}

/** A planejada está concluída em `date`? Sem vínculo, não. */
export async function isPlannedCompletedOn(
  repo: IPlannedTaskRepository,
  plannedTaskId: UUID | null | undefined,
  date: string
): Promise<boolean> {
  if (!plannedTaskId) return false;
  const planned = await repo.findById(plannedTaskId);
  return planned?.completedDates.includes(date) ?? false;
}

/**
 * Lê a conclusão antes de uma operação e devolve quem diz, depois dela, se foi
 * **ela** que concluiu. A troca de tarefa precisa saber para desfazer só o que
 * fez: as regras de parada não dizem, a conclusão que já existia antes fica, e o
 * descarte <1 min de um trecho único nem conclui.
 */
export async function watchPlannedCompletion(
  repo: IPlannedTaskRepository,
  plannedTaskId: UUID | null | undefined,
  date: string
): Promise<() => Promise<PlannedCompletion | null>> {
  const wasCompleted = await isPlannedCompletedOn(repo, plannedTaskId, date);
  return async () => {
    if (!plannedTaskId || wasCompleted) return null;
    const completed = await isPlannedCompletedOn(repo, plannedTaskId, date);
    return completed ? { plannedTaskId, date } : null;
  };
}
