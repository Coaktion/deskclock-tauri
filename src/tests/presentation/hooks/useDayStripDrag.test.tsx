import type { PointerEvent as ReactPointerEvent } from "react";
import { describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import type { TimeRange } from "@domain/usecases/tasks/DayStrip";
import { useDayStripDrag } from "@presentation/hooks/useDayStripDrag";

const MIN = 60_000;
/** Faixa 09:00–19:00 (em ms "de brinquedo", sem fuso) num trilho de 600px: 1px = 1 min. */
const SPAN: TimeRange = { startMs: 540 * MIN, endMs: 1140 * MIN };
const GAP: TimeRange = { startMs: 600 * MIN, endMs: 720 * MIN };

function pointer(clientX: number, clientY = 0) {
  return {
    button: 0,
    clientX,
    clientY,
    pointerId: 1,
    preventDefault() {},
    currentTarget: { setPointerCapture() {} },
  } as unknown as ReactPointerEvent<HTMLElement>;
}

function renderDrag() {
  const onCommit = vi.fn();
  const track = { getBoundingClientRect: () => ({ left: 0, width: 600 }) } as HTMLElement;
  const hook = renderHook(() =>
    useDayStripDrag({ span: SPAN, trackRef: { current: track }, onCommit })
  );
  return { ...hook, onCommit };
}

describe("useDayStripDrag", () => {
  it("clique (menos de 4px) seleciona a lacuna inteira", () => {
    const { result, onCommit } = renderDrag();
    const h = result.current.gapHandlers(GAP);
    act(() => h.onPointerDown(pointer(80)));
    act(() => h.onPointerMove(pointer(82)));
    act(() => h.onPointerUp(pointer(82)));
    expect(onCommit).toHaveBeenCalledWith(GAP);
  });

  it("arraste seleciona o trecho encaixado em 15 min", () => {
    const { result, onCommit } = renderDrag();
    const h = result.current.gapHandlers(GAP);
    // 10:20 → 11:05: início desce para 10:15, fim sobe para 11:15.
    act(() => h.onPointerDown(pointer(80)));
    act(() => h.onPointerMove(pointer(125)));
    expect(result.current.draft).toEqual({ startMs: 615 * MIN, endMs: 675 * MIN });
    act(() => h.onPointerUp(pointer(125)));
    expect(onCommit).toHaveBeenCalledWith({ startMs: 615 * MIN, endMs: 675 * MIN });
    expect(result.current.draft).toBeNull();
  });

  it("expõe onde o cursor está junto do trecho, para o rótulo de duração", () => {
    const { result } = renderDrag();
    const h = result.current.gapHandlers(GAP);
    act(() => h.onPointerDown(pointer(80, 10)));
    expect(result.current.preview).toBeNull();
    act(() => h.onPointerMove(pointer(125, 14)));
    expect(result.current.preview).toEqual({
      range: { startMs: 615 * MIN, endMs: 675 * MIN },
      clientX: 125,
      clientY: 14,
    });
    act(() => h.onPointerCancel());
    expect(result.current.preview).toBeNull();
  });
});
