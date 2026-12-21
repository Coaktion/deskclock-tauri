import { useCallback, useEffect, useMemo, useRef } from "react";

export interface DebouncedCallback {
  /** Agenda a chamada para `delayMs` depois da última vez que foi pedida. */
  run: () => void;
  /** Descarta a chamada agendada, se houver. */
  cancel: () => void;
}

/**
 * Adia `callback` até `delayMs` sem novas chamadas. Quem dispara é sempre a
 * versão **mais recente** do callback, e não a da tecla que agendou: a busca
 * que roda 300 ms depois tem de ver os filtros como estão ao disparar, não como
 * estavam na primeira tecla.
 */
export function useDebouncedCallback(callback: () => void, delayMs: number): DebouncedCallback {
  const callbackRef = useRef(callback);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  const cancel = useCallback(() => {
    if (timerRef.current === null) return;
    clearTimeout(timerRef.current);
    timerRef.current = null;
  }, []);

  const run = useCallback(() => {
    cancel();
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      callbackRef.current();
    }, delayMs);
  }, [cancel, delayMs]);

  useEffect(() => cancel, [cancel]);

  return useMemo(() => ({ run, cancel }), [run, cancel]);
}
