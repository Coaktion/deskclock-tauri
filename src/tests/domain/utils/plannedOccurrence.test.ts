import { describe, it, expect } from "vitest";
import { occurrencesByDay, occursOn } from "@domain/utils/plannedOccurrence";
import type { PlannedTask } from "@domain/entities/PlannedTask";

function planned(id: string, schedule: Partial<PlannedTask>): PlannedTask {
  return {
    id,
    workspaceId: "ws-1",
    name: id,
    projectId: null,
    categoryId: null,
    billable: true,
    scheduleType: "specific_date",
    scheduleDate: null,
    recurringDays: null,
    periodStart: null,
    periodEnd: null,
    completedDates: [],
    actions: [],
    sortOrder: 0,
    createdAt: "2026-11-01T09:00:00.000Z",
    customValues: {},
    ...schedule,
  };
}

const ids = (tasks: PlannedTask[] | undefined) => (tasks ?? []).map((t) => t.id);

describe("occursOn", () => {
  it("data única ocorre só no próprio dia", () => {
    const task = planned("única", { scheduleDate: "2026-11-27" });
    expect(occursOn(task, "2026-11-27")).toBe(true);
    expect(occursOn(task, "2026-11-26")).toBe(false);
    expect(occursOn(task, "2026-11-28")).toBe(false);
  });

  it("recorrente ocorre nos dias da semana marcados", () => {
    // 2026-11-30 é segunda (1); 2026-12-01, terça (2).
    const task = planned("rec", { scheduleType: "recurring", recurringDays: [1] });
    expect(occursOn(task, "2026-11-30")).toBe(true);
    expect(occursOn(task, "2026-12-01")).toBe(false);
  });

  it("recorrente cobre o fim de semana — domingo (0) e sábado (6)", () => {
    const task = planned("fds", { scheduleType: "recurring", recurringDays: [0, 6] });
    expect(occursOn(task, "2026-11-28")).toBe(true); // sábado
    expect(occursOn(task, "2026-11-29")).toBe(true); // domingo
    expect(occursOn(task, "2026-11-27")).toBe(false); // sexta
  });

  it("recorrente sem dias não ocorre", () => {
    const task = planned("rec", { scheduleType: "recurring", recurringDays: null });
    expect(occursOn(task, "2026-11-30")).toBe(false);
  });

  it("período inclui as duas pontas e nada fora delas", () => {
    const task = planned("per", {
      scheduleType: "period",
      periodStart: "2026-11-10",
      periodEnd: "2026-11-20",
    });
    expect(occursOn(task, "2026-11-10")).toBe(true);
    expect(occursOn(task, "2026-11-15")).toBe(true);
    expect(occursOn(task, "2026-11-20")).toBe(true);
    expect(occursOn(task, "2026-11-09")).toBe(false);
    expect(occursOn(task, "2026-11-21")).toBe(false);
  });

  it("período sem início não ocorre em dia nenhum, como no SQL do repositório", () => {
    const task = planned("sem-início", { scheduleType: "period", periodEnd: "2026-11-30" });
    expect(occursOn(task, "2026-11-01")).toBe(false);
    expect(occursOn(task, "2026-11-30")).toBe(false);
  });

  it("período sem fim ocorre do início em diante", () => {
    const task = planned("per", {
      scheduleType: "period",
      periodStart: "2026-11-10",
      periodEnd: null,
    });
    expect(occursOn(task, "2026-11-09")).toBe(false);
    expect(occursOn(task, "2026-11-10")).toBe(true);
    expect(occursOn(task, "2030-01-01")).toBe(true);
  });
});

describe("occurrencesByDay", () => {
  it("tem uma entrada por dia do intervalo, cruzando o mês, com os dias vazios presentes", () => {
    const task = planned("única", { scheduleDate: "2026-12-01" });
    const byDay = occurrencesByDay([task], "2026-11-29", "2026-12-02");

    expect([...byDay.keys()]).toEqual(["2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02"]);
    expect(ids(byDay.get("2026-11-29"))).toEqual([]);
    expect(ids(byDay.get("2026-11-30"))).toEqual([]);
    expect(ids(byDay.get("2026-12-01"))).toEqual(["única"]);
    expect(ids(byDay.get("2026-12-02"))).toEqual([]);
  });

  it("intervalo de um dia só tem uma entrada", () => {
    expect([...occurrencesByDay([], "2026-11-27", "2026-11-27").keys()]).toEqual(["2026-11-27"]);
  });

  it("preserva a ordem de entrada das tarefas dentro do dia", () => {
    const tasks = [
      planned("c", { scheduleDate: "2026-11-27" }),
      planned("a", { scheduleType: "recurring", recurringDays: [5] }),
      planned("b", { scheduleType: "period", periodStart: "2026-11-01", periodEnd: null }),
    ];
    const byDay = occurrencesByDay(tasks, "2026-11-27", "2026-11-27");
    expect(ids(byDay.get("2026-11-27"))).toEqual(["c", "a", "b"]);
  });

  describe("respectCreatedAt", () => {
    // Criadas em 2026-11-27; o intervalo começa antes disso.
    const createdAt = "2026-11-27T15:00:00.000Z";
    const recurring = planned("rec", {
      scheduleType: "recurring",
      recurringDays: [0, 1, 2, 3, 4, 5, 6],
      createdAt,
    });
    const specific = planned("única", { scheduleDate: "2026-11-25", createdAt });
    const period = planned("per", {
      scheduleType: "period",
      periodStart: "2026-11-24",
      periodEnd: "2026-11-28",
      createdAt,
    });
    const tasks = [recurring, specific, period];

    it("desligado (padrão), a recorrente ocorre antes de ter sido criada", () => {
      const byDay = occurrencesByDay(tasks, "2026-11-25", "2026-11-28");
      expect(ids(byDay.get("2026-11-25"))).toEqual(["rec", "única", "per"]);
      expect(ids(byDay.get("2026-11-26"))).toEqual(["rec", "per"]);
    });

    it("ligado, a recorrente só ocorre a partir do dia da criação", () => {
      const byDay = occurrencesByDay(tasks, "2026-11-25", "2026-11-28", {
        respectCreatedAt: true,
      });
      expect(ids(byDay.get("2026-11-26"))).not.toContain("rec");
      expect(ids(byDay.get("2026-11-27"))).toEqual(["rec", "per"]);
      expect(ids(byDay.get("2026-11-28"))).toEqual(["rec", "per"]);
    });

    it("ligado, não afeta data única nem período anteriores à criação", () => {
      const byDay = occurrencesByDay(tasks, "2026-11-25", "2026-11-28", {
        respectCreatedAt: true,
      });
      expect(ids(byDay.get("2026-11-25"))).toEqual(["única", "per"]);
      expect(ids(byDay.get("2026-11-26"))).toEqual(["per"]);
    });
  });
});
