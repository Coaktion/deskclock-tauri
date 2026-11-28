import type { PlannedTask } from "@domain/entities/PlannedTask";
import { weekdayOptions } from "@shared/utils/weekdays";

/**
 * O que as visões do Planejamento dizem de um dia, num módulo que não é de
 * nenhuma delas: a casca guarda o filtro de dia e não pode importar uma visão
 * para saber o tipo dele.
 */

/** `"all"` ou o dia `AAAA-MM-DD` escolhido nas pílulas da Lista. */
export type DayFilter = "all" | string;

/** Domingo a sábado na escala do `Date` — o índice é o `getUTCDay()`. */
const BY_DATE_INDEX = weekdayOptions(true, 0);

function weekdayOf(dateISO: string) {
  // Meio-dia UTC: o dia da semana não escorrega para o vizinho em fuso nenhum.
  return BY_DATE_INDEX[new Date(dateISO + "T12:00:00Z").getUTCDay()];
}

/** `AAAA-MM-DD` → `"Seg"`. */
export function weekdayShort(dateISO: string): string {
  return weekdayOf(dateISO).label;
}

/** `AAAA-MM-DD` → `"sexta"`, por extenso e em minúscula, para o meio de frase. */
export function weekdayName(dateISO: string): string {
  return weekdayOf(dateISO).title.toLowerCase();
}

/** `AAAA-MM-DD` → `DD/MM`. */
export function dayMonthLabel(dateISO: string): string {
  return `${dateISO.slice(8, 10)}/${dateISO.slice(5, 7)}`;
}

/**
 * O contador do cabeçalho do dia: `concluídas/total` quando já há concluída,
 * senão só o total. `null` no dia vazio — o cabeçalho fica sem pílula, e um
 * "0" diria o mesmo que a ausência com mais ruído.
 */
export function dayCounterLabel(completed: number, total: number): string | null {
  if (total === 0) return null;
  return completed > 0 ? `${completed}/${total}` : String(total);
}

/** Quantas das tarefas do dia estão concluídas **naquele dia** — a conclusão é gravada por data. */
export function completedOn(tasks: readonly PlannedTask[], dateISO: string): number {
  return tasks.filter((t) => t.completedDates.includes(dateISO)).length;
}

/**
 * A classe de grade para os dias visíveis da semana (5 ou 7). Literal porque o
 * Tailwind lê a classe no código-fonte, e `grid-cols-${n}` montada não geraria
 * utilitário nenhum.
 */
export function dayGridColumns(dayCount: number): string {
  return dayCount === 5 ? "grid-cols-5" : "grid-cols-7";
}
