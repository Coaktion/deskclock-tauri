import { useState, useEffect, useCallback } from "react";
import { emit, listen } from "@tauri-apps/api/event";
import { OVERLAY_EVENTS } from "@shared/types/overlayEvents";
import type { PlannedTask } from "@domain/entities/PlannedTask";
import type { IPlannedTaskRepository } from "@domain/repositories/IPlannedTaskRepository";
import { useRepositories } from "@presentation/contexts/RepositoriesContext";
import { useActiveWorkspaceId } from "@presentation/contexts/WorkspaceContext";
import { getPlannedTasksForDate } from "@domain/usecases/plannedTasks/GetPlannedTasksForDate";
import { getPlannedTasksForWeek } from "@domain/usecases/plannedTasks/GetPlannedTasksForWeek";
import { createPlannedTask } from "@domain/usecases/plannedTasks/CreatePlannedTask";
import { updatePlannedTask } from "@domain/usecases/plannedTasks/UpdatePlannedTask";
import { completePlannedTask } from "@domain/usecases/plannedTasks/CompletePlannedTask";
import { uncompletePlannedTask } from "@domain/usecases/plannedTasks/UncompletePlannedTask";
import { duplicatePlannedTask } from "@domain/usecases/plannedTasks/DuplicatePlannedTask";
import type { ScheduleType, PlannedTaskAction } from "@domain/entities/PlannedTask";
import type { CustomValues } from "@domain/entities/CustomField";
import type { UUID } from "@shared/types";

interface CreateInput {
  name: string;
  projectId?: UUID | null;
  categoryId?: UUID | null;
  billable: boolean;
  scheduleType: ScheduleType;
  scheduleDate?: string | null;
  recurringDays?: number[] | null;
  periodStart?: string | null;
  periodEnd?: string | null;
  actions?: PlannedTaskAction[];
  customValues?: CustomValues;
}

interface UpdateInput {
  name?: string;
  projectId?: UUID | null;
  categoryId?: UUID | null;
  billable?: boolean;
  scheduleType?: ScheduleType;
  scheduleDate?: string | null;
  recurringDays?: number[] | null;
  periodStart?: string | null;
  periodEnd?: string | null;
  actions?: PlannedTaskAction[];
  customValues?: CustomValues;
}

function usePlannedTasksBase(
  loadFn: (repo: IPlannedTaskRepository) => Promise<PlannedTask[]>,
  onMutate?: () => void
) {
  const { plannedTaskRepo } = useRepositories();
  const workspaceId = useActiveWorkspaceId();
  const [tasks, setTasks] = useState<PlannedTask[]>([]);

  const load = useCallback(async () => {
    setTasks(await loadFn(plannedTaskRepo));
  }, [plannedTaskRepo, loadFn]);

  useEffect(() => {
    load();
  }, [load]);

  const create = useCallback(
    async (input: CreateInput) => {
      await createPlannedTask(plannedTaskRepo, { ...input, workspaceId }, new Date().toISOString());
      await load();
      onMutate?.();
    },
    [plannedTaskRepo, load, onMutate, workspaceId]
  );

  const update = useCallback(
    async (id: UUID, input: UpdateInput) => {
      await updatePlannedTask(plannedTaskRepo, id, input);
      await load();
      onMutate?.();
    },
    [plannedTaskRepo, load, onMutate]
  );

  const complete = useCallback(
    async (id: UUID, date: string) => {
      await completePlannedTask(plannedTaskRepo, id, date);
      await load();
      onMutate?.();
    },
    [plannedTaskRepo, load, onMutate]
  );

  const uncomplete = useCallback(
    async (id: UUID, date: string) => {
      await uncompletePlannedTask(plannedTaskRepo, id, date);
      await load();
      onMutate?.();
    },
    [plannedTaskRepo, load, onMutate]
  );

  const duplicate = useCallback(
    async (id: UUID) => {
      await duplicatePlannedTask(plannedTaskRepo, id, new Date().toISOString());
      await load();
      onMutate?.();
    },
    [plannedTaskRepo, load, onMutate]
  );

  // Para quem muta por fora destes métodos: recarrega e avisa as outras janelas
  // do mesmo jeito que eles. Excluir não é método daqui de propósito — passa pelo
  // `usePlannedTaskUndo`, e uma segunda porta seria exclusão sem desfazer.
  const syncAfterMutation = useCallback(async () => {
    await load();
    onMutate?.();
  }, [load, onMutate]);

  return {
    tasks,
    reload: load,
    syncAfterMutation,
    create,
    update,
    complete,
    uncomplete,
    duplicate,
  };
}

function emitPlannedTasksChanged() {
  emit(OVERLAY_EVENTS.PLANNED_TASKS_CHANGED, {});
}

/**
 * O recorte carregado, mantido em dia com as outras janelas: quem muta avisa, e
 * quem ouve o aviso relê. Os três recortes (dia, semana, workspace) só diferem
 * no `loadFn`.
 */
function usePlannedTasksSynced(loadFn: (repo: IPlannedTaskRepository) => Promise<PlannedTask[]>) {
  const base = usePlannedTasksBase(loadFn, emitPlannedTasksChanged);
  const { reload } = base;

  useEffect(() => {
    const unlisten = listen(OVERLAY_EVENTS.PLANNED_TASKS_CHANGED, () => reload());
    return () => {
      unlisten.then((fn) => fn());
    };
  }, [reload]);

  return base;
}

export function usePlannedTasksForDate(dateISO: string) {
  const workspaceId = useActiveWorkspaceId();
  const loadFn = useCallback(
    (repo: IPlannedTaskRepository) => getPlannedTasksForDate(repo, dateISO, workspaceId),
    [dateISO, workspaceId]
  );
  return usePlannedTasksSynced(loadFn);
}

/** As planejadas da semana navegada e as mutações sobre elas — o que a casca do Planejamento entrega às visões. */
export type PlannedTasksWeek = ReturnType<typeof usePlannedTasksSynced>;

export function usePlannedTasksForWeek(startISO: string, endISO: string): PlannedTasksWeek {
  const workspaceId = useActiveWorkspaceId();
  const loadFn = useCallback(
    (repo: IPlannedTaskRepository) => getPlannedTasksForWeek(repo, startISO, endISO, workspaceId),
    [startISO, endISO, workspaceId]
  );
  return usePlannedTasksSynced(loadFn);
}

/**
 * Todas as planejadas do workspace ativo, sem recorte de dia. É a lista de quem
 * resolve a origem de tarefas de datas quaisquer — o histórico mostra execução
 * de semanas atrás, cuja planejada o recorte do dia não alcança.
 */
export function usePlannedTasksForWorkspace() {
  const workspaceId = useActiveWorkspaceId();
  const loadFn = useCallback(
    (repo: IPlannedTaskRepository) => repo.findAll(workspaceId),
    [workspaceId]
  );
  return usePlannedTasksSynced(loadFn);
}
