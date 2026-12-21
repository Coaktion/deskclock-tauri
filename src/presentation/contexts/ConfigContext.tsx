import type { IConfigRepository } from "@domain/repositories/IConfigRepository";
import { ConfigRepository } from "@infra/database/ConfigRepository";
import { DEFAULT_LLM_PROVIDER_ID } from "@infra/integrations/llm/providers";
import { FORM_COLUMN_WIDTH } from "@presentation/components/fieldStyles";
import {
  DEFAULT_PLANNING_VIEW,
  DEFAULT_RETROACTIVE_ENTRY_MODE,
  DEFAULT_SHOW_WEEKEND,
  DEFAULT_WEEK_START,
  DEFAULT_REMINDERS,
  DEFAULT_WORKDAY,
  DEFAULT_WORKDAY_DAYS,
} from "@shared/types/appConfig";
import type {
  AppConfig,
  ConfigContextValue,
  ConfigKey,
  OverlayPosition,
  WeekStart,
} from "@shared/types/appConfig";
import { EMPTY_FIELD_CATALOGS } from "@shared/types/mondayConfig";
import { DEFAULT_COLUMN_MAPPING } from "@shared/types/sheetsConfig";
import { createContext, useContext, useEffect, useRef, useState } from "react";

export type { AppConfig, ConfigContextValue, ConfigKey, OverlayPosition, WeekStart };

const DEFAULTS: AppConfig = {
  setupCompleted: false,
  userName: "",
  startOnBoot: false,
  closeOnFocusLoss: false,
  discardTasksUnderOneMinute: false,
  showIntegrationsRail: true,
  planningFormCollapsed: false,
  retroactiveFormCollapsed: false,
  planningView: DEFAULT_PLANNING_VIEW,
  // O número mora em `FORM_COLUMN_WIDTH`, e não aqui: é **este** default que a
  // tela usa (`useResizablePanel` só cai no `defaultSize` dele se o gravado for
  // 0, e a config nunca devolve 0), então escrevê-lo à mão nos dois lugares
  // deixava o padrão da coluna divergir do que a trava afirma.
  planningFormWidth: FORM_COLUMN_WIDTH.default,
  retroactiveFormWidth: FORM_COLUMN_WIDTH.default,
  retroactivePlannedHeight: 144,
  retroactiveEntryMode: DEFAULT_RETROACTIVE_ENTRY_MODE,
  mode: "" as const,
  accent: "" as const,
  theme: "azul" as const,
  shortcutToggleTask: "",
  shortcutStopTask: "",
  shortcutToggleOverlay: "",
  shortcutToggleWindow: "",
  overlayAlwaysVisible: true,
  overlayOpacity: 100,
  overlaySnapToGrid: false,
  overlayHideOnFullscreen: true,
  overlayPosition_execution: { x: -1, y: -1 },
  overlayPosition_planning: { x: -1, y: -1 },
  overlayPosition_compact: { x: -1, y: -1 },
  mainWindowPosition: { x: -1, y: -1 },
  integrationGoogleSheetsSpreadsheetId: "",
  integrationGoogleSheetsSheetName: "DeskClock",
  integrationGoogleSheetsColumnMapping: DEFAULT_COLUMN_MAPPING,
  integrationGoogleSheetsAutoSync: false,
  integrationGoogleSheetsDurationFormat: "HH:MM",
  sheetsAutoSyncMode: "per-task" as const,
  sheetsAutoSyncTrigger: "on-open" as const,
  sheetsAutoSyncTime: "18:00",
  sheetsAutoSyncLastFiredDate: "",
  sheetsDailySyncLastTimestamp: "",
  calendarAutoTrackingEnabled: false,
  calendarIgnoreRules: [],
  calendarLastSyncError: "",
  driveBackupEnabled: false,
  driveBackupFrequency: "weekly" as const,
  driveBackupFolderId: "",
  driveBackupLastRunAt: 0,
  driveBackupLastError: "",
  driveBackupKeepCount: 10,
  googleAccessToken: "",
  googleRefreshToken: "",
  googleTokenExpiry: 0,
  googleUserEmail: "",
  zendeskSubdomain: "",
  zendeskClientId: "",
  zendeskClientSecret: "",
  zendeskAccessToken: "",
  zendeskRefreshToken: "",
  zendeskTokenExpiry: 0,
  zendeskUserEmail: "",
  localApiEnabled: false,
  localApiPort: 27420,
  dailyGoalHours: 8,
  weeklyGoalHours: 40,
  workdayStart: DEFAULT_WORKDAY.start,
  workdayEnd: DEFAULT_WORKDAY.end,
  workdayDays: [...DEFAULT_WORKDAY_DAYS],
  longTimerReminderEnabled: DEFAULT_REMINDERS.longTimerEnabled,
  longTimerReminderHours: DEFAULT_REMINDERS.longTimerHours,
  idleReminderEnabled: DEFAULT_REMINDERS.idleEnabled,
  idleReminderMinutes: DEFAULT_REMINDERS.idleMinutes,
  // Segunda é o padrão porque era o comportamento fixo até aqui: quem atualiza
  // não vê a semana do totalizador mudar de lugar sozinha.
  weekStartsOn: DEFAULT_WEEK_START,
  showWeekend: DEFAULT_SHOW_WEEKEND,
  roundingEnabled: false,
  roundingSlots: [15, 30, 45, 60],
  roundingTolerance: 0,
  clockifyApiKey: "",
  clockifyUserEmail: "",
  clockifyUserId: "",
  clockifyActiveWorkspaceId: "",
  clockifyActiveWorkspaceName: "",
  clockifyDefaultTagIds: [],
  clockifyProjectMapping: [],
  clockifyCategoryMapping: [],
  clockifyAutoSync: false,
  clockifyAutoSyncMode: "per-task" as const,
  clockifyAutoSyncTrigger: "on-open" as const,
  clockifyAutoSyncTime: "18:00",
  clockifyAutoSyncLastFiredDate: "",
  clockifyDailySyncLastTimestamp: "",
  clockifyWorkspaceCache: [],
  mondayApiKey: "",
  mondayUserId: "",
  mondayUserName: "",
  mondayUserEmail: "",
  // Os dois boards da conta em que a integração foi desenhada. São padrões
  // trocáveis pelos campos da seção, não constantes: outra conta troca os dois
  // ids e o resto da integração segue igual.
  //
  // Vêm do `.env` (prefixo `MONDAY_`, liberado no `vite.config.ts`) pelo mesmo
  // motivo que as credenciais do Google: id de board descreve a **conta**, não
  // o produto, e cravado aqui ele viajava no bundle de todo instalador
  // publicado num repositório público. Ausente resolve para vazio — a
  // integração pede os dois ids na tela, e é isso que o `isMondayReady` já
  // checa.
  mondayPortfolioBoardId: (import.meta.env.MONDAY_PORTFOLIO_BOARD_ID as string) ?? "",
  mondayReportBoardId: (import.meta.env.MONDAY_REPORT_BOARD_ID as string) ?? "",
  mondayProjectStageFieldId: "",
  mondayReportTypeFieldId: "",
  mondayNonBillableReasonFieldId: "",
  mondayProjectMapping: [],
  mondayFieldCatalogs: EMPTY_FIELD_CATALOGS,
  mondayAutoSync: false,
  mondayAutoSyncMode: "per-task" as const,
  mondayAutoSyncTrigger: "on-open" as const,
  mondayAutoSyncTime: "18:00",
  mondayAutoSyncLastFiredDate: "",
  mondayDailySyncLastTimestamp: "",
  mondayAutoImportEnabled: false,
  mondayProjectsSyncLastDate: "",
  mondayProjectsLastSyncError: "",
  // 0, e não a constante: o default é o que quem nunca migrou tem gravado.
  mondayMappingCacheVersion: 0,
  llmProviderId: DEFAULT_LLM_PROVIDER_ID,
  llmBaseUrl: "",
  llmModel: "",
  llmApiKey: "",
  llmLastLimits: {},
  llmLastLimitsAt: "",
  activeWorkspaceId: "",
  // Workspace do DeskClock de cada integração. Vazio resolve para o "Padrão" na
  // leitura (`resolveIntegrationWorkspaceId`): é o que torna a migração
  // invisível para quem tem um workspace só.
  mondayDeskclockWorkspaceId: "",
  clockifyDeskclockWorkspaceId: "",
  sheetsDeskclockWorkspaceId: "",
  calendarDeskclockWorkspaceId: "",
  zendeskDeskclockWorkspaceId: "",
  toursSeen: [],
};

const ConfigContext = createContext<ConfigContextValue | null>(null);

export function ConfigProvider({
  children,
  repository,
}: {
  children: React.ReactNode;
  repository?: IConfigRepository;
}) {
  const repoRef = useRef<IConfigRepository | undefined>(undefined);
  if (!repoRef.current) repoRef.current = repository ?? new ConfigRepository();

  const [isLoaded, setIsLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const cache = useRef<AppConfig>({ ...DEFAULTS });

  useEffect(() => {
    async function load() {
      try {
        const loaded = await repoRef.current!.loadAll();
        const keys = Object.keys(DEFAULTS) as ConfigKey[];
        for (const key of keys) {
          (cache.current as unknown as Record<string, unknown>)[key] =
            key in loaded ? loaded[key] : DEFAULTS[key];
        }
      } catch (e) {
        setLoadError(e instanceof Error ? e.message : String(e));
      } finally {
        setIsLoaded(true);
      }
    }
    load();
  }, []);

  function get<K extends ConfigKey>(key: K): AppConfig[K] {
    return cache.current[key];
  }

  async function set<K extends ConfigKey>(key: K, value: AppConfig[K]): Promise<void> {
    (cache.current as unknown as Record<string, unknown>)[key] = value;
    await repoRef.current!.set(key, value);
  }

  return (
    <ConfigContext.Provider value={{ isLoaded, loadError, get, set }}>
      {children}
    </ConfigContext.Provider>
  );
}

export function useAppConfig(): ConfigContextValue {
  const ctx = useContext(ConfigContext);
  if (!ctx) throw new Error("useAppConfig must be inside ConfigProvider");
  return ctx;
}

/**
 * A mesma config, mas devolvendo `null` fora do provider em vez de estourar.
 *
 * É para quem é lido **dentro** de um primitivo de `components/ui/`: no app eles
 * sempre têm o provider acima, e nos testes são montados sozinhos, de propósito.
 * Quem depende da config para funcionar continua no `useAppConfig`.
 */
export function useAppConfigOrNull(): ConfigContextValue | null {
  return useContext(ConfigContext);
}
