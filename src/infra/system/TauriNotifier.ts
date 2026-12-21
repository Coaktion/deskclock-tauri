import { invoke } from "@tauri-apps/api/core";
import type { INotifier, NotificationOptions } from "@domain/integrations/INotifier";

/**
 * Notificação do sistema pelo comando `show_notification` (Rust). O
 * `sendNotification` do pacote JS do plugin passa por `new window.Notification(...)`,
 * que não devolve erro: no Windows o aviso sumia sem rastro. O comando grava
 * envio e falha no log do app; aqui a falha só não interrompe o tique.
 *
 * Os botões saem por um caminho próprio de cada SO (toast por protocolo no
 * Windows, D-Bus no Linux), e o clique volta como o evento `reminder:action`.
 */
export class TauriNotifier implements INotifier {
  async notify(title: string, body: string, options: NotificationOptions = {}): Promise<void> {
    try {
      await invoke("show_notification", {
        title,
        body,
        actions: options.actions?.length ? options.actions : null,
        ctx: options.context ?? null,
      });
    } catch {
      // Já registrado no log pelo comando; o próximo episódio tenta de novo.
    }
  }
}
