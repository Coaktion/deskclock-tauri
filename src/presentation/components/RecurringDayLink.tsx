import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { Repeat2 } from "lucide-react";
import type { PlannedTask } from "@domain/entities/PlannedTask";
import type { Project } from "@domain/entities/Project";
import { dayMonthLabel, weekdayShort } from "@presentation/components/planningDay";
import { getProjectColor } from "@shared/utils/projectColor";
import { popoverPlacement } from "@presentation/components/popoverPlacement";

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
 * disputar espaço com as tarefas pontuais.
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
  const [position, setPosition] = useState<CSSProperties | null>(null);

  // Medido antes da pintura, para o painel não piscar no canto da janela.
  useLayoutEffect(() => {
    const trigger = triggerRef.current;
    if (trigger)
      setPosition(
        popoverPlacement(
          trigger.getBoundingClientRect(),
          { width: window.innerWidth, height: window.innerHeight },
          alignEnd
        )
      );
  }, [triggerRef, alignEnd]);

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
    // A posição é fixa, tirada do gatilho na abertura: rolar a grade ou
    // redimensionar a janela descolaria o painel do dia, então fecha. A rolagem
    // do próprio painel não conta. `scroll` não borbulha — daí a captura.
    function handleScroll(e: Event) {
      if (!panelRef.current?.contains(e.target as Node)) onClose();
    }
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKey, { capture: true });
    window.addEventListener("scroll", handleScroll, { capture: true });
    window.addEventListener("resize", onClose);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey, { capture: true });
      window.removeEventListener("scroll", handleScroll, { capture: true });
      window.removeEventListener("resize", onClose);
    };
  }, [onClose, triggerRef]);

  if (!position) return null;

  // Portal com posição fixa: a grade da Alocação rola, e um painel absoluto
  // dentro dela seria cortado na borda do contêiner (a primeira e a última
  // semana).
  return createPortal(
    <div
      ref={panelRef}
      role="group"
      aria-label="Recorrentes do dia"
      data-modal-open
      style={{ position: "fixed", ...position }}
      className="z-[9999] flex w-52 flex-col gap-1.5 overflow-y-auto rounded-control border border-border-subtle bg-raised px-2.5 py-2 shadow-(--shadow-overlay)"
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
    </div>,
    document.body
  );
}
