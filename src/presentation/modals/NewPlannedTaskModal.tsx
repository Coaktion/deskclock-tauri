import type { Category } from "@domain/entities/Category";
import type { Project } from "@domain/entities/Project";
import { PlannedTaskForm } from "@presentation/components/PlannedTaskForm";
import { Button, Modal } from "@presentation/components/ui";
import type { ComponentProps } from "react";

interface NewPlannedTaskModalProps {
  projects: Project[];
  categories: Category[];
  /** A data com que o campo abre — hoje pelo header, o dia da coluna pelo Kanban. */
  defaultDate: string;
  onSubmit: ComponentProps<typeof PlannedTaskForm>["onSubmit"];
  onClose: () => void;
}

/**
 * Criação de planejada fora da Lista (Kanban e Alocação), onde a coluna do
 * formulário não existe. O corpo é o **mesmo** `PlannedTaskForm` da coluna, só
 * com outra moldura: as ações vão para o rodapé da casca, e o Enter para o
 * painel — o handler é um só, então não há como o Enter submeter duas vezes.
 */
export function NewPlannedTaskModal({
  projects,
  categories,
  defaultDate,
  onSubmit,
  onClose,
}: NewPlannedTaskModalProps) {
  return (
    <PlannedTaskForm
      projects={projects}
      categories={categories}
      showDateFields
      defaultDate={defaultDate}
      autoFocusName
      onSubmit={onSubmit}
      onSubmitted={onClose}
      renderFrame={({ body, canSubmit, submit, onKeyDown }) => (
        <Modal
          title="Nova tarefa planejada"
          size="md"
          onClose={onClose}
          onKeyDown={onKeyDown}
          footer={
            <>
              <Button variant="ghost" onClick={onClose}>
                Cancelar
              </Button>
              <Button variant="primary" onClick={submit} disabled={!canSubmit}>
                Adicionar
              </Button>
            </>
          }
        >
          {body}
        </Modal>
      )}
    />
  );
}
