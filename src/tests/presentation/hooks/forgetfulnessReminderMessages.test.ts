import { describe, expect, it } from "vitest";
import { reminderNotification } from "@presentation/hooks/forgetfulnessReminderMessages";

describe("reminderNotification", () => {
  it("timer rodando: título com o tempo, corpo com o nome", () => {
    expect(
      reminderNotification({
        kind: "longTimer",
        key: "k",
        elapsedMs: 4 * 3600_000,
        taskName: "Revisar",
      })
    ).toEqual({ title: "Timer rodando há 4h", body: '"Revisar" — parar ou ajustar no DeskClock.' });
  });

  it("nada rodando e pausada, em duração compacta", () => {
    expect(reminderNotification({ kind: "idle", key: "k", elapsedMs: 90 * 60_000 })).toEqual({
      title: "Nada rodando há 1h30",
      body: "Inicie uma tarefa ou lance o tempo no DeskClock.",
    });
    expect(
      reminderNotification({ kind: "paused", key: "k", elapsedMs: 30 * 60_000, taskName: null })
    ).toEqual({
      title: "Tarefa pausada há 30m",
      body: '"Sem nome" — retomar ou parar no DeskClock.',
    });
  });
});
