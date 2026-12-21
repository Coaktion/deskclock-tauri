import { describe, expect, it } from "vitest";
import type { Task } from "@domain/entities/Task";
import {
  buildDayTimeline,
  findOverlaps,
  MIN_GAP_SECONDS,
  suggestFirstStart,
  type DayTimelineItem,
} from "@domain/usecases/tasks/DayTimeline";
import { localISO } from "../../../helpers/localTime";

const DATE = "2026-12-10";
/** Um "agora" bem depois do dia: nada do dia é futuro. */
const LATER = new Date(localISO(2026, 12, 20, 12));

function at(hour: number, minute = 0): string {
  return localISO(2026, 12, 10, hour, minute);
}

function task(id: string, start: string, minutes: number, name = id): Task {
  return {
    id,
    workspaceId: "ws",
    name,
    projectId: null,
    categoryId: null,
    billable: true,
    startTime: start,
    endTime: new Date(new Date(start).getTime() + minutes * 60_000).toISOString(),
    durationSeconds: minutes * 60,
    status: "completed",
    createdAt: start,
    updatedAt: start,
    customValues: {},
  } as Task;
}

/** A linha do tempo escrita como texto: `id` para apontamento, `HH:MM–HH:MM` para lacuna. */
function describeItems(items: DayTimelineItem[]): string[] {
  return items.map((i) => (i.kind === "entry" ? i.task.id : `${i.gap.startHHMM}–${i.gap.endHHMM}`));
}

function timeline(tasks: Task[], now = LATER, workday: [string, string] = ["09:00", "18:00"]) {
  return describeItems(
    buildDayTimeline({
      tasks,
      date: DATE,
      workdayStart: workday[0],
      workdayEnd: workday[1],
      now,
    })
  );
}

describe("buildDayTimeline", () => {
  it("põe os apontamentos em ordem crescente", () => {
    const tasks = [task("b", at(10), 60), task("a", at(9), 60), task("c", at(11), 420)];
    expect(timeline(tasks)).toEqual(["a", "b", "c"]);
  });

  it("intercala a lacuna entre dois apontamentos com a duração dela", () => {
    const items = buildDayTimeline({
      tasks: [task("a", at(9), 120), task("b", at(13), 300)],
      date: DATE,
      workdayStart: "09:00",
      workdayEnd: "18:00",
      now: LATER,
    });
    expect(describeItems(items)).toEqual(["a", "11:00–13:00", "b"]);
    const gap = items[1];
    expect(gap.kind === "gap" && gap.gap.durationSeconds).toBe(7200);
    // Os instantes vão junto, para a faixa do dia posicionar e limitar a seleção.
    expect(gap.kind === "gap" && [gap.gap.startMs, gap.gap.endMs]).toEqual([
      new Date(at(11)).getTime(),
      new Date(at(13)).getTime(),
    ]);
  });

  it("apontamentos sobrepostos não criam lacuna falsa", () => {
    // a cobre 09:00–12:00; b (10:00–10:30) termina antes de a, e c começa às 12:00.
    const tasks = [task("a", at(9), 180), task("b", at(10), 30), task("c", at(12), 360)];
    expect(timeline(tasks)).toEqual(["a", "b", "c"]);
  });

  it("delimita pela jornada a lacuna antes do primeiro e depois do último", () => {
    expect(timeline([task("a", at(10), 60)])).toEqual(["09:00–10:00", "a", "11:00–18:00"]);
  });

  it("mostra apontamentos fora da jornada e conta a lacuna entre eles", () => {
    const tasks = [task("a", at(7), 30), task("b", at(19), 60), task("c", at(21), 30)];
    expect(timeline(tasks)).toEqual(["a", "07:30–19:00", "b", "20:00–21:00", "c"]);
  });

  it("primeiro apontamento depois do fim da jornada: a lacuna da frente para no fim dela", () => {
    expect(timeline([task("a", at(20), 30)])).toEqual(["09:00–18:00", "a"]);
  });

  it("dia vazio é uma lacuna só, a jornada inteira", () => {
    expect(timeline([])).toEqual(["09:00–18:00"]);
  });

  it("hoje, a lacuna para no agora", () => {
    const now = new Date(at(14, 30));
    expect(timeline([task("a", at(9), 60)], now)).toEqual(["a", "10:00–14:30"]);
    expect(timeline([], now)).toEqual(["09:00–14:30"]);
  });

  it("hoje antes do início da jornada não há lacuna", () => {
    expect(timeline([], new Date(at(8)))).toEqual([]);
  });

  it(`lacuna abaixo de ${MIN_GAP_SECONDS / 60} min não aparece`, () => {
    const tasks = [task("a", at(9), 60), task("b", at(10, 14), 466)];
    expect(timeline(tasks)).toEqual(["a", "b"]);
    const exact = [task("a", at(9), 60), task("b", at(10, 15), 465)];
    expect(timeline(exact)).toEqual(["a", "10:00–10:15", "b"]);
  });

  it("jornada inválida (fim antes do início) só mostra lacunas entre apontamentos", () => {
    const tasks = [task("a", at(9), 60), task("b", at(12), 60)];
    expect(timeline(tasks, LATER, ["18:00", "09:00"])).toEqual(["a", "10:00–12:00", "b"]);
  });

  // Regressão: o dia ainda não carregado ("") e a jornada mal gravada lançavam
  // RangeError (Invalid Date) e derrubavam a tela.
  it("data ou jornada inválida não lança: fica sem as lacunas das pontas", () => {
    const tasks = [task("a", at(9), 60), task("b", at(12), 60)];
    const build = (date: string, start: string, end: string) =>
      describeItems(
        buildDayTimeline({ tasks, date, workdayStart: start, workdayEnd: end, now: LATER })
      );
    expect(build("", "09:00", "18:00")).toEqual(["a", "10:00–12:00", "b"]);
    expect(build(DATE, "", "xx")).toEqual(["a", "10:00–12:00", "b"]);
    expect(build(DATE, undefined as unknown as string, undefined as unknown as string)).toEqual([
      "a",
      "10:00–12:00",
      "b",
    ]);
  });
});

/** O intervalo em ms que `findOverlaps` recebe, a partir de dois ISO. */
function range(startISO: string, endISO: string) {
  return { startMs: new Date(startISO).getTime(), endMs: new Date(endISO).getTime() };
}

// Regressão: apontamento do timer tem segundos. Truncar a ponta da lacuna (e a
// sugestão) para o minuto deixava o lançamento 17 s dentro do anterior, e o
// formulário avisava "Sobrepõe" logo ao abrir o dia.
describe("ponta com segundos", () => {
  const withSeconds = (h: number, m: number, s: number, minutes: number, id: string) =>
    task(id, localISO(2026, 12, 10, h, m, s), minutes);

  it("o início da lacuna sobe ao minuto e não sobrepõe o apontamento anterior", () => {
    const a = withSeconds(9, 0, 17, 60, "a");
    const items = buildDayTimeline({
      tasks: [a],
      date: DATE,
      workdayStart: "09:00",
      workdayEnd: "18:00",
      now: LATER,
    });
    expect(describeItems(items)).toEqual(["a", "10:01–18:00"]);
    const gap = items[1];
    expect(gap.kind === "gap" && gap.gap.startMs).toBe(new Date(at(10, 1)).getTime());
    expect(gap.kind === "gap" && gap.gap.durationSeconds).toBe((8 * 60 - 1) * 60);
    expect(suggestFirstStart({ tasks: [a], date: DATE, workdayStart: "09:00", now: LATER })).toBe(
      "10:01"
    );
    expect(findOverlaps([a], range(at(10, 1), at(11)))).toEqual([]);
  });

  it("o fim da lacuna desce ao minuto", () => {
    const b = withSeconds(12, 0, 40, 60, "b");
    const items = buildDayTimeline({
      tasks: [task("a", at(9), 60), b],
      date: DATE,
      workdayStart: "09:00",
      workdayEnd: "18:00",
      now: LATER,
    });
    expect(describeItems(items)).toEqual(["a", "10:00–12:00", "b", "13:01–18:00"]);
    const gap = items[1];
    expect(gap.kind === "gap" && gap.gap.endMs).toBe(new Date(at(12)).getTime());
    expect(gap.kind === "gap" && gap.gap.durationSeconds).toBe(7200);
  });

  it("hoje, o corte no agora também desce ao minuto", () => {
    const now = new Date(localISO(2026, 12, 10, 14, 30, 45));
    const items = buildDayTimeline({
      tasks: [],
      date: DATE,
      workdayStart: "09:00",
      workdayEnd: "18:00",
      now,
    });
    const gap = items[0];
    expect(gap.kind === "gap" && gap.gap.endMs).toBe(new Date(at(14, 30)).getTime());
  });

  it("fim que sobe para a meia-noite seguinte não serve de sugestão", () => {
    const tasks = [task("a", at(9), 60), withSeconds(23, 0, 30, 59, "late")];
    expect(suggestFirstStart({ tasks, date: DATE, workdayStart: "09:00", now: LATER })).toBe(
      "10:00"
    );
  });
});

describe("suggestFirstStart", () => {
  it("hoje sugere agora", () => {
    const now = new Date(at(15, 42));
    expect(
      suggestFirstStart({ tasks: [task("a", at(9), 60)], date: DATE, workdayStart: "09:00", now })
    ).toBe("15:42");
  });

  it("dia passado sem apontamento sugere o início da jornada", () => {
    expect(suggestFirstStart({ tasks: [], date: DATE, workdayStart: "08:30", now: LATER })).toBe(
      "08:30"
    );
  });

  it("dia passado sugere o maior fim entre os apontamentos, não o do último a começar", () => {
    const tasks = [task("a", at(9), 300), task("b", at(10), 30)];
    expect(suggestFirstStart({ tasks, date: DATE, workdayStart: "09:00", now: LATER })).toBe(
      "14:00"
    );
  });

  it("apontamento que vira a meia-noite não conta; vale o maior fim dentro do dia", () => {
    const tasks = [task("a", at(9), 60), task("n", at(23), 120)];
    expect(suggestFirstStart({ tasks, date: DATE, workdayStart: "09:00", now: LATER })).toBe(
      "10:00"
    );
  });

  it("sem fim dentro do dia, volta ao início da jornada", () => {
    const tasks = [task("n", at(23), 120)];
    expect(suggestFirstStart({ tasks, date: DATE, workdayStart: "08:30", now: LATER })).toBe(
      "08:30"
    );
  });
});

describe("findOverlaps", () => {
  const tasks = [task("b", at(11), 60), task("a", at(9), 60)];

  it("encostar não é sobrepor", () => {
    expect(findOverlaps(tasks, range(at(10), at(11)))).toEqual([]);
  });

  it("devolve os que o intervalo cruza, em ordem crescente", () => {
    expect(findOverlaps(tasks, range(at(9, 30), at(11, 30))).map((t) => t.id)).toEqual(["a", "b"]);
  });

  it("intervalo que vira a meia-noite cruza o apontamento da noite", () => {
    const night = [task("n", at(23, 30), 20)];
    const nextDay = localISO(2026, 12, 11, 1);
    expect(findOverlaps(night, range(at(23), nextDay)).map((t) => t.id)).toEqual(["n"]);
  });
});
