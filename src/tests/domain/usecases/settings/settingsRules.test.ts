import { describe, expect, it } from "vitest";
import {
  DAILY_GOAL_RANGE,
  isHHMM,
  isIntegerInRange,
  isRoundingSlot,
  isWorkdayDays,
  normalizeRoundingSlots,
  toggleRoundingSlot,
  toggleWorkdayDay,
  workdayRangeError,
} from "@domain/usecases/settings/settingsRules";

describe("settingsRules", () => {
  it("aceita só inteiro dentro da faixa, como o campo numérico ao perder o foco", () => {
    expect(isIntegerInRange(8, DAILY_GOAL_RANGE)).toBe(true);
    expect(isIntegerInRange(24, DAILY_GOAL_RANGE)).toBe(true);
    expect(isIntegerInRange(0, DAILY_GOAL_RANGE)).toBe(false);
    expect(isIntegerInRange(25, DAILY_GOAL_RANGE)).toBe(false);
    expect(isIntegerInRange(7.5, DAILY_GOAL_RANGE)).toBe(false);
    expect(isIntegerInRange("8", DAILY_GOAL_RANGE)).toBe(false);
  });

  it("reconhece só os slots que a tela oferece", () => {
    expect(isRoundingSlot(15)).toBe(true);
    expect(isRoundingSlot(60)).toBe(true);
    expect(isRoundingSlot(7)).toBe(false);
    expect(isRoundingSlot(65)).toBe(false);
  });

  it("liga e desliga um slot mantendo a ordem crescente", () => {
    expect(toggleRoundingSlot([15, 45], 30)).toEqual([15, 30, 45]);
    expect(toggleRoundingSlot([15, 30, 45], 30)).toEqual([15, 45]);
    expect(toggleRoundingSlot([], 5)).toEqual([5]);
  });

  it("normaliza a lista sem repetição e em ordem", () => {
    expect(normalizeRoundingSlots([45, 15, 45, 30])).toEqual([15, 30, 45]);
    expect(normalizeRoundingSlots([])).toEqual([]);
  });

  it("aceita só hora HH:MM de 24h", () => {
    for (const ok of ["00:00", "09:00", "23:59"]) expect(isHHMM(ok), ok).toBe(true);
    for (const bad of ["9:00", "24:00", "12:60", "09:00:00", 900, ""]) {
      expect(isHHMM(bad), String(bad)).toBe(false);
    }
  });

  it("a jornada termina depois de começar", () => {
    expect(workdayRangeError("09:00", "18:00")).toBeNull();
    expect(workdayRangeError("09:00", "09:00")).not.toBeNull();
    expect(workdayRangeError("22:00", "06:00")).not.toBeNull();
  });

  it("dias da jornada: escala do Date, sem repetição, ao menos um", () => {
    for (const ok of [[1], [0, 6], [1, 3, 5]]) expect(isWorkdayDays(ok), String(ok)).toBe(true);
    for (const bad of [[], [7], [-1], [1, 1], [1.5], ["1"], "1,2", null]) {
      expect(isWorkdayDays(bad), JSON.stringify(bad)).toBe(false);
    }
  });

  it("alterna um dia em ordem crescente, sem desligar o último", () => {
    expect(toggleWorkdayDay([1, 5], 3)).toEqual([1, 3, 5]);
    expect(toggleWorkdayDay([1, 3, 5], 3)).toEqual([1, 5]);
    const last = [2];
    expect(toggleWorkdayDay(last, 2)).toBe(last);
  });
});
