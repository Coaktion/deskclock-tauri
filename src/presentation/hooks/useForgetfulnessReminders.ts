import { useEffect, useRef } from "react";
import type { Task } from "@domain/entities/Task";
import type { INotifier } from "@domain/integrations/INotifier";
import type { ITaskRepository } from "@domain/repositories/ITaskRepository";
import {
  dueReminders,
  latestSegmentEnd,
  type ReminderSettings,
} from "@domain/usecases/tasks/forgetfulnessReminders";
import type { ConfigContextValue } from "@shared/types/appConfig";
import { addDaysISO, endOfDayISO, startOfDayISO, todayISO } from "@shared/utils/time";
import { reminderNotification, reminderNotificationOptions } from "./forgetfulnessReminderMessages";

const TICK_MS = 60_000;

function readSettings(config: ConfigContextValue): ReminderSettings {
  return {
    workdayStart: config.get("workdayStart"),
    workdayEnd: config.get("workdayEnd"),
    workdayDays: config.get("workdayDays"),
    longTimerReminderEnabled: config.get("longTimerReminderEnabled"),
    longTimerReminderHours: config.get("longTimerReminderHours"),
    idleReminderEnabled: config.get("idleReminderEnabled"),
    idleReminderMinutes: config.get("idleReminderMinutes"),
  };
}

/**
 * Os avisos contra esquecimento por notificação do sistema (T8), um por
 * episódio. Confere a cada minuto e a cada mudança da tarefa ativa.
 *
 * Só monta na janela principal, como os outros agendadores: em cada janela
 * seria um aviso por janela.
 *
 * A marca de "já avisou" é em memória — reiniciar o app pode repetir o aviso do
 * episódio em curso uma vez, o que é aceito. Ela é gravada **antes** de esperar
 * a notificação, e o tique em voo barra o seguinte: no StrictMode o efeito roda
 * duas vezes, e sem as duas guardas o mesmo episódio avisaria em dobro. O
 * preço: a mudança de tarefa que chega com um tique em voo espera o próximo
 * minuto, o que não importa num limite medido em minutos.
 */
export function useForgetfulnessReminders(
  config: ConfigContextValue,
  activeTask: Task | null,
  taskRepo: ITaskRepository,
  createNotifier: () => INotifier
) {
  const configRef = useRef(config);
  configRef.current = config;
  const activeRef = useRef(activeTask);
  activeRef.current = activeTask;
  const notifierRef = useRef<INotifier | null>(null);
  const warnedRef = useRef(new Set<string>());
  const busyRef = useRef(false);
  // Monta uma vez por boot da janela principal: é a abertura do app, piso do ocioso.
  const startedAtRef = useRef(Date.now());
  const tickRef = useRef<() => Promise<void>>(async () => {});

  tickRef.current = async () => {
    const current = configRef.current;
    if (!current.isLoaded || busyRef.current) return;
    busyRef.current = true;
    try {
      const settings = readSettings(current);
      const active = activeRef.current;
      // O fim do último trecho só importa ao ocioso sem tarefa ativa; a pausada
      // traz o dela. Desde ontem, para o trecho que virou a meia-noite.
      const lastEnd =
        settings.idleReminderEnabled && !active
          ? latestSegmentEnd(
              await taskRepo.findByDateRange(
                startOfDayISO(addDaysISO(todayISO(), -1)),
                endOfDayISO(todayISO())
              )
            )
          : null;
      for (const reminder of dueReminders(
        new Date(),
        active,
        lastEnd,
        settings,
        startedAtRef.current
      )) {
        if (warnedRef.current.has(reminder.key)) continue;
        warnedRef.current.add(reminder.key);
        const { title, body } = reminderNotification(reminder);
        notifierRef.current ??= createNotifier();
        await notifierRef.current.notify(title, body, reminderNotificationOptions(reminder));
      }
    } catch {
      // Falha de leitura do banco: o próximo tique tenta de novo.
    } finally {
      busyRef.current = false;
    }
  };

  useEffect(() => {
    if (!config.isLoaded) return;
    void tickRef.current();
    const id = setInterval(() => void tickRef.current(), TICK_MS);
    return () => clearInterval(id);
  }, [config.isLoaded]);

  useEffect(() => {
    void tickRef.current();
  }, [activeTask?.id, activeTask?.status]);
}
