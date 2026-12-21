import type { DueReminder } from "@domain/usecases/tasks/forgetfulnessReminders";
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
