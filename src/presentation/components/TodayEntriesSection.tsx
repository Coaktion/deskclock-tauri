import { useEffect, useState } from "react";
import type { Task } from "@domain/entities/Task";
import type { Project } from "@domain/entities/Project";
import type { Category } from "@domain/entities/Category";
import type { CustomValues } from "@domain/entities/CustomField";
import { taskGroupKey, type TaskGroup } from "@domain/utils/groupTasks";
import { executionOf, resolvePlayBlock } from "@presentation/components/playAction";
import { TaskGroupCard } from "./TaskGroupCard";
import { EditTaskModal } from "@presentation/modals/EditTaskModal";
import { EditGroupModal } from "@presentation/modals/EditGroupModal";
import { MoveToWorkspaceModal } from "@presentation/modals/MoveToWorkspaceModal";
import { SectionCard } from "@presentation/components/ui";
import { useWorkspaces } from "@presentation/contexts/WorkspaceContext";
import { useRepositories } from "@presentation/contexts/RepositoriesContext";
import { updateTaskGroup } from "@domain/usecases/tasks/UpdateTaskGroup";
import { mergeTaskGroup } from "@domain/usecases/tasks/MergeTaskGroup";
import { setGroupBillable } from "@domain/usecases/tasks/SetGroupBillable";
import { useRunningTask } from "@presentation/hooks/useRunningTask";
import { useTaskSwitch } from "@presentation/hooks/useTaskSwitch";
import { useTaskUndo } from "@presentation/hooks/useTaskUndo";
import { formatHHMMSS, startOfDayISO, endOfDayISO, todayISO } from "@shared/utils/time";
import { notifyTasksChanged } from "@shared/utils/taskSync";

interface TodayEntriesSectionProps {
  groups: TaskGroup[];
  projects: Project[];
  categories: Category[];
  reload: () => void;
  totalSeconds: number;
}

export function TodayEntriesSection({
  groups,
  projects,
  categories,
  reload,
  totalSeconds,
}: TodayEntriesSectionProps) {
  const { taskRepo, taskLogRepo } = useRepositories();
  const { runningTask } = useRunningTask();
  // Com outra tarefa ativa, o ▶ troca, com desfazer (§6.1).
  const { switchTask } = useTaskSwitch();
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [editingGroup, setEditingGroup] = useState<TaskGroup | null>(null);
  const [movingTasks, setMovingTasks] = useState<Task[] | null>(null);
  const { workspaces } = useWorkspaces();
  const [sentIds, setSentIds] = useState<Set<string>>(new Set());

  // Aqui a execução em curso é **outro registro**, sem id que a ligue à linha:
  // quem as identifica é a chave de agrupamento (§6.3), a mesma que o ▶ desta
  // tela usa para decidir o que repetir.
  const runningGroupKey = runningTask ? taskGroupKey(runningTask) : null;

  useEffect(() => {
    const today = todayISO();
    taskLogRepo
      .findSentIds("google_sheets", startOfDayISO(today), endOfDayISO(today))
      .then((ids) => setSentIds(new Set(ids)))
      .catch(() => {});
  }, [taskLogRepo, groups]);

  async function handlePlay(task: Task) {
    await switchTask({
      name: task.name,
      projectId: task.projectId,
      categoryId: task.categoryId,
      billable: task.billable,
      // A origem viaja com a cópia: sem ela, parar a nova execução deixaria a
      // planejada pendente no planejamento, porque não haveria qual concluir (§4.1).
      plannedTaskId: task.plannedTaskId ?? null,
      customValues: task.customValues,
    });
  }

  const { removeWithUndo } = useTaskUndo(reload);

  async function handleDelete(task: Task) {
    await removeWithUndo([task.id]);
  }

  async function handleToggleBillable(task: Task) {
    // O clique chega de uma linha, mas o faturamento é do grupo: alternar só a
    // filha deixava as irmãs para trás e o cabeçalho mentindo sobre elas.
    await setGroupBillable(taskRepo, task, !task.billable, new Date().toISOString());
    void notifyTasksChanged();
    reload();
  }

  async function handleMerge(group: TaskGroup) {
    await mergeTaskGroup(taskRepo, group.tasks, new Date().toISOString());
    void notifyTasksChanged();
    reload();
  }

  async function handleSaveGroup(
    group: TaskGroup,
    updates: {
      name: string | null;
      projectId: string | null;
      categoryId: string | null;
      billable: boolean;
      customValues: CustomValues;
    }
  ) {
    await updateTaskGroup(taskRepo, group.tasks, updates, new Date().toISOString());
    void notifyTasksChanged();
    reload();
  }

  return (
    <SectionCard
      // A seção tem a altura do que ela lista: sem lista longa não sobra caixa
      // vazia, e com lista longa quem rola é o corpo da página, não ela.
      title="Entradas de hoje"
      action={
        <span className="font-mono tabular-nums text-fg-secondary">
          {formatHHMMSS(totalSeconds)}
        </span>
      }
    >
      {groups.length === 0 ? (
        <p className="text-sm text-fg-muted text-center py-6">Nenhuma entrada hoje.</p>
      ) : (
        <div>
          {groups.map((g) => {
            // A mesma leitura serve ao ▶ e ao realce: separadas, uma linha
            // poderia bloquear o play sem se acender.
            const playBlock = resolvePlayBlock(runningGroupKey, g.key);
            return (
              <TaskGroupCard
                key={g.key}
                group={g}
                projects={projects}
                categories={categories}
                sentIds={sentIds}
                playBlock={playBlock}
                execution={executionOf(playBlock, runningTask)}
                onPlay={handlePlay}
                onEdit={setEditingTask}
                onDelete={handleDelete}
                onMerge={handleMerge}
                onEditGroup={setEditingGroup}
                onMoveToWorkspace={workspaces.length > 1 ? setMovingTasks : undefined}
                onToggleBillable={handleToggleBillable}
              />
            );
          })}
        </div>
      )}

      {movingTasks && (
        <MoveToWorkspaceModal
          tasks={movingTasks}
          projects={projects}
          categories={categories}
          onMoved={reload}
          onClose={() => setMovingTasks(null)}
        />
      )}

      {editingTask && (
        <EditTaskModal
          task={editingTask}
          projects={projects}
          categories={categories}
          onSave={reload}
          onClose={() => setEditingTask(null)}
        />
      )}

      {editingGroup && (
        <EditGroupModal
          group={editingGroup}
          projects={projects}
          categories={categories}
          onSave={(updates) => handleSaveGroup(editingGroup, updates)}
          onClose={() => setEditingGroup(null)}
        />
      )}
    </SectionCard>
  );
}
