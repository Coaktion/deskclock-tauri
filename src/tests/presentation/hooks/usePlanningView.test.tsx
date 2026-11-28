import type { IConfigRepository } from "@domain/repositories/IConfigRepository";
import { ConfigProvider, useAppConfig } from "@presentation/contexts/ConfigContext";
import { usePlanningView } from "@presentation/hooks/usePlanningView";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

function makeRepo(overrides: Partial<IConfigRepository> = {}): IConfigRepository {
  return {
    get: vi.fn((_key, defaultValue) => Promise.resolve(defaultValue)),
    loadAll: vi.fn(() => Promise.resolve({})),
    set: vi.fn(() => Promise.resolve()),
    delete: vi.fn(() => Promise.resolve()),
    ...overrides,
  };
}

function wrapperWith(repo: IConfigRepository) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <ConfigProvider repository={repo}>{children}</ConfigProvider>;
  };
}

describe("planningView", () => {
  it("o padrão da config é a Lista", async () => {
    const { result } = renderHook(() => useAppConfig(), { wrapper: wrapperWith(makeRepo()) });

    await waitFor(() => expect(result.current.isLoaded).toBe(true));
    expect(result.current.get("planningView")).toBe("list");
  });
});

describe("usePlanningView", () => {
  it("abre na Lista enquanto a config não carregou", () => {
    const repo = makeRepo({
      loadAll: vi.fn(() => new Promise<Record<string, unknown>>(() => {})),
    });
    const { result } = renderHook(() => usePlanningView(), { wrapper: wrapperWith(repo) });

    expect(result.current.view).toBe("list");
  });

  it("adota a visão gravada assim que a config carrega", async () => {
    const repo = makeRepo({
      loadAll: vi.fn(() => Promise.resolve({ planningView: "kanban" })),
    });
    const { result } = renderHook(() => usePlanningView(), { wrapper: wrapperWith(repo) });

    await waitFor(() => expect(result.current.view).toBe("kanban"));
  });

  it("trocar de visão muda o estado local e grava na config", async () => {
    const repo = makeRepo();
    const { result } = renderHook(() => usePlanningView(), { wrapper: wrapperWith(repo) });
    await waitFor(() => expect(repo.loadAll).toHaveBeenCalled());

    act(() => result.current.setView("allocation"));

    expect(result.current.view).toBe("allocation");
    expect(repo.set).toHaveBeenCalledWith("planningView", "allocation");
  });
});
