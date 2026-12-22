import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { dayStripSpan } from "@domain/usecases/tasks/DayStrip";
import { buildDayTimeline, type DayGap } from "@domain/usecases/tasks/DayTimeline";
import { RetroactiveDayStrip } from "@presentation/components/retroactive/RetroactiveDayStrip";
import { localISO } from "../../../helpers/localTime";

/**
 * Exceção à regra de não renderizar componente de tela (`docs-internal/testes.md`):
 * a primeira versão da T7 derrubava a tela no carregamento, com o dia ainda "",
 * e o que se afirma aqui é que o estado inicial renderiza — mais o contrato do
 * clique na lacuna, que é a ação da faixa.
 */

const DATE = "2026-12-10";
const LATER = new Date(localISO(2026, 12, 20, 12));

type Props = ComponentProps<typeof RetroactiveDayStrip>;

function stripProps(date: string, overrides: Partial<Props> = {}): Props {
  const input = { tasks: [], date, workdayStart: "09:00", workdayEnd: "18:00" };
  const gaps = date
    ? buildDayTimeline({ ...input, now: LATER }).flatMap((i): DayGap[] =>
        i.kind === "gap" ? [i.gap] : []
      )
    : [];
  return {
    span: dayStripSpan(input),
    entries: [],
    gaps,
    nowMs: LATER.getTime(),
    selection: null,
    projects: [],
    onSelect: vi.fn(),
    ...overrides,
  };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("RetroactiveDayStrip", () => {
  it("antes do dia carregar (data vazia) não desenha nada e não lança", () => {
    const { container } = render(<RetroactiveDayStrip {...stripProps("")} />);
    expect(container.innerHTML).toBe("");
  });

  it("dia sem apontamentos mostra a jornada como uma lacuna focável", () => {
    render(<RetroactiveDayStrip {...stripProps(DATE)} />);
    const gap = screen.getByRole("button", { name: "Sem registro, 09:00 a 18:00, 9h" });
    expect(gap.tabIndex).toBe(0);
  });

  it("clicar na lacuna preenche o formulário com ela inteira", () => {
    const props = stripProps(DATE);
    render(<RetroactiveDayStrip {...props} />);
    const gap = screen.getByRole("button", { name: /Sem registro/ });
    fireEvent.pointerDown(gap, { button: 0, pointerId: 1, clientX: 10 });
    fireEvent.pointerUp(gap, { button: 0, pointerId: 1, clientX: 10 });
    expect(props.onSelect).toHaveBeenCalledTimes(1);
    expect(props.onSelect).toHaveBeenCalledWith("09:00", 9 * 3600);
  });

  it("arrastando, mostra a duração do trecho junto ao cursor e some ao soltar", () => {
    // O jsdom não tem PointerEvent, e sem ele o fireEvent descarta clientX/Y.
    vi.stubGlobal("PointerEvent", MouseEvent);
    // Jornada 09:00–18:00 num trilho de 540px: 1px = 1 min.
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      left: 0,
      width: 540,
    } as DOMRect);
    render(<RetroactiveDayStrip {...stripProps(DATE)} />);
    const gap = screen.getByRole("button", { name: /Sem registro/ });
    fireEvent.pointerDown(gap, { button: 0, pointerId: 1, clientX: 0 });
    expect(screen.queryByTestId("day-strip-drag-duration")).toBeNull();
    fireEvent.pointerMove(gap, { pointerId: 1, clientX: 90, clientY: 40 });
    const label = screen.getByTestId("day-strip-drag-duration");
    expect(label.textContent).toBe("1h30");
    expect(label.style.left).toBe("90px");
    expect(label.style.top).toBe("40px");
    fireEvent.pointerUp(gap, { button: 0, pointerId: 1, clientX: 90 });
    expect(screen.queryByTestId("day-strip-drag-duration")).toBeNull();
  });

  it("perto da borda direita da janela, o rótulo passa para a esquerda do cursor", () => {
    vi.stubGlobal("PointerEvent", MouseEvent);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      left: 0,
      width: 540,
    } as DOMRect);
    render(<RetroactiveDayStrip {...stripProps(DATE)} />);
    const gap = screen.getByRole("button", { name: /Sem registro/ });
    fireEvent.pointerDown(gap, { button: 0, pointerId: 1, clientX: 0 });
    fireEvent.pointerMove(gap, { pointerId: 1, clientX: window.innerWidth - 10 });
    expect(screen.getByTestId("day-strip-drag-duration").className).toContain("-translate-x-full");
  });

  it("Enter na lacuna faz o mesmo que o clique", () => {
    const props = stripProps(DATE);
    render(<RetroactiveDayStrip {...props} />);
    fireEvent.keyDown(screen.getByRole("button", { name: /Sem registro/ }), { key: "Enter" });
    expect(props.onSelect).toHaveBeenCalledWith("09:00", 9 * 3600);
  });
});
