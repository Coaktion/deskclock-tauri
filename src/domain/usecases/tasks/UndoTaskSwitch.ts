import type { IPlannedTaskRepository } from "@domain/repositories/IPlannedTaskRepository";
import type { ITaskRepository } from "@domain/repositories/ITaskRepository";
import type { Task } from "@domain/entities/Task";
import type { PlannedCompletion } from "@domain/usecases/plannedTasks/PlannedCompletion";
import type { UUID } from "@shared/types";
import { getExecutionSegments } from "./GetExecutionSegments";
import { continuationOf } from "./_helpers";

export interface UndoTaskSwitchInput {
  /** A tarefa anterior como estava antes de a troca pará-la (em execução ou pausada). */
  previousSnapshot: Task;
  /** O registro que a troca criou. */
  newTaskId: UUID;
  /** O que está ativo agora — o desfazer só vale se ainda for a execução da nova. */
  currentTask: Task | null;
  /** Só a conclusão que a troca fez: a que já existia antes fica. */
  plannedCompletedBySwitch: PlannedCompletion | null;
  /** O envio automático da troca mandou algo para alguma integração. */
  previousWasSent: boolean;
  nowISO: string;
}

/**
 * A anterior de volta. Sem envio, o snapshot regrava o registro — arredondado
 * ainda existe (update), descartado por <1 min não (save com o mesmo id, que
 * reconecta os vínculos de fora) —, e a troca some como se não tivesse havido.
 *
 * Com envio, o registro enviado fica como está: regravá-lo com o mesmo id o
 * deixaria marcado como enviado no `task_integration_log`, e no Parar final
 * Sheets e Clockify o pulariam — a duração final nunca sairia. Em execução, a
 * anterior continua num trecho novo desde o fim gravado do enviado (o mesmo
 * encadeamento do retomar, §6.1), e o cronômetro soma a cadeia desde o início
 * original. O fim gravado é o arredondado: arredondado para cima ele está no
 * futuro, e o trecho novo nasceria adiante do relógio — parar antes gravaria fim
 * antes do início. Por isso o início é o menor entre ele e agora, e a
 * sobreposição com o enviado (do instante real até o fim arredondado) fica
 * aceita: é o arredondamento que o usuário configurou.
 *
 * Pausada, ela volta a ser o trecho pausado que era: pausa não tem tempo
 * correndo, então não há trecho novo a abrir — o retomar abre.
 */
async function restorePrevious(repo: ITaskRepository, input: UndoTaskSwitchInput): Promise<Task> {
  const { previousSnapshot, previousWasSent, nowISO } = input;
  const stored = await repo.findById(previousSnapshot.id);
  if (!stored) {
    // Descartada: o descarte tira o registro do que é enviado.
    await repo.save(previousSnapshot);
    return previousSnapshot;
  }
  if (!previousWasSent) {
    await repo.update(previousSnapshot);
    return previousSnapshot;
  }
  if (previousSnapshot.status === "paused") {
    const paused: Task = { ...stored, status: "paused", updatedAt: nowISO };
    await repo.update(paused);
    return paused;
  }
  const end = stored.endTime ?? nowISO;
  const start = new Date(end).getTime() <= new Date(nowISO).getTime() ? end : nowISO;
  const next = continuationOf(stored, start, nowISO);
  await repo.save(next);
  return next;
}

/**
 * Desfaz a troca de tarefa: apaga a nova — a execução inteira, porque pausar e
 * retomar a nova antes de desfazer a transforma numa cadeia de trechos (§6.1) —
 * e devolve a anterior à execução (`restorePrevious`). Reabre a planejada só se
 * foi a troca que a concluiu. O envio automático que a troca disparou não é
 * desfeito: ele já saiu do app.
 *
 * Devolve null, sem tocar em nada, quando o que está ativo já não é a nova —
 * alguém parou ou iniciou outra depois da troca, e restaurar a anterior
 * deixaria duas tarefas em execução. Idempotente na segunda entrega do evento:
 * a nova já apagada faz a guarda recusar.
 */
export async function undoTaskSwitch(
  taskRepo: ITaskRepository,
  plannedTaskRepo: IPlannedTaskRepository,
  input: UndoTaskSwitchInput
): Promise<Task | null> {
  const { newTaskId, currentTask, plannedCompletedBySwitch } = input;
  if (!currentTask) return null;
  const segments = await getExecutionSegments(taskRepo, currentTask);
  if (!segments.some((s) => s.id === newTaskId)) return null;

  await taskRepo.deleteMany(segments.map((s) => s.id));
  const restored = await restorePrevious(taskRepo, input);

  if (plannedCompletedBySwitch) {
    await plannedTaskRepo.uncomplete(
      plannedCompletedBySwitch.plannedTaskId,
      plannedCompletedBySwitch.date
    );
  }
  return restored;
}
