import { describe, expect, it } from "vitest";
import {
  reminderNotification,
  reminderNotificationOptions,
} from "@presentation/hooks/forgetfulnessReminderMessages";

describe("reminderNotification", () => {
  it("timer rodando: título com o tempo, corpo com o nome", () => {
    expect(
      reminderNotification({
        kind: "longTimer",
        key: "k",
        elapsedMs: 4 * 3600_000,
        taskId: "t1",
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
      reminderNotification({
        kind: "paused",
        key: "k",
        elapsedMs: 30 * 60_000,
        taskId: "t1",
        taskName: null,
      })
    ).toEqual({
      title: "Tarefa pausada há 30m",
      body: '"Sem nome" — retomar ou parar no DeskClock.',
    });
  });
});

describe("reminderNotificationOptions", () => {
  it("ocioso: iniciar ou descartar, sem contexto", () => {
    expect(reminderNotificationOptions({ kind: "idle", key: "k", elapsedMs: 0 })).toEqual({
      actions: [
        { id: "start", label: "Iniciar tarefa" },
        { id: "dismiss", label: "Agora não" },
      ],
      context: null,
    });
  });

  it("pausada: retomar ou parar, com o registro pausado", () => {
    expect(
      reminderNotificationOptions({
        kind: "paused",
        key: "k",
        elapsedMs: 0,
        taskId: "t1",
        taskName: null,
      })
    ).toEqual({
      actions: [
        { id: "resume", label: "Retomar" },
        { id: "stop", label: "Parar" },
      ],
      context: "t1",
    });
  });

  it("timer longo: parar ou continuar, com o registro em execução", () => {
    expect(
      reminderNotificationOptions({
        kind: "longTimer",
        key: "k",
        elapsedMs: 0,
        taskId: "t2",
        taskName: null,
      })
    ).toEqual({
      actions: [
        { id: "stop", label: "Parar" },
        { id: "dismiss", label: "Continuar" },
      ],
      context: "t2",
    });
  });
});
