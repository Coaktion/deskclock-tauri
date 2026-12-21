import type { Task } from "@domain/entities/Task";
import { hhmmOf, intervalOf, localMs, type TimeRange } from "@domain/usecases/tasks/DayTimeline";

/**
 * A faixa do dia do Lançamento Manual (T7): a régua horizontal onde os
 * apontamentos são blocos e as lacunas são o que se seleciona para lançar.
 * Aqui mora só a conta — extensão, marcas, posição ↔ horário e o encaixe da
 * seleção —; o arraste e o desenho são da apresentação.
 */

export type { TimeRange };

/** O passo em que o arraste encaixa, decidido pelo usuário (T7). */
export const STRIP_STEP_MINUTES = 15;

const HOUR_MS = 3_600_000;

function floorTo(ms: number, stepMs: number): number {
  return Math.floor(ms / stepMs) * stepMs;
}

function ceilTo(ms: number, stepMs: number): number {
  return Math.ceil(ms / stepMs) * stepMs;
}

export interface DayStripSpanInput {
  tasks: Task[];
  date: string;
  workdayStart: string;
  workdayEnd: string;
}

/**
 * A jornada, alargada para caber qualquer apontamento fora dela e arredondada
 * para a hora cheia — as marcas caem em horas inteiras. `null` quando não há o
 * que desenhar: dia ainda não carregado (""), jornada inválida e nenhum
 * apontamento.
 */
export function dayStripSpan({
  tasks,
  date,
  workdayStart,
  workdayEnd,
}: DayStripSpanInput): TimeRange | null {
  const wdStart = localMs(date, workdayStart);
  const wdEnd = localMs(date, workdayEnd);
  let start = wdEnd > wdStart ? wdStart : Infinity;
  let end = wdEnd > wdStart ? wdEnd : -Infinity;
  for (const task of tasks) {
    const iv = intervalOf(task);
    if (!Number.isFinite(iv.start) || !Number.isFinite(iv.end)) continue;
    start = Math.min(start, iv.start);
    end = Math.max(end, iv.end);
  }
  if (!(end > start)) return null;
  // Hora cheia por aritmética de epoch: todo fuso real tem deslocamento múltiplo
  // de 15 min, mas não de 1h (Índia, Nepal) — por isso o arredondamento passa
  // pelo `Date` local, e não por `ms / HOUR_MS`.
  const s = new Date(start);
  s.setMinutes(0, 0, 0);
  const e = new Date(end);
  if (e.getMinutes() || e.getSeconds() || e.getMilliseconds()) {
    e.setMinutes(0, 0, 0);
    e.setTime(e.getTime() + HOUR_MS);
  }
  return { startMs: s.getTime(), endMs: e.getTime() };
}

/** Uma marca por hora; com faixa longa, a cada 2, 3, 4 ou 6 horas, até caber em `maxTicks`. */
export function hourTicks(span: TimeRange, maxTicks = 9): number[] {
  const hours = Math.round((span.endMs - span.startMs) / HOUR_MS);
  const step = [1, 2, 3, 4, 6].find((s) => Math.floor(hours / s) + 1 <= maxTicks) ?? 6;
  const ticks: number[] = [];
  for (let h = 0; h <= hours; h += step) ticks.push(span.startMs + h * HOUR_MS);
  return ticks;
}

/** Posição de `ms` na faixa, de 0 a 1. */
export function fractionAt(span: TimeRange, ms: number): number {
  const f = (ms - span.startMs) / (span.endMs - span.startMs);
  return Math.min(1, Math.max(0, f));
}

/** O horário sob a posição `fraction` (0 a 1). */
export function timeAtFraction(span: TimeRange, fraction: number): number {
  const f = Math.min(1, Math.max(0, fraction));
  return span.startMs + f * (span.endMs - span.startMs);
}

/**
 * O trecho que um arraste de `anchorMs` até `pointerMs` seleciona dentro de
 * `gap`. Cada ponta cobre a célula de 15 min em que está (início para baixo,
 * fim para cima), e a borda da lacuna vence a grade: uma lacuna 17:55–18:26
 * arrastada inteira dá 17:55–18:26, não 18:00–18:15. O trecho tem ao menos um
 * passo — recuando a partir da borda quando a encosta —, salvo na lacuna menor
 * que um passo, que vai inteira.
 *
 * A grade é contada em epoch: todo fuso real é múltiplo de 15 min, então
 * múltiplo de 15 min em UTC é múltiplo de 15 min no relógio local.
 */
export function snapRangeWithinGap(
  gap: TimeRange,
  anchorMs: number,
  pointerMs: number,
  stepMinutes = STRIP_STEP_MINUTES
): TimeRange {
  const stepMs = stepMinutes * 60_000;
  if (gap.endMs - gap.startMs <= stepMs) return { ...gap };

  const lo = Math.min(anchorMs, pointerMs);
  const hi = Math.max(anchorMs, pointerMs);
  let start = floorTo(lo, stepMs);
  let end = ceilTo(hi, stepMs);
  if (end === start) end += stepMs;
  start = Math.max(start, gap.startMs);
  end = Math.min(end, gap.endMs);

  if (end - start < stepMs) {
    if (end === gap.endMs) start = end - stepMs;
    else end = start + stepMs;
  }
  return { startMs: start, endMs: end };
}

/**
 * O Início–Fim do formulário como instantes, para desenhar a seleção na faixa.
 * `null` enquanto um dos campos está incompleto. Fim antes do início vira a
 * meia-noite, como no lançamento (`buildTaskInterval`).
 */
export function formIntervalMs(date: string, startHHMM: string, endHHMM: string): TimeRange | null {
  const start = localMs(date, startHHMM);
  let end = localMs(date, endHHMM);
  if (Number.isNaN(start) || Number.isNaN(end)) return null;
  if (end < start) end += 24 * HOUR_MS;
  return { startMs: start, endMs: end };
}

/** O trecho escolhido na forma que o formulário recebe (`fillInterval`). */
export function rangeToInterval(range: TimeRange): {
  startHHMM: string;
  durationSeconds: number;
} {
  return {
    startHHMM: hhmmOf(range.startMs),
    durationSeconds: Math.round((range.endMs - range.startMs) / 1000),
  };
}
