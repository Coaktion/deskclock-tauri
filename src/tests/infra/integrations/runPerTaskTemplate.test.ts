import { describe, it, expect, vi } from "vitest";
import type { Task } from "@domain/entities/Task";
import type { ITaskSender, TaskSendOutcome } from "@domain/integrations/ITaskSender";
import type { ITaskIntegrationLogRepository } from "@domain/repositories/ITaskIntegrationLogRepository";
import { validateTaskForSheets } from "@domain/integrations/taskValidation";
import {
  runPerTaskSegments,
  type PerTaskTemplateDeps,
} from "@infra/integrations/runPerTaskTemplate";
import { localISO } from "../../helpers/localTime";

function seg(id: string, overrides: Partial<Task> = {}): Task {
  return {
    id,
    workspaceId: "ws-1",
    name: "Relatório",
    projectId: "p-1",
    categoryId: "c-1",
    billable: true,
    startTime: localISO(2026, 12, 21, 9),
    endTime: localISO(2026, 12, 21, 12),
    durationSeconds: 3 * 3600,
    status: "completed",
    createdAt: localISO(2026, 12, 21, 9),
    updatedAt: localISO(2026, 12, 21, 12),
    customValues: {},
    ...overrides,
  };
}

function setup(alreadySent: string[] = [], outcome?: (tasks: Task[]) => TaskSendOutcome) {
  const logRepo: ITaskIntegrationLogRepository = {
    markSent: vi.fn(async () => undefined),
    findSentIds: vi.fn(async () => alreadySent),
    findSentAmong: vi.fn(async () => []),
  };
  const sender: ITaskSender = {
    integrationName: "Clockify",
    send: vi.fn(
      async (tasks: Task[]) =>
        outcome?.(tasks) ?? { sentTaskIds: tasks.map((t) => t.id), refused: [], failed: [] }
    ),
  };
  const onSent = vi.fn(async () => undefined);
  const deps: PerTaskTemplateDeps = {
    integrationName: "Clockify",
    integrationLabel: "Clockify",
    logKey: "clockify",
    logRepo,
    workspaceId: "ws-1",
    validate: validateTaskForSheets,
    createSender: () => sender,
    onSent,
  };
  return { deps, logRepo, sender, onSent };
}

const first = seg("seg-1");
const second = seg("seg-2", {
  startTime: localISO(2026, 12, 21, 13),
  endTime: localISO(2026, 12, 21, 14),
  durationSeconds: 3600,
  continuesTaskId: "seg-1",
});

describe("runPerTaskSegments", () => {
  it("envia cada trecho como um registro e marca todos", async () => {
    const { deps, logRepo, sender, onSent } = setup();
    const result = await runPerTaskSegments(deps, [first, second]);

    expect(sender.send).toHaveBeenCalledWith([first, second]);
    expect(logRepo.markSent).toHaveBeenCalledWith(["seg-1", "seg-2"], "clockify");
    expect(onSent).toHaveBeenCalledOnce();
    expect(result).toEqual({ integration: "Clockify", count: 2 });
  });

  it("pula o trecho que o envio diário já mandou durante a pausa", async () => {
    const { deps, logRepo, sender } = setup(["seg-1"]);
    const result = await runPerTaskSegments(deps, [first, second]);

    expect(sender.send).toHaveBeenCalledWith([second]);
    expect(logRepo.markSent).toHaveBeenCalledWith(["seg-2"], "clockify");
    expect(result.count).toBe(1);
  });

  it("com todos já enviados não chama o destino", async () => {
    const { deps, sender } = setup(["seg-1", "seg-2"]);
    const result = await runPerTaskSegments(deps, [first, second]);
    expect(sender.send).not.toHaveBeenCalled();
    expect(result).toEqual({ integration: "Clockify", count: 0 });
  });

  it("trecho único se comporta como antes: falta de dado vira aviso", async () => {
    const { deps, sender } = setup();
    const result = await runPerTaskSegments(deps, [seg("x", { categoryId: null })]);
    expect(sender.send).not.toHaveBeenCalled();
    expect(result).toEqual({
      integration: "Clockify",
      count: 0,
      warning: "Tarefa não enviada ao Clockify: faltam categoria.",
    });
  });

  it("trecho de outro workspace sai sem aviso", async () => {
    const { deps, sender } = setup();
    const result = await runPerTaskSegments(deps, [seg("x", { workspaceId: "ws-2" })]);
    expect(sender.send).not.toHaveBeenCalled();
    expect(result).toEqual({ integration: "Clockify", count: 0 });
  });

  it("recusa parcial: marca o que subiu e avisa do resto", async () => {
    const { deps, logRepo } = setup([], () => ({
      sentTaskIds: ["seg-1"],
      refused: ["motivo"],
      failed: [],
    }));
    const result = await runPerTaskSegments(deps, [first, second]);
    expect(logRepo.markSent).toHaveBeenCalledWith(["seg-1"], "clockify");
    expect(result.count).toBe(1);
    expect(result.warning).toContain("motivo");
  });

  it("nada confirmado não marca nem avança o timestamp", async () => {
    const { deps, logRepo, onSent } = setup([], () => ({
      sentTaskIds: [],
      refused: [],
      failed: ["rede fora"],
    }));
    const result = await runPerTaskSegments(deps, [first]);
    expect(logRepo.markSent).not.toHaveBeenCalled();
    expect(onSent).not.toHaveBeenCalled();
    expect(result.error?.message).toContain("rede fora");
  });

  it("exceção do sender vira erro", async () => {
    const { deps } = setup();
    deps.createSender = () => {
      throw new Error("sem token");
    };
    const result = await runPerTaskSegments(deps, [first]);
    expect(result).toMatchObject({ count: 0, error: new Error("sem token") });
  });
});
