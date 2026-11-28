/** Folga entre o gatilho e o painel, e entre o painel e a borda da janela. */
const GAP = 4;
const EDGE = 8;

/** O retângulo do gatilho, no recorte que a conta usa (`DOMRect` serve). */
export interface TriggerRect {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface Viewport {
  width: number;
  height: number;
}

/** Posição `fixed` do painel; só um par de lados vem preenchido. */
export interface PopoverPlacement {
  top?: number;
  bottom?: number;
  left?: number;
  right?: number;
  maxHeight: number;
}

/**
 * Onde o popover das recorrentes abre, medido no gatilho no instante da
 * abertura. Para cima (como no desenho) quando há ao menos tanto espaço acima
 * quanto abaixo, para baixo senão; a altura fica limitada ao espaço do lado
 * escolhido, e o painel rola por dentro. `alignEnd` ancora pela direita — a
 * última coluna da grade, onde abrir para a direita passaria da borda.
 */
export function popoverPlacement(
  trigger: TriggerRect,
  viewport: Viewport,
  alignEnd: boolean
): PopoverPlacement {
  const above = trigger.top;
  const below = viewport.height - trigger.bottom;
  const horizontal = alignEnd
    ? { right: viewport.width - trigger.right }
    : { left: Math.max(EDGE, trigger.left - GAP) };
  return above >= below
    ? { bottom: viewport.height - trigger.top + GAP, maxHeight: above - GAP - EDGE, ...horizontal }
    : { top: trigger.bottom + GAP, maxHeight: below - GAP - EDGE, ...horizontal };
}
