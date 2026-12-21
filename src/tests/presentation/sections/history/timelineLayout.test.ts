import { describe, expect, it } from "vitest";

import type { Task } from "@domain/entities/Task";
import type { DayGroup } from "@presentation/hooks/useHistory";
import { buildTimelineLayout, laneLabel } from "@presentation/sections/history/timelineLayout";
import { localISO } from "../../../helpers/localTime";

let seq = 0;
function task(start: string, end: string | null, durationSeconds = 0): Task {
  seq += 1;
  return {
    id: `t${seq}`,
    name: `Tarefa ${seq}`,
    startTime: start,
    endTime: end,
    durationSeconds,
  } as Task;
}

function group(dateISO: string, tasks: Task[], totalSeconds = 0): DayGroup {
  return { dateISO, tasks, totalSeconds };
}

describe("laneLabel", () => {
  it("escreve o dia da semana curto e o dia do mês sem zero à esquerda", () => {
    expect(laneLabel("2026-12-21")).toBe("Seg 21");
    expect(laneLabel("2026-12-05")).toBe("Sáb 5");
  });
});

describe("buildTimelineLayout", () => {
  it("cria uma pista por grupo, na ordem recebida, com rótulo e total do dia", () => {
    const layout = buildTimelineLayout([
      group("2026-12-15", [task(localISO(2026, 12, 15, 9), localISO(2026, 12, 15, 10))], 3600),
      group("2026-12-14", [task(localISO(2026, 12, 14, 11), localISO(2026, 12, 14, 12))], 5400),
    ]);
    expect(layout.lanes.map((l) => l.dateISO)).toEqual(["2026-12-15", "2026-12-14"]);
    expect(layout.lanes.map((l) => l.label)).toEqual(["Ter 15", "Seg 14"]);
    expect(layout.lanes.map((l) => l.totalSeconds)).toEqual([3600, 5400]);
  });

  it("ajusta o eixo da hora cheia do início mais cedo à do fim mais tarde, entre todos os dias", () => {
    const layout = buildTimelineLayout([
      group("2026-12-15", [task(localISO(2026, 12, 15, 9, 40), localISO(2026, 12, 15, 11, 10))]),
      group("2026-12-14", [task(localISO(2026, 12, 14, 8, 15), localISO(2026, 12, 14, 10))]),
    ]);
    expect(layout.startHour).toBe(8);
    expect(layout.endHour).toBe(12);
    expect(layout.ticks).toEqual([8, 9, 10, 11, 12]);
  });

  it("posiciona a barra em percentual da faixa do eixo", () => {
    const layout = buildTimelineLayout([
      group("2026-12-15", [
        task(localISO(2026, 12, 15, 8), localISO(2026, 12, 15, 9)),
        task(localISO(2026, 12, 15, 11), localISO(2026, 12, 15, 12)),
      ]),
    ]);
    const [first, second] = layout.lanes[0].bars;
    expect(first.leftPct).toBe(0);
    expect(first.widthPct).toBe(25);
    expect(second.leftPct).toBe(75);
    expect(second.widthPct).toBe(25);
  });

  it("passa a rótulos de duas em duas horas acima de 8h de faixa, fechando nas bordas", () => {
    const layout = buildTimelineLayout([
      group("2026-12-15", [task(localISO(2026, 12, 15, 7), localISO(2026, 12, 15, 18, 30))]),
    ]);
    // 7h–19h tem 12h: par, os rótulos caem nas duas bordas.
    expect(layout.ticks).toEqual([7, 9, 11, 13, 15, 17, 19]);
  });

  it("estende a faixa ímpar em uma hora para o último rótulo cair na borda", () => {
    const layout = buildTimelineLayout([
      group("2026-12-15", [task(localISO(2026, 12, 15, 8), localISO(2026, 12, 15, 17))]),
    ]);
    expect(layout.startHour).toBe(8);
    expect(layout.endHour).toBe(18);
    expect(layout.ticks[layout.ticks.length - 1]).toBe(18);
  });

  it("estende para trás quando a faixa ímpar já termina à meia-noite", () => {
    const layout = buildTimelineLayout([
      group("2026-12-15", [task(localISO(2026, 12, 15, 13), localISO(2026, 12, 15, 23, 30))]),
    ]);
    expect(layout.startHour).toBe(12);
    expect(layout.endHour).toBe(24);
  });

  it("corta no fim da pista a tarefa que atravessa a meia-noite", () => {
    const layout = buildTimelineLayout([
      group("2026-12-15", [task(localISO(2026, 12, 15, 22), localISO(2026, 12, 16, 1))]),
    ]);
    expect(layout.endHour).toBe(24);
    const [bar] = layout.lanes[0].bars;
    expect(bar.leftPct + bar.widthPct).toBeCloseTo(100);
  });

  it("ignora a tarefa sem fim, mas mantém a pista do dia", () => {
    const layout = buildTimelineLayout([
      group("2026-12-15", [task(localISO(2026, 12, 15, 9), null)]),
    ]);
    expect(layout.lanes).toHaveLength(1);
    expect(layout.lanes[0].bars).toEqual([]);
    expect(layout.startHour).toBe(6);
    expect(layout.endHour).toBe(22);
  });

  it("dá largura mínima à barra de duração zero e uma hora de faixa ao eixo", () => {
    const at = localISO(2026, 12, 15, 10);
    const layout = buildTimelineLayout([group("2026-12-15", [task(at, at)])]);
    expect(layout.startHour).toBe(10);
    expect(layout.endHour).toBe(11);
    expect(layout.lanes[0].bars[0].widthPct).toBe(0.5);
  });

  it("sem grupos, não há pistas", () => {
    expect(buildTimelineLayout([]).lanes).toEqual([]);
  });
});
