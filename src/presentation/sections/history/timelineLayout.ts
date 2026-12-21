import type { Task } from "@domain/entities/Task";
import { weekdayShort } from "@presentation/components/planningDay";
import type { DayGroup } from "@presentation/hooks/useHistory";

const MINUTES_PER_DAY = 24 * 60;
// Sem nenhuma tarefa encerrada não há dado de onde tirar o eixo: fica a faixa
// que a linha do tempo desenhava antes de se ajustar ao resultado.
const FALLBACK_RANGE = { startHour: 6, endHour: 22 };
const MIN_BAR_WIDTH_PCT = 0.5;

export interface TimelineBar {
  task: Task;
  leftPct: number;
  widthPct: number;
}

export interface TimelineLane {
  dateISO: string;
  label: string;
  totalSeconds: number;
  bars: TimelineBar[];
}

export interface TimelineLayout {
  startHour: number;
  endHour: number;
  ticks: number[];
  lanes: TimelineLane[];
}

/** `AAAA-MM-DD` → `"Seg 15"`. */
export function laneLabel(dateISO: string): string {
  return `${weekdayShort(dateISO)} ${Number(dateISO.slice(8, 10))}`;
}

interface Span {
  task: Task;
  start: number;
  end: number;
}

/**
 * Início e fim da tarefa em minutos desde a meia-noite do dia da pista. A
 * tarefa que atravessa a meia-noite para no fim da pista (24h): a pista é do
 * dia em que ela começou, que é onde a lista também a põe.
 */
function spansOf(group: DayGroup): Span[] {
  const midnight = new Date(`${group.dateISO}T00:00:00`).getTime();
  const toMinutes = (iso: string) => (new Date(iso).getTime() - midnight) / 60000;
  return group.tasks
    .filter((t) => !!t.endTime)
    .map((task) => ({
      task,
      start: Math.max(0, toMinutes(task.startTime)),
      end: Math.min(MINUTES_PER_DAY, toMinutes(task.endTime!)),
    }));
}

/** Espaço entre rótulos do eixo: de hora em hora até 8h de faixa, senão de duas em duas. */
function tickStep(spanHours: number): number {
  return spanHours <= 8 ? 1 : 2;
}

function axisRange(spans: Span[]): { startHour: number; endHour: number; step: number } {
  if (spans.length === 0) {
    const { startHour, endHour } = FALLBACK_RANGE;
    return { startHour, endHour, step: tickStep(endHour - startHour) };
  }
  let startHour = Math.floor(Math.min(...spans.map((s) => s.start)) / 60);
  let endHour = Math.ceil(Math.max(...spans.map((s) => s.end)) / 60);
  if (endHour <= startHour) endHour = startHour + 1;

  const step = tickStep(endHour - startHour);
  // Rótulos distribuídos de ponta a ponta: a faixa fecha num múltiplo do passo
  // para o último rótulo cair na borda direita, e não perto dela.
  if ((endHour - startHour) % step !== 0) {
    if (endHour < 24) endHour += 1;
    else startHour -= 1;
  }
  return { startHour, endHour, step };
}

export function buildTimelineLayout(groups: DayGroup[]): TimelineLayout {
  const spansByDay = groups.map(spansOf);
  const { startHour, endHour, step } = axisRange(spansByDay.flat());
  const rangeStart = startHour * 60;
  const rangeMinutes = (endHour - startHour) * 60;

  const ticks: number[] = [];
  for (let h = startHour; h <= endHour; h += step) ticks.push(h);

  const lanes = groups.map((group, i) => ({
    dateISO: group.dateISO,
    label: laneLabel(group.dateISO),
    totalSeconds: group.totalSeconds,
    bars: spansByDay[i].map(({ task, start, end }) => ({
      task,
      leftPct: ((start - rangeStart) / rangeMinutes) * 100,
      widthPct: Math.max(MIN_BAR_WIDTH_PCT, ((end - start) / rangeMinutes) * 100),
    })),
  }));

  return { startHour, endHour, ticks, lanes };
}
