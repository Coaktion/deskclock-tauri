import type { Task } from "@domain/entities/Task";
import { dayStripSpan, formIntervalMs } from "@domain/usecases/tasks/DayStrip";
import {
  buildDayTimeline,
  findOverlaps,
  suggestFirstStart,
  type DayGap,
} from "@domain/usecases/tasks/DayTimeline";
import { useAppConfig } from "@presentation/contexts/ConfigContext";
import type { useRetroactiveForm } from "@presentation/hooks/useRetroactiveForm";
import { formatRegisteredTimeRange } from "@shared/utils/time";
import { useCallback, useEffect, useMemo, useRef } from "react";

interface UseRetroactiveDayTimelineOptions {
  /** Os apontamentos concluídos de `tasksDate`. */
  tasks: Task[];
  /** O dia a que `tasks` pertence — atrás de `selectedDate` enquanto o novo dia carrega. */
  tasksDate: string;
  selectedDate: string;
  form: Pick<ReturnType<typeof useRetroactiveForm>, "startTime" | "endTime" | "advanceChainStart">;
}

/**
 * O dia do Lançamento Manual como linha do tempo (T7): os apontamentos em ordem
 * crescente para a lista, a faixa do dia com as lacunas, o início sugerido ao
 * trocar de dia e o aviso de sobreposição do formulário.
 */
export function useRetroactiveDayTimeline({
  tasks,
  tasksDate,
  selectedDate,
  form,
}: UseRetroactiveDayTimelineOptions) {
  const config = useAppConfig();
  const workdayStart = config.get("workdayStart");
  const workdayEnd = config.get("workdayEnd");
  const loaded = tasksDate === selectedDate;

  // Recalcula a cada carga do dia; o "agora" que corta a lacuna de hoje anda
  // junto com ela, e não a cada minuto — a faixa não é um relógio.
  // Enquanto o dia novo carrega (`tasksDate` ainda é o anterior, ou "" antes da
  // primeira carga) a faixa fica vazia: desenhar o dia velho deixaria clicar numa
  // lacuna dele e preencher o formulário com horários de outro dia.
  const { entries, gaps, span, nowMs } = useMemo(() => {
    const now = new Date();
    if (!loaded) return { entries: [], gaps: [], span: null, nowMs: now.getTime() };
    const items = buildDayTimeline({ tasks, date: tasksDate, workdayStart, workdayEnd, now });
    return {
      entries: items.flatMap((i) => (i.kind === "entry" ? [i.task] : [])),
      gaps: items.flatMap((i): DayGap[] => (i.kind === "gap" ? [i.gap] : [])),
      span: dayStripSpan({ tasks, date: tasksDate, workdayStart, workdayEnd }),
      nowMs: now.getTime(),
    };
  }, [loaded, tasks, tasksDate, workdayStart, workdayEnd]);

  // Um só cálculo do Início–Fim para a seleção na faixa e para o aviso. É o
  // `formIntervalMs`, que dá `null` com campo incompleto: o deeplink escreve
  // `start`/`end` sem validar, e o `buildTaskInterval` lançaria no render.
  const selection = useMemo(
    () => (loaded ? formIntervalMs(selectedDate, form.startTime, form.endTime) : null),
    [loaded, selectedDate, form.startTime, form.endTime]
  );

  /**
   * O dia para o qual o início já foi decidido. Sugerir só na **troca** de dia é
   * o que deixa a cadeia do Adicionar em paz: lançar recarrega a lista do mesmo
   * dia, e re-sugerir ali jogaria fora o início que a cadeia acabou de avançar.
   */
  const decidedFor = useRef<string | null>(null);

  useEffect(() => {
    if (!loaded || decidedFor.current === selectedDate) return;
    decidedFor.current = selectedDate;
    form.advanceChainStart(
      suggestFirstStart({ tasks, date: selectedDate, workdayStart, now: new Date() })
    );
    // Só a chegada do dia decide; o form muda a cada tecla.
  }, [loaded, selectedDate, tasks]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Quem preenche os horários por fora (o deeplink) avisa, e a sugestão não os sobrescreve. */
  const claimStart = useCallback((date: string) => {
    decidedFor.current = date;
  }, []);

  const overlapWarning = useMemo(() => {
    if (!selection) return null;
    const overlaps = findOverlaps(tasks, selection);
    if (overlaps.length === 0) return null;
    if (overlaps.length > 1) return `Sobrepõe ${overlaps.length} apontamentos`;
    const [t] = overlaps;
    const range = formatRegisteredTimeRange(t.startTime, t.durationSeconds, t.endTime);
    return `Sobrepõe ${t.name ?? "(sem nome)"} (${range})`;
  }, [tasks, selection]);

  return {
    entries,
    strip: { span, entries, gaps, nowMs, selection },
    overlapWarning,
    claimStart,
  };
}
