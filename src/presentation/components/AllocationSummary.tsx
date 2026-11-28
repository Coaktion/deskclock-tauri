import { useLayoutEffect, useRef, useState } from "react";
import { summaryChipsThatFit, type ProjectDays } from "@presentation/components/allocationGrid";
import { Button } from "@presentation/components/ui";
import { getProjectColor } from "@shared/utils/projectColor";

/** O `gap-2` da linha de chips, em px — entra na conta de quantos cabem. */
const CHIP_GAP_PX = 8;

function moreLabel(hidden: number): string {
  return `+${hidden} ${hidden === 1 ? "projeto" : "projetos"}`;
}

function SummaryChip({ project, days }: ProjectDays) {
  return (
    <span
      title={project.name}
      className="inline-flex max-w-44 shrink-0 items-center gap-1.5 rounded-chip border border-border-subtle bg-surface px-2 py-0.75 text-sm text-fg"
    >
      <span
        className="size-1.5 shrink-0 rounded-full"
        style={{ backgroundColor: getProjectColor(project) }}
      />
      <span className="min-w-0 truncate">{project.name}</span>
      <span className="shrink-0 font-mono text-micro tabular-nums text-fg-secondary">{days}</span>
    </span>
  );
}

/**
 * A faixa "Dias planejados no mês" numa linha só: chips com o nome truncado e,
 * no que não cabe, um "+N projetos" que expande a faixa (quebrando linha) e,
 * expandida, oferece recolher. Quantos cabem é medido: uma cópia invisível de
 * todos os chips dá as larguras, e a conta é `summaryChipsThatFit`.
 */
export function AllocationSummary({ summary }: { summary: readonly ProjectDays[] }) {
  const [expanded, setExpanded] = useState(false);
  const [fit, setFit] = useState(summary.length);
  const rowRef = useRef<HTMLDivElement>(null);
  const measureRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const row = rowRef.current;
    const measure = measureRef.current;
    if (!row || !measure) return;
    function recount() {
      if (!row || !measure) return;
      const pieces = Array.from(measure.children) as HTMLElement[];
      const more = pieces.pop();
      setFit(
        summaryChipsThatFit(
          pieces.map((p) => p.offsetWidth),
          row.clientWidth,
          CHIP_GAP_PX,
          more?.offsetWidth ?? 0
        )
      );
    }
    recount();
    // A largura da linha não depende do que ela mostra (`flex-1 min-w-0`), então
    // recontar ao redimensionar não realimenta a medida.
    const observer = new ResizeObserver(recount);
    observer.observe(row);
    return () => observer.disconnect();
  }, [summary]);

  const hidden = summary.length - fit;
  const shown = expanded ? summary : summary.slice(0, fit);

  return (
    <div className="flex items-center gap-2">
      <span className="mr-1 shrink-0 text-overline uppercase text-fg-muted">
        Dias planejados no mês
      </span>
      <div
        ref={rowRef}
        className={`relative flex min-w-0 flex-1 items-center gap-2 ${
          expanded ? "flex-wrap" : "overflow-hidden"
        }`}
      >
        {summary.length === 0 ? (
          <span className="text-xs text-fg-muted">Nenhuma tarefa com projeto neste mês</span>
        ) : (
          shown.map((item) => <SummaryChip key={item.project.id} {...item} />)
        )}
        {hidden > 0 &&
          (expanded ? (
            <Button variant="ghost" expanded onClick={() => setExpanded(false)}>
              Mostrar menos
            </Button>
          ) : (
            <Button
              variant="ghost"
              className="shrink-0"
              expanded={false}
              onClick={() => setExpanded(true)}
            >
              {moreLabel(hidden)}
            </Button>
          ))}

        {/* As larguras naturais de todos os chips e do botão mais largo, fora da
            vista; a linha visível nunca é medida, porque muda com a conta. */}
        <div aria-hidden className="invisible absolute h-0 w-0 overflow-hidden">
          <div ref={measureRef} className="flex w-max">
            {summary.map((item) => (
              <SummaryChip key={item.project.id} {...item} />
            ))}
            <Button variant="ghost" className="shrink-0">
              {moreLabel(summary.length)}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
