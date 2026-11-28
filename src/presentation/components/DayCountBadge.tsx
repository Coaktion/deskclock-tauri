import { dayCounterLabel } from "@presentation/components/planningDay";
import { Badge } from "@presentation/components/ui";

interface DayCountBadgeProps {
  completed: number;
  total: number;
  /** O dia corrente leva o tom de acento, como o cartão que o encabeça. */
  today: boolean;
}

/** O contador do dia no cabeçalho do cartão — o mesmo na Lista e no Kanban. */
export function DayCountBadge({ completed, total, today }: DayCountBadgeProps) {
  const label = dayCounterLabel(completed, total);
  if (label === null) return null;
  return (
    <Badge tone={today ? "accent" : "neutral"} className="font-mono tabular-nums">
      {label}
    </Badge>
  );
}
