/**
 * O `title` do overlay compacto. Com tarefa ativa é o nome dela: o cronômetro
 * sozinho não diz o que está contando, e abrir o popup só para conferir era o
 * clique que o tooltip economiza.
 */
export function compactOverlayTitle(
  runningTask: { name: string | null } | null,
  workspaceName: string | null
): string {
  const base = runningTask
    ? runningTask.name?.trim() || "Tarefa sem nome"
    : "Ver tarefas planejadas";
  return workspaceName ? `${base} — ${workspaceName}` : base;
}
