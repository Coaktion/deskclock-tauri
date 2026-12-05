import { ChevronRight } from "lucide-react";

/** Papel do número, não a cor dele — a cor sai do token correspondente. */
export type KpiTone = "default" | "billable" | "accent" | "muted";

const VALUE_TONE: Record<KpiTone, string> = {
  default: "text-fg",
  billable: "text-billable",
  accent: "text-accent-text",
  muted: "text-fg-secondary",
};

const BAR_TONE: Record<KpiTone, string> = {
  default: "bg-fg-muted",
  billable: "bg-billable",
  accent: "bg-accent",
  muted: "bg-fg-muted",
};

/**
 * A dica mistura palavra e número — `72% do total`, `meta 40h · 4 dias` —, e o
 * design escreve o número em mono dentro da frase em sans. A quebra mora aqui,
 * e não no call site, porque é o que impede os quatro cartões a escreverem
 * `font-mono tabular-nums` cada um por si.
 */
function withMonoNumbers(hint: string) {
  return hint.split(/(\d[^\s·]*)/g).map((part, i) =>
    i % 2 === 1 ? (
      <span key={i} className="font-mono tabular-nums">
        {part}
      </span>
    ) : (
      part
    )
  );
}

interface KpiCardProps {
  label: string;
  value: string;
  hint?: string;
  tone?: KpiTone;
  /** Percentual 0–100. Ausente = trilho vazio, nunca trilho ausente. */
  barPct?: number;
  /** Tom da barra quando ele não acompanha o do valor. */
  barTone?: KpiTone;
  /**
   * A forma da faixa do Histórico: rótulo e valor, sem trilho nem dica. Ela
   * ocupa a altura que era do seletor de abas, e é por isso que não carrega o
   * trilho — ali a fileira inteira é compacta, então não há cartão com barra
   * para desalinhar.
   */
  compact?: boolean;
  /** Dado curto ao lado do valor, em `fg-muted` — o percentual do total. */
  aside?: string;
  /** Torna o cartão um botão, com chevron à direita: ele abre um detalhe. */
  onClick?: () => void;
}

export function KpiCard({
  label,
  value,
  hint,
  tone = "default",
  barPct,
  barTone,
  compact = false,
  aside,
  onClick,
}: KpiCardProps) {
  const pct = barPct === undefined ? undefined : Math.min(100, Math.max(0, barPct));

  const box = compact
    ? "flex-1 min-w-0 bg-surface border border-border-subtle rounded-card px-3 py-2 flex flex-col gap-0.5 text-left"
    : "flex-1 min-w-0 bg-surface border border-border-subtle rounded-card p-3 flex flex-col gap-1";

  const valueSpan = (
    <span
      className={`font-mono font-medium tracking-tight tabular-nums ${
        compact ? "text-body" : "text-metric"
      } ${VALUE_TONE[tone]}`}
    >
      {value}
    </span>
  );
  // Só embrulha quando há o que pôr ao lado: o cartão de Tarefas é medido nó a
  // nó contra o spec, e um invólucro a mais desloca o valor de lugar.
  const valueRow = aside ? (
    <span className="flex items-baseline gap-1.5 min-w-0">
      {valueSpan}
      <span className="font-mono tabular-nums text-micro text-fg-muted shrink-0">{aside}</span>
    </span>
  ) : (
    valueSpan
  );

  if (compact) {
    const body = (
      <>
        <span className="text-overline uppercase text-fg-muted truncate">{label}</span>
        {valueRow}
      </>
    );
    if (!onClick) return <div className={box}>{body}</div>;
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${box} relative pr-8 font-medium transition-colors hover:bg-raised hover:border-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent`}
      >
        {body}
        <ChevronRight
          size={14}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-fg-muted"
          aria-hidden
        />
      </button>
    );
  }

  return (
    <div className={box}>
      <span className="text-overline uppercase text-fg-muted">{label}</span>
      {valueRow}
      {/* O trilho é desenhado sempre, e é ele que mantém os cartões da mesma
          altura: os quatro de Tarefas ficam lado a lado, e nem todo cartão tem
          percentual a mostrar. Sem `barPct`, fica vazio. */}
      <div className="h-[3px] bg-border-subtle rounded-full overflow-hidden mt-1">
        {pct !== undefined && (
          <div
            className={`h-full rounded-full transition-all duration-300 ${BAR_TONE[barTone ?? tone]}`}
            style={{ width: `${pct}%` }}
          />
        )}
      </div>
      {hint && <span className="text-xs text-fg-muted mt-0.5">{withMonoNumbers(hint)}</span>}
    </div>
  );
}
