import { useEffect, useRef } from "react";

// Ali o Ctrl+Z desfaz texto, não a ação.
function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return true;
  return (
    target.isContentEditable || !!target.closest('[contenteditable]:not([contenteditable="false"])')
  );
}

function isUndoShortcut(e: KeyboardEvent): boolean {
  return (e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "z";
}

/**
 * O Ctrl+Z da janela para um desfazer com prazo (exclusão, troca de tarefa).
 * Só consome a tecla quando há o que desfazer, e nunca num campo editável nem
 * com modal aberto — lá ela pertence a outro dono.
 *
 * As funções ficam em ref: quem chama passa funções novas a cada render, e o
 * ouvinte não precisa ser refeito por isso.
 */
export function useUndoShortcut(hasPending: () => boolean, undo: () => void) {
  const ref = useRef({ hasPending, undo });
  useEffect(() => {
    ref.current = { hasPending, undo };
  });

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || !isUndoShortcut(e) || !ref.current.hasPending()) return;
      if (isEditableTarget(e.target) || document.querySelector("[data-modal-open]")) return;
      e.preventDefault();
      ref.current.undo();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
