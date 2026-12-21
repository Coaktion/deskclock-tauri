import type { Task } from "@domain/entities/Task";

/** O nome da tarefa como as mensagens o escrevem, com o rótulo da tarefa sem nome. */
export function taskLabel(task: Pick<Task, "name">): string {
  return task.name?.trim() || "Sem nome";
}

const DISCARDED_NOTE = {
  task: "A anterior foi descartada (menos de 1 minuto).",
  segment: "O último trecho da anterior foi descartado (menos de 1 minuto).",
} as const;

/**
 * A troca cala os toasts da parada (`onSynced`), então o descarte e os
 * problemas do envio vêm aqui.
 */
export function switchedMessage(
  from: Task,
  to: Task,
  problems: string[],
  discarded: "task" | "segment" | null = null
): string {
  const notes = [...(discarded ? [DISCARDED_NOTE[discarded]] : []), ...problems];
  const base = `Trocado de ${taskLabel(from)} para ${taskLabel(to)}`;
  return notes.length > 0 ? `${base}. ${notes.join(" ")}` : base;
}

export function undoneMessage(sentTo: string[]): string {
  if (sentTo.length === 0) return "Troca desfeita.";
  return `Troca desfeita. O que já foi enviado para ${sentTo.join(" e ")} fica como está.`;
}
