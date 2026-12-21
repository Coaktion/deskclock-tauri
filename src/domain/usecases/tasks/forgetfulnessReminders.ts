import type { Task } from "@domain/entities/Task";

/**
 * A rede contra esquecimento (T8 de `docs-internal/specs/fechamento-do-periodo.md`):
 * dois avisos, cada um uma vez por **episódio**.
 *
 * - **Timer rodando há muito tempo** — o trecho corrente (desde o último iniciar
 *   ou retomar) passou de N horas. Vale a qualquer hora, dentro ou fora da
 *   jornada; tarefa pausada não conta.
 * - **Nada rodando na jornada** — dentro dos dias e do horário da jornada, nada
 *   roda há M minutos. Tarefa pausada conta como nada rodando, com texto próprio.
 *   A contagem nunca começa antes da abertura do app: quem acabou de abrir tem
 *   M minutos antes do primeiro aviso (decisão do usuário no teste da T8).
 *
 * A função só diz o que está vencido e com que chave; quem decide se já avisou
 * é o chamador, comparando a chave. Por isso a chave tem de ser estável entre
 * um tique e outro do mesmo episódio e mudar quando o episódio muda.
 */

export interface ReminderSettings {
  /** "HH:MM" 24h. */
  workdayStart: string;
  workdayEnd: string;
  /** Escala do `Date` (0=Dom … 6=Sáb). */
  workdayDays: readonly number[];
  longTimerReminderEnabled: boolean;
  longTimerReminderHours: number;
  idleReminderEnabled: boolean;
  idleReminderMinutes: number;
}

export type ActiveTaskSnapshot = Pick<Task, "id" | "name" | "status" | "startTime" | "endTime">;

/**
 * `taskId` é o registro ativo no instante do aviso — é o contexto que os botões
 * da notificação levam para conferir, no clique, se a ação ainda vale.
 */
export type DueReminder =
  | { kind: "longTimer"; key: string; elapsedMs: number; taskId: string; taskName: string | null }
  | { kind: "paused"; key: string; elapsedMs: number; taskId: string; taskName: string | null }
  | { kind: "idle"; key: string; elapsedMs: number };

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

/**
 * Instante de hoje (o dia local de `now`) às `hhmm`, ou `NaN` se a hora vier
 * malformada — uma jornada mal gravada não pode derrubar o tique, só calar.
 */
function todayAt(now: Date, hhmm: string): number {
  const match = /^(\d{2}):(\d{2})$/.exec(String(hhmm ?? ""));
  if (!match) return NaN;
  const d = new Date(now);
  d.setHours(Number(match[1]), Number(match[2]), 0, 0);
  return d.getTime();
}

function longTimerReminder(
  nowMs: number,
  active: ActiveTaskSnapshot | null,
  settings: ReminderSettings
): DueReminder | null {
  if (!settings.longTimerReminderEnabled || active?.status !== "running") return null;
  // O trecho corrente, e não a execução inteira: retomar abre um registro novo
  // (id novo, `startTime` novo), e quem pausou e voltou começa a contar de novo.
  const elapsedMs = nowMs - new Date(active.startTime).getTime();
  if (!(elapsedMs >= settings.longTimerReminderHours * HOUR_MS)) return null;
  return {
    kind: "longTimer",
    key: `longTimer:${active.id}`,
    elapsedMs,
    taskId: active.id,
    taskName: active.name,
  };
}

function idleReminder(
  now: Date,
  active: ActiveTaskSnapshot | null,
  lastEndISO: string | null,
  settings: ReminderSettings,
  appStartedMs: number
): DueReminder | null {
  if (!settings.idleReminderEnabled || active?.status === "running") return null;
  if (!settings.workdayDays.includes(now.getDay())) return null;

  const nowMs = now.getTime();
  const startMs = todayAt(now, settings.workdayStart);
  const endMs = todayAt(now, settings.workdayEnd);
  // `NaN` em qualquer ponta reprova as duas comparações e cala o aviso.
  if (!(nowMs >= startMs && nowMs < endMs)) return null;

  // O ocioso começa no mais tarde entre o início da jornada, o fim do último
  // trecho (o da pausa, para a tarefa pausada) e a abertura do app. Só conta
  // tempo dentro da jornada; `NaN` no fim do trecho perde a comparação.
  const lastEnd = active?.status === "paused" ? active.endTime : lastEndISO;
  const lastEndMs = lastEnd ? new Date(lastEnd).getTime() : NaN;
  let sinceMs = startMs;
  if (lastEndMs > sinceMs) sinceMs = lastEndMs;
  if (appStartedMs > sinceMs) sinceMs = appStartedMs;
  const elapsedMs = nowMs - sinceMs;
  if (!(elapsedMs >= settings.idleReminderMinutes * MINUTE_MS)) return null;

  // Pausada e ociosa dividem a chave, que é o instante em que o ocioso começou:
  // parar a tarefa pausada mantém o fim da pausa (`stopTask`), e com chaves
  // separadas o "Nada rodando" viria logo depois do "Tarefa pausada", pelo mesmo
  // intervalo.
  const key = `idle:${sinceMs}`;
  if (active?.status === "paused") {
    return { kind: "paused", key, elapsedMs, taskId: active.id, taskName: active.name };
  }
  return { kind: "idle", key, elapsedMs };
}

/**
 * Os avisos vencidos agora. `active` é a tarefa em execução ou pausada (há no
 * máximo uma); `lastEndISO`, o fim do último trecho encerrado — só importa se
 * for de hoje, e o que for anterior ao início da jornada cai no início;
 * `appStartedMs`, a abertura do app, piso da contagem do ocioso (sem piso por
 * padrão).
 */
export function dueReminders(
  now: Date,
  active: ActiveTaskSnapshot | null,
  lastEndISO: string | null,
  settings: ReminderSettings,
  appStartedMs = -Infinity
): DueReminder[] {
  return [
    longTimerReminder(now.getTime(), active, settings),
    idleReminder(now, active, lastEndISO, settings, appStartedMs),
  ].filter((r): r is DueReminder => r !== null);
}

/** O fim mais tarde entre os trechos encerrados, ou `null` se não houver nenhum. */
export function latestSegmentEnd(tasks: Pick<Task, "endTime">[]): string | null {
  let latest: string | null = null;
  let latestMs = -Infinity;
  for (const { endTime } of tasks) {
    if (!endTime) continue;
    const ms = new Date(endTime).getTime();
    if (ms > latestMs) {
      latest = endTime;
      latestMs = ms;
    }
  }
  return latest;
}
