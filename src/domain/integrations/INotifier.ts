/**
 * Notificação do sistema operacional — a que aparece com a janela na bandeja,
 * ao contrário do toast do app. Sem permissão, não avisa e não falha.
 */
export interface INotifier {
  notify(title: string, body: string): Promise<void>;
}
