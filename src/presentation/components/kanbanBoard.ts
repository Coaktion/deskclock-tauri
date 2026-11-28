import type { PlannedTask } from "@domain/entities/PlannedTask";
import { weekdayName } from "@presentation/components/planningDay";

/**
 * As regras do arraste do Kanban, sem React: quem arrasta, para onde vai e
 * onde cai na coluna. Decisão 3 da spec `planejamento-kanban-alocacao.md`.
 */

export const DRAG_HINT = {
  movable: "Arraste para outro dia",
  recurring: "Recorrente: para mudar os dias, edite a tarefa",
  period: "Período: para mudar as datas, edite a tarefa",
  completed: "Concluída: desmarque para mover",
} as const;

export interface KanbanDragRule {
  draggable: boolean;
  /** O `title` do card — diz o gesto quando ele existe e o porquê quando não. */
  hint: string;
}

/**
 * Só a data única arrasta: a recorrente e o período não têm um dia que seja só
 * daquela ocorrência, e mudar um mexeria em todos. A concluída também não — a
 * conclusão é gravada **por data**, e levá-la para outro dia a perderia calada.
 */
export function kanbanDragRule(task: PlannedTask, dateISO: string): KanbanDragRule {
  if (task.scheduleType === "recurring") return { draggable: false, hint: DRAG_HINT.recurring };
  if (task.scheduleType === "period") return { draggable: false, hint: DRAG_HINT.period };
  if (task.completedDates.includes(dateISO)) {
    return { draggable: false, hint: DRAG_HINT.completed };
  }
  return { draggable: true, hint: DRAG_HINT.movable };
}

/** O dia para onde a tarefa vai, ou `null` quando soltar não muda nada. */
export function kanbanDropTarget(fromDay: string, overDay: string | null): string | null {
  return overDay && overDay !== fromDay ? overDay : null;
}

/**
 * Em que posição da coluna de destino a tarefa vai aparecer. A coluna é a
 * ordem da semana (`sort_order, created_at`) filtrada pelo dia, e mudar a data
 * não mexe nessa ordem — então ela cai depois de quem a precede na semana.
 *
 * `orderedIds` é a semana inteira na ordem da tela; `columnIds`, a coluna.
 */
export function kanbanInsertionIndex(
  orderedIds: readonly string[],
  columnIds: readonly string[],
  draggedId: string
): number {
  const rank = new Map(orderedIds.map((id, i) => [id, i]));
  const draggedRank = rank.get(draggedId);
  const others = columnIds.filter((id) => id !== draggedId);
  if (draggedRank === undefined) return others.length;
  return others.filter((id) => (rank.get(id) ?? Infinity) < draggedRank).length;
}

/** O que o espaço deixado na origem diz enquanto a tarefa está sobre outro dia. */
export function movingLabel(targetDay: string): string {
  return `Movendo para ${weekdayName(targetDay)}…`;
}

/**
 * O id do card para o `@dnd-kit`. A recorrente aparece em várias colunas com o
 * mesmo id de tarefa, e o id do arrastável precisa ser único na tela.
 */
export function kanbanCardId(dateISO: string, taskId: string): string {
  return `${dateISO}|${taskId}`;
}

/**
 * As colunas do quadro, com largura mínima: com o fim de semana ligado, sete
 * colunas divididas na largura da janela ficavam estreitas demais para o card,
 * e o quadro passa a rolar na horizontal. O mínimo (172 px) é a coluna do
 * `kanban.dc.html` — ~170 px nas cinco colunas do desenho. Literal porque o
 * Tailwind lê a classe no código-fonte; montada, não geraria utilitário nenhum.
 */
export function kanbanGridColumns(dayCount: number): string {
  return dayCount === 5
    ? "grid-cols-[repeat(5,minmax(172px,1fr))]"
    : "grid-cols-[repeat(7,minmax(172px,1fr))]";
}
