import { useEffect, useRef, type RefObject } from "react";
import { Repeat2 } from "lucide-react";
import type { PlannedTask } from "@domain/entities/PlannedTask";
import type { Project } from "@domain/entities/Project";
import { dayMonthLabel, weekdayShort } from "@presentation/components/planningDay";
import { getProjectColor } from "@shared/utils/projectColor";

interface RecurringDayLinkProps {
  dateISO: string;
  tasks: readonly PlannedTask[];
  projectsById: ReadonlyMap<string, Project>;
  open: boolean;
  /** Dia fora do mês: o link esmaece, o popover não — ele é lido por cima da grade. */
  dimmed: boolean;
  /** Ancora o popover pela direita (a última coluna da grade). */
  alignEnd: boolean;
  onToggle: () => void;
  onClose: () => void;
}

/**
 * O "↻ N recorrentes" do rodapé da célula e o popover com a lista do dia
 * (variante A da spec): a recorrente não ocupa linha na célula, para não
 * esconder a tarefa pontual atrás do "+N mais".
 */
export function RecurringDayLink({
  dateISO,
  tasks,
  projectsById,
  open,
  dimmed,
  alignEnd,
  onToggle,
  onClose,
}: RecurringDayLinkProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const label = `${tasks.length} ${tasks.length === 1 ? "recorrente" : "recorrentes"}`;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className={`inline-flex min-w-0 items-center gap-0.5 font-medium text-accent-text hover:underline ${
          dimmed ? "opacity-55" : ""
        }`}
      >
        <Repeat2 size={14} className="shrink-0" aria-hidden />
        <span className="truncate">{label}</span>
      </button>
      {open && (
        <RecurringPopover
          dateISO={dateISO}
          tasks={tasks}
          projectsById={projectsById}
          triggerRef={triggerRef}
          alignEnd={alignEnd}
          onClose={onClose}
        />
      )}
    </>
  );
}

interface RecurringPopoverProps {
  dateISO: string;
  tasks: readonly PlannedTask[];
  projectsById: ReadonlyMap<string, Project>;
  triggerRef: RefObject<HTMLButtonElement | null>;
  alignEnd: boolean;
  onClose: () => void;
}

function RecurringPopover({
  dateISO,
  tasks,
  projectsById,
  triggerRef,
  alignEnd,
  onClose,
}: RecurringPopoverProps) {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      const target = e.target as Node;
      // O gatilho fica de fora: o clique nele é o `onToggle`, e fechar aqui
      // antes faria o toggle reabrir.
      if (!panelRef.current?.contains(target) && !triggerRef.current?.contains(target)) {
        onClose();
      }
    }
    // Captura na `window`, antes de todos, e parado ali: o `useGlobalShortcuts`
    // ouve no `document` e esconderia a janela do app. O `data-modal-open` não
    // basta — o React desmonta o painel num microtask, antes de o evento chegar
    // ao `document` (o mesmo motivo do `stopPropagation` do `Menu`).
    function handleKey(e: KeyboardEvent) {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      e.preventDefault();
      e.stopPropagation();
      onClose();
    }
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKey, { capture: true });
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey, { capture: true });
    };
  }, [onClose, triggerRef]);

  return (
    <div
      ref={panelRef}
      role="group"
      aria-label="Recorrentes do dia"
      data-modal-open
      className={`absolute bottom-5 ${alignEnd ? "right-0" : "-left-1"} z-10 flex w-52 flex-col gap-1.5 rounded-control border border-border-subtle bg-raised px-2.5 py-2 shadow-(--shadow-overlay)`}
    >
      <span className="text-overline uppercase text-fg-muted">
        Recorrentes · {weekdayShort(dateISO)} {dayMonthLabel(dateISO)}
      </span>
      {tasks.map((task) => {
        const project = task.projectId ? projectsById.get(task.projectId) : undefined;
        return (
          <div key={task.id} className="flex min-w-0 items-center gap-1.5 text-sm text-fg">
            <span
              className="size-1.5 shrink-0 rounded-full"
              style={{ backgroundColor: getProjectColor(project) }}
            />
            <span className="min-w-0 truncate" title={task.name}>
              {task.name}
            </span>
            {project && (
              <span className="ml-auto shrink-0 pl-2 text-xs text-fg-muted">{project.name}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}
