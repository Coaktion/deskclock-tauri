import type { Task } from "@domain/entities/Task";
import { localDateISO } from "@shared/utils/time";

/**
 * O dia do Lançamento Manual visto como linha do tempo: os apontamentos em ordem
 * crescente e, entre eles, as **lacunas** — o tempo que nenhum registro cobre.
 * A lista mostra só os apontamentos; as lacunas vão para a faixa do dia
 * (`DayStrip.ts`), onde se escolhe o trecho a lançar (spec
 * `fechamento-do-periodo.md`, T7).
 */

/** A menor lacuna que aparece na faixa. Fixa por decisão do usuário (D7): abaixo disso é troca de contexto, não esquecimento. */
export const MIN_GAP_SECONDS = 15 * 60;

/** Um intervalo em instantes (ms de epoch), meio-aberto: `[startMs, endMs)`. */
export interface TimeRange {
  startMs: number;
  endMs: number;
}

export interface DayGap {
  startMs: number;
  endMs: number;
  startHHMM: string;
  endHHMM: string;
  durationSeconds: number;
}

export type DayTimelineItem = { kind: "entry"; task: Task } | { kind: "gap"; gap: DayGap };

export interface DayTimelineInput {
  /** Os apontamentos concluídos do dia, em qualquer ordem. */
  tasks: Task[];
  /** "AAAA-MM-DD" local. */
  date: string;
  workdayStart: string;
  workdayEnd: string;
  now: Date;
  minGapSeconds?: number;
}

export function hhmmOf(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/**
 * O fim é `início + duração gravada`, o mesmo que a linha exibe
 * (`formatRegisteredTimeRange`): com arredondamento, o instante da parada e a
 * duração não fecham, e medir a lacuna pelo outro número poria na tela um buraco
 * que não bate com as horas escritas ao lado.
 */
export function intervalOf(task: Task): { start: number; end: number } {
  const start = new Date(task.startTime).getTime();
  if (task.durationSeconds != null && task.durationSeconds > 0) {
    return { start, end: start + task.durationSeconds * 1000 };
  }
  return { start, end: task.endTime ? new Date(task.endTime).getTime() : start };
}

/**
 * Instante local de `date` às `hhmm`, ou `NaN` se algum dos dois for inválido.
 * Não passa por `buildLocalISO`: o `toISOString` de uma data inválida lança, e
 * uma jornada mal gravada (ou o dia ainda não carregado) derrubava a tela
 * inteira em vez de só ficar sem as lacunas das pontas.
 */
export function localMs(date: string, hhmm: string): number {
  const [h, m] = String(hhmm ?? "")
    .split(":")
    .map(Number);
  const d = new Date(`${date}T00:00:00`);
  d.setHours(h, m, 0, 0);
  return d.getTime();
}

const MINUTE_MS = 60_000;

/**
 * A lacuna e o início sugerido viram `HH:MM` no formulário, que não tem
 * segundos, e `findOverlaps` compara em ms. Truncar 10:00:17 para 10:00 sugeriria
 * um início 17 s dentro do apontamento anterior; por isso o início de uma folga
 * sobe ao minuto seguinte e o fim desce ao minuto anterior.
 */
function ceilToMinute(ms: number): number {
  return Math.ceil(ms / MINUTE_MS) * MINUTE_MS;
}

function floorToMinute(ms: number): number {
  return Math.floor(ms / MINUTE_MS) * MINUTE_MS;
}

function byStart(a: Task, b: Task): number {
  return new Date(a.startTime).getTime() - new Date(b.startTime).getTime();
}

/**
 * Apontamentos em ordem crescente com as lacunas intercaladas.
 *
 * - Entre dois apontamentos a lacuna conta **mesmo fora da jornada**: se o
 *   usuário registrou algo às 19:00 e às 21:00, o buraco entre eles é dele, não
 *   do horário configurado. A jornada só delimita as pontas — antes do primeiro
 *   e depois do último —, e um dia vazio é a jornada inteira.
 * - O fim da lacuna é o maior fim visto até ali, não o do vizinho: apontamentos
 *   sobrepostos não inventam buraco.
 * - Nada depois de `now`: hoje, o que ainda não aconteceu não é lacuna.
 */
export function buildDayTimeline({
  tasks,
  date,
  workdayStart,
  workdayEnd,
  now,
  minGapSeconds = MIN_GAP_SECONDS,
}: DayTimelineInput): DayTimelineItem[] {
  const nowMs = now.getTime();
  const wdStart = localMs(date, workdayStart);
  const wdEnd = localMs(date, workdayEnd);
  // `NaN` em qualquer ponta dá `false` aqui: sem jornada, só as lacunas entre apontamentos.
  const hasWorkday = wdEnd > wdStart;
  const items: DayTimelineItem[] = [];

  function pushGap(from: number, to: number) {
    const start = ceilToMinute(from);
    const end = floorToMinute(Math.min(to, nowMs));
    const seconds = Math.round((end - start) / 1000);
    if (seconds < minGapSeconds) return;
    items.push({
      kind: "gap",
      gap: {
        startMs: start,
        endMs: end,
        startHHMM: hhmmOf(start),
        endHHMM: hhmmOf(end),
        durationSeconds: seconds,
      },
    });
  }

  const sorted = [...tasks].sort(byStart);
  if (sorted.length === 0) {
    if (hasWorkday) pushGap(wdStart, wdEnd);
    return items;
  }

  if (hasWorkday) pushGap(wdStart, Math.min(intervalOf(sorted[0]).start, wdEnd));

  let maxEnd = -Infinity;
  for (const task of sorted) {
    const { start, end } = intervalOf(task);
    if (maxEnd !== -Infinity) pushGap(maxEnd, start);
    items.push({ kind: "entry", task });
    maxEnd = Math.max(maxEnd, end);
  }

  if (hasWorkday) pushGap(Math.max(maxEnd, wdStart), wdEnd);
  return items;
}

export interface FirstStartInput {
  tasks: Task[];
  date: string;
  workdayStart: string;
  now: Date;
}

/**
 * O início que o formulário sugere ao abrir um dia. Hoje é agora, como sempre
 * foi; num dia passado é o fim do último apontamento — o lançamento retroativo
 * costuma completar o dia de onde ele parou —, ou o início da jornada se o dia
 * está vazio.
 *
 * Fim que cai no dia seguinte (apontamento que virou a meia-noite) não serve:
 * como `HH:MM` ele voltaria para a madrugada do próprio dia. Vale o maior fim
 * que ainda cai dentro do dia e, sem nenhum, o início da jornada. O fim sobe ao
 * minuto seguinte (ver `ceilToMinute`), e a checagem do dia vale já arredondada:
 * 23:59:30 vira a meia-noite seguinte e também não serve.
 */
export function suggestFirstStart({ tasks, date, workdayStart, now }: FirstStartInput): string {
  if (localDateISO(now.toISOString()) === date) return hhmmOf(now.getTime());
  const nextDay = new Date(`${date}T00:00:00`);
  nextDay.setDate(nextDay.getDate() + 1);
  const nextDayMs = nextDay.getTime();
  const endsWithinDay = tasks
    .map((t) => ceilToMinute(intervalOf(t).end))
    .filter((end) => end < nextDayMs);
  if (endsWithinDay.length === 0) return workdayStart;
  return hhmmOf(Math.max(...endsWithinDay));
}

/**
 * Os apontamentos que `range` cruza, em ordem crescente. Encostar não é
 * sobrepor: terminar às 10:00 e começar às 10:00 é a cadeia do formulário
 * funcionando.
 */
export function findOverlaps(tasks: Task[], range: TimeRange): Task[] {
  return tasks
    .filter((t) => {
      const iv = intervalOf(t);
      return iv.end > iv.start && range.startMs < iv.end && iv.start < range.endMs;
    })
    .sort(byStart);
}
