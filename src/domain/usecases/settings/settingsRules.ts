import { ALL_ROUNDING_SLOTS, type RoundingSlot } from "@shared/utils/roundDuration";

/**
 * As faixas e as opções que os controles de Configurações oferecem. Moram aqui,
 * e não em cada aba, porque a API local grava as mesmas chaves e precisa recusar
 * o que a tela nem deixa escolher.
 */

export interface NumberRange {
  min: number;
  max: number;
}

/** "Meta diária (horas)" e "Meta semanal (horas)" da aba Geral. */
export const DAILY_GOAL_RANGE: NumberRange = { min: 1, max: 24 };
export const WEEKLY_GOAL_RANGE: NumberRange = { min: 1, max: 168 };

/** "HH:MM" em 24h — a forma que o campo de hora da tela grava. */
export function isHHMM(value: unknown): value is string {
  return typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

/**
 * A jornada que a tela e a API recusam: o fim precisa vir depois do início. A
 * jornada que vira a meia-noite fica de fora de propósito — as lacunas do
 * Lançamento Manual são do dia selecionado, e uma jornada que termina no dia
 * seguinte não teria onde delimitá-las.
 */
export function workdayRangeError(start: string, end: string): string | null {
  return end > start ? null : "O fim da jornada deve ser depois do início.";
}

/**
 * Dias da jornada: inteiros da escala do `Date` (0=Dom … 6=Sáb), sem repetição
 * e ao menos um — sem dia nenhum o aviso de "nada rodando" calaria para sempre
 * sem que a tela dissesse por quê; quem não o quer desliga o aviso.
 */
export function isWorkdayDays(value: unknown): value is number[] {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    new Set(value).size === value.length &&
    value.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)
  );
}

/** Liga ou desliga um dia da jornada, em ordem crescente; o último não sai. */
export function toggleWorkdayDay(days: number[], day: number): number[] {
  if (!days.includes(day)) return [...days, day].sort((a, b) => a - b);
  return days.length === 1 ? days : days.filter((d) => d !== day);
}

/** "Avisar depois de N horas" do timer rodando há muito tempo. */
export const LONG_TIMER_REMINDER_RANGE: NumberRange = { min: 1, max: 12 };

/** "Avisar depois de N minutos" sem nada rodando na jornada. */
export const IDLE_REMINDER_RANGE: NumberRange = { min: 5, max: 240 };

/** "Opacidade em repouso" da aba Overlay, em %. */
export const OVERLAY_OPACITY_RANGE: NumberRange = { min: 20, max: 100 };

/** As fichas de "Tolerância" do arredondamento, em minutos. */
export const ROUNDING_TOLERANCE_OPTIONS = [0, 1, 2, 5, 10, 15] as const;

/** Inteiro dentro da faixa — o que o campo numérico aceita ao perder o foco. */
export function isIntegerInRange(value: unknown, range: NumberRange): value is number {
  return (
    typeof value === "number" && Number.isInteger(value) && value >= range.min && value <= range.max
  );
}

export function isRoundingSlot(value: unknown): value is RoundingSlot {
  return ALL_ROUNDING_SLOTS.includes(value as RoundingSlot);
}

/** Liga ou desliga um slot, mantendo a lista em ordem crescente, como a ficha da tela. */
export function toggleRoundingSlot(slots: RoundingSlot[], slot: RoundingSlot): RoundingSlot[] {
  return slots.includes(slot)
    ? slots.filter((s) => s !== slot)
    : ([...slots, slot].sort((a, b) => a - b) as RoundingSlot[]);
}

/** A lista que a tela gravaria: sem repetição e em ordem crescente. */
export function normalizeRoundingSlots(slots: RoundingSlot[]): RoundingSlot[] {
  return [...new Set(slots)].sort((a, b) => a - b);
}
