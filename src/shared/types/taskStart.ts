import type { CustomValues } from "@domain/entities/CustomField";

/**
 * O que inicia uma tarefa — o formato único que a janela principal
 * (`RunningTaskContext`), o popup e o pedido de troca entre janelas
 * (`TASK_SWITCH_REQUESTED`) compartilham. Copiado, um campo novo chegaria só a
 * um deles: o pedido do popup já tinha nascido sem `startTime`.
 */
export interface TaskStartInput {
  /** Ausente = workspace ativo. Só a API local e o popup informam outro. */
  workspaceId?: string;
  name?: string | null;
  projectId?: string | null;
  categoryId?: string | null;
  billable: boolean;
  startTime?: string;
  plannedTaskId?: string | null;
  /** Quem inicia a partir de uma tarefa existente (planejada, entrada de hoje,
   *  sugestão do omnibox) precisa repassá-los: eles entram na chave de
   *  agrupamento (§6.3) e omiti-los criaria um grupo à parte. */
  customValues?: CustomValues;
}
