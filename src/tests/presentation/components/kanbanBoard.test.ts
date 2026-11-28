import { describe, expect, it } from "vitest";
import type { PlannedTask } from "@domain/entities/PlannedTask";
import {
  kanbanGridColumns,
  DRAG_HINT,
  kanbanCardId,
  kanbanDragRule,
  kanbanDropTarget,
  kanbanInsertionIndex,
  movingLabel,
} from "@presentation/components/kanbanBoard";

const DAY = "2026-11-27"; // sexta

function makeTask(overrides: Partial<PlannedTask> = {}): PlannedTask {
  return {
    id: "t1",
    workspaceId: "ws-1",
    name: "Proposta comercial",
    projectId: null,
    categoryId: null,
    billable: true,
    scheduleType: "specific_date",
    scheduleDate: DAY,
    recurringDays: null,
    periodStart: null,
    periodEnd: null,
    completedDates: [],
    actions: [],
    sortOrder: 0,
    createdAt: "2026-11-20T12:00:00.000Z",
    customValues: {},
    ...overrides,
  };
}

describe("kanbanDragRule", () => {
  it("a data única pendente arrasta e diz o gesto", () => {
    expect(kanbanDragRule(makeTask(), DAY)).toEqual({ draggable: true, hint: DRAG_HINT.movable });
  });

  it("a recorrente não arrasta e manda editar os dias", () => {
    const rule = kanbanDragRule(
      makeTask({ scheduleType: "recurring", scheduleDate: null, recurringDays: [5] }),
      DAY
    );
    expect(rule).toEqual({ draggable: false, hint: DRAG_HINT.recurring });
  });

  it("o período não arrasta e manda editar as datas", () => {
    const rule = kanbanDragRule(
      makeTask({ scheduleType: "period", scheduleDate: null, periodStart: DAY }),
      DAY
    );
    expect(rule).toEqual({ draggable: false, hint: DRAG_HINT.period });
  });

  it("a data única concluída naquele dia não arrasta — perderia a conclusão", () => {
    const rule = kanbanDragRule(makeTask({ completedDates: [DAY] }), DAY);
    expect(rule).toEqual({ draggable: false, hint: DRAG_HINT.completed });
  });

  it("conclusão de outro dia não trava o arraste deste", () => {
    expect(kanbanDragRule(makeTask({ completedDates: ["2026-11-26"] }), DAY).draggable).toBe(true);
  });

  it("a recorrente concluída diz que é recorrente, não que está concluída", () => {
    const rule = kanbanDragRule(
      makeTask({ scheduleType: "recurring", recurringDays: [5], completedDates: [DAY] }),
      DAY
    );
    expect(rule.hint).toBe(DRAG_HINT.recurring);
  });
});

describe("kanbanDropTarget", () => {
  it("outro dia é o destino", () => {
    expect(kanbanDropTarget("2026-11-25", DAY)).toBe(DAY);
  });

  it("o mesmo dia ou fora de coluna não move", () => {
    expect(kanbanDropTarget(DAY, DAY)).toBeNull();
    expect(kanbanDropTarget(DAY, null)).toBeNull();
  });
});

describe("kanbanInsertionIndex", () => {
  const ordered = ["a", "b", "c", "d", "e"];

  it("cai depois de quem a precede na ordem da semana", () => {
    expect(kanbanInsertionIndex(ordered, ["a", "b", "e"], "c")).toBe(2);
  });

  it("vai para o topo quando precede a coluna inteira", () => {
    expect(kanbanInsertionIndex(ordered, ["b", "d"], "a")).toBe(0);
  });

  it("vai para o fim quando sucede a coluna inteira", () => {
    expect(kanbanInsertionIndex(ordered, ["a", "b"], "e")).toBe(2);
  });

  it("coluna vazia: posição zero", () => {
    expect(kanbanInsertionIndex(ordered, [], "c")).toBe(0);
  });

  it("a própria tarefa na coluna não conta", () => {
    expect(kanbanInsertionIndex(ordered, ["a", "c", "d"], "c")).toBe(1);
  });

  it("tarefa fora da ordem conhecida cai no fim", () => {
    expect(kanbanInsertionIndex(ordered, ["a", "b"], "z")).toBe(2);
  });
});

describe("movingLabel", () => {
  it("diz o dia por extenso e em minúscula", () => {
    expect(movingLabel(DAY)).toBe("Movendo para sexta…");
    expect(movingLabel("2026-11-28")).toBe("Movendo para sábado…");
  });
});

describe("kanbanCardId", () => {
  it("a mesma tarefa em dois dias tem dois ids", () => {
    expect(kanbanCardId("2026-11-26", "t1")).not.toBe(kanbanCardId(DAY, "t1"));
  });
});

describe("kanbanGridColumns", () => {
  it("dá às colunas a largura mínima do card, com ou sem o fim de semana", () => {
    expect(kanbanGridColumns(5)).toBe("grid-cols-[repeat(5,minmax(172px,1fr))]");
    expect(kanbanGridColumns(7)).toBe("grid-cols-[repeat(7,minmax(172px,1fr))]");
  });
});
