import { getDb } from "./db";
import { loadCustomValues, saveCustomValues } from "./customValues";
import type { ITaskRepository } from "@domain/repositories/ITaskRepository";
import type { Task, TaskStatus } from "@domain/entities/Task";
import { localDateISO, startOfDayISO } from "@shared/utils/time";

interface TaskRow {
  id: string;
  workspace_id: string;
  name: string | null;
  project_id: string | null;
  category_id: string | null;
  billable: number;
  start_time: string;
  end_time: string | null;
  duration_seconds: number | null;
  status: string;
  created_at: string;
  updated_at: string;
  planned_task_id: string | null;
  continues_task_id: string | null;
}

interface LastCompletedRow {
  last_start: string | null;
}

function rowToTask(r: TaskRow): Task {
  return {
    id: r.id,
    workspaceId: r.workspace_id,
    name: r.name,
    projectId: r.project_id,
    categoryId: r.category_id,
    billable: r.billable === 1,
    startTime: r.start_time,
    endTime: r.end_time,
    durationSeconds: r.duration_seconds,
    status: r.status as TaskStatus,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    plannedTaskId: r.planned_task_id,
    continuesTaskId: r.continues_task_id,
    customValues: {},
  };
}

/** Uma query de valores para a leva inteira — ver `loadCustomValues`. */
async function hydrate(db: Awaited<ReturnType<typeof getDb>>, rows: TaskRow[]): Promise<Task[]> {
  const tasks = rows.map(rowToTask);
  if (tasks.length === 0) return tasks;
  const values = await loadCustomValues(
    db,
    "task_custom_values",
    "task_id",
    tasks.map((t) => t.id)
  );
  for (const task of tasks) {
    task.customValues = values.get(task.id) ?? {};
  }
  return tasks;
}

export class TaskRepository implements ITaskRepository {
  async save(task: Task): Promise<void> {
    const db = await getDb();
    await db.execute(
      `INSERT INTO tasks
        (id, workspace_id, name, project_id, category_id, billable, start_time, end_time,
         duration_seconds, status, created_at, updated_at, planned_task_id, continues_task_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
      [
        task.id,
        task.workspaceId,
        task.name,
        task.projectId,
        task.categoryId,
        task.billable ? 1 : 0,
        task.startTime,
        task.endTime,
        task.durationSeconds,
        task.status,
        task.createdAt,
        task.updatedAt,
        task.plannedTaskId ?? null,
        task.continuesTaskId ?? null,
      ]
    );
    await saveCustomValues(db, "task_custom_values", "task_id", task.id, task.customValues);
  }

  async update(task: Task): Promise<void> {
    const db = await getDb();
    await db.execute(
      // planned_task_id e continues_task_id ficam fora do UPDATE: são a origem da
      // execução e o trecho anterior, imutáveis depois do início. Incluí-los faria
      // todo caller que monta uma Task sem o campo (edição, merge, regras
      // pós-parada) apagar o vínculo sem querer.
      //
      // workspace_id entra: é o que mover entre workspaces altera.
      `UPDATE tasks SET
        workspace_id = $1, name = $2, project_id = $3, category_id = $4, billable = $5,
        start_time = $6, end_time = $7, duration_seconds = $8,
        status = $9, updated_at = $10
       WHERE id = $11`,
      [
        task.workspaceId,
        task.name,
        task.projectId,
        task.categoryId,
        task.billable ? 1 : 0,
        task.startTime,
        task.endTime,
        task.durationSeconds,
        task.status,
        task.updatedAt,
        task.id,
      ]
    );
    await saveCustomValues(db, "task_custom_values", "task_id", task.id, task.customValues);
  }

  async findById(id: string): Promise<Task | null> {
    const db = await getDb();
    const rows = await db.select<TaskRow[]>("SELECT * FROM tasks WHERE id = $1", [id]);
    return rows[0] ? (await hydrate(db, rows))[0] : null;
  }

  async findByStatus(status: "running" | "paused"): Promise<Task[]> {
    const db = await getDb();
    const rows = await db.select<TaskRow[]>(
      "SELECT * FROM tasks WHERE status = $1 ORDER BY start_time ASC",
      [status]
    );
    return hydrate(db, rows);
  }

  async findByDateRange(startISO: string, endISO: string, workspaceId?: string): Promise<Task[]> {
    const db = await getDb();
    const rows = workspaceId
      ? await db.select<TaskRow[]>(
          `SELECT * FROM tasks
           WHERE start_time >= $1 AND start_time <= $2 AND workspace_id = $3
           ORDER BY start_time ASC`,
          [startISO, endISO, workspaceId]
        )
      : await db.select<TaskRow[]>(
          "SELECT * FROM tasks WHERE start_time >= $1 AND start_time <= $2 ORDER BY start_time ASC",
          [startISO, endISO]
        );
    return hydrate(db, rows);
  }

  /**
   * `MAX(start_time)` resolve o dia numa query só porque os instantes são gravados
   * pelo `toISOString()`: em UTC, largura fixa, então a ordem lexicográfica do texto
   * é a ordem cronológica. E como o dia local cresce junto com o instante, o dia do
   * maior `start_time` é o último dia local com registro — sem precisar varrer as
   * linhas para converter cada uma.
   *
   * O corte de `options.before` é por **dia local**, e por isso ele vira instante com
   * `startOfDayISO` antes de entrar na query — como o `findByDateRange` já faz.
   * Comparar `start_time` cru contra um `AAAA-MM-DD` compararia um texto de 24
   * caracteres com um de 10 e recortaria o dia errado em todo fuso diferente de UTC.
   */
  async findLastDayWithCompletedTasks(
    workspaceId?: string,
    options?: { before?: string }
  ): Promise<string | null> {
    const db = await getDb();
    const conditions = ["status = 'completed'"];
    const params: string[] = [];
    if (workspaceId) {
      params.push(workspaceId);
      conditions.push(`workspace_id = $${params.length}`);
    }
    if (options?.before) {
      params.push(startOfDayISO(options.before));
      conditions.push(`start_time < $${params.length}`);
    }
    const rows = await db.select<LastCompletedRow[]>(
      `SELECT MAX(start_time) AS last_start FROM tasks WHERE ${conditions.join(" AND ")}`,
      params
    );
    const lastStart = rows[0]?.last_start;
    return lastStart ? localDateISO(lastStart) : null;
  }

  async delete(id: string): Promise<void> {
    const db = await getDb();
    await db.execute("DELETE FROM tasks WHERE id = $1", [id]);
  }

  async deleteMany(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const db = await getDb();
    const placeholders = ids.map((_, i) => `$${i + 1}`).join(", ");
    await db.execute(`DELETE FROM tasks WHERE id IN (${placeholders})`, ids);
  }
}
