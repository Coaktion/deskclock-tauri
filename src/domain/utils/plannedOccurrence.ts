import type { PlannedTask } from "@domain/entities/PlannedTask";
import { addDaysISO, localDateISO } from "@shared/utils/time";

/** A planejada ocorre no dia `dateISO` (`AAAA-MM-DD`)? */
export function occursOn(task: PlannedTask, dateISO: string): boolean {
  if (task.scheduleType === "specific_date") return task.scheduleDate === dateISO;
  if (task.scheduleType === "recurring") {
    // Meio-dia UTC: o dia da semana não escorrega para o vizinho em fuso nenhum.
    const dayOfWeek = new Date(dateISO + "T12:00:00Z").getUTCDay();
    return Array.isArray(task.recurringDays) && task.recurringDays.includes(dayOfWeek);
  }
  if (task.scheduleType === "period") {
    // Sem início o período não ocorre em dia nenhum, como no SQL do repositório
    // (`period_start <= $1` nunca casa NULL); fim nulo é o que não termina (ver
    // `plannedPeriod.ts`).
    if (!task.periodStart) return false;
    const end = task.periodEnd ?? "9999-99-99";
    return dateISO >= task.periodStart && dateISO <= end;
  }
  return false;
}

export interface OccurrencesByDayOptions {
  /**
   * Recorrente só ocorre a partir do dia em que foi criada. Sem isso, olhar um
   * intervalo no passado (a Alocação) a pintaria em meses em que ela não existia.
   * Não vale para data única nem período: as datas deles já são as que o usuário
   * escolheu, inclusive no passado.
   */
  respectCreatedAt?: boolean;
}

/**
 * Uma entrada por dia de `startISO` a `endISO`, inclusive — dia sem planejada
 * entra com lista vazia —, na ordem dos dias e, dentro do dia, na ordem de `tasks`.
 */
export function occurrencesByDay(
  tasks: PlannedTask[],
  startISO: string,
  endISO: string,
  opts: OccurrencesByDayOptions = {}
): Map<string, PlannedTask[]> {
  const byDay = new Map<string, PlannedTask[]>();
  for (let day = startISO; day <= endISO; day = addDaysISO(day, 1)) {
    byDay.set(
      day,
      tasks.filter((task) => occursOn(task, day) && existsOn(task, day, opts))
    );
  }
  return byDay;
}

function existsOn(task: PlannedTask, dateISO: string, opts: OccurrencesByDayOptions): boolean {
  if (!opts.respectCreatedAt || task.scheduleType !== "recurring") return true;
  // Dia local, não o do UTC: criada às 22h em UTC-3 é do mesmo dia para o usuário.
  return dateISO >= localDateISO(task.createdAt);
}
