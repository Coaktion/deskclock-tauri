import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import type { KeyboardEvent } from "react";
import type { PlannedTask } from "@domain/entities/PlannedTask";
import {
  usePlannedRowControls,
  type PlannedRowControlsArgs,
} from "@presentation/hooks/usePlannedRowControls";

vi.mock("@shared/utils/toast", () => ({ showToast: vi.fn(() => Promise.resolve()) }));

const DAY = "2026-11-27";

function makeTask(overrides: Partial<PlannedTask> = {}): PlannedTask {
  return {
    id: "t1",
    workspaceId: "ws-1",
    name: "Documentar API",
    projectId: null,
    categoryId: null,
    billable: true,
    scheduleType: "specific_date",
    scheduleDate: DAY,
    recurringDays: null,
    periodStart: null,
    periodEnd: null,
    completedDates: [],
    actions: [],
    sortOrder: 0,
    createdAt: "2026-11-20T12:00:00.000Z",
    customValues: {},
    ...overrides,
  };
}

function setup(overrides: Partial<PlannedRowControlsArgs> = {}) {
  const args: PlannedRowControlsArgs = {
    task: makeTask(),
    dateISO: DAY,
    projects: [],
    categories: [],
    customFields: [],
    playBlock: "none",
    onPlay: vi.fn(),
    onComplete: vi.fn(),
    onUncomplete: vi.fn(),
    onDuplicate: vi.fn(),
    onDelete: vi.fn(),
    ...overrides,
  };
  const hook = renderHook((props: PlannedRowControlsArgs) => usePlannedRowControls(props), {
    initialProps: args,
  });
  return { ...hook, args };
}

/** Um `keydown` dirigido à própria linha, como o `rowKeyDownHandler` exige. */
function key(k: string) {
  const el = document.createElement("div");
  return {
    key: k,
    target: el,
    currentTarget: el,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    repeat: false,
    preventDefault: vi.fn(),
  } as unknown as KeyboardEvent<HTMLElement>;
}

function selectItem(menuItems: unknown[], label: string) {
  const item = menuItems.find(
    (i): i is { label: string; onSelect: () => void } =>
      typeof i === "object" && i !== null && (i as { label?: string }).label === label
  );
  if (!item) throw new Error(`item ${label} ausente`);
  act(() => item.onSelect());
}

afterEach(() => vi.clearAllMocks());

describe("usePlannedRowControls", () => {
  it("alternar a conclusão conclui a pendente e reabre a concluída, no dia da linha", () => {
    const pendente = setup();
    pendente.result.current.toggleComplete();
    expect(pendente.args.onComplete).toHaveBeenCalledWith("t1", DAY);

    const concluida = setup({ task: makeTask({ completedDates: [DAY] }) });
    expect(concluida.result.current.isCompleted).toBe(true);
    concluida.result.current.toggleComplete();
    expect(concluida.args.onUncomplete).toHaveBeenCalledWith("t1", DAY);
  });

  it("Enter inicia só quando pode: nem bloqueada, nem concluída", () => {
    const livre = setup();
    livre.result.current.handleKeyDown(key("Enter"));
    expect(livre.args.onPlay).toHaveBeenCalledTimes(1);

    // Com outra em execução o ▶ troca, então o Enter também.
    const outra = setup({ playBlock: "other" });
    outra.result.current.handleKeyDown(key("Enter"));
    expect(outra.args.onPlay).toHaveBeenCalledTimes(1);

    const bloqueada = setup({ playBlock: "self" });
    bloqueada.result.current.play();
    bloqueada.result.current.handleKeyDown(key("Enter"));
    expect(bloqueada.args.onPlay).not.toHaveBeenCalled();

    const concluida = setup({ task: makeTask({ completedDates: [DAY] }) });
    concluida.result.current.handleKeyDown(key("Enter"));
    expect(concluida.args.onPlay).not.toHaveBeenCalled();
  });

  it("os atalhos e os itens do menu chamam as mesmas ações", () => {
    const { result, args } = setup();
    act(() => result.current.handleKeyDown(key("e")));
    expect(result.current.editing).toBe(true);
    act(() => result.current.closeEdit());
    expect(result.current.editing).toBe(false);

    result.current.handleKeyDown(key("d"));
    result.current.handleKeyDown(key("Delete"));
    expect(args.onDuplicate).toHaveBeenCalledWith("t1");
    expect(args.onDelete).toHaveBeenCalledWith("t1");

    selectItem(result.current.menu.items, "Duplicar");
    selectItem(result.current.menu.items, "Excluir");
    expect(args.onDuplicate).toHaveBeenCalledTimes(2);
    expect(args.onDelete).toHaveBeenCalledTimes(2);

    selectItem(result.current.menu.items, "Editar");
    expect(result.current.editing).toBe(true);
  });

  it("desabilitado (modo de seleção), a edição aberta deixa de valer", () => {
    const { result, rerender, args } = setup();
    act(() => result.current.openEdit());
    expect(result.current.editing).toBe(true);
    rerender({ ...args, disabled: true });
    expect(result.current.editing).toBe(false);
  });
});
