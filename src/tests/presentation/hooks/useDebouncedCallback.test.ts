import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useDebouncedCallback } from "@presentation/hooks/useDebouncedCallback";

describe("useDebouncedCallback", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("chama uma vez só, depois do intervalo sem novas chamadas", () => {
    const fn = vi.fn();
    const { result } = renderHook(() => useDebouncedCallback(fn, 300));

    act(() => result.current.run());
    act(() => vi.advanceTimersByTime(200));
    act(() => result.current.run());
    act(() => vi.advanceTimersByTime(299));
    expect(fn).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(1));
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("dispara a versão mais recente do callback", () => {
    const first = vi.fn();
    const latest = vi.fn();
    const { result, rerender } = renderHook(({ cb }) => useDebouncedCallback(cb, 300), {
      initialProps: { cb: first },
    });

    act(() => result.current.run());
    rerender({ cb: latest });
    act(() => vi.advanceTimersByTime(300));

    expect(first).not.toHaveBeenCalled();
    expect(latest).toHaveBeenCalledTimes(1);
  });

  it("cancel descarta a chamada agendada", () => {
    const fn = vi.fn();
    const { result } = renderHook(() => useDebouncedCallback(fn, 300));

    act(() => result.current.run());
    act(() => result.current.cancel());
    act(() => vi.advanceTimersByTime(1000));

    expect(fn).not.toHaveBeenCalled();
  });

  it("desmontar limpa o timer pendente", () => {
    const fn = vi.fn();
    const { result, unmount } = renderHook(() => useDebouncedCallback(fn, 300));

    act(() => result.current.run());
    unmount();
    act(() => vi.advanceTimersByTime(1000));

    expect(fn).not.toHaveBeenCalled();
  });

  it("devolve a mesma referência entre renders", () => {
    const { result, rerender } = renderHook(({ cb }) => useDebouncedCallback(cb, 300), {
      initialProps: { cb: vi.fn() },
    });
    const before = result.current;
    rerender({ cb: vi.fn() });
    expect(result.current).toBe(before);
  });
});
