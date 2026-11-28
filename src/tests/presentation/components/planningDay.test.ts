import type { PlannedTask } from "@domain/entities/PlannedTask";
import { describe, expect, it } from "vitest";
import {
  completedOn,
  dayCounterLabel,
  dayGridColumns,
  dayMonthLabel,
  weekdayName,
  weekdayShort,
} from "@presentation/components/planningDay";

describe("planningDay", () => {
  it("rótulos do dia", () => {
    expect(weekdayShort("2026-11-23")).toBe("Seg");
    expect(weekdayShort("2026-11-29")).toBe("Dom");
    expect(weekdayName("2026-11-24")).toBe("terça");
    expect(dayMonthLabel("2026-11-23")).toBe("23/11");
  });

  it("contador: total sem concluída, fração com concluída, nada no dia vazio", () => {
    expect(dayCounterLabel(0, 4)).toBe("4");
    expect(dayCounterLabel(2, 4)).toBe("2/4");
    expect(dayCounterLabel(0, 0)).toBeNull();
  });

  it("concluídas no dia: conta só a conclusão gravada naquela data", () => {
    const tasks = [
      { completedDates: ["2026-11-23"] },
      { completedDates: ["2026-11-24"] },
      { completedDates: [] },
    ] as unknown as PlannedTask[];
    expect(completedOn(tasks, "2026-11-23")).toBe(1);
    expect(completedOn(tasks, "2026-11-25")).toBe(0);
  });

  it("grade de dias: 5 colunas sem o fim de semana, 7 com ele", () => {
    expect(dayGridColumns(5)).toBe("grid-cols-5");
    expect(dayGridColumns(7)).toBe("grid-cols-7");
  });
});
