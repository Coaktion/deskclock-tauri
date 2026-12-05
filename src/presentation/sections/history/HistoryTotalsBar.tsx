import type { Task } from "@domain/entities/Task";
import type { HistoryTotals } from "@domain/usecases/tasks/GetHistoryTotals";
import { KpiCard } from "@presentation/components/ui";
import { formatHHMMSS } from "@shared/utils/time";

/** Fatia de `part` no total, já escrita — ausente quando não há total a dividir. */
export function shareOfTotal(part: number, total: number): string | undefined {
  if (total <= 0) return undefined;
  return `${Math.round((part / total) * 100)}%`;
}

/** Projetos distintos do resultado; a tarefa sem projeto não conta como um. */
export function countProjects(tasks: Task[]): number {
  return new Set(tasks.map((t) => t.projectId).filter((id) => id != null)).size;
}

interface HistoryTotalsBarProps {
  totals: HistoryTotals;
  tasks: Task[];
  onOpenTimeline: () => void;
}

/**
 * A faixa de totalizadores do Histórico, compacta para caber na altura que era
 * do seletor de abas. O quinto cartão é a porta para a linha do tempo e a
 * distribuição por projeto, que abrem em modal.
 */
export function HistoryTotalsBar({ totals, tasks, onOpenTimeline }: HistoryTotalsBarProps) {
  const projectCount = countProjects(tasks);

  return (
    <div className="flex gap-2">
      <KpiCard compact label="Total" value={formatHHMMSS(totals.totalSeconds)} />
      <KpiCard
        compact
        label="Billable"
        value={formatHHMMSS(totals.billableSeconds)}
        aside={shareOfTotal(totals.billableSeconds, totals.totalSeconds)}
        tone="billable"
      />
      <KpiCard
        compact
        label="Non-billable"
        value={formatHHMMSS(totals.nonBillableSeconds)}
        aside={shareOfTotal(totals.nonBillableSeconds, totals.totalSeconds)}
        tone="muted"
      />
      <KpiCard compact label="Registros" value={String(totals.count)} tone="muted" />
      <KpiCard
        compact
        label="Linha do tempo"
        value={`${projectCount} ${projectCount === 1 ? "projeto" : "projetos"}`}
        tone="muted"
        // Sem tarefa, o modal abriria com a pista vazia e sem distribuição: o
        // cartão fica só informativo.
        onClick={tasks.length > 0 ? onOpenTimeline : undefined}
      />
    </div>
  );
}
