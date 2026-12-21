import { describe, expect, it } from "vitest";
import {
  dueReminders,
  latestSegmentEnd,
  type ActiveTaskSnapshot,
  type ReminderSettings,
} from "@domain/usecases/tasks/forgetfulnessReminders";
import { WORKWEEK_DAYS } from "@shared/utils/weekdays";

const SETTINGS: ReminderSettings = {
  workdayStart: "09:00",
  workdayEnd: "18:00",
  workdayDays: WORKWEEK_DAYS,
  longTimerReminderEnabled: true,
  longTimerReminderHours: 4,
  idleReminderEnabled: true,
  idleReminderMinutes: 30,
};

/** 2026-12-21 é segunda; 2026-12-20, domingo. Horas locais. */
function at(hhmm: string, date = "2026-12-21"): Date {
  return new Date(`${date}T${hhmm}:00`);
}

function iso(hhmm: string, date = "2026-12-21"): string {
  return at(hhmm, date).toISOString();
}

function task(over: Partial<ActiveTaskSnapshot>): ActiveTaskSnapshot {
  return {
    id: "t1",
    name: "Revisar",
    status: "running",
    startTime: iso("08:00"),
    endTime: null,
    ...over,
  };
}

describe("dueReminders — timer rodando há muito tempo", () => {
  it("avisa a partir do limite, contado no trecho corrente", () => {
    const running = task({ startTime: iso("08:00") });
    expect(dueReminders(at("11:59"), running, null, SETTINGS)).toEqual([]);
    expect(dueReminders(at("12:00"), running, null, SETTINGS)).toEqual([
      {
        kind: "longTimer",
        key: "longTimer:t1",
        elapsedMs: 4 * 3600_000,
        taskId: "t1",
        taskName: "Revisar",
      },
    ]);
  });

  it("vale fora da jornada e fora dos dias da jornada", () => {
    const night = task({ startTime: iso("18:00", "2026-12-20") });
    expect(dueReminders(at("23:00", "2026-12-20"), night, null, SETTINGS)[0]?.kind).toBe(
      "longTimer"
    );
  });

  it("a chave é a do trecho, estável entre tiques", () => {
    const running = task({});
    const a = dueReminders(at("12:01"), running, null, SETTINGS)[0];
    const b = dueReminders(at("13:30"), running, null, SETTINGS)[0];
    expect(a?.key).toBe(b?.key);
    // Retomar abre outro registro: outro episódio.
    const resumed = task({ id: "t2", startTime: iso("13:00") });
    expect(dueReminders(at("17:00"), resumed, null, SETTINGS)[0]?.key).toBe("longTimer:t2");
  });

  it("pausada não conta como timer rodando, e desligado não avisa", () => {
    const paused = task({ status: "paused", endTime: iso("17:30") });
    expect(dueReminders(at("17:40"), paused, null, SETTINGS)).toEqual([]);
    expect(
      dueReminders(at("13:00"), task({}), null, { ...SETTINGS, longTimerReminderEnabled: false })
    ).toEqual([]);
  });
});

describe("dueReminders — nada rodando na jornada", () => {
  it("conta desde o início da jornada quando nada foi registrado hoje", () => {
    expect(dueReminders(at("09:29"), null, null, SETTINGS)).toEqual([]);
    expect(dueReminders(at("11:00"), null, null, SETTINGS)).toEqual([
      { kind: "idle", key: `idle:${at("09:00").getTime()}`, elapsedMs: 2 * 3600_000 },
    ]);
  });

  it("o fim de ontem ou de antes da jornada cai no início dela", () => {
    const fromYesterday = dueReminders(at("10:00"), null, iso("17:00", "2026-12-20"), SETTINGS);
    const fromEarly = dueReminders(at("10:00"), null, iso("07:30"), SETTINGS);
    expect(fromYesterday[0]?.key).toBe(`idle:${at("09:00").getTime()}`);
    expect(fromEarly[0]?.key).toBe(`idle:${at("09:00").getTime()}`);
  });

  it("conta desde o fim do último trecho de hoje", () => {
    expect(dueReminders(at("14:29"), null, iso("14:00"), SETTINGS)).toEqual([]);
    expect(dueReminders(at("14:30"), null, iso("14:00"), SETTINGS)).toEqual([
      { kind: "idle", key: `idle:${at("14:00").getTime()}`, elapsedMs: 30 * 60_000 },
    ]);
  });

  it("a chave não muda entre tiques e muda com um trecho novo", () => {
    const a = dueReminders(at("14:31"), null, iso("14:00"), SETTINGS)[0];
    const b = dueReminders(at("15:45"), null, iso("14:00"), SETTINGS)[0];
    const c = dueReminders(at("16:00"), null, iso("15:20"), SETTINGS)[0];
    expect(a?.key).toBe(b?.key);
    expect(c?.key).not.toBe(a?.key);
  });

  it("não avisa antes do início, depois do fim nem fora dos dias", () => {
    expect(dueReminders(at("08:59"), null, null, SETTINGS)).toEqual([]);
    expect(dueReminders(at("18:00"), null, null, SETTINGS)).toEqual([]);
    expect(dueReminders(at("11:00", "2026-12-20"), null, null, SETTINGS)).toEqual([]);
    expect(dueReminders(at("11:00"), null, null, { ...SETTINGS, workdayDays: [0] })).toEqual([]);
    expect(
      dueReminders(at("11:00", "2026-12-20"), null, null, { ...SETTINGS, workdayDays: [0] })
    ).toHaveLength(1);
  });

  it("tarefa rodando encerra o ocioso; desligado não avisa", () => {
    const running = task({ startTime: iso("10:50") });
    expect(dueReminders(at("11:00"), running, null, SETTINGS)).toEqual([]);
    expect(
      dueReminders(at("11:00"), null, null, { ...SETTINGS, idleReminderEnabled: false })
    ).toEqual([]);
  });

  it("pausada conta como nada rodando, desde a pausa, com a chave do ocioso", () => {
    const paused = task({ status: "paused", startTime: iso("12:00"), endTime: iso("12:10") });
    expect(dueReminders(at("12:39"), paused, iso("11:00"), SETTINGS)).toEqual([]);
    const due = dueReminders(at("12:40"), paused, null, SETTINGS);
    expect(due).toEqual([
      {
        kind: "paused",
        key: `idle:${at("12:10").getTime()}`,
        elapsedMs: 30 * 60_000,
        taskId: "t1",
        taskName: "Revisar",
      },
    ]);
    // Parar a pausada mantém o fim da pausa: o "nada rodando" é o mesmo episódio.
    expect(dueReminders(at("12:45"), null, iso("12:10"), SETTINGS)[0]?.key).toBe(due[0]?.key);
  });

  it("não conta antes da abertura do app", () => {
    const opened = at("10:50").getTime();
    expect(dueReminders(at("11:19"), null, null, SETTINGS, opened)).toEqual([]);
    expect(dueReminders(at("11:20"), null, null, SETTINGS, opened)).toEqual([
      { kind: "idle", key: `idle:${opened}`, elapsedMs: 30 * 60_000 },
    ]);
    // Um trecho encerrado depois da abertura volta a mandar.
    expect(dueReminders(at("11:40"), null, iso("11:15"), SETTINGS, opened)).toEqual([]);
  });

  it("jornada malformada cala em vez de lançar", () => {
    expect(dueReminders(at("11:00"), null, null, { ...SETTINGS, workdayStart: "9" })).toEqual([]);
    expect(dueReminders(at("11:00"), null, null, { ...SETTINGS, workdayEnd: "" })).toEqual([]);
  });
});

describe("latestSegmentEnd", () => {
  it("devolve o fim mais tarde, ignorando o trecho aberto", () => {
    expect(latestSegmentEnd([])).toBeNull();
    expect(
      latestSegmentEnd([{ endTime: iso("10:00") }, { endTime: null }, { endTime: iso("12:00") }])
    ).toBe(iso("12:00"));
  });
});
