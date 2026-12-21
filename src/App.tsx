import { effectiveDuration } from "@domain/usecases/tasks/_helpers";
import { useExecutionPriorSeconds } from "@presentation/hooks/useExecutionPriorSeconds";
import { Sidebar, type Page } from "@presentation/components/Sidebar";
import { TitleBar } from "@presentation/components/TitleBar";
import { AutoSyncProvider, useAutoSync } from "@presentation/contexts/AutoSyncContext";
import { ConfigProvider, useAppConfig } from "@presentation/contexts/ConfigContext";
import { IntegrationsProvider, useIntegrations } from "@presentation/contexts/IntegrationsContext";
import { IntegrationsUiProvider } from "@presentation/contexts/IntegrationsUiContext";
import { IntegrationsRail } from "@presentation/components/IntegrationsRail";
import { IntegrationsModalsHost } from "@presentation/components/IntegrationsModalsHost";
import { RepositoriesProvider, useRepositories } from "@presentation/contexts/RepositoriesContext";
import { useActiveWorkspaceId, WorkspaceProvider } from "@presentation/contexts/WorkspaceContext";
import { RunningTaskProvider } from "@presentation/contexts/RunningTaskContext";
import { RunningTaskUndoProvider } from "@presentation/contexts/RunningTaskUndoContext";
import { TourProvider } from "@presentation/contexts/TourContext";
import { useAppearanceSync } from "@presentation/hooks/useAppearanceSync";
import { useAppRouter } from "@presentation/hooks/useAppRouter";
import { useDailySyncScheduler } from "@presentation/hooks/useDailySyncScheduler";
import { useDeepLink } from "@presentation/hooks/useDeepLink";
import { useDriveBackupScheduler } from "@presentation/hooks/useDriveBackupScheduler";
import { useForgetfulnessReminders } from "@presentation/hooks/useForgetfulnessReminders";
import { useGlobalShortcuts } from "@presentation/hooks/useGlobalShortcuts";
import { useMeetingTracker } from "@presentation/hooks/useMeetingTracker";
import { useMondayItemTracker } from "@presentation/hooks/useMondayItemTracker";
import { useMondayProjectsTracker } from "@presentation/hooks/useMondayProjectsTracker";
import { useReminderActions } from "@presentation/hooks/useReminderActions";
import { useRunningTask } from "@presentation/hooks/useRunningTask";
import { useStartupWindow } from "@presentation/hooks/useStartupWindow";
import { useUpdateNotifier } from "@presentation/hooks/useUpdateNotifier";
import { PasteDeepLinkModal } from "@presentation/modals/PasteDeepLinkModal";
import { SetupModal } from "@presentation/modals/SetupModal";
import { ShareTaskModal } from "@presentation/modals/ShareTaskModal";
import { DataPage } from "@presentation/pages/DataPage";
import { HistoryPage } from "@presentation/pages/HistoryPage";
import { IntegrationsPage } from "@presentation/pages/IntegrationsPage";
import { PlanningPage } from "@presentation/pages/PlanningPage";
import { RetroactivePage } from "@presentation/pages/RetroactivePage";
import { SettingsPage } from "@presentation/pages/SettingsPage";
import { TasksPage } from "@presentation/pages/TasksPage";
import type { OmniboxFocus } from "@presentation/hooks/useOmniboxRunningEdit";
import { useLocalApiBridge } from "@presentation/localApi/useLocalApiBridge";
import { OVERLAY_EVENTS } from "@shared/types/overlayEvents";
import { buildShareLink, parseShareParams, type SharedTaskPayload } from "@shared/utils/shareLink";
import { formatHHMMSS } from "@shared/utils/time";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useCallback, useEffect, useRef, useState } from "react";

/** Teto do nome no rótulo da bandeja — painel do SO, não a lista de tarefas. */
const TRAY_NAME_MAX_CHARS = 30;

function truncateTrayName(name: string): string {
  if (name.length <= TRAY_NAME_MAX_CHARS) return name;
  return `${name.slice(0, TRAY_NAME_MAX_CHARS)}…`;
}

function PageContent({
  page,
  setPage,
  omniboxFocus,
  onOmniboxFocusHandled,
}: {
  page: Page;
  setPage: (p: Page) => void;
  omniboxFocus: OmniboxFocus;
  onOmniboxFocusHandled: () => void;
}) {
  switch (page) {
    case "tasks":
      return (
        <TasksPage
          omniboxFocus={omniboxFocus}
          onOmniboxFocusHandled={onOmniboxFocusHandled}
          onNavigatePlanning={() => setPage("planning")}
        />
      );
    case "planning":
      return <PlanningPage />;
    case "data":
      return <DataPage />;
    case "history":
      return <HistoryPage />;
    case "retroactive":
      return <RetroactivePage />;
    case "integrations":
      return <IntegrationsPage />;
    case "settings":
      return <SettingsPage />;
  }
}

// MainContent — inside RunningTaskProvider, has access to useRunningTask
function MainContent({
  page,
  setPage,
  isPinned,
  onTogglePin,
  omniboxFocus,
  onOmniboxFocusHandled,
  onStopRequest,
  onOpenRequest,
  onStartRequest,
}: {
  page: Page;
  setPage: (p: Page) => void;
  isPinned: boolean;
  onTogglePin: () => void;
  omniboxFocus: OmniboxFocus;
  onOmniboxFocusHandled: () => void;
  onStopRequest: () => void;
  onOpenRequest: () => void;
  onStartRequest: () => void;
}) {
  const { startTask, pauseTask, resumeTask, stopTask, runningTask } = useRunningTask();
  const priorSeconds = useExecutionPriorSeconds(runningTask);
  const { projectRepo, categoryRepo, taskRepo } = useRepositories();
  const workspaceId = useActiveWorkspaceId();
  const config = useAppConfig();
  const { createNotifier } = useIntegrations();

  // Rastreamento automático de reuniões do Google Agenda (gated por config).
  useMeetingTracker();
  // Importação automática dos itens do Monday como planejadas (gated por config).
  useMondayItemTracker();
  // Releitura diária dos boards do Monday como projetos (gated por já haver
  // board mapeado no workspace ativo).
  useMondayProjectsTracker();
  // API local: executa aqui as requisições que o servidor Rust repassa.
  useLocalApiBridge();
  // Avisos de timer esquecido e de nada rodando na jornada (T8). Aqui, e não
  // ao lado dos agendadores do `AppInner`, porque lê a tarefa ativa.
  useForgetfulnessReminders(config, runningTask, taskRepo, createNotifier);
  // Os botões desses avisos, que voltam do SO pelo deeplink.
  useReminderActions(onStartRequest);

  // Ctrl+1–7 navigates directly
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey) {
        const pages: Page[] = [
          "tasks",
          "retroactive",
          "planning",
          "history",
          "data",
          "integrations",
          "settings",
        ];
        const idx = parseInt(e.key) - 1;
        if (idx >= 0 && idx < pages.length) {
          e.preventDefault();
          setPage(pages[idx]);
        }
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [setPage]);

  // Deep link: task/start — resolve nomes para IDs e inicia a tarefa. Os nomes
  // resolvem no workspace ativo, que é onde `startTask` cria a tarefa: buscar em
  // todos podia pôr na tarefa um projeto de outro workspace. Nome que não existe
  // ali segue como antes — a tarefa começa sem projeto ou categoria.
  const handleDeepLinkStart = useCallback(
    async (params: {
      name?: string | null;
      projectName?: string | null;
      categoryName?: string | null;
      billable: boolean;
    }) => {
      const [project, category] = await Promise.all([
        params.projectName ? projectRepo.findByName(params.projectName, workspaceId) : null,
        params.categoryName ? categoryRepo.findByName(params.categoryName, workspaceId) : null,
      ]);
      await startTask({
        name: params.name ?? null,
        projectId: project?.id ?? null,
        categoryId: category?.id ?? null,
        billable: params.billable,
      });
      setPage("tasks");
    },
    [projectRepo, categoryRepo, workspaceId, startTask, setPage]
  );

  useEffect(() => {
    const unlisten = listen<{
      name?: string | null;
      projectName?: string | null;
      categoryName?: string | null;
      billable: boolean;
    }>(OVERLAY_EVENTS.DEEPLINK_START_TASK, async ({ payload }) => {
      await handleDeepLinkStart(payload);
    });
    return () => {
      unlisten.then((fn) => fn());
    };
  }, [handleDeepLinkStart]);

  useEffect(() => {
    invoke<{
      name?: string | null;
      projectName?: string | null;
      categoryName?: string | null;
      billable: boolean;
    } | null>("get_pending_start_task").then(async (params) => {
      if (!params) return;
      await handleDeepLinkStart(params);
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Deep link: task/share — abre o modal de revisão. O Rust entrega o mapa cru
  // da query; quem o lê é o contrato em `shared/utils/shareLink.ts`.
  const [sharedPayload, setSharedPayload] = useState<SharedTaskPayload | null>(null);
  /**
   * Link que já está aberto na tela. **Os dois caminhos descrevem a mesma
   * entrega** — o evento (app aberto) e o pendente (app aberto *pelo* link) —, e
   * o `listen` sob StrictMode já entregou evento em duplicata neste projeto: sem
   * a trava, o mesmo link empilharia dois modais. A checagem é síncrona, por
   * `ref`, porque um `useState` ainda não teria sido aplicado quando a segunda
   * entrega chega. Fechar o modal a limpa — colar o mesmo link de novo é uma
   * entrega nova, e deve reabrir.
   */
  const openShareRef = useRef<string | null>(null);

  const handleSharedTask = useCallback((params: Record<string, string>) => {
    const payload = parseShareParams(params);
    if (!payload) return;
    const key = buildShareLink(payload);
    if (openShareRef.current === key) return;
    openShareRef.current = key;
    setSharedPayload(payload);
  }, []);

  // Colar o link à mão — o caminho de quem recebeu o `deskclock://` num lugar
  // que não linkifica texto. O modal é de topo, como o de tarefa recebida.
  const [pasteLinkOpen, setPasteLinkOpen] = useState(false);

  const closeSharedTask = useCallback(() => {
    openShareRef.current = null;
    setSharedPayload(null);
  }, []);

  useEffect(() => {
    const unlisten = listen<Record<string, string>>(
      OVERLAY_EVENTS.DEEPLINK_SHARE_TASK,
      ({ payload }) => handleSharedTask(payload)
    );
    return () => {
      unlisten.then((fn) => fn());
    };
  }, [handleSharedTask]);

  useEffect(() => {
    invoke<Record<string, string> | null>("get_pending_shared_task").then((params) => {
      if (!params) return;
      handleSharedTask(params);
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Live tray timer — atualiza tooltip do ícone da bandeja a cada segundo
  useEffect(() => {
    if (!runningTask) {
      invoke("update_tray_tooltip", { text: "DeskClock (ocioso)" }).catch(() => {});
      return;
    }

    if (runningTask.status === "paused") {
      const name = truncateTrayName(runningTask.name || "(sem nome)");
      invoke("update_tray_tooltip", { text: `DeskClock — ${name} (pausada)` }).catch(() => {});
      return;
    }

    const interval = setInterval(() => {
      const name = truncateTrayName(runningTask.name || "(sem nome)");
      const elapsed = priorSeconds + effectiveDuration(runningTask, new Date().toISOString());
      invoke("update_tray_tooltip", {
        text: `${formatHHMMSS(elapsed)} — ${name}`,
      }).catch(() => {});
    }, 1000);
    return () => clearInterval(interval);
  }, [runningTask, priorSeconds]);

  // Atalhos globais: toggle-task
  useEffect(() => {
    const unlisten = listen("shortcut:toggle-task", async () => {
      if (!runningTask) {
        await startTask({ billable: true });
      } else if (runningTask.status === "running") {
        await pauseTask();
      } else if (runningTask.status === "paused") {
        await resumeTask();
      }
    });
    return () => {
      unlisten.then((fn) => fn());
    };
  }, [runningTask, startTask, pauseTask, resumeTask]);

  // Atalhos globais: stop-task
  useEffect(() => {
    const unlisten = listen("shortcut:stop-task", async () => {
      if (runningTask) await stopTask(false);
    });
    return () => {
      unlisten.then((fn) => fn());
    };
  }, [runningTask, stopTask]);

  const showPin = config.isLoaded && config.get("closeOnFocusLoss");

  return (
    <div className="flex flex-col h-screen bg-canvas text-fg overflow-hidden">
      <TitleBar
        page={page}
        showPin={showPin}
        isPinned={isPinned}
        onTogglePin={onTogglePin}
        onStopRequest={onStopRequest}
        onOpenRequest={onOpenRequest}
      />
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <Sidebar current={page} onChange={setPage} onOpenPasteLink={() => setPasteLinkOpen(true)} />
        <main className="flex-1 overflow-hidden">
          <PageContent
            page={page}
            setPage={setPage}
            omniboxFocus={omniboxFocus}
            onOmniboxFocusHandled={onOmniboxFocusHandled}
          />
        </main>
        <IntegrationsRail />
      </div>
      <IntegrationsModalsHost />
      {sharedPayload && <ShareTaskModal payload={sharedPayload} onClose={closeSharedTask} />}
      {pasteLinkOpen && <PasteDeepLinkModal onClose={() => setPasteLinkOpen(false)} />}
    </div>
  );
}

function AppInner() {
  const config = useAppConfig();
  const autoSync = useAutoSync();
  const { createDriveBackupRunner } = useIntegrations();
  const [page, setPage] = useState<Page>("tasks");
  const [isPinned, setIsPinned] = useState(false);
  const [omniboxFocus, setOmniboxFocus] = useState<OmniboxFocus>(null);
  const [setupDone, setSetupDone] = useState(false);
  const isPinnedRef = useRef(false);
  const ignoreBlurRef = useRef(false);

  /** Porta única da tela de Tarefas com um pedido de foco: barra de título e overlay. */
  function openTasksWith(focus: OmniboxFocus) {
    setPage("tasks");
    setOmniboxFocus(focus);
  }

  useEffect(() => {
    if (config.isLoaded && !config.loadError) setSetupDone(config.get("setupCompleted"));
  }, [config.isLoaded]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    isPinnedRef.current = isPinned;
  }, [isPinned]);

  useAppearanceSync(config);
  useGlobalShortcuts(config);
  const { showMainWindow } = useStartupWindow(config, ignoreBlurRef, isPinnedRef);
  useDailySyncScheduler(config, autoSync);
  useDriveBackupScheduler(config, createDriveBackupRunner);
  useUpdateNotifier();
  useAppRouter({
    config,
    setPage,
    openTasksWith,
    ignoreBlurRef,
    showMainWindow,
  });
  useDeepLink(setPage);

  if (config.isLoaded && !config.loadError && !setupDone) {
    return (
      <SetupModal
        config={config}
        onComplete={(landing) => {
          if (landing) setPage(landing);
          setSetupDone(true);
        }}
      />
    );
  }

  if (config.isLoaded && config.loadError) {
    return (
      <div className="flex flex-col h-screen bg-canvas text-fg items-center justify-center gap-6 p-8">
        <div className="flex flex-col items-center gap-2 text-center">
          <span className="text-danger text-3xl">⚠</span>
          <h1 className="text-base font-semibold">Falha ao carregar configurações</h1>
          <p className="text-sm text-fg-muted max-w-xs">
            Não foi possível inicializar o DeskClock. Reinicie o app para tentar novamente.
          </p>
        </div>
        <pre className="bg-surface rounded-control p-3 w-full max-w-sm text-xs text-danger whitespace-pre-wrap break-all">
          {config.loadError}
        </pre>
        <button
          className="px-4 py-2 bg-accent hover:opacity-90 text-white rounded-control text-sm font-medium transition-opacity"
          onClick={() => invoke("relaunch_app").catch(() => {})}
        >
          Reiniciar DeskClock
        </button>
      </div>
    );
  }

  return (
    <RunningTaskProvider config={config}>
      <RunningTaskUndoProvider>
        <TourProvider config={config}>
          <MainContent
            page={page}
            setPage={setPage}
            isPinned={isPinned}
            onTogglePin={() => setIsPinned((v) => !v)}
            omniboxFocus={omniboxFocus}
            onOmniboxFocusHandled={() => setOmniboxFocus(null)}
            onStopRequest={() => openTasksWith("stop")}
            onOpenRequest={() => openTasksWith("edit")}
            onStartRequest={() => openTasksWith("start")}
          />
        </TourProvider>
      </RunningTaskUndoProvider>
    </RunningTaskProvider>
  );
}

function App() {
  return (
    <ConfigProvider>
      <RepositoriesProvider>
        <WorkspaceProvider>
          <IntegrationsProvider>
            <IntegrationsUiProvider>
              <AutoSyncProvider>
                <AppInner />
              </AutoSyncProvider>
            </IntegrationsUiProvider>
          </IntegrationsProvider>
        </WorkspaceProvider>
      </RepositoriesProvider>
    </ConfigProvider>
  );
}

export default App;
