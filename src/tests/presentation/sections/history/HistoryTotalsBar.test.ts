import { describe, expect, it } from "vitest";
import type { Task } from "@domain/entities/Task";
import { countProjects, shareOfTotal } from "@presentation/sections/history/HistoryTotalsBar";

const task = (projectId: string | null) => ({ projectId }) as Task;

describe("shareOfTotal", () => {
  it("escreve a fatia arredondada", () => {
    expect(shareOfTotal(2, 3)).toBe("67%");
    expect(shareOfTotal(0, 10)).toBe("0%");
  });

  it("cala sem total a dividir", () => {
    expect(shareOfTotal(0, 0)).toBeUndefined();
  });
});

describe("countProjects", () => {
  it("conta projetos distintos e ignora a tarefa sem projeto", () => {
    expect(countProjects([task("a"), task("a"), task("b"), task(null)])).toBe(2);
  });

  it("zera num resultado vazio", () => {
    expect(countProjects([])).toBe(0);
  });
});
