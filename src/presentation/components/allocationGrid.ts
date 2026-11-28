import type { PlannedTask } from "@domain/entities/PlannedTask";
import type { Project } from "@domain/entities/Project";
import { occursOn } from "@domain/utils/plannedOccurrence";
import type { WeekStart } from "@shared/types/appConfig";
import { MONTH_NAMES, monthCells, monthOf, type CalendarCell } from "@shared/utils/calendarGrid";
import { weekBoundsOf } from "@shared/utils/time";
import { isWeekendDay } from "@shared/utils/weekdays";

/**
 * As contas da Alocação, sem React: a grade do mês, as faixas de período, o
 * resumo por projeto e quanto cabe numa célula. Seção "Alocação (variante A)"
 * da spec `planejamento-kanban-alocacao.md`; as medidas são as do
 * `alocacao.dc.html`.
 */

/** Um dia da grade — o `CalendarCell` do calendário, com `outside` = fora do mês. */
export type AllocationDay = CalendarCell;

export interface AllocationMonthGrid {
  /** As semanas, cada uma só com os dias visíveis (5 ou 7). */
  weeks: AllocationDay[][];
  /** Primeiro e último dia das semanas **inteiras** — o intervalo a carregar. */
  start: string;
  end: string;
}

function isVisible(iso: string, showWeekend: boolean): boolean {
  return showWeekend || !isWeekendDay(new Date(iso + "T12:00:00Z").getUTCDay());
}

/**
 * Da semana que contém o dia 1 à que contém o último dia. O `monthCells` dá
 * sempre seis semanas (o picker não pode mudar de altura); aqui a semana que
 * não tem dia nenhum do mês sai. A semana entra quando tem o dia do mês em
 * **qualquer** dos sete dias, mesmo oculto: novembro de 2026 começa num
 * domingo, e a primeira linha em dias úteis é toda de outubro — é como o
 * desenho a mostra.
 */
export function allocationMonthGrid(
  year: number,
  month: number,
  weekStartsOn: WeekStart,
  showWeekend: boolean
): AllocationMonthGrid {
  const cells = monthCells(year, month, weekStartsOn);
  const fullWeeks: AllocationDay[][] = [];
  for (let i = 0; i < cells.length; i += 7) {
    const week = cells.slice(i, i + 7);
    if (week.some((d) => !d.outside)) fullWeeks.push(week);
  }
  return {
    weeks: fullWeeks.map((week) => week.filter((d) => isVisible(d.iso, showWeekend))),
    start: fullWeeks[0][0].iso,
    end: fullWeeks[fullWeeks.length - 1][6].iso,
  };
}

/** O mês `offset` meses depois do de `todayISO`; `month` é 0–11, como no `Date`. */
export function shiftMonth(todayISO: string, offset: number): { year: number; month: number } {
  const base = monthOf(todayISO) ?? { year: 1970, month: 0 };
  const index = base.year * 12 + base.month + offset;
  return { year: Math.floor(index / 12), month: ((index % 12) + 12) % 12 };
}

/** `(2026, 10)` → `"Novembro de 2026"`. */
export function monthLabel(year: number, month: number): string {
  return `${MONTH_NAMES[month]} de ${year}`;
}

/**
 * Quantas semanas separam a semana de `dateISO` da de hoje — o `weekOffset` da
 * Lista que mostra aquele dia.
 */
export function weekOffsetOf(dateISO: string, todayISO: string, weekStartsOn: WeekStart): number {
  const target = weekBoundsOf(dateISO, weekStartsOn).start;
  const current = weekBoundsOf(todayISO, weekStartsOn).start;
  const days = (Date.parse(target + "T12:00:00Z") - Date.parse(current + "T12:00:00Z")) / 86400000;
  return Math.round(days / 7);
}

export interface AllocationBar {
  task: PlannedTask;
  /** Colunas inicial e final (inclusive) entre os dias visíveis da semana, a partir de 0. */
  startCol: number;
  endCol: number;
  lane: number;
  /** A faixa vem da semana anterior e perde o raio da esquerda. */
  continuesBefore: boolean;
  /** A faixa segue para a semana seguinte e perde o raio da direita. */
  continuesAfter: boolean;
  /** As duas pontas visíveis estão fora do mês. */
  dim: boolean;
}

/**
 * As faixas de período de uma semana. Cada uma vai para a primeira lane livre
 * — a que terminou antes de ela começar —, na ordem de início. Quais dias a
 * faixa cobre é o `occursOn`, a mesma regra da Lista; a faixa que só cobriria
 * dias ocultos não existe.
 */
export function allocationWeekBars(
  tasks: readonly PlannedTask[],
  days: readonly AllocationDay[]
): { bars: AllocationBar[]; laneCount: number } {
  if (days.length === 0) return { bars: [], laneCount: 0 };
  const first = days[0].iso;
  const last = days[days.length - 1].iso;

  const placed = tasks.flatMap((task) => {
    if (task.scheduleType !== "period") return [];
    const startCol = days.findIndex((d) => occursOn(task, d.iso));
    if (startCol < 0) return [];
    let endCol = startCol;
    while (endCol + 1 < days.length && occursOn(task, days[endCol + 1].iso)) endCol++;
    // `occursOn` já descartou o período sem início; o fim nulo é o que não termina.
    return [{ task, startCol, endCol, start: task.periodStart ?? "", end: task.periodEnd }];
  });
  placed.sort((a, b) => a.startCol - b.startCol);

  const laneEnds: number[] = [];
  const bars = placed.map(({ task, startCol, endCol, start, end }) => {
    let lane = laneEnds.findIndex((laneEnd) => laneEnd < startCol);
    if (lane < 0) {
      lane = laneEnds.length;
      laneEnds.push(endCol);
    } else {
      laneEnds[lane] = endCol;
    }
    return {
      task,
      startCol,
      endCol,
      lane,
      continuesBefore: start < first,
      continuesAfter: end === null || end > last,
      dim: days[startCol].outside && days[endCol].outside,
    };
  });
  return { bars, laneCount: laneEnds.length };
}

export interface ProjectDays {
  project: Project;
  days: number;
}

/**
 * Por projeto, quantos dias do mês têm ao menos uma planejada dele. Contam só
 * os dias visíveis do mês — o que a grade mostra —, e as recorrentes entram
 * pelo `byDay`, que já vem com a regra do `createdAt`. Sem projeto não entra:
 * o resumo é por projeto, e um "sem projeto" competiria com eles pelo topo.
 */
export function projectDaySummary(
  byDay: ReadonlyMap<string, readonly PlannedTask[]>,
  weeks: readonly (readonly AllocationDay[])[],
  projects: readonly Project[]
): ProjectDays[] {
  const daysByProject = new Map<string, number>();
  for (const day of weeks.flat()) {
    if (day.outside) continue;
    const ids = new Set((byDay.get(day.iso) ?? []).map((t) => t.projectId));
    for (const id of ids) {
      if (id) daysByProject.set(id, (daysByProject.get(id) ?? 0) + 1);
    }
  }
  return projects
    .filter((p) => daysByProject.has(p.id))
    .map((project) => ({ project, days: daysByProject.get(project.id) ?? 0 }))
    .sort((a, b) => b.days - a.days || a.project.name.localeCompare(b.project.name, "pt-BR"));
}

/**
 * Medidas do desenho, em px: o número do dia, o padding vertical da célula de
 * itens (`pt-0.5 pb-1`), cada lane de período e cada linha.
 */
const CELL_HEADER_PX = 22;
const CELL_PADDING_Y_PX = 6;
export const LANE_PX = 18;
const LINE_PX = 15;

export interface CellCapacityInput {
  /** Altura da linha da semana, medida. */
  rowHeight: number;
  laneCount: number;
  hasRecurring: boolean;
  /** Quantas tarefas de data única o dia tem. */
  itemCount: number;
}

/**
 * Quantas tarefas de data única a célula mostra e quantas viram "+N mais". O
 * rodapé ocupa uma linha quando há recorrente ou excedente; sem medida ainda,
 * a célula fica com uma linha, para o rodapé não sumir.
 */
export function cellCapacity({
  rowHeight,
  laneCount,
  hasRecurring,
  itemCount,
}: CellCapacityInput): { shown: number; more: number } {
  const lines = Math.max(
    1,
    Math.floor((rowHeight - CELL_HEADER_PX - CELL_PADDING_Y_PX - LANE_PX * laneCount) / LINE_PX)
  );
  const room = lines - (hasRecurring ? 1 : 0);
  if (itemCount <= room) return { shown: itemCount, more: 0 };
  const shown = Math.max(0, lines - 1);
  return { shown, more: itemCount - shown };
}
