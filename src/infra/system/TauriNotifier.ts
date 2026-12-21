import { invoke } from "@tauri-apps/api/core";
import type { INotifier } from "@domain/integrations/INotifier";

/**
 * Notificação do sistema pelo comando `show_notification` (Rust, via
 * `tauri-plugin-notification`). O `sendNotification` do pacote JS do plugin
 * passa por `new window.Notification(...)`, que não devolve erro: no Windows o
 * aviso sumia sem rastro. O comando grava envio e falha no log do app; aqui a
 * falha só não interrompe o tique.
 */
export class TauriNotifier implements INotifier {
  async notify(title: string, body: string): Promise<void> {
    try {
      await invoke("show_notification", { title, body });
    } catch {
      // Já registrado no log pelo comando; o próximo episódio tenta de novo.
    }
  }
}
