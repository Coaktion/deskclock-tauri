import { describe, expect, it } from "vitest";
import type { PlannedTask } from "@domain/entities/PlannedTask";
import type { Project } from "@domain/entities/Project";
import { occurrencesByDay } from "@domain/utils/plannedOccurrence";
import {
  allocationMonthGrid,
  allocationWeekBars,
  cellCapacity,
  monthLabel,
  projectDaySummary,
  shiftMonth,
  weekOffsetOf,
} from "@presentation/components/allocationGrid";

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
    createdAt: "2026-01-01T12:00:00.000Z",
    customValues: {},
    ...schedule,
  };
}

const period = (id: string, periodStart: string | null, periodEnd: string | null) =>
  planned(id, { scheduleType: "period", periodStart, periodEnd });

const project = (id: string, name: string): Project => ({
  id,
  workspaceId: "ws-1",
  name,
  colorIndex: 0,
});

/** As semanas de novembro de 2026 (dia 1 é domingo) em dias visíveis. */
const nov = (weekStartsOn: 0 | 1, showWeekend: boolean) =>
  allocationMonthGrid(2026, 10, weekStartsOn, showWeekend);

describe("allocationMonthGrid", () => {
  it("vai da semana do dia 1 à do último dia, em dias úteis", () => {
    const grid = nov(1, false);
    // A semana de 26/10 entra inteira fora do mês: é ela que contém o domingo, dia 1.
    expect(grid.weeks.map((w) => w[0].iso)).toEqual([
      "2026-10-26",
      "2026-11-02",
      "2026-11-09",
      "2026-11-16",
      "2026-11-23",
      "2026-11-30",
    ]);
    expect(grid.weeks.every((w) => w.length === 5)).toBe(true);
    expect(grid.weeks[0].every((d) => d.outside)).toBe(true);
    expect(grid.weeks[5].map((d) => [d.iso, d.outside])).toEqual([
      ["2026-11-30", false],
      ["2026-12-01", true],
      ["2026-12-02", true],
      ["2026-12-03", true],
      ["2026-12-04", true],
    ]);
  });

  it("o intervalo a carregar cobre as semanas inteiras, fim de semana incluso", () => {
    expect(nov(1, false)).toMatchObject({ start: "2026-10-26", end: "2026-12-06" });
  });

  it("com fim de semana e semana começando no domingo, sete dias por linha", () => {
    const grid = nov(0, true);
    expect(grid.weeks[0].map((d) => d.iso)).toEqual([
      "2026-11-01",
      "2026-11-02",
      "2026-11-03",
      "2026-11-04",
      "2026-11-05",
      "2026-11-06",
      "2026-11-07",
    ]);
    expect(grid.weeks).toHaveLength(5);
    expect(grid.weeks[0][0]).toMatchObject({ day: 1, outside: false });
  });

  it("fevereiro que cabe em quatro semanas tem quatro linhas", () => {
    // Fevereiro de 2027 começa numa segunda e tem 28 dias.
    expect(allocationMonthGrid(2027, 1, 1, true).weeks).toHaveLength(4);
  });
});

describe("shiftMonth e monthLabel", () => {
  it("desloca a partir do mês de hoje, atravessando o ano", () => {
    expect(shiftMonth("2026-11-28", 0)).toEqual({ year: 2026, month: 10 });
    expect(shiftMonth("2026-11-28", 2)).toEqual({ year: 2027, month: 0 });
    expect(shiftMonth("2026-01-31", -1)).toEqual({ year: 2025, month: 11 });
  });

  it("escreve o mês por extenso", () => {
    expect(monthLabel(2026, 10)).toBe("Novembro de 2026");
  });
});

describe("weekOffsetOf", () => {
  it("conta as semanas entre a de hoje e a do dia", () => {
    // 2026-11-28 é sábado; com a semana na segunda, a dele começa em 23/11.
    expect(weekOffsetOf("2026-11-23", "2026-11-28", 1)).toBe(0);
    expect(weekOffsetOf("2026-11-22", "2026-11-28", 1)).toBe(-1);
    expect(weekOffsetOf("2026-12-07", "2026-11-28", 1)).toBe(2);
  });

  it("respeita o começo da semana", () => {
    // Domingo, 29/11: semana seguinte quando a semana começa no domingo.
    expect(weekOffsetOf("2026-11-29", "2026-11-28", 0)).toBe(1);
    expect(weekOffsetOf("2026-11-29", "2026-11-28", 1)).toBe(0);
  });
});

describe("allocationWeekBars", () => {
  const week = nov(1, false).weeks[4]; // 23/11 a 27/11

  it("faixa dentro da semana tem as colunas do período e os dois raios", () => {
    const { bars, laneCount } = allocationWeekBars([period("p", "2026-11-24", "2026-11-26")], week);
    expect(laneCount).toBe(1);
    expect(bars).toEqual([
      expect.objectContaining({
        startCol: 1,
        endCol: 3,
        lane: 0,
        continuesBefore: false,
        continuesAfter: false,
        dim: false,
      }),
    ]);
  });

  it("faixa que vem e vai para outra semana perde os raios daquele lado", () => {
    const { bars } = allocationWeekBars([period("p", "2026-11-18", "2026-12-02")], week);
    expect(bars[0]).toMatchObject({
      startCol: 0,
      endCol: 4,
      continuesBefore: true,
      continuesAfter: true,
    });
  });

  it("sobrepostas empilham, e a lane livre é reaproveitada", () => {
    const { bars, laneCount } = allocationWeekBars(
      [
        period("a", "2026-11-18", "2026-11-24"),
        period("b", "2026-11-23", "2026-11-27"),
        period("c", "2026-11-26", "2026-11-27"),
      ],
      week
    );
    expect(bars.map((b) => [b.task.id, b.lane])).toEqual([
      ["a", 0],
      ["b", 1],
      ["c", 0],
    ]);
    expect(laneCount).toBe(2);
  });

  it("período sem início não aparece; sem fim vai até o fim da grade", () => {
    const { bars } = allocationWeekBars(
      [period("sem-inicio", null, "2026-11-30"), period("aberto", "2026-11-25", null)],
      week
    );
    expect(bars.map((b) => b.task.id)).toEqual(["aberto"]);
    expect(bars[0]).toMatchObject({ startCol: 2, endCol: 4, continuesAfter: true });
  });

  it("período só no fim de semana oculto não gera faixa", () => {
    const { bars, laneCount } = allocationWeekBars(
      [period("fds", "2026-11-28", "2026-11-29")],
      week
    );
    expect(bars).toEqual([]);
    expect(laneCount).toBe(0);
  });

  it("esmaece a faixa cujas duas pontas visíveis estão fora do mês", () => {
    const last = nov(1, false).weeks[5]; // 30/11 a 04/12
    const { bars } = allocationWeekBars(
      [period("dez", "2026-12-01", "2026-12-04"), period("vira", "2026-11-30", "2026-12-02")],
      last
    );
    expect(bars.map((b) => [b.task.id, b.dim])).toEqual([
      ["vira", false],
      ["dez", true],
    ]);
  });

  it("ignora o que não é período", () => {
    const { bars } = allocationWeekBars([planned("u", { scheduleDate: "2026-11-24" })], week);
    expect(bars).toEqual([]);
  });
});

describe("projectDaySummary", () => {
  const projects = [project("a", "Alfa"), project("b", "Beta"), project("c", "Charlie")];

  it("conta dias do mês com ao menos uma planejada, do maior para o menor", () => {
    const grid = nov(1, false);
    const tasks = [
      planned("u1", { projectId: "a", scheduleDate: "2026-11-03" }),
      planned("u2", { projectId: "a", scheduleDate: "2026-11-03" }),
      // Fora do mês: não conta, mesmo visível na grade.
      planned("u3", { projectId: "a", scheduleDate: "2026-12-01" }),
      { ...period("p", "2026-11-26", "2026-12-02"), projectId: "b" },
      // Segundas a partir da criação (16/11): 16, 23 e 30.
      planned("r", {
        projectId: "c",
        scheduleType: "recurring",
        recurringDays: [1],
        createdAt: "2026-11-16T12:00:00.000Z",
      }),
      // Sem projeto: o resumo é por projeto.
      planned("solta", { scheduleDate: "2026-11-04" }),
    ];
    const byDay = occurrencesByDay(tasks, grid.start, grid.end, { respectCreatedAt: true });
    const summary = projectDaySummary(byDay, grid.weeks, projects);
    // b: 26, 27 e 30 — o 28 e o 29 são fim de semana oculto.
    expect(summary.map((s) => [s.project.name, s.days])).toEqual([
      ["Beta", 3],
      ["Charlie", 3],
      ["Alfa", 1],
    ]);
  });

  it("projeto sem dia no mês não aparece", () => {
    const grid = nov(1, false);
    const byDay = occurrencesByDay([], grid.start, grid.end);
    expect(projectDaySummary(byDay, grid.weeks, projects)).toEqual([]);
  });
});

describe("cellCapacity", () => {
  // Linha de 88px, como no desenho: (88 - 22 do número - 6 de padding) / 15 = 4 linhas sem lane.
  it("cabe tudo: sem rodapé de excedente", () => {
    expect(
      cellCapacity({ rowHeight: 88, laneCount: 0, hasRecurring: false, itemCount: 4 })
    ).toEqual({ shown: 4, more: 0 });
  });

  it("excedente sem recorrente: o rodapé toma uma linha", () => {
    expect(
      cellCapacity({ rowHeight: 88, laneCount: 0, hasRecurring: false, itemCount: 5 })
    ).toEqual({ shown: 3, more: 2 });
  });

  it("recorrente já reserva a linha do rodapé", () => {
    expect(cellCapacity({ rowHeight: 88, laneCount: 0, hasRecurring: true, itemCount: 3 })).toEqual(
      {
        shown: 3,
        more: 0,
      }
    );
    expect(cellCapacity({ rowHeight: 88, laneCount: 0, hasRecurring: true, itemCount: 5 })).toEqual(
      {
        shown: 3,
        more: 2,
      }
    );
  });

  it("cada lane de período tira 18px", () => {
    // (102 - 28 - 36) / 15 = 2 linhas; com recorrente, 1 item.
    expect(
      cellCapacity({ rowHeight: 102, laneCount: 2, hasRecurring: true, itemCount: 3 })
    ).toEqual({
      shown: 1,
      more: 2,
    });
  });

  it("altura fora do múltiplo de 15: o padding da célula entra na conta", () => {
    // (87 - 28) / 15 = 3,9 → 3 linhas; sem o padding seriam 4, e a quarta vazaria
    // sobre o número do dia da semana seguinte.
    expect(
      cellCapacity({ rowHeight: 87, laneCount: 0, hasRecurring: false, itemCount: 4 })
    ).toEqual({ shown: 2, more: 2 });
    expect(
      cellCapacity({ rowHeight: 97, laneCount: 0, hasRecurring: false, itemCount: 4 })
    ).toEqual({ shown: 4, more: 0 });
  });

  it("linha ainda não medida mostra ao menos o rodapé", () => {
    expect(cellCapacity({ rowHeight: 0, laneCount: 0, hasRecurring: false, itemCount: 2 })).toEqual(
      {
        shown: 0,
        more: 2,
      }
    );
    expect(cellCapacity({ rowHeight: 0, laneCount: 0, hasRecurring: false, itemCount: 1 })).toEqual(
      {
        shown: 1,
        more: 0,
      }
    );
  });
});
