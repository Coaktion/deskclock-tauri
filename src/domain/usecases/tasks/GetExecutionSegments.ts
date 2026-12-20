import type { ITaskRepository } from "@domain/repositories/ITaskRepository";
import type { Task } from "@domain/entities/Task";

/**
 * Os trechos da execução que termina em `task`, do mais antigo ao mais novo
 * (`task` por último), seguindo `continuesTaskId` para trás.
 *
 * A cadeia para no primeiro elo que falta — trecho excluído, mesclado ou
 * descartado deixa de fazer parte dela — e num ciclo, que o app nunca grava mas
 * um banco editado à mão pode ter: sem a guarda, o laço não terminaria.
 */
export async function getExecutionSegments(repo: ITaskRepository, task: Task): Promise<Task[]> {
  const segments = [task];
  const seen = new Set([task.id]);
  let previousId = task.continuesTaskId ?? null;
  while (previousId && !seen.has(previousId)) {
    const previous = await repo.findById(previousId);
    if (!previous) break;
    segments.unshift(previous);
    seen.add(previous.id);
    previousId = previous.continuesTaskId ?? null;
  }
  return segments;
}

/**
 * Segundos já trabalhados na execução antes do trecho que continua
 * `continuesTaskId` — o que o cronômetro soma ao trecho corrente. Os trechos
 * anteriores estão todos fechados, então a duração gravada é a deles.
 */
export async function getPriorSegmentsSeconds(
  repo: ITaskRepository,
  continuesTaskId: string | null | undefined
): Promise<number> {
  if (!continuesTaskId) return 0;
  const previous = await repo.findById(continuesTaskId);
  if (!previous) return 0;
  const segments = await getExecutionSegments(repo, previous);
  return segments.reduce((sum, t) => sum + (t.durationSeconds ?? 0), 0);
}
