import { useCallback, useRef } from "react";

/** Registra quem passa a ter o desfazer, recebendo a função que o descarta. */
export type ClaimUndoSlot = (clear: () => void) => void;

/**
 * Uma vaga de desfazer para as ações sobre a tarefa ativa (trocar, cancelar):
 * só a última se desfaz. Sem ela, trocar de A para B e cancelar B deixaria os
 * dois pendentes, e um Ctrl+Z desfaria as duas ações — restaurando A por cima
 * de B. Quem registra um desfazer chama `claim` antes, e o dono anterior é
 * descartado.
 */
export function useUndoSlot(): ClaimUndoSlot {
  const ownerClearRef = useRef<(() => void) | null>(null);
  return useCallback((clear: () => void) => {
    ownerClearRef.current?.();
    ownerClearRef.current = clear;
  }, []);
}
