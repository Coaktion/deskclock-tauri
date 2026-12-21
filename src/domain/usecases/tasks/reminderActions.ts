import type { Task } from "@domain/entities/Task";

/**
 * Os botões dos avisos contra esquecimento (`specs/notificacao-com-botoes.md`).
 * `dismiss` só descarta: o SO fecha a notificação e o app nem fica sabendo.
 */
export type ReminderActionId = "start" | "resume" | "stop" | "dismiss";

/** O que o clique faz, conferido contra o estado de agora. `open` só traz o app. */
export type ReminderEffect = "start" | "resume" | "stop" | "open";

/**
 * O clique pode chegar muito depois do aviso — da Central de Ações, horas depois
 * —, e o estado pode ter mudado. A ação só vale se ainda descreve o mesmo
 * estado; senão o clique só abre o app.
 *
 * `context` é o id do registro ativo no instante do aviso. Na pausada, é o id
 * do registro **pausado**: retomar abre um registro novo (§6.1), então quem
 * retomou e pausou de novo tem outro id, e o botão daquela pausa antiga não age
 * sobre esta. É deliberado: o aviso fala de um episódio, e agir sobre outro
 * seria agir no escuro.
 */
export function resolveReminderAction(
  action: string,
  context: string | null,
  active: Pick<Task, "id" | "status"> | null
): ReminderEffect {
  switch (action) {
    case "start":
      return active ? "open" : "start";
    case "resume":
      return active?.status === "paused" && active.id === context ? "resume" : "open";
    case "stop":
      return active && active.status !== "completed" && active.id === context ? "stop" : "open";
    default:
      return "open";
  }
}
