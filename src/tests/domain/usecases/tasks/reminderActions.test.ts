import { describe, expect, it } from "vitest";
import { resolveReminderAction } from "@domain/usecases/tasks/reminderActions";

const running = { id: "t1", status: "running" as const };
const paused = { id: "t1", status: "paused" as const };

describe("resolveReminderAction", () => {
  it("iniciar só vale sem tarefa ativa", () => {
    expect(resolveReminderAction("start", null, null)).toBe("start");
    expect(resolveReminderAction("start", null, running)).toBe("open");
    expect(resolveReminderAction("start", null, paused)).toBe("open");
  });

  it("retomar só vale com o mesmo registro ainda pausado", () => {
    expect(resolveReminderAction("resume", "t1", paused)).toBe("resume");
    expect(resolveReminderAction("resume", "t1", running)).toBe("open");
    // Retomou e pausou de novo: outro registro, outro episódio.
    expect(resolveReminderAction("resume", "t1", { id: "t2", status: "paused" })).toBe("open");
    expect(resolveReminderAction("resume", "t1", null)).toBe("open");
  });

  it("parar só vale com o mesmo registro ativo, rodando ou pausado", () => {
    expect(resolveReminderAction("stop", "t1", running)).toBe("stop");
    expect(resolveReminderAction("stop", "t1", paused)).toBe("stop");
    expect(resolveReminderAction("stop", "t1", { id: "t2", status: "running" })).toBe("open");
    expect(resolveReminderAction("stop", "t1", { id: "t1", status: "completed" })).toBe("open");
    expect(resolveReminderAction("stop", "t1", null)).toBe("open");
    expect(resolveReminderAction("stop", null, running)).toBe("open");
  });

  it("ação desconhecida só abre o app", () => {
    expect(resolveReminderAction("open", null, null)).toBe("open");
    expect(resolveReminderAction("dismiss", "t1", running)).toBe("open");
  });
});
