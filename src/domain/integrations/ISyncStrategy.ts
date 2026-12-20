import type { Task } from "@domain/entities/Task";

export interface AutoSyncResult {
  integration: string;
  count: number;
  warning?: string;
  error?: Error;
}

export interface ISyncStrategy {
  readonly integrationName: string;
  isPerTaskEnabled(): boolean;
  isDailyEnabled(): boolean;
  /**
   * Envio por tarefa de uma execução: os trechos que a pausa separou (§6.1), do
   * mais antigo ao mais novo. Uma execução sem pausa é a lista de um item.
   */
  runPerTask(segments: Task[]): Promise<AutoSyncResult>;
  runDaily(endDateISO: string): Promise<AutoSyncResult>;
}
