import type { PlannedTask } from "@domain/entities/PlannedTask";
import { runningPlannedTaskId } from "@domain/utils/plannedLink";
import { executionOf, resolvePlayBlock, type PlayBlock } from "@presentation/components/playAction";
import type { RowExecution } from "@presentation/components/ui";
import { useRunningTask } from "@presentation/hooks/useRunningTask";
import { useTaskSwitch } from "@presentation/hooks/useTaskSwitch";

export interface PlannedPlayState {
  playBlock: PlayBlock;
  execution: RowExecution | undefined;
}

/**
 * O ▶ das visões do Planejamento e o realce de quem está em execução. Mora num
 * hook porque a Lista e o Kanban liam a execução em curso cada um à sua cópia.
 *
 * `onStarted` é o `reload` da semana: iniciar grava o vínculo da execução na
 * planejada, e a tela precisa relê-la. Com outra tarefa ativa, o ▶ troca
 * (`useTaskSwitch`); o da própria execução não faz nada.
 */
export function usePlannedPlay(onStarted: () => Promise<void> | void) {
  const { runningTask, activePlannedTaskId } = useRunningTask();
  const { switchTask } = useTaskSwitch();
  const runningPlannedId = runningPlannedTaskId(activePlannedTaskId, runningTask);

  async function play(task: PlannedTask) {
    if (runningPlannedId === task.id) return;
    await switchTask({
      name: task.name,
      projectId: task.projectId,
      categoryId: task.categoryId,
      billable: task.billable,
      plannedTaskId: task.id,
      customValues: task.customValues,
    });
    await onStarted();
  }

  /**
   * A mesma leitura serve ao ▶ e ao realce: separadas, uma linha poderia
   * bloquear o play sem se acender.
   */
  function playStateOf(taskId: string): PlannedPlayState {
    const playBlock = resolvePlayBlock(runningPlannedId, taskId);
    return { playBlock, execution: executionOf(playBlock, runningTask) };
  }

  return { play, playStateOf };
}
