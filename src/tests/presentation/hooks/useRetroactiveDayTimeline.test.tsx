import { describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import type { Task } from "@domain/entities/Task";
import { useRetroactiveDayTimeline } from "@presentation/hooks/useRetroactiveDayTimeline";
import { localISO } from "../../helpers/localTime";

vi.mock("@presentation/contexts/ConfigContext", () => ({
  useAppConfig: () => ({
    isLoaded: true,
    get: (key: string) =>
      (({ workdayStart: "09:00", workdayEnd: "18:00" }) as Record<string, string>)[key],
  }),
}));

/** Dias bem no passado: o "hoje sugere agora" do domínio não entra aqui. */
const DAY = "2025-03-10";
const OTHER_DAY = "2025-03-11";

function task(id: string, hour: number, minutes: number, name: string | null = id): Task {
  const start = localISO(2025, 3, 10, hour);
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

interface Props {
  tasks: Task[];
  tasksDate: string;
  selectedDate: string;
  startTime?: string;
  endTime?: string;
}

function renderTimeline(initial: Props) {
  const advanceChainStart = vi.fn();
  const hook = renderHook(
    ({ tasks, tasksDate, selectedDate, startTime = "", endTime = "" }: Props) =>
      useRetroactiveDayTimeline({
        tasks,
        tasksDate,
        selectedDate,
        form: { startTime, endTime, advanceChainStart },
      }),
    { initialProps: initial }
  );
  return { ...hook, advanceChainStart };
}

describe("useRetroactiveDayTimeline — início sugerido", () => {
  it("ao abrir um dia passado sugere o fim do último apontamento", () => {
    const { advanceChainStart } = renderTimeline({
      tasks: [task("a", 9, 60), task("b", 13, 90)],
      tasksDate: DAY,
      selectedDate: DAY,
    });
    expect(advanceChainStart).toHaveBeenCalledTimes(1);
    expect(advanceChainStart).toHaveBeenCalledWith("14:30");
  });

  it("recarregar o mesmo dia não sugere de novo", () => {
    const { advanceChainStart, rerender } = renderTimeline({
      tasks: [task("a", 9, 60)],
      tasksDate: DAY,
      selectedDate: DAY,
    });
    rerender({ tasks: [task("a", 9, 60), task("b", 10, 30)], tasksDate: DAY, selectedDate: DAY });
    expect(advanceChainStart).toHaveBeenCalledTimes(1);
  });

  it("depois de claimStart, a chegada daquele dia não sugere", () => {
    const { result, advanceChainStart, rerender } = renderTimeline({
      tasks: [],
      tasksDate: "",
      selectedDate: DAY,
    });
    result.current.claimStart(DAY);
    rerender({ tasks: [task("a", 9, 60)], tasksDate: DAY, selectedDate: DAY });
    expect(advanceChainStart).not.toHaveBeenCalled();
  });
});

describe("useRetroactiveDayTimeline — dia carregando", () => {
  it("com a lista ainda do dia anterior, não sugere, não avisa e a faixa fica vazia", () => {
    const { result, advanceChainStart } = renderTimeline({
      tasks: [task("a", 9, 60)],
      tasksDate: DAY,
      selectedDate: OTHER_DAY,
      startTime: "09:00",
      endTime: "10:00",
    });
    expect(advanceChainStart).not.toHaveBeenCalled();
    expect(result.current.overlapWarning).toBeNull();
    expect(result.current.strip.span).toBeNull();
    expect(result.current.strip.gaps).toEqual([]);
    expect(result.current.strip.entries).toEqual([]);
    expect(result.current.strip.selection).toBeNull();
  });
});

describe("useRetroactiveDayTimeline — aviso de sobreposição", () => {
  function warningFor(tasks: Task[], startTime: string, endTime: string) {
    const { result } = renderTimeline({
      tasks,
      tasksDate: DAY,
      selectedDate: DAY,
      startTime,
      endTime,
    });
    return result.current.overlapWarning;
  }

  it("um apontamento: nome e horário", () => {
    expect(warningFor([task("a", 9, 60, "Daily")], "09:30", "11:00")).toBe(
      "Sobrepõe Daily (09:00–10:00)"
    );
  });

  it("apontamento sem nome aparece como (sem nome)", () => {
    expect(warningFor([task("a", 9, 60, null)], "09:30", "11:00")).toBe(
      "Sobrepõe (sem nome) (09:00–10:00)"
    );
  });

  it("dois ou mais: só a contagem", () => {
    expect(warningFor([task("a", 9, 60), task("b", 11, 60)], "09:30", "11:30")).toBe(
      "Sobrepõe 2 apontamentos"
    );
  });

  it("horário incompleto não avisa nem lança", () => {
    expect(warningFor([task("a", 9, 60)], "9", "10:00")).toBeNull();
  });
});
