import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AppConfig, ConfigContextValue, ConfigKey } from "@shared/types/appConfig";

const { calls, compactShow, mainShow, invoke } = vi.hoisted(() => {
  const calls: string[] = [];
  return {
    calls,
    compactShow: vi.fn(),
    mainShow: vi.fn(async () => {}),
    invoke: vi.fn(),
  };
});

vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("@tauri-apps/api/window", () => ({
  getCurrentWindow: () => ({
    show: mainShow,
    hide: vi.fn(async () => {}),
    setFocus: vi.fn(async () => {}),
    setPosition: vi.fn(async () => {}),
    listen: vi.fn(async () => () => {}),
  }),
}));
vi.mock("@tauri-apps/api/webviewWindow", () => ({
  WebviewWindow: { getByLabel: vi.fn(async () => ({ show: compactShow })) },
}));
vi.mock("@shared/utils/windowPosition", () => ({ positionNearTaskbar: vi.fn(async () => {}) }));

import { useStartupWindow } from "@presentation/hooks/useStartupWindow";

function start(overrides: Partial<AppConfig> = {}) {
  const values: Partial<AppConfig> = {
    overlayAlwaysVisible: true,
    overlayHideOnFullscreen: true,
    setupCompleted: true,
    mainWindowPosition: { x: -1, y: -1 },
    ...overrides,
  };
  const config = {
    isLoaded: true,
    loadError: null,
    get: (key: ConfigKey) => values[key],
    set: vi.fn(async () => {}),
  } as unknown as ConfigContextValue;
  renderHook(() => useStartupWindow(config, { current: false }, { current: false }));
}

describe("useStartupWindow — esconder em tela cheia", () => {
  beforeEach(() => {
    calls.length = 0;
    vi.clearAllMocks();
    compactShow.mockImplementation(async () => {
      calls.push("show");
    });
    invoke.mockImplementation(async (command: string, args: { enabled: boolean }) => {
      calls.push(`${command}:${args.enabled}`);
    });
  });

  it("aplica o valor depois de mostrar o compacto", async () => {
    start();
    await waitFor(() => expect(calls).toEqual(["show", "set_overlay_hide_on_fullscreen:true"]));
  });

  it("aplica também com o compacto fora do boot e com o toggle desligado", async () => {
    start({ overlayAlwaysVisible: false, overlayHideOnFullscreen: false });
    await waitFor(() => expect(calls).toEqual(["set_overlay_hide_on_fullscreen:false"]));
  });

  it("a falha do comando não impede a janela principal de abrir", async () => {
    invoke.mockRejectedValue(new Error("not allowed"));
    start();
    await waitFor(() => expect(invoke).toHaveBeenCalledOnce());
    await waitFor(() => expect(mainShow).toHaveBeenCalledOnce());
  });
});
