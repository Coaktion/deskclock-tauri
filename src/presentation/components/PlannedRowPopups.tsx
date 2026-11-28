import type { Category } from "@domain/entities/Category";
import type { PlannedTask } from "@domain/entities/PlannedTask";
import type { Project } from "@domain/entities/Project";
import { Menu } from "@presentation/components/ui";
import type { PlannedRowControls } from "@presentation/hooks/usePlannedRowControls";
import {
  EditPlannedTaskModal,
  type EditPlannedTaskInput,
} from "@presentation/modals/EditPlannedTaskModal";

interface PlannedRowPopupsProps {
  controls: PlannedRowControls;
  task: PlannedTask;
  projects: Project[];
  categories: Category[];
  onUpdate: (id: string, input: EditPlannedTaskInput) => Promise<void>;
  /** O modo de seleção: nem menu nem edição. */
  disabled?: boolean;
}

/**
 * O menu e o modal de edição de uma tarefa planejada, par do
 * `usePlannedRowControls`. Ficam **ao lado** da linha ou do card, nunca dentro:
 * o clique num item do menu borbulharia até a linha e abriria a edição junto.
 */
export function PlannedRowPopups({
  controls,
  task,
  projects,
  categories,
  onUpdate,
  disabled = false,
}: PlannedRowPopupsProps) {
  return (
    <>
      {!disabled && (
        <Menu
          anchor={controls.menu.anchor}
          items={controls.menu.items}
          onClose={controls.menu.close}
          label="Ações da tarefa"
        />
      )}

      {controls.editing && (
        <EditPlannedTaskModal
          task={task}
          projects={projects}
          categories={categories}
          onSave={onUpdate}
          onClose={controls.closeEdit}
        />
      )}
    </>
  );
}
