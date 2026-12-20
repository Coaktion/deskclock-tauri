import { useEffect, useRef, useState } from "react";
import type { Task } from "@domain/entities/Task";
import { getPriorSegmentsSeconds } from "@domain/usecases/tasks/GetExecutionSegments";
import { useRepositories } from "@presentation/contexts/RepositoriesContext";

/**
 * Segundos dos trechos anteriores da execução em curso (§6.1): retomar uma
 * pausa abre um registro novo, e o cronômetro mostra o total da execução, não
 * só o do trecho.
 *
 * O total vem do banco, porque o trecho anterior pode ter sido pausado em outra
 * janela ou antes de o app reabrir. Enquanto a leitura não volta, retomar parte
 * do que esta janela já sabia — a tarefa pausada que acabou de sair de cena —,
 * senão o cronômetro piscaria em zero a cada retomada.
 */
export function useExecutionPriorSeconds(task: Task | null): number {
  const { taskRepo } = useRepositories();
  const [prior, setPrior] = useState(0);
  const last = useRef<{ id: string; total: number } | null>(null);
  const continuesTaskId = task?.continuesTaskId ?? null;

  useEffect(() => {
    if (!continuesTaskId) {
      setPrior(0);
      return;
    }
    if (last.current?.id === continuesTaskId) setPrior(last.current.total);
    let cancelled = false;
    void getPriorSegmentsSeconds(taskRepo, continuesTaskId).then((seconds) => {
      if (!cancelled) setPrior(seconds);
    });
    return () => {
      cancelled = true;
    };
  }, [taskRepo, continuesTaskId]);

  // Lembra o total da pausada para a retomada que vier; a pausada tem o trecho
  // fechado, então a duração gravada é o que ela soma.
  useEffect(() => {
    last.current =
      task?.status === "paused"
        ? { id: task.id, total: prior + (task.durationSeconds ?? 0) }
        : null;
  }, [task, prior]);

  // Sem cadeia, zero já no render: o estado só zera no efeito, e por um render
  // a tarefa nova somaria o total da execução que acabou.
  return continuesTaskId ? prior : 0;
}
