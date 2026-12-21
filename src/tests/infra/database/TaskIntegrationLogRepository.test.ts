import { describe, it, expect, vi, beforeEach } from "vitest";

const mockDb = {
  select: vi.fn(),
  execute: vi.fn(),
};

vi.mock("@infra/database/db", () => ({
  getDb: vi.fn(async () => mockDb),
}));

const { TaskIntegrationLogRepository } =
  await import("@infra/database/TaskIntegrationLogRepository");

beforeEach(() => {
  vi.clearAllMocks();
});

describe("TaskIntegrationLogRepository.findSentAmong", () => {
  it("consulta os ids dados em qualquer integração, um placeholder por id", async () => {
    mockDb.select.mockResolvedValue([{ task_id: "b" }]);
    const repo = new TaskIntegrationLogRepository();

    const result = await repo.findSentAmong(["a", "b", "c"]);

    expect(result).toEqual(["b"]);
    const [sql, params] = mockDb.select.mock.calls[0];
    expect(sql).toContain("SELECT DISTINCT task_id FROM task_integration_log");
    expect(sql).toContain("IN ($1, $2, $3)");
    expect(sql).not.toContain("integration =");
    expect(params).toEqual(["a", "b", "c"]);
  });

  it("lista vazia não consulta o banco", async () => {
    const repo = new TaskIntegrationLogRepository();
    expect(await repo.findSentAmong([])).toEqual([]);
    expect(mockDb.select).not.toHaveBeenCalled();
  });
});
