import type { Task } from "@domain/entities/Task";
// A união é do primitivo que a desenha, e é de lá que ela vem — tela importando
// primitivo é a direção permitida, e o tipo é apagado na compilação, então não
// há ciclo a temer (o `ExecutionDot` não importa nada daqui).
import type { RowExecution } from "@presentation/components/ui/ExecutionDot";

/**
 * O ▶ nunca some quando há tarefa em execução, e diz o que vai fazer. Com
 * **outra** tarefa ativa ele troca (§6.1: conclui a ativa e inicia esta, com
 * desfazer); só a linha da **própria** execução fica desabilitada — iniciar a
 * "Daily" e voltar o cursor para o ▶ dela tem de dizer que é aquela que está
 * rodando.
 *
 * A redação mora aqui porque são seis call sites em quatro telas mais o popup:
 * copiada, a próxima já nasceria divergente.
 */
export type PlayBlock = "none" | "self" | "other";

export const PLAY_SWITCH_TITLE = "Trocar para esta tarefa";
export const PLAY_SELF_TITLE = "Esta tarefa já está em execução";

/**
 * Compara a linha com a execução em curso pela chave que **aquela tela** tem: o
 * id da planejada nas listas de planejamento, o `taskGroupKey` (§6.3) nas
 * Entradas e nas Executadas, onde a tarefa em execução é outro registro e não há
 * id ligando os dois.
 *
 * Nas duas últimas, portanto, `self` significa "há uma execução com esta mesma
 * chave", não "é este registro" — que é a mesma leitura que o "Repetir tarefa"
 * já faz para decidir o que repetir.
 */
export function resolvePlayBlock(runningKey: string | null, rowKey: string): PlayBlock {
  if (!runningKey) return "none";
  return runningKey === rowKey ? "self" : "other";
}

/**
 * Mora ao lado do `resolvePlayBlock` porque lê o **mesmo** `self` — e pelo mesmo
 * argumento do cabeçalho: a leitura vai para as listas de planejamento e as de
 * entradas, e copiada a próxima já nasceria discordando sobre o que "pausada"
 * quer dizer.
 */
export function executionOf(block: PlayBlock, runningTask: Task | null): RowExecution | undefined {
  if (block !== "self" || !runningTask) return undefined;
  if (runningTask.status === "running") return "running";
  // `TaskStatus` tem um terceiro membro. Concluída não ocupa o lugar da execução
  // em curso — e se ocupasse, não seria pausa: realce nenhum é a leitura honesta,
  // e um `else` a chamaria de pausada calado.
  return runningTask.status === "paused" ? "paused" : undefined;
}

/** O rótulo em repouso muda por tela ("Iniciar", "Repetir tarefa"); o da troca e o bloqueio, não. */
export function playTitle(block: PlayBlock, idleTitle = "Iniciar"): string {
  if (block === "self") return PLAY_SELF_TITLE;
  if (block === "other") return PLAY_SWITCH_TITLE;
  return idleTitle;
}

/** Só a própria execução bloqueia: com outra ativa, o ▶ troca. */
export function isPlayBlocked(block: PlayBlock): boolean {
  return block === "self";
}
