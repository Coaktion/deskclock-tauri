import { vi } from "vitest";
import type { WeekStart } from "@shared/types/appConfig";
import type { Task } from "@domain/entities/Task";
import type { PlannedTask } from "@domain/entities/PlannedTask";
import type { ITaskRepository } from "@domain/repositories/ITaskRepository";
import type { IPlannedTaskRepository } from "@domain/repositories/IPlannedTaskRepository";
import type { IProjectRepository } from "@domain/repositories/IProjectRepository";
import type { ICategoryRepository } from "@domain/repositories/ICategoryRepository";
import type { IWorkspaceRepository } from "@domain/repositories/IWorkspaceRepository";
import type { IProjectCategoryRepository } from "@domain/repositories/IProjectCategoryRepository";
import type { ICustomFieldRepository } from "@domain/repositories/ICustomFieldRepository";
import type { ITaskIntegrationLogRepository } from "@domain/repositories/ITaskIntegrationLogRepository";
import type { IExportProfileRepository } from "@domain/repositories/IExportProfileRepository";
import type { ExportProfile } from "@domain/entities/ExportProfile";
import type { ITrackedMeetingRepository } from "@domain/integrations/ITrackedMeetingRepository";
import type { ITrackedMondayItemRepository } from "@domain/integrations/ITrackedMondayItemRepository";
import type { TrackedMeeting } from "@domain/integrations/TrackedMeeting";
import type { TrackedMondayItem } from "@domain/integrations/TrackedMondayItem";
import type { DaySummary } from "@domain/entities/DaySummary";
import type { IDaySummaryRepository } from "@domain/repositories/IDaySummaryRepository";
import type { CustomField } from "@domain/entities/CustomField";
import type { ProjectCategory } from "@domain/entities/ProjectCategory";
import type { Workspace } from "@domain/entities/Workspace";
import type { LocalApiDeps, RunningTaskOps } from "@presentation/localApi/types";
import { localISO } from "../../helpers/localTime";

export const WS_ATIVO = "ws-ativo";
export const WS_OUTRO = "ws-outro";
export const NOW = localISO(2026, 9, 15, 10);
export const TODAY = "2026-09-15";

export function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "t-1",
    workspaceId: WS_ATIVO,
    name: "Tarefa",
    projectId: null,
    categoryId: null,
    billable: true,
    startTime: localISO(2026, 9, 15, 9),
    endTime: null,
    durationSeconds: 0,
    status: "running",
    createdAt: localISO(2026, 9, 15, 9),
    updatedAt: localISO(2026, 9, 15, 9),
    plannedTaskId: null,
    customValues: {},
    ...overrides,
  };
}

export function makePlanned(overrides: Partial<PlannedTask> = {}): PlannedTask {
  return {
    id: "p-1",
    workspaceId: WS_ATIVO,
    name: "Planejada",
    projectId: null,
    categoryId: null,
    billable: true,
    scheduleType: "specific_date",
    scheduleDate: TODAY,
    recurringDays: null,
    periodStart: null,
    periodEnd: null,
    completedDates: [],
    actions: [],
    sortOrder: 0,
    createdAt: localISO(2026, 9, 1, 8),
    customValues: {},
    ...overrides,
  };
}

export function makeDeps(overrides: { running?: Partial<RunningTaskOps> } = {}) {
  const taskRepo = {
    save: vi.fn(),
    update: vi.fn(),
    findById: vi.fn(async (_id: string): Promise<Task | null> => null),
    findByStatus: vi.fn(async () => []),
    findByDateRange: vi.fn(
      async (_start: string, _end: string, _ws?: string): Promise<Task[]> => []
    ),
    findLastDayWithCompletedTasks: vi.fn(async () => null),
    delete: vi.fn(),
    deleteMany: vi.fn(),
  } satisfies Record<keyof ITaskRepository, unknown>;

  const plannedTaskRepo = {
    save: vi.fn(async (_task: PlannedTask) => {}),
    update: vi.fn(async (_task: PlannedTask) => {}),
    findById: vi.fn(async (_id: string): Promise<PlannedTask | null> => null),
    findAll: vi.fn(async (_ws: string): Promise<PlannedTask[]> => []),
    findForDate: vi.fn(async (_date: string, _ws?: string): Promise<PlannedTask[]> => []),
    findForWeek: vi.fn(async () => []),
    complete: vi.fn(async () => {}),
    uncomplete: vi.fn(async () => {}),
    reorder: vi.fn(async () => {}),
    delete: vi.fn(async () => {}),
  } satisfies Record<keyof IPlannedTaskRepository, unknown>;

  const projectRepo = {
    findAll: vi.fn(async () => [
      { id: "proj-ativo", workspaceId: WS_ATIVO, name: "Cliente", colorIndex: 0 },
    ]),
    findByName: vi.fn(async (name: string, ws: string) =>
      name === "Cliente" && ws === WS_ATIVO
        ? { id: "proj-ativo", workspaceId: WS_ATIVO, name: "Cliente", colorIndex: 0 }
        : null
    ),
    save: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    deleteMany: vi.fn(),
  } satisfies Record<keyof IProjectRepository, unknown>;

  const categoryRepo = {
    findAll: vi.fn(async () => [
      { id: "cat-ativo", workspaceId: WS_ATIVO, name: "Reuniões", defaultBillable: false },
    ]),
    findByName: vi.fn(async (name: string, ws: string) =>
      name === "Reuniões" && ws === WS_ATIVO
        ? { id: "cat-ativo", workspaceId: WS_ATIVO, name: "Reuniões", defaultBillable: false }
        : null
    ),
    save: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    deleteMany: vi.fn(),
  } satisfies Record<keyof ICategoryRepository, unknown>;

  const workspaceRepo = {
    findAll: vi.fn(async () => []),
    findById: vi.fn(async (id: string) =>
      [WS_ATIVO, WS_OUTRO].includes(id) ? { id, name: id, color: "slot-1", createdAt: NOW } : null
    ),
    findByName: vi.fn(async () => null),
    save: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  } satisfies Record<keyof IWorkspaceRepository, unknown>;

  const running = {
    runningTask: null,
    startTask: vi.fn(async () => null),
    switchToTask: vi.fn(async () => null),
    pauseTask: vi.fn(async (): Promise<Task | null> => null),
    resumeTask: vi.fn(async (): Promise<Task | null> => null),
    stopTask: vi.fn(async () => null),
    cancelTask: vi.fn(async (): Promise<Task[]> => []),
    updateActiveTask: vi.fn(async () => {}),
    ...overrides.running,
  };

  const projectCategoryRepo = {
    findByProject: vi.fn(async (): Promise<ProjectCategory[]> => []),
    findAll: vi.fn(async (): Promise<ProjectCategory[]> => []),
    setForProject: vi.fn(async () => {}),
    replaceMondayFor: vi.fn(async () => {}),
  } satisfies Record<keyof IProjectCategoryRepository, unknown>;

  const customFieldRepo = {
    findAll: vi.fn(async (): Promise<CustomField[]> => []),
    findById: vi.fn(async (): Promise<CustomField | null> => null),
    findByLabel: vi.fn(async (): Promise<CustomField | null> => null),
    save: vi.fn(async (_field: CustomField) => {}),
    update: vi.fn(async (_field: CustomField) => {}),
    delete: vi.fn(async () => {}),
  } satisfies Record<keyof ICustomFieldRepository, unknown>;

  const taskLogRepo = {
    markSent: vi.fn(async (_ids: string[], _integration: string) => {}),
    findSentIds: vi.fn(
      async (_integration: string, _start?: string, _end?: string): Promise<string[]> => []
    ),
    findSentAmong: vi.fn(async (_ids: string[]): Promise<string[]> => []),
  } satisfies Record<keyof ITaskIntegrationLogRepository, unknown>;

  const exportProfileRepo = {
    findAll: vi.fn(async (_ws?: string): Promise<ExportProfile[]> => []),
    findById: vi.fn(async (_id: string): Promise<ExportProfile | null> => null),
    findDefault: vi.fn(async (_ws: string): Promise<ExportProfile | null> => null),
    save: vi.fn(async (_profile: ExportProfile) => {}),
    update: vi.fn(async (_profile: ExportProfile) => {}),
    setDefault: vi.fn(async (_id: string) => {}),
    delete: vi.fn(async (_id: string) => {}),
  } satisfies Record<keyof IExportProfileRepository, unknown>;

  // Sem adaptador por padrão: o teste de envio injeta o seu.
  const taskSend = {
    workspaceIdFor: vi.fn((_integration: string) => WS_ATIVO),
    adapterFor: vi.fn((_integration: string, _catalogs: unknown): unknown => {
      throw new Error("adapterFor não configurado no teste");
    }),
  };

  const trackedMeetingRepo = {
    listForDate: vi.fn(async (_date: string): Promise<TrackedMeeting[]> => []),
    upsert: vi.fn(async (_meeting: TrackedMeeting) => {}),
    setPlannedTaskId: vi.fn(async () => {}),
    setStartedTaskId: vi.fn(async () => {}),
    remove: vi.fn(async () => {}),
    pruneBefore: vi.fn(async () => {}),
  } satisfies Record<keyof ITrackedMeetingRepository, unknown>;

  const mondayImportedItemRepo = {
    listForWorkspace: vi.fn(async (_ws: string): Promise<TrackedMondayItem[]> => []),
    upsert: vi.fn(async (_item: TrackedMondayItem) => {}),
    remove: vi.fn(async () => {}),
  } satisfies Record<keyof ITrackedMondayItemRepository, unknown>;

  // Sem fonte por padrão: o teste de import injeta a sua.
  const notConfigured = (name: string) =>
    vi.fn((): unknown => {
      throw new Error(`imports.${name} não configurado no teste`);
    });
  const imports = {
    calendar: notConfigured("calendar"),
    zendesk: notConfigured("zendesk"),
    monday: notConfigured("monday"),
  };

  const daySummaryRepo = {
    findByDays: vi.fn(async (_ws: string, _days: string[]): Promise<DaySummary[]> => []),
    save: vi.fn(async (_summary: DaySummary) => {}),
  } satisfies Record<keyof IDaySummaryRepository, unknown>;

  const llm = notConfigured("llm");
  const driveBackup = notConfigured("driveBackup");
  const entries = {
    clockify: notConfigured("entries.clockify"),
    monday: notConfigured("entries.monday"),
  };

  const mondayActivityItemRepo = {
    deleteItem: vi.fn(async (_boardId: string, _itemId: string) => {}),
  };

  // Sem porta por padrão: o teste de configurações injeta a sua.
  const settings = {
    general: notConfigured("settings.general"),
    updateGeneral: notConfigured("settings.updateGeneral"),
    overlay: notConfigured("settings.overlay"),
    updateOverlay: notConfigured("settings.updateOverlay"),
    accessibility: notConfigured("settings.accessibility"),
    updateAccessibility: notConfigured("settings.updateAccessibility"),
    shortcuts: notConfigured("settings.shortcuts"),
    updateShortcuts: notConfigured("settings.updateShortcuts"),
    toggleOverlay: notConfigured("settings.toggleOverlay"),
    resetWindowPositions: notConfigured("settings.resetWindowPositions"),
  };

  // Sem porta por padrão: o teste dos ajustes de integração injeta a sua.
  const integrationSettings = new Proxy(
    {},
    {
      get: (_target, name) => notConfigured(`integrationSettings.${String(name)}`),
    }
  );

  const workspaces = {
    create: vi.fn(async (name: string, color?: string): Promise<Workspace> => ({
      id: "ws-novo",
      name,
      color: color ?? "rose",
      createdAt: NOW,
    })),
    update: vi.fn(async () => {}),
    remove: vi.fn(async () => {}),
    switchTo: vi.fn(async () => {}),
  };

  const deps = {
    taskRepo,
    plannedTaskRepo,
    projectRepo,
    categoryRepo,
    workspaceRepo,
    projectCategoryRepo,
    customFieldRepo,
    taskLogRepo,
    exportProfileRepo,
    taskSend,
    trackedMeetingRepo,
    mondayImportedItemRepo,
    imports,
    daySummaryRepo,
    llm,
    driveBackup,
    entries,
    mondayActivityItemRepo,
    settings,
    integrationSettings,
    activeWorkspaceId: WS_ATIVO,
    running,
    workspaces,
    notifyTasksChanged: vi.fn(async () => {}),
    notifyPlannedTasksChanged: vi.fn(async () => {}),
    notifyProjectsChanged: vi.fn(async () => {}),
    notifyCategoriesChanged: vi.fn(async () => {}),
    notifyProjectCategoriesChanged: vi.fn(async () => {}),
    notifyCustomFieldsChanged: vi.fn(async () => {}),
    nowISO: () => NOW,
    todayISO: () => TODAY,
    weekStartsOn: () => 1 as WeekStart,
  };

  return deps as typeof deps & LocalApiDeps;
}
