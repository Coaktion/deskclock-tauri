/** Botão da notificação: o `id` volta no clique, o `label` é o que aparece. */
export interface NotificationAction {
  id: string;
  label: string;
}

export interface NotificationOptions {
  /**
   * Sem botões, a notificação é só texto. Com botões, onde o SO não os suporta
   * (macOS) ela também sai só com o texto.
   */
  actions?: NotificationAction[];
  /** Contexto opaco que o clique devolve junto com o `id` do botão. */
  context?: string | null;
}

/**
 * Notificação do sistema operacional — a que aparece com a janela na bandeja,
 * ao contrário do toast do app. Sem permissão, não avisa e não falha.
 */
export interface INotifier {
  notify(title: string, body: string, options?: NotificationOptions): Promise<void>;
}
