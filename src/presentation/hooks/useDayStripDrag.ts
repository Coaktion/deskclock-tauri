import {
  snapRangeWithinGap,
  timeAtFraction,
  type TimeRange,
} from "@domain/usecases/tasks/DayStrip";
import type { PointerEvent as ReactPointerEvent, RefObject } from "react";
import { useRef, useState } from "react";

/** Abaixo disso o gesto é clique, e seleciona a lacuna inteira. */
const DRAG_THRESHOLD_PX = 4;

interface DragState {
  gap: TimeRange;
  anchorMs: number;
  startX: number;
  moved: boolean;
}

/** O trecho em arraste e onde o cursor está, em coordenadas da janela. */
export interface DayStripDragPreview {
  range: TimeRange;
  clientX: number;
  clientY: number;
}

interface UseDayStripDragOptions {
  span: TimeRange | null;
  trackRef: RefObject<HTMLElement | null>;
  onCommit: (range: TimeRange) => void;
}

/**
 * O arraste dentro de uma lacuna da faixa do dia. Pointer events com captura,
 * e não drag-and-drop do HTML5: o DnD nativo não entrega posição contínua no
 * WebKitGTK, e a captura mantém o arraste vivo quando o cursor sai da lacuna
 * (o trecho só não passa da borda dela, que é regra do domínio).
 *
 * Só a lacuna recebe os handlers — começar num apontamento ou fora de lacuna
 * não faz nada, sem precisar perguntar onde o gesto começou.
 */
export function useDayStripDrag({ span, trackRef, onCommit }: UseDayStripDragOptions) {
  const drag = useRef<DragState | null>(null);
  const [preview, setPreview] = useState<DayStripDragPreview | null>(null);

  function timeAtClientX(clientX: number): number | null {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!span || !rect || rect.width <= 0) return null;
    return timeAtFraction(span, (clientX - rect.left) / rect.width);
  }

  function draftFor(d: DragState, clientX: number): TimeRange | null {
    const pointerMs = timeAtClientX(clientX);
    return pointerMs == null ? null : snapRangeWithinGap(d.gap, d.anchorMs, pointerMs);
  }

  function end() {
    drag.current = null;
    setPreview(null);
  }

  function gapHandlers(gap: TimeRange) {
    return {
      onPointerDown(e: ReactPointerEvent<HTMLElement>) {
        // Só o botão principal; `> 0` e não `!== 0` porque o jsdom, sem
        // PointerEvent, entrega o evento sem `button`.
        if (e.button > 0) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture?.(e.pointerId);
        drag.current = {
          gap,
          anchorMs: timeAtClientX(e.clientX) ?? gap.startMs,
          startX: e.clientX,
          moved: false,
        };
      },
      onPointerMove(e: ReactPointerEvent<HTMLElement>) {
        const d = drag.current;
        if (!d) return;
        if (!d.moved && Math.abs(e.clientX - d.startX) < DRAG_THRESHOLD_PX) return;
        d.moved = true;
        const range = draftFor(d, e.clientX);
        setPreview(range && { range, clientX: e.clientX, clientY: e.clientY });
      },
      onPointerUp(e: ReactPointerEvent<HTMLElement>) {
        const d = drag.current;
        end();
        if (!d) return;
        onCommit((d.moved && draftFor(d, e.clientX)) || d.gap);
      },
      onPointerCancel: end,
    };
  }

  return { draft: preview?.range ?? null, preview, gapHandlers };
}
