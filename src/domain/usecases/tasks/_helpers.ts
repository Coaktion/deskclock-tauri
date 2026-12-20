import type { Task } from "@domain/entities/Task";

export function differenceInSeconds(laterISO: string, earlierISO: string): number {
  return Math.floor((new Date(laterISO).getTime() - new Date(earlierISO).getTime()) / 1000);
}

export function effectiveDuration(task: Task, nowISO: string): number {
  const accumulated = task.durationSeconds ?? 0;
  if (task.status !== "running") return accumulated;
  const elapsed = differenceInSeconds(nowISO, task.startTime);
  return accumulated + Math.max(0, elapsed);
}

/**
 * A pausada com `endTime` tem o trecho fechado na hora da pausa (§6.1): o tempo
 * parado depois dela não foi trabalhado, e qualquer fim gravado agora devolveria
 * ao registro o intervalo falso que a pausa veio corrigir. A pausada sem
 * `endTime` é a de antes da migration 019, cujo início real se perdeu.
 */
export function isClosedPausedSegment(task: Task): boolean {
  return task.status === "paused" && task.endTime !== null;
}

/**
 * A tarefa ativa encerrada como concluída por quem precisa liberar o lugar dela
 * (iniciar outra, retomar outra).
 */
export function closeActiveTask(task: Task, nowISO: string): Task {
  return {
    ...task,
    status: "completed",
    endTime: isClosedPausedSegment(task) ? task.endTime : nowISO,
    durationSeconds: effectiveDuration(task, nowISO),
    updatedAt: nowISO,
  };
}
