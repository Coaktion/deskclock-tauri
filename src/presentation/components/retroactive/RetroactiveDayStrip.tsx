import type { Project } from "@domain/entities/Project";
import type { Task } from "@domain/entities/Task";
import {
  fractionAt,
  hourTicks,
  rangeToInterval,
  type TimeRange,
} from "@domain/usecases/tasks/DayStrip";
import { hhmmOf, intervalOf, type DayGap } from "@domain/usecases/tasks/DayTimeline";
import { useDayStripDrag, type DayStripDragPreview } from "@presentation/hooks/useDayStripDrag";
import { getProjectColor } from "@shared/utils/projectColor";
import { formatDurationShort, formatRegisteredTimeRange } from "@shared/utils/time";
import type { CSSProperties, KeyboardEvent } from "react";
import { useRef } from "react";
import { createPortal } from "react-dom";

export interface RetroactiveDayStripProps {
  /** `null` antes do dia carregar ou sem jornada nem apontamento: nada a desenhar. */
  span: TimeRange | null;
  entries: Task[];
  gaps: DayGap[];
  /** O "agora" com que as lacunas foram medidas: hoje, o depois dele não se seleciona. */
  nowMs: number;
  /** O Início–Fim do formulário, desenhado como a seleção. */
  selection: TimeRange | null;
  projects: Project[];
  onSelect: (startHHMM: string, durationSeconds: number) => void;
}

/** Posição e largura de um trecho em porcentagem da faixa. */
function placement(span: TimeRange, range: TimeRange): CSSProperties | null {
  const left = fractionAt(span, range.startMs);
  const right = fractionAt(span, range.endMs);
  if (right <= left) return null;
  return { left: `${left * 100}%`, width: `${(right - left) * 100}%` };
}

function tickAlign(i: number, count: number): string {
  if (i === 0) return "translate-x-0";
  if (i === count - 1) return "-translate-x-full";
  return "-translate-x-1/2";
}

/** Perto da borda direita da janela o rótulo passa para a esquerda do cursor. */
const FLIP_MARGIN_PX = 96;

/**
 * A duração do trecho em arraste, colada ao cursor — é ela que diz se já deu
 * 1h30 sem tirar o olho da faixa. Portal porque o trilho é `overflow-hidden`.
 */
function DragDurationLabel({ preview }: { preview: DayStripDragPreview }) {
  const { range, clientX, clientY } = preview;
  const flip = clientX > window.innerWidth - FLIP_MARGIN_PX;
  return createPortal(
    <div
      data-testid="day-strip-drag-duration"
      className={`fixed z-[9999] pointer-events-none -mt-2 -translate-y-full rounded-chip border border-border-subtle bg-raised px-2 py-1 text-micro font-mono font-medium tabular-nums text-fg shadow-(--shadow-overlay) ${flip ? "-ml-3 -translate-x-full" : "ml-3"}`}
      style={{ left: clientX, top: clientY }}
    >
      {formatDurationShort((range.endMs - range.startMs) / 1000)}
    </div>,
    document.body
  );
}

/**
 * A faixa do dia do Lançamento Manual (T7): apontamentos como blocos cheios,
 * lacunas hachuradas, e a seleção que espelha o Início–Fim do formulário.
 * Clicar numa lacuna a seleciona inteira; arrastar dentro dela escolhe um
 * pedaço em passos de 15 min. É o trecho escolhido, não a lacuna, que vai ao
 * formulário — ninguém lança 8h de uma vez.
 */
export function RetroactiveDayStrip({
  span,
  entries,
  gaps,
  nowMs,
  selection,
  projects,
  onSelect,
}: RetroactiveDayStripProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const commit = (range: TimeRange) => {
    const { startHHMM, durationSeconds } = rangeToInterval(range);
    onSelect(startHHMM, durationSeconds);
  };
  const { draft, preview, gapHandlers } = useDayStripDrag({ span, trackRef, onCommit: commit });
  if (!span) return null;

  const band = draft ?? selection;
  const bandStyle = band && placement(span, band);
  const future = nowMs < span.endMs && placement(span, { startMs: nowMs, endMs: span.endMs });
  const ticks = hourTicks(span);
  const projectById = new Map(projects.map((p) => [p.id, p]));

  function onGapKeyDown(e: KeyboardEvent, gap: DayGap) {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    commit(gap);
  }

  return (
    <div className="shrink-0" role="group" aria-label="Faixa do dia">
      <div
        ref={trackRef}
        className="relative h-8 rounded-control border border-border-subtle bg-surface overflow-hidden select-none touch-none"
      >
        {entries.map((task) => {
          const iv = intervalOf(task);
          const style = placement(span, { startMs: iv.start, endMs: iv.end });
          if (!style) return null;
          const range = formatRegisteredTimeRange(
            task.startTime,
            task.durationSeconds,
            task.endTime
          );
          return (
            <div
              key={task.id}
              className="absolute inset-y-1"
              style={{
                ...style,
                backgroundColor: getProjectColor(projectById.get(task.projectId ?? "")),
              }}
              title={`${task.name ?? "(sem nome)"} · ${range}`}
            />
          );
        })}
        {gaps.map((gap) => {
          const style = placement(span, gap);
          if (!style) return null;
          const label = `Sem registro, ${gap.startHHMM} a ${gap.endHHMM}, ${formatDurationShort(gap.durationSeconds)}`;
          return (
            <button
              key={gap.startMs}
              type="button"
              aria-label={label}
              title={`${label}. Clique para lançar tudo ou arraste para escolher um trecho.`}
              // A hachura é o "vazio": sem ela a lacuna se confundia com registro,
              // que foi o que derrubou a primeira versão da T7.
              className="absolute inset-y-0 cursor-crosshair border-x border-dashed border-border bg-[repeating-linear-gradient(135deg,var(--color-border)_0_2px,transparent_2px_7px)] hover:bg-accent/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
              style={style}
              onKeyDown={(e) => onGapKeyDown(e, gap)}
              {...gapHandlers(gap)}
            />
          );
        })}
        {future && (
          <div
            className="absolute inset-y-0 border-l border-fg-muted bg-canvas/60 pointer-events-none"
            style={future}
            title={`Agora, ${hhmmOf(nowMs)}`}
          />
        )}
        {bandStyle && (
          <div
            data-testid="day-strip-selection"
            className="absolute inset-y-0 border-x-2 border-accent bg-accent/25 pointer-events-none"
            style={bandStyle}
          />
        )}
      </div>
      {preview && <DragDurationLabel preview={preview} />}
      <div className="relative h-4 mt-1" aria-hidden>
        {ticks.map((t, i) => (
          <span
            key={t}
            className={`absolute top-0 text-micro font-mono tabular-nums text-fg-muted ${tickAlign(i, ticks.length)}`}
            style={{ left: `${fractionAt(span, t) * 100}%` }}
          >
            {hhmmOf(t)}
          </span>
        ))}
      </div>
    </div>
  );
}
