import type { Category } from "@domain/entities/Category";
import type { Project } from "@domain/entities/Project";
import type { Task } from "@domain/entities/Task";
import { DayEntryRow } from "@presentation/components/DayEntryRow";
import { Button, SectionCard } from "@presentation/components/ui";

interface RetroactiveDayListProps {
  /** Os apontamentos do dia, em ordem crescente. */
  tasks: Task[];
  projects: Project[];
  categories: Category[];
  selectMode: boolean;
  selectedIds: Set<string>;
  onSelectModeChange: (on: boolean) => void;
  onToggleSelect: (id: string) => void;
  onSelectAll: (ids: string[]) => void;
  /** Ausente quando há um workspace só: mover não tem destino. */
  onMove?: (tasks: Task[]) => void;
  onBulkDelete: () => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
  onToggleBillable: (task: Task) => void;
}

/**
 * "Apontamentos do dia" do Lançamento Manual: só os registros, em ordem
 * crescente (T7). As lacunas ficam na faixa do dia, acima — como linha da
 * lista elas se liam como registro já lançado.
 */
export function RetroactiveDayList({
  tasks,
  projects,
  categories,
  selectMode,
  selectedIds,
  onSelectModeChange,
  onToggleSelect,
  onSelectAll,
  onMove,
  onBulkDelete,
  onEdit,
  onDelete,
  onToggleBillable,
}: RetroactiveDayListProps) {
  const allSelected = selectedIds.size >= tasks.length;

  return (
    <SectionCard
      title="Apontamentos do dia"
      // O cartão acompanha o conteúdo **até** o fim do espaço, e daí em diante
      // rola. É o `flex: 0 1 auto` padrão com `min-h-0`: sem ele o item de flex
      // não encolhe abaixo do próprio conteúdo, e a casca — que tem
      // `overflow-hidden` — recortava a lista em silêncio, sem barra, escondendo
      // justamente o apontamento recém-lançado. `flex-1` resolveria a rolagem e
      // cobraria o contrário: o cartão esticado até o rodapé num dia de duas
      // linhas. Quem rola é o corpo, com o cabeçalho e a barra de seleção
      // sempre à vista.
      className="min-h-0 flex flex-col"
      bodyClassName="min-h-0 overflow-y-auto"
      action={
        tasks.length > 0 && (
          <div className="shrink-0 flex items-center justify-end gap-3">
            {selectMode ? (
              <>
                <Button
                  variant="ghost"
                  onClick={() => onSelectAll(allSelected ? [] : tasks.map((t) => t.id))}
                >
                  {allSelected ? "Desmarcar todas" : "Selecionar todas"}
                </Button>
                {onMove && (
                  <Button
                    variant="ghost"
                    onClick={() => onMove(tasks.filter((t) => selectedIds.has(t.id)))}
                    disabled={selectedIds.size === 0}
                  >
                    Mover para workspace
                  </Button>
                )}
                <Button variant="danger" onClick={onBulkDelete} disabled={selectedIds.size === 0}>
                  Excluir{selectedIds.size > 0 ? ` (${selectedIds.size})` : ""}
                </Button>
                <Button variant="ghost" onClick={() => onSelectModeChange(false)}>
                  Cancelar
                </Button>
              </>
            ) : (
              <Button variant="ghost" size="sm" onClick={() => onSelectModeChange(true)}>
                Selecionar tarefas
              </Button>
            )}
          </div>
        )
      }
    >
      {tasks.length === 0 ? (
        <p className="text-center text-fg-muted text-sm py-10">Nenhuma entrada para este dia</p>
      ) : (
        tasks.map((task) => (
          <DayEntryRow
            key={task.id}
            task={task}
            projects={projects}
            categories={categories}
            onEdit={onEdit}
            onDelete={onDelete}
            onToggleBillable={onToggleBillable}
            selectMode={selectMode}
            selected={selectedIds.has(task.id)}
            onToggleSelect={onToggleSelect}
          />
        ))
      )}
    </SectionCard>
  );
}
