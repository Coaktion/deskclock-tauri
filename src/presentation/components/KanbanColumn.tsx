import { useDroppable } from "@dnd-kit/core";
import { Plus } from "lucide-react";
import type { ReactNode } from "react";
import { DayCountBadge } from "@presentation/components/DayCountBadge";
import { dayMonthLabel, weekdayShort } from "@presentation/components/planningDay";
import { Button, SectionCard } from "@presentation/components/ui";

interface KanbanColumnProps {
  day: string;
  isToday: boolean;
  completed: number;
  total: number;
  /** A coluna é o destino do arraste em curso. */
  dropActive: boolean;
  /** Onde a tarefa arrastada vai cair, quando esta coluna é o destino. */
  dropIndex: number | null;
  onPlan: (dateISO: string) => void;
  /** Os cards, já na ordem da semana. */
  cards: ReactNode[];
}

/** A linha que mostra onde a tarefa cai (`kanban.dc.html`). */
const DROP_LINE = <div key="drop-line" className="h-0.5 shrink-0 rounded-sm mx-0.5 bg-accent" />;

/**
 * Um dia do Kanban na casca do `SectionCard` — o cabeçalho do desenho mora no
 * `leading`, e o contador no `action`, como na Lista. A lista de cards rola por
 * dentro; o **Planejar** fica fora dela, sempre à vista.
 */
export function KanbanColumn({
  day,
  isToday,
  completed,
  total,
  dropActive,
  dropIndex,
  onPlan,
  cards,
}: KanbanColumnProps) {
  const { setNodeRef } = useDroppable({ id: day });

  // Hoje leva o mesmo realce do destino do arraste (decisão da verificação
  // visual): borda e área dos cards em acento, sem a faixa tingida do tom.
  const highlighted = dropActive || isToday;

  const items =
    dropIndex === null
      ? cards
      : [...cards.slice(0, dropIndex), DROP_LINE, ...cards.slice(dropIndex)];

  return (
    <div ref={setNodeRef} className="flex min-h-0 min-w-0 flex-col">
      <SectionCard
        // `!`: a borda de acento precisa vencer a que o primitivo já pôs.
        className={`flex min-h-0 flex-1 flex-col${highlighted ? " border-accent!" : ""}`}
        leading={
          <span className="flex items-baseline gap-1.5">
            <span className={`text-sm font-semibold ${isToday ? "text-accent-text" : "text-fg"}`}>
              {weekdayShort(day)}
            </span>
            <span
              className={`font-mono text-micro tabular-nums ${
                isToday ? "text-accent-text" : "text-fg-muted"
              }`}
            >
              {dayMonthLabel(day)}
            </span>
          </span>
        }
        action={<DayCountBadge completed={completed} total={total} today={isToday} />}
        bodyClassName={`flex min-h-0 flex-1 flex-col${highlighted ? " bg-accent/6" : ""}`}
      >
        <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto p-2">{items}</div>
        <div className="shrink-0 px-2 pb-2">
          <Button
            variant="ghost"
            icon={<Plus size={14} />}
            onClick={() => onPlan(day)}
            className="px-2 py-1.5 hover:bg-raised"
          >
            Planejar
          </Button>
        </div>
      </SectionCard>
    </div>
  );
}
