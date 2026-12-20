import type { Task } from "@domain/entities/Task";
import type { ITaskIntegrationLogRepository } from "@domain/repositories/ITaskIntegrationLogRepository";
import type { ITaskRepository } from "@domain/repositories/ITaskRepository";
import type { ISyncStrategy, AutoSyncResult } from "@domain/integrations/ISyncStrategy";
import type { IClockifyConfigPort } from "@domain/integrations/IClockifyConfigPort";
import { validateTaskForClockify } from "@domain/integrations/taskValidation";
import { resolveIntegrationWorkspaceId } from "@domain/usecases/workspaces/resolveIntegrationWorkspaceId";
import { runDailyTemplate } from "./runDailyTemplate";
import { runPerTaskSegments } from "./runPerTaskTemplate";
import { ClockifyTaskSender } from "./ClockifyTaskSender";

export const CLOCKIFY_INTEGRATION_NAME = "Clockify";

export class ClockifySyncStrategy implements ISyncStrategy {
  readonly integrationName = CLOCKIFY_INTEGRATION_NAME;

  constructor(
    private config: IClockifyConfigPort,
    private taskRepo: ITaskRepository,
    private logRepo: ITaskIntegrationLogRepository
  ) {}

  isPerTaskEnabled(): boolean {
    return (
      this.config.get("clockifyAutoSync") &&
      this.config.get("clockifyAutoSyncMode") === "per-task" &&
      !!this.config.get("clockifyApiKey") &&
      !!this.config.get("clockifyActiveWorkspaceId")
    );
  }

  isDailyEnabled(): boolean {
    return (
      this.config.get("clockifyAutoSync") &&
      this.config.get("clockifyAutoSyncMode") === "daily" &&
      !!this.config.get("clockifyApiKey") &&
      !!this.config.get("clockifyActiveWorkspaceId")
    );
  }

  /** Ver `MondaySyncStrategy.workspaceId`: lido a cada uso, nunca na construção. */
  private workspaceId(): string {
    return resolveIntegrationWorkspaceId(this.config.get("clockifyDeskclockWorkspaceId"));
  }

  async runPerTask(segments: Task[]): Promise<AutoSyncResult> {
    return runPerTaskSegments(
      {
        integrationName: this.integrationName,
        integrationLabel: "Clockify",
        logKey: "clockify",
        logRepo: this.logRepo,
        workspaceId: this.workspaceId(),
        validate: validateTaskForClockify,
        createSender: () => new ClockifyTaskSender(this.config),
        onSent: () => this.config.set("clockifyDailySyncLastTimestamp", new Date().toISOString()),
      },
      segments
    );
  }

  async runDaily(endDateISO: string): Promise<AutoSyncResult> {
    return runDailyTemplate(
      {
        integrationName: this.integrationName,
        integrationLabel: "Clockify",
        logKey: "clockify",
        taskRepo: this.taskRepo,
        logRepo: this.logRepo,
        workspaceId: this.workspaceId(),
        timestampPort: {
          get: () => this.config.get("clockifyDailySyncLastTimestamp"),
          set: (iso) => this.config.set("clockifyDailySyncLastTimestamp", iso),
        },
        validate: (t: Task) => validateTaskForClockify(t).ok,
        createSender: () => new ClockifyTaskSender(this.config),
      },
      endDateISO
    );
  }
}
