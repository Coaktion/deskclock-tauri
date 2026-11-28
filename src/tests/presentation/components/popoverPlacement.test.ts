import { describe, expect, it } from "vitest";
import { popoverPlacement } from "@presentation/components/popoverPlacement";

const viewport = { width: 1000, height: 700 };

describe("popoverPlacement", () => {
  it("mais espaço acima: abre para cima, ancorado à esquerda", () => {
    const trigger = { top: 500, bottom: 515, left: 100, right: 180 };
    expect(popoverPlacement(trigger, viewport, false)).toEqual({
      bottom: 204,
      maxHeight: 488,
      left: 96,
    });
  });

  it("mais espaço abaixo: abre para baixo", () => {
    const trigger = { top: 100, bottom: 115, left: 100, right: 180 };
    expect(popoverPlacement(trigger, viewport, false)).toEqual({
      top: 119,
      maxHeight: 573,
      left: 96,
    });
  });

  it("última coluna: ancora pela direita", () => {
    const trigger = { top: 500, bottom: 515, left: 900, right: 980 };
    expect(popoverPlacement(trigger, viewport, true)).toEqual({
      bottom: 204,
      maxHeight: 488,
      right: 20,
    });
  });

  it("gatilho colado à borda esquerda: não passa da folga da janela", () => {
    const trigger = { top: 100, bottom: 115, left: 2, right: 80 };
    expect(popoverPlacement(trigger, viewport, false).left).toBe(8);
  });

  it("empate entre os lados: abre para cima, como no desenho", () => {
    const trigger = { top: 340, bottom: 360, left: 100, right: 180 };
    expect(popoverPlacement(trigger, viewport, false).bottom).toBe(364);
  });
});
