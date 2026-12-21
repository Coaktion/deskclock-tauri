import { useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { resolveReminderAction } from "@domain/usecases/tasks/reminderActions";
import { useRunningTask } from "@presentation/hooks/useRunningTask";
import { OVERLAY_EVENTS } from "@shared/types/overlayEvents";

/** O que o Rust entrega depois de validar e consumir o nonce do aviso. */
export interface ReminderActionPayload {
  action: string;
  ctx: string | null;
  nonce: string;
}

/**
 * Executa o botão clicado num aviso contra esquecimento
 * (`specs/notificacao-com-botoes.md`). O Rust já trouxe a janela para a frente;
 * aqui só se decide, contra o estado de agora, se a ação ainda vale.
 *
 * Só monta na janela principal, onde moram as regras de parada.
 *
 * **Os dois caminhos descrevem a mesma entrega** — o evento (app aberto) e o
 * pendente (webview recarregado) —, e o `listen` sob StrictMode já entregou
 * evento em duplicata neste projeto. O nonce é único por aviso e o Rust o
 * consome uma vez, então ele é a chave de deduplicação.
 *
 * Num boot frio pelo link o nonce nunca vale (eles vivem em memória), e o Rust
 * só abre o app: o pendente cobre o webview que recarregou com o processo vivo.
 */
export function useReminderActions(onStartRequest: () => void) {
  const { runningTask, resumeTask, stopTask } = useRunningTask();
  const latest = useRef({ runningTask, resumeTask, stopTask, onStartRequest });
  latest.current = { runningTask, resumeTask, stopTask, onStartRequest };
  const handledRef = useRef(new Set<string>());

  useEffect(() => {
    async function handle(payload: ReminderActionPayload | null) {
      if (!payload || handledRef.current.has(payload.nonce)) return;
      handledRef.current.add(payload.nonce);
      const current = latest.current;
      switch (resolveReminderAction(payload.action, payload.ctx, current.runningTask)) {
        case "start":
          current.onStartRequest();
          return;
        case "resume":
          await current.resumeTask();
          return;
        case "stop":
          // Como o atalho global de parar: o clique no botão já é a decisão.
          await current.stopTask(false);
          return;
        case "open":
          return;
      }
    }

    const unlisten = listen<ReminderActionPayload>(
      OVERLAY_EVENTS.REMINDER_ACTION,
      ({ payload }) => {
        // Consome o pendente gêmeo do evento: deixado no Rust, um recarregamento
        // posterior da janela repetiria a ação, e a marca de deduplicação não
        // sobrevive ao recarregamento.
        invoke("get_pending_reminder_action").catch(() => {});
        handle(payload).catch(() => {});
      }
    );
    invoke<ReminderActionPayload | null>("get_pending_reminder_action")
      .then(handle)
      .catch(() => {});
    return () => {
      unlisten.then((fn) => fn());
    };
  }, []);
}
