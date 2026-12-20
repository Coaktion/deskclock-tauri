import type { Task } from "@domain/entities/Task";
import type { AutoSyncResult } from "@domain/integrations/ISyncStrategy";
import type { ITaskSender } from "@domain/integrations/ITaskSender";
import type { ITaskIntegrationLogRepository } from "@domain/repositories/ITaskIntegrationLogRepository";
import {
  formatMissingFields,
  type TaskValidationResult,
} from "@domain/integrations/taskValidation";
import { taskSendFeedback } from "./runDailyTemplate";

export interface PerTaskTemplateDeps {
  integrationName: string;
  integrationLabel: string;
  logKey: string;
  logRepo: ITaskIntegrationLogRepository;
  workspaceId: string;
  validate: (task: Task) => TaskValidationResult;
  createSender: () => Promise<ITaskSender> | ITaskSender;
  /** Chamado quando ao menos um trecho subiu — é onde o timestamp do último envio avança. */
  onSent: () => Promise<void>;
}

/**
 * Envio por tarefa de uma execução inteira — os trechos que a pausa separou
 * (§6.1) —, um registro por trecho, para os destinos que gravam o intervalo
 * (Sheets e Clockify).
 *
 * Trecho já marcado no log é pulado: o envio diário pode ter rodado durante a
 * pausa, e no Clockify reenviar duplicaria a entrada. Com um trecho só, o
 * resultado é o mesmo de sempre.
 */
export async function runPerTaskSegments(
  deps: PerTaskTemplateDeps,
  segments: Task[]
): Promise<AutoSyncResult> {
  const name = deps.integrationName;
  // Trecho de outro workspace sai sem aviso: nada deveria ter subido.
  const own = segments.filter((t) => t.workspaceId === deps.workspaceId);
  if (own.length === 0) return { integration: name, count: 0 };
  try {
    const starts = own.map((t) => t.startTime).sort();
    const sentIds = new Set(
      await deps.logRepo.findSentIds(deps.logKey, starts[0], starts[starts.length - 1])
    );
    const pending = own.filter((t) => !sentIds.has(t.id));
    if (pending.length === 0) return { integration: name, count: 0 };

    const checked = pending.map((task) => ({ task, result: deps.validate(task) }));
    const valid = checked.filter((c) => c.result.ok).map((c) => c.task);
    const invalid = checked.find((c) => !c.result.ok)?.result;
    const invalidWarning = invalid
      ? `Tarefa não enviada ao ${deps.integrationLabel}: faltam ${formatMissingFields(invalid.missing)}.`
      : undefined;
    if (valid.length === 0) return { integration: name, count: 0, warning: invalidWarning };

    const sender = await deps.createSender();
    const outcome = await sender.send(valid);
    const validIds = new Set(valid.map((t) => t.id));
    const sent = outcome.sentTaskIds.filter((id) => validIds.has(id));
    if (sent.length === 0) {
      return { integration: name, count: 0, ...taskSendFeedback(deps.integrationLabel, outcome) };
    }

    await deps.logRepo.markSent(sent, deps.logKey);
    await deps.onSent();
    const partial = outcome.refused.length + outcome.failed.length > 0;
    const feedback = partial ? taskSendFeedback(deps.integrationLabel, outcome) : {};
    const warning = [invalidWarning, feedback.warning].filter(Boolean).join(" ") || undefined;
    return {
      integration: name,
      count: sent.length,
      ...(warning ? { warning } : {}),
      ...(feedback.error ? { error: feedback.error } : {}),
    };
  } catch (err) {
    return {
      integration: name,
      count: 0,
      error: err instanceof Error ? err : new Error(String(err)),
    };
  }
}
