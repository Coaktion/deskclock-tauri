import { useLayoutEffect, useRef, useState } from "react";

/**
 * A altura de um elemento, acompanhada enquanto ele muda de tamanho. É medida,
 * e não constante, porque a linha da semana da Alocação divide a altura da
 * janela — e é ela que decide quantas tarefas cabem antes do "+N mais".
 */
export function useElementHeight<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [height, setHeight] = useState(0);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // `clientHeight` e `contentRect` medem a mesma caixa (sem a borda da linha).
    setHeight(el.clientHeight);
    const observer = new ResizeObserver(([entry]) => setHeight(entry.contentRect.height));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return { ref, height };
}
