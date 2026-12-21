import type { ITaskRepository } from "@domain/repositories/ITaskRepository";
import type { ITaskIntegrationLogRepository } from "@domain/repositories/ITaskIntegrationLogRepository";
import type { Task } from "@domain/entities/Task";
import type { UUID } from "@shared/types";
import { getExecutionSegments } from "./GetExecutionSegments";

/**
 * Cancela a execução que termina em `id`: apaga todos os trechos da cadeia
 * `continuesTaskId` (§6.1) — pausar e retomar não pode transformar "cancelar"
 * em "apagar só o último pedaço".
 *
 * O que já foi enviado nunca é apagado: a cadeia é cortada no último trecho
 * presente no `task_integration_log`, e só os mais novos que ele saem — os mais
 * antigos foram enviados junto com ele. É o caso do desfazer de uma troca
 * enviada, que encadeia um trecho novo no registro enviado. Se o próprio trecho
 * ativo já foi enviado, nada é apagado.
 *
 * Devolve os snapshots apagados, do mais antigo ao mais novo, para o desfazer
 * reinseri-los com `restoreTasks`. O `findById` já hidrata os `customValues`.
 */
export async function cancelTask(
  taskRepo: ITaskRepository,
  logRepo: ITaskIntegrationLogRepository,
  id: UUID
): Promise<Task[]> {
  const task = await taskRepo.findById(id);
  if (!task) return [];
  const segments = await getExecutionSegments(taskRepo, task);
  const sent = new Set(await logRepo.findSentAmong(segments.map((s) => s.id)));
  const lastSent = segments.map((s) => sent.has(s.id)).lastIndexOf(true);
  const toDelete = segments.slice(lastSent + 1);
  if (toDelete.length > 0) await taskRepo.deleteMany(toDelete.map((s) => s.id));
  return toDelete;
}
