import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Task } from "@domain/entities/Task";
import { localISO } from "../../helpers/localTime";
import { startOfDayISO } from "@shared/utils/time";

const mockDb = {
  select: vi.fn(),
  execute: vi.fn(),
};

vi.mock("@infra/database/db", () => ({
  getDb: vi.fn(async () => mockDb),
}));

const { TaskRepository } = await import("@infra/database/TaskRepository");

function makeRow(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "t1",
    workspaceId: "ws-1",
    name: null,
    project_id: null,
    category_id: null,
    billable: 1,
    start_time: "2026-04-08T09:00:00.000Z",
    end_time: null,
    duration_seconds: 3600,
    status: "completed",
    created_at: "2026-04-08T09:00:00.000Z",
    updated_at: "2026-04-08T10:00:00.000Z",
    planned_task_id: null,
    continues_task_id: null,
    ...overrides,
  };
}

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "t1",
    workspaceId: "ws-1",
    name: null,
    projectId: null,
    categoryId: null,
    billable: true,
    startTime: "2026-04-08T09:00:00.000Z",
    endTime: null,
    durationSeconds: 3600,
    status: "completed",
    createdAt: "2026-04-08T09:00:00.000Z",
    updatedAt: "2026-04-08T10:00:00.000Z",
    customValues: {},
    ...overrides,
  };
}

describe("TaskRepository", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDb.select.mockResolvedValue([]);
    mockDb.execute.mockResolvedValue({ rowsAffected: 1, lastInsertId: 0 });
  });

  describe("findById", () => {
    it("retorna task mapeada quando encontrada", async () => {
      mockDb.select.mockResolvedValue([makeRow()]);
      const repo = new TaskRepository();
      const result = await repo.findById("t1");
      expect(result).not.toBeNull();
      expect(result?.id).toBe("t1");
      expect(result?.billable).toBe(true);
    });

    it("converte billable=0 para false", async () => {
      mockDb.select.mockResolvedValue([makeRow({ billable: 0 })]);
      const repo = new TaskRepository();
      const result = await repo.findById("t1");
      expect(result?.billable).toBe(false);
    });

    it("mapeia o vínculo com a planejada de origem", async () => {
      mockDb.select.mockResolvedValueOnce([makeRow({ planned_task_id: "pt-1" })]);
      mockDb.select.mockResolvedValueOnce([]);
      const repo = new TaskRepository();
      const task = await repo.findById("t1");
      expect(task?.plannedTaskId).toBe("pt-1");
    });

    it("mapeia o trecho que o registro continua", async () => {
      mockDb.select.mockResolvedValueOnce([makeRow({ continues_task_id: "seg-1" })]);
      mockDb.select.mockResolvedValueOnce([]);
      const repo = new TaskRepository();
      const task = await repo.findById("t1");
      expect(task?.continuesTaskId).toBe("seg-1");
    });

    it("retorna null quando não encontrada", async () => {
      mockDb.select.mockResolvedValue([]);
      const repo = new TaskRepository();
      const result = await repo.findById("inexistente");
      expect(result).toBeNull();
    });

    it("mapeia snake_case para camelCase", async () => {
      mockDb.select.mockResolvedValue([
        makeRow({
          project_id: "p1",
          category_id: "c1",
          start_time: "2026-04-08T09:00:00.000Z",
          end_time: "2026-04-08T10:00:00.000Z",
          duration_seconds: 3600,
          created_at: "2026-04-08T09:00:00.000Z",
          updated_at: "2026-04-08T10:00:00.000Z",
        }),
      ]);
      const repo = new TaskRepository();
      const result = await repo.findById("t1");
      expect(result?.projectId).toBe("p1");
      expect(result?.categoryId).toBe("c1");
      expect(result?.startTime).toBe("2026-04-08T09:00:00.000Z");
      expect(result?.endTime).toBe("2026-04-08T10:00:00.000Z");
      expect(result?.durationSeconds).toBe(3600);
    });
  });

  describe("findByStatus", () => {
    it("seleciona tasks pelo status", async () => {
      mockDb.select.mockResolvedValue([makeRow({ status: "running" })]);
      const repo = new TaskRepository();
      const result = await repo.findByStatus("running");
      expect(mockDb.select).toHaveBeenCalledWith(expect.stringContaining("status"), ["running"]);
      expect(result).toHaveLength(1);
    });
  });

  describe("findByDateRange", () => {
    it("seleciona tasks por range de start_time", async () => {
      mockDb.select.mockResolvedValue([makeRow()]);
      const repo = new TaskRepository();
      const start = "2026-04-08T00:00:00.000Z";
      const end = "2026-04-08T23:59:59.999Z";
      const result = await repo.findByDateRange(start, end);
      expect(mockDb.select).toHaveBeenCalledWith(expect.any(String), [start, end]);
      expect(result).toHaveLength(1);
    });

    it("costura os valores personalizados numa segunda query, não uma por tarefa", async () => {
      mockDb.select
        .mockResolvedValueOnce([makeRow({ id: "t1" }), makeRow({ id: "t2" })])
        .mockResolvedValueOnce([{ owner_id: "t2", field_id: "f-stage", value: "o1" }]);
      const repo = new TaskRepository();
      const result = await repo.findByDateRange(
        "2026-04-08T00:00:00.000Z",
        "2026-04-08T23:59:59.999Z"
      );
      expect(mockDb.select).toHaveBeenCalledTimes(2);
      expect(result[0].customValues).toEqual({});
      expect(result[1].customValues).toEqual({ "f-stage": "o1" });
    });
  });

  describe("findLastDayWithCompletedTasks", () => {
    it("devolve o dia local do último start_time concluído", async () => {
      // 23h locais do dia 21 pode ser o dia 22 em UTC: quem responde é o dia do
      // usuário, não o do instante gravado (§6.6).
      const lastStart = localISO(2026, 8, 21, 23, 30);
      mockDb.select.mockResolvedValue([{ last_start: lastStart }]);
      const repo = new TaskRepository();

      const result = await repo.findLastDayWithCompletedTasks();

      expect(result).toBe("2026-08-21");
    });

    it("filtra por status concluído numa query só", async () => {
      mockDb.select.mockResolvedValue([{ last_start: localISO(2026, 8, 21, 9) }]);
      const repo = new TaskRepository();

      await repo.findLastDayWithCompletedTasks();

      expect(mockDb.select).toHaveBeenCalledTimes(1);
      const [sql] = mockDb.select.mock.calls[0] as [string];
      expect(sql).toContain("MAX(start_time)");
      expect(sql).toContain("status = 'completed'");
    });

    it("restringe ao workspace quando informado", async () => {
      mockDb.select.mockResolvedValue([{ last_start: localISO(2026, 8, 21, 9) }]);
      const repo = new TaskRepository();

      await repo.findLastDayWithCompletedTasks("ws-2");

      const [sql, args] = mockDb.select.mock.calls[0] as [string, unknown[]];
      expect(sql).toContain("workspace_id = $1");
      expect(args).toEqual(["ws-2"]);
    });

    it("sem `before`, não recorta por dia — o comportamento é o de antes", async () => {
      mockDb.select.mockResolvedValue([{ last_start: localISO(2026, 8, 21, 9) }]);
      const repo = new TaskRepository();

      await repo.findLastDayWithCompletedTasks("ws-2");

      const [sql, args] = mockDb.select.mock.calls[0] as [string, unknown[]];
      expect(sql).not.toContain("start_time <");
      expect(args).toEqual(["ws-2"]);
    });

    it("com `before`, ignora o dia de hoje mesmo que ele tenha tarefas", async () => {
      // O corte entra como o **instante local** em que hoje começa: comparar o
      // `start_time` cru contra um `AAAA-MM-DD` recortaria o dia errado fora de UTC.
      mockDb.select.mockResolvedValue([{ last_start: localISO(2026, 8, 21, 17) }]);
      const repo = new TaskRepository();

      await repo.findLastDayWithCompletedTasks("ws-2", { before: "2026-08-24" });

      const [sql, args] = mockDb.select.mock.calls[0] as [string, unknown[]];
      expect(sql).toContain("workspace_id = $1");
      expect(sql).toContain("start_time < $2");
      expect(args).toEqual(["ws-2", startOfDayISO("2026-08-24")]);
    });

    it("atravessa o fim de semana: na segunda sem registro, o dia anterior é a sexta", async () => {
      // Hoje é segunda, 24/08, e nada foi registrado nela; o maior `start_time`
      // anterior é o de sexta, 21/08. "Dia anterior" não é "ontem".
      mockDb.select.mockResolvedValue([{ last_start: localISO(2026, 8, 21, 17, 45) }]);
      const repo = new TaskRepository();

      const result = await repo.findLastDayWithCompletedTasks("ws-2", { before: "2026-08-24" });

      expect(result).toBe("2026-08-21");
    });

    it("devolve null quando não há dia anterior ao corte", async () => {
      mockDb.select.mockResolvedValue([{ last_start: null }]);
      const repo = new TaskRepository();

      expect(await repo.findLastDayWithCompletedTasks("ws-2", { before: "2026-08-24" })).toBeNull();
    });

    it("devolve null quando o banco não tem tarefa concluída", async () => {
      // MAX() sobre conjunto vazio devolve uma linha com NULL, não zero linhas.
      mockDb.select.mockResolvedValue([{ last_start: null }]);
      const repo = new TaskRepository();

      expect(await repo.findLastDayWithCompletedTasks()).toBeNull();
    });
  });

  describe("save", () => {
    it("executa INSERT com os dados corretos", async () => {
      const repo = new TaskRepository();
      const task = makeTask();
      await repo.save(task);
      expect(mockDb.execute).toHaveBeenCalledWith(
        expect.stringContaining("INSERT"),
        expect.arrayContaining(["t1"])
      );
    });

    it("converte billable=true para 1", async () => {
      const repo = new TaskRepository();
      await repo.save(makeTask({ billable: true }));
      const args = mockDb.execute.mock.calls[0][1] as unknown[];
      expect(args).toContain(1);
    });

    it("converte billable=false para 0", async () => {
      const repo = new TaskRepository();
      await repo.save(makeTask({ billable: false }));
      const args = mockDb.execute.mock.calls[0][1] as unknown[];
      expect(args).toContain(0);
    });

    it("grava o vínculo com a planejada de origem", async () => {
      const repo = new TaskRepository();
      await repo.save(makeTask({ plannedTaskId: "pt-1" }));
      const [sql, args] = mockDb.execute.mock.calls[0] as [string, unknown[]];
      expect(sql).toContain("planned_task_id");
      expect(args).toContain("pt-1");
    });

    it("grava null quando a tarefa não veio de planejada", async () => {
      const repo = new TaskRepository();
      await repo.save(makeTask());
      const args = mockDb.execute.mock.calls[0][1] as unknown[];
      // Última posição do INSERT: ausente na entidade significa "solta", não undefined.
      expect(args[args.length - 1]).toBeNull();
    });

    it("persiste o trecho que o registro continua", async () => {
      const repo = new TaskRepository();
      await repo.save(makeTask({ continuesTaskId: "seg-1" }));
      const [sql, args] = mockDb.execute.mock.calls[0] as [string, unknown[]];
      expect(sql).toContain("continues_task_id");
      expect(args[args.length - 1]).toBe("seg-1");
    });

    it("grava os valores personalizados junto com a tarefa", async () => {
      const repo = new TaskRepository();
      await repo.save(makeTask({ customValues: { "f-stage": "o1" } }));
      expect(mockDb.execute).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO task_custom_values"),
        ["t1", "f-stage", "o1"]
      );
    });
  });

  describe("update", () => {
    it("executa UPDATE com os dados corretos", async () => {
      const repo = new TaskRepository();
      await repo.update(makeTask());
      expect(mockDb.execute).toHaveBeenCalledWith(
        expect.stringContaining("UPDATE"),
        expect.arrayContaining(["t1"])
      );
    });

    it("NÃO toca planned_task_id — origem é imutável e o caller pode não conhecê-la", async () => {
      const repo = new TaskRepository();
      await repo.update(makeTask({ plannedTaskId: "pt-1" }));
      const [sql, args] = mockDb.execute.mock.calls[0] as [string, unknown[]];
      expect(sql).not.toContain("planned_task_id");
      expect(args).not.toContain("pt-1");
    });

    it("NÃO toca continues_task_id — o trecho anterior é imutável", async () => {
      const repo = new TaskRepository();
      await repo.update(makeTask({ continuesTaskId: "seg-1" }));
      const [sql, args] = mockDb.execute.mock.calls[0] as [string, unknown[]];
      expect(sql).not.toContain("continues_task_id");
      expect(args).not.toContain("seg-1");
    });

    it("grava workspace_id — mover entre workspaces depende do UPDATE", async () => {
      const repo = new TaskRepository();
      await repo.update(makeTask({ workspaceId: "ws-destino" }));
      const [sql, args] = mockDb.execute.mock.calls[0] as [string, unknown[]];
      expect(sql).toMatch(/workspace_id = \$1\b/);
      expect(args[0]).toBe("ws-destino");
    });
  });

  describe("delete", () => {
    it("executa DELETE com o id correto", async () => {
      const repo = new TaskRepository();
      await repo.delete("t1");
      expect(mockDb.execute).toHaveBeenCalledWith(expect.stringContaining("DELETE"), ["t1"]);
    });
  });

  describe("deleteMany", () => {
    it("executa DELETE com múltiplos ids", async () => {
      const repo = new TaskRepository();
      await repo.deleteMany(["t1", "t2", "t3"]);
      expect(mockDb.execute).toHaveBeenCalledWith(
        expect.stringContaining("DELETE"),
        expect.arrayContaining(["t1", "t2", "t3"])
      );
    });

    it("não executa nada quando lista vazia", async () => {
      const repo = new TaskRepository();
      await repo.deleteMany([]);
      expect(mockDb.execute).not.toHaveBeenCalled();
    });
  });
});
