import { completePlannedTask } from "@domain/usecases/plannedTasks/CompletePlannedTask";
import { deleteTask } from "@domain/usecases/tasks/DeleteTask";
import { getExecutionSegments } from "@domain/usecases/tasks/GetExecutionSegments";
import { updateTask as updateTaskUC } from "@domain/usecases/tasks/UpdateTask";
import { shouldDiscardTask, computeRoundedStop } from "@domain/utils/taskStopRules";
import { useRepositories } from "@presentation/contexts/RepositoriesContext";
import { useAutoSync } from "@presentation/contexts/AutoSyncContext";
import type { ConfigContextValue } from "@shared/types/appConfig";
import type { Task } from "@domain/entities/Task";
import { OVERLAY_EVENTS } from "@shared/types/overlayEvents";
import { notifyTasksChanged } from "@shared/utils/taskSync";
import { todayISO } from "@shared/utils/time";
import { showToast } from "@shared/utils/toast";
import { emit } from "@tauri-apps/api/event";
import { useCallback } from "react";

/** O que o envio automático por tarefa fez — a troca de tarefa o leva ao toast dela. */
export interface SyncOutcome {
  /** Integrações que receberam algo. */
  sentTo: string[];
  /** Erros e avisos, já em texto de toast. */
  problems: string[];
}

const NOTHING_SENT: SyncOutcome = { sentTo: [], problems: [] };

export interface StopRulesOptions {
  /** Não aguarda o envio automático — a promessa resolve com o registro final gravado. */
  syncInBackground?: boolean;
  /**
   * Recebe o resultado do envio automático, quando ele roda (só ao concluir),
   * e **cala os toasts da parada** — os do envio e o do descarte <1 min: quem
   * pede anuncia tudo no próprio toast. É o caso da troca com desfazer — a
   * janela de toast mostra uma mensagem só, e a da parada seria trocada pela da
   * troca logo depois (os erros apareceriam duas vezes, ou sumiriam). O
   * descarte quem pede deduz do retorno de `applyStopRules`.
   */
  onSynced?: (outcome: SyncOutcome) => void;
}

export function usePostStopLogic(config: ConfigContextValue, triggerReload: () => void) {
  const { taskRepo, plannedTaskRepo } = useRepositories();
  const { runPerTask } = useAutoSync();
  const autoSyncTask = useCallback(
    async (segments: Task[], quiet: boolean): Promise<SyncOutcome> => {
      if (!config.isLoaded) return NOTHING_SENT;
      const results = await runPerTask(segments);
      triggerReload();
      const errors = results.filter((r) => r.error);
      const sent = results.filter((r) => !r.error && r.count > 0);
      const warnings = results.filter((r) => !r.error && r.warning);
      const outcome: SyncOutcome = {
        sentTo: sent.map((r) => r.integration),
        problems: [...errors.map((r) => r.error!.message), ...warnings.map((r) => r.warning!)],
      };
      if (quiet) return outcome;

      for (const r of errors) await showToast("error", r.error!.message);

      if (errors.length === 0) {
        const sentLabel = sent.map((r) => r.integration).join(" e ");
        const warningText = warnings.map((r) => r.warning!).join(" ");
        if (sent.length > 0 && warnings.length === 0) {
          await showToast("success", `Tarefa enviada para ${sentLabel}`);
        } else if (sent.length > 0 && warnings.length > 0) {
          await showToast("warning", `Tarefa enviada para ${sentLabel}. ${warningText}`);
        } else if (warnings.length > 0) {
          await showToast("warning", warningText);
        }
      }
      return outcome;
    },
    [config, runPerTask, triggerReload]
  );

  const completePlannedIfNeeded = useCallback(
    async (plannedTaskId: string | null | undefined) => {
      if (!plannedTaskId) return;
      await completePlannedTask(plannedTaskRepo, plannedTaskId, todayISO());
      await emit(OVERLAY_EVENTS.PLANNED_TASKS_CHANGED, {});
    },
    [plannedTaskRepo]
  );

  // Aplica as regras pós-stop à execução que termina em `task` — os trechos que
  // a pausa separou (§6.1). Descarte (<1 min) e arredondamento agem só no último
  // trecho; os anteriores foram fechados pelo retomar e valem como estão. A
  // planejada é concluída uma vez, e o envio automático leva a execução inteira.
  // Retorna o trecho final (possivelmente arredondado) ou, se ele foi descartado,
  // o mais recente que sobrou; null só quando não sobra nada.
  const applyStopRules = useCallback(
    async (
      task: Task,
      plannedTaskId: string | null | undefined,
      completed: boolean,
      options: StopRulesOptions = {}
    ): Promise<Task | null> => {
      const quiet = !!options.onSynced;
      const segments = await getExecutionSegments(taskRepo, task);
      const previous = segments.slice(0, -1);
      const duration = task.durationSeconds ?? 0;

      let finalTask = task;
      const discarded = shouldDiscardTask(duration, config.get("discardTasksUnderOneMinute"));
      if (discarded) {
        // Só o último trecho: os anteriores ficam (o `cancelTask` apagaria a execução).
        await deleteTask(taskRepo, task.id);
        triggerReload();
        // O descarte apaga um registro que o `stopTask` já gravou como concluído
        // — e o TASK_STOPPED já fez a aba "Executadas" recarregar e mostrá-lo.
        // Sem este aviso, a linha fica na tela de uma tarefa que não existe mais.
        await notifyTasksChanged();
        if (previous.length === 0) {
          if (!quiet) await showToast("info", "Tarefa descartada (menos de 1 minuto)");
          return null;
        }
        if (!quiet) await showToast("info", "Último trecho descartado (menos de 1 minuto)");
        finalTask = previous[previous.length - 1];
      } else {
        const rounded = computeRoundedStop(
          task.startTime,
          duration,
          config.get("roundingEnabled"),
          config.get("roundingSlots"),
          config.get("roundingTolerance")
        );
        if (rounded !== null) {
          finalTask = await updateTaskUC(taskRepo, task.id, rounded, task.updatedAt);
          triggerReload();
        }

        // O `triggerReload` só alcança quem vive no contexto desta janela (a tela
        // de Tarefas). Lançamento manual e Histórico se atualizam por evento, e
        // parar uma tarefa era a única mutação de registro que nunca emitia
        // TASKS_CHANGED: com uma tarefa avulsa nem o PLANNED_TASKS_CHANGED saía, e
        // a tela aberta ficava sem sinal nenhum. Vai **depois** do arredondamento
        // para que quem recarregar leia a duração final, e antes do envio
        // automático para que o registro apareça sem esperar rede.
        await notifyTasksChanged();
      }

      if (completed) {
        // O vínculo atravessa janelas e eventos de mão em mão (§4.1), e quem
        // esquecer de repassá-lo deixaria a planejada pendente em silêncio. Aqui
        // `null` explícito também cai na tarefa, ao contrário do que vale no
        // evento entre janelas: o vínculo gravado é imutável e é a verdade.
        await completePlannedIfNeeded(plannedTaskId ?? task.plannedTaskId);
        const toSend = discarded ? previous : [...previous, finalTask];
        const sync = autoSyncTask(toSend, quiet).then((outcome) => options.onSynced?.(outcome));
        if (options.syncInBackground) {
          // Quem pediu (a API local) responde com o registro já final; o envio
          // depende de rede e estouraria o prazo da requisição. Os toasts saem
          // do mesmo jeito, só depois — a não ser que quem pediu os tenha calado
          // com `onSynced`.
          void sync.catch((error) => {
            console.error("[post-stop] envio automático falhou", error);
          });
        } else {
          await sync;
        }
      }

      return finalTask;
    },
    [config, taskRepo, triggerReload, completePlannedIfNeeded, autoSyncTask]
  );

  return { applyStopRules };
}
