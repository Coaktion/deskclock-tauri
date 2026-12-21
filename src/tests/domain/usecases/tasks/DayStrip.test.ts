import { describe, expect, it } from "vitest";
import type { Task } from "@domain/entities/Task";
import {
  dayStripSpan,
  formIntervalMs,
  fractionAt,
  hourTicks,
  rangeToInterval,
  snapRangeWithinGap,
  timeAtFraction,
} from "@domain/usecases/tasks/DayStrip";
import { localISO } from "../../../helpers/localTime";

const DATE = "2026-12-10";

function ms(hour: number, minute = 0, day = 10): number {
  return new Date(localISO(2026, 12, day, hour, minute)).getTime();
}

function task(start: number, minutes: number): Task {
  return {
    id: String(start),
    workspaceId: "ws",
    name: "t",
    projectId: null,
    categoryId: null,
    billable: true,
    startTime: new Date(start).toISOString(),
    endTime: new Date(start + minutes * 60_000).toISOString(),
    durationSeconds: minutes * 60,
    status: "completed",
    createdAt: "",
    updatedAt: "",
    customValues: {},
  } as Task;
}

function span(tasks: Task[], workday: [string, string] = ["09:00", "18:00"], date = DATE) {
  return dayStripSpan({ tasks, date, workdayStart: workday[0], workdayEnd: workday[1] });
}

describe("dayStripSpan", () => {
  it("é a jornada quando nada cai fora dela", () => {
    expect(span([task(ms(10), 60)])).toEqual({ startMs: ms(9), endMs: ms(18) });
  });

  it("alarga para incluir apontamentos fora da jornada, arredondando para a hora cheia", () => {
    expect(span([task(ms(7, 30), 30), task(ms(19), 75)])).toEqual({
      startMs: ms(7),
      endMs: ms(21),
    });
  });

  it("jornada quebrada arredonda para fora", () => {
    expect(span([], ["08:30", "17:45"])).toEqual({ startMs: ms(8), endMs: ms(18) });
  });

  it("jornada inválida usa só a extensão dos apontamentos", () => {
    expect(span([task(ms(10, 15), 30)], ["18:00", "09:00"])).toEqual({
      startMs: ms(10),
      endMs: ms(11),
    });
  });

  // Regressão: o dia começa como "" antes da primeira carga, e a tela caía.
  it("sem dia, sem jornada e sem apontamentos não há faixa — e nada lança", () => {
    expect(span([], ["09:00", "18:00"], "")).toBeNull();
    expect(span([], ["", ""])).toBeNull();
    expect(span([], [undefined, undefined] as unknown as [string, string])).toBeNull();
  });
});

describe("hourTicks", () => {
  it("uma marca por hora quando cabe", () => {
    const ticks = hourTicks({ startMs: ms(9), endMs: ms(13) });
    expect(ticks).toEqual([ms(9), ms(10), ms(11), ms(12), ms(13)]);
  });

  it("espaça as marcas quando a faixa é longa", () => {
    const ticks = hourTicks({ startMs: ms(7), endMs: ms(21) }, 9);
    expect(ticks).toEqual([ms(7), ms(9), ms(11), ms(13), ms(15), ms(17), ms(19), ms(21)]);
  });
});

describe("fractionAt / timeAtFraction", () => {
  const s = { startMs: ms(9), endMs: ms(17) };

  it("convertem posição em horário e de volta", () => {
    expect(fractionAt(s, ms(13))).toBe(0.5);
    expect(timeAtFraction(s, 0.25)).toBe(ms(11));
  });

  it("prendem nas pontas", () => {
    expect(fractionAt(s, ms(7))).toBe(0);
    expect(fractionAt(s, ms(20))).toBe(1);
    expect(timeAtFraction(s, -0.2)).toBe(ms(9));
    expect(timeAtFraction(s, 1.4)).toBe(ms(17));
  });
});

describe("snapRangeWithinGap", () => {
  const gap = { startMs: ms(9), endMs: ms(13) };

  it("encaixa em 15 min, cobrindo a célula sob cada ponta", () => {
    expect(snapRangeWithinGap(gap, ms(10, 5), ms(11, 20))).toEqual({
      startMs: ms(10),
      endMs: ms(11, 30),
    });
  });

  it("arrastar para trás devolve o intervalo em ordem", () => {
    expect(snapRangeWithinGap(gap, ms(11, 20), ms(10, 5))).toEqual({
      startMs: ms(10),
      endMs: ms(11, 30),
    });
  });

  it("não passa das bordas da lacuna", () => {
    expect(snapRangeWithinGap(gap, ms(10), ms(15))).toEqual({ startMs: ms(10), endMs: ms(13) });
    expect(snapRangeWithinGap(gap, ms(8), ms(9, 40))).toEqual({
      startMs: ms(9),
      endMs: ms(9, 45),
    });
  });

  it("a borda vence a grade: lacuna fora do múltiplo de 15 arrastada inteira", () => {
    const odd = { startMs: ms(17, 55), endMs: ms(18, 26) };
    expect(snapRangeWithinGap(odd, ms(17, 55), ms(18, 26))).toEqual(odd);
    expect(snapRangeWithinGap(odd, ms(17, 50), ms(18, 40))).toEqual(odd);
  });

  it("o trecho tem pelo menos um passo", () => {
    expect(snapRangeWithinGap(gap, ms(10, 5), ms(10, 6))).toEqual({
      startMs: ms(10),
      endMs: ms(10, 15),
    });
  });

  it("perto da borda, o passo mínimo recua em vez de sair da lacuna", () => {
    const odd = { startMs: ms(17, 55), endMs: ms(18, 26) };
    expect(snapRangeWithinGap(odd, ms(18, 20), ms(18, 24))).toEqual({
      startMs: ms(18, 11),
      endMs: ms(18, 26),
    });
  });

  it("lacuna menor que um passo é selecionada inteira", () => {
    const tiny = { startMs: ms(10, 2), endMs: ms(10, 12) };
    expect(snapRangeWithinGap(tiny, ms(10, 5), ms(10, 6))).toEqual(tiny);
  });
});

describe("formIntervalMs", () => {
  it("lê o Início–Fim do formulário no dia", () => {
    expect(formIntervalMs(DATE, "10:00", "11:30")).toEqual({ startMs: ms(10), endMs: ms(11, 30) });
  });

  it("fim antes do início vira a meia-noite", () => {
    expect(formIntervalMs(DATE, "23:00", "01:00")).toEqual({
      startMs: ms(23),
      endMs: ms(1, 0, 11),
    });
  });

  it("campo incompleto ou dia vazio não é intervalo, e não lança", () => {
    expect(formIntervalMs(DATE, "1", "11:00")).toBeNull();
    expect(formIntervalMs(DATE, "10:00", "")).toBeNull();
    expect(formIntervalMs("", "10:00", "11:00")).toBeNull();
  });
});

describe("rangeToInterval", () => {
  it("devolve o início em HH:MM e a duração em segundos", () => {
    expect(rangeToInterval({ startMs: ms(17, 55), endMs: ms(18, 26) })).toEqual({
      startHHMM: "17:55",
      durationSeconds: 31 * 60,
    });
  });
});
