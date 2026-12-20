import type { Task } from "@domain/entities/Task";
import type { ICategoryRepository } from "@domain/repositories/ICategoryRepository";
import type { IProjectRepository } from "@domain/repositories/IProjectRepository";
import type { ITaskIntegrationLogRepository } from "@domain/repositories/ITaskIntegrationLogRepository";
import type { ITaskRepository } from "@domain/repositories/ITaskRepository";
import type { ISyncStrategy, AutoSyncResult } from "@domain/integrations/ISyncStrategy";
import type { IGoogleAuthPort } from "@domain/integrations/IGoogleAuthPort";
import type { ISheetsConfigPort } from "@domain/integrations/ISheetsConfigPort";
import { validateTaskForSheets } from "@domain/integrations/taskValidation";
import { resolveIntegrationWorkspaceId } from "@domain/usecases/workspaces/resolveIntegrationWorkspaceId";
import { runDailyTemplate } from "./runDailyTemplate";
import { runPerTaskSegments } from "./runPerTaskTemplate";
import { GoogleSheetsTaskSender } from "./GoogleSheetsTaskSender";

export const SHEETS_INTEGRATION_NAME = "Google Sheets";

export class SheetsSyncStrategy implements ISyncStrategy {
  readonly integrationName = SHEETS_INTEGRATION_NAME;

  constructor(
    private config: ISheetsConfigPort & IGoogleAuthPort,
    private taskRepo: ITaskRepository,
    private projectRepo: IProjectRepository,
    private categoryRepo: ICategoryRepository,
    private logRepo: ITaskIntegrationLogRepository
  ) {}

  isPerTaskEnabled(): boolean {
    return (
      this.config.get("integrationGoogleSheetsAutoSync") &&
      this.config.get("sheetsAutoSyncMode") === "per-task" &&
      !!this.config.get("integrationGoogleSheetsSpreadsheetId") &&
      !!this.config.get("googleRefreshToken")
    );
  }

  isDailyEnabled(): boolean {
    return (
      this.config.get("integrationGoogleSheetsAutoSync") &&
      this.config.get("sheetsAutoSyncMode") === "daily" &&
      !!this.config.get("integrationGoogleSheetsSpreadsheetId") &&
      !!this.config.get("googleRefreshToken")
    );
  }

  /** Ver `MondaySyncStrategy.workspaceId`: lido a cada uso, nunca na construção. */
  private workspaceId(): string {
    return resolveIntegrationWorkspaceId(this.config.get("sheetsDeskclockWorkspaceId"));
  }

  /** Ponto único de composição do sender, usado pelos dois envios. */
  private async createSender(): Promise<GoogleSheetsTaskSender> {
    const [projects, categories] = await Promise.all([
      this.projectRepo.findAll(),
      this.categoryRepo.findAll(),
    ]);
    return new GoogleSheetsTaskSender(
      this.config,
      this.config.get("integrationGoogleSheetsSpreadsheetId"),
      projects,
      categories
    );
  }

  async runPerTask(segments: Task[]): Promise<AutoSyncResult> {
    return runPerTaskSegments(
      {
        integrationName: this.integrationName,
        integrationLabel: "Google Sheets",
        logKey: "google_sheets",
        logRepo: this.logRepo,
        workspaceId: this.workspaceId(),
        validate: validateTaskForSheets,
        createSender: () => this.createSender(),
        onSent: () => this.config.set("sheetsDailySyncLastTimestamp", new Date().toISOString()),
      },
      segments
    );
  }

  async runDaily(endDateISO: string): Promise<AutoSyncResult> {
    return runDailyTemplate(
      {
        integrationName: this.integrationName,
        integrationLabel: "Google Sheets",
        logKey: "google_sheets",
        taskRepo: this.taskRepo,
        logRepo: this.logRepo,
        workspaceId: this.workspaceId(),
        timestampPort: {
          get: () => this.config.get("sheetsDailySyncLastTimestamp"),
          set: (iso) => this.config.set("sheetsDailySyncLastTimestamp", iso),
        },
        validate: (t) => validateTaskForSheets(t).ok,
        createSender: () => this.createSender(),
      },
      endDateISO
    );
  }
}
