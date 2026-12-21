import type { NotificationAction, NotificationOptions } from "@domain/integrations/INotifier";
import type { DueReminder } from "@domain/usecases/tasks/forgetfulnessReminders";
import type { ReminderActionId } from "@domain/usecases/tasks/reminderActions";
import { formatDurationShort } from "@shared/utils/time";
import { taskLabel } from "./taskSwitchMessages";

/** Título com o tempo, corpo com o que fazer (decisão do usuário, T8). */
export function reminderNotification(reminder: DueReminder): { title: string; body: string } {
  const elapsed = formatDurationShort(reminder.elapsedMs / 1000);
  switch (reminder.kind) {
    case "longTimer":
      return {
        title: `Timer rodando há ${elapsed}`,
        body: `"${taskLabel({ name: reminder.taskName })}" — parar ou ajustar no DeskClock.`,
      };
    case "paused":
      return {
        title: `Tarefa pausada há ${elapsed}`,
        body: `"${taskLabel({ name: reminder.taskName })}" — retomar ou parar no DeskClock.`,
      };
    case "idle":
      return {
        title: `Nada rodando há ${elapsed}`,
        body: "Inicie uma tarefa ou lance o tempo no DeskClock.",
      };
  }
}

function button(id: ReminderActionId, label: string): NotificationAction {
  return { id, label };
}

/**
 * Os botões de cada aviso (decisão D3 de `specs/notificacao-com-botoes.md`) e o
 * contexto que o clique devolve: o id do registro ativo, para conferir se a
 * ação ainda vale (`resolveReminderAction`).
 */
export function reminderNotificationOptions(reminder: DueReminder): NotificationOptions {
  switch (reminder.kind) {
    case "longTimer":
      return {
        actions: [button("stop", "Parar"), button("dismiss", "Continuar")],
        context: reminder.taskId,
      };
    case "paused":
      return {
        actions: [button("resume", "Retomar"), button("stop", "Parar")],
        context: reminder.taskId,
      };
    case "idle":
      return {
        actions: [button("start", "Iniciar tarefa"), button("dismiss", "Agora não")],
        context: null,
      };
  }
}
