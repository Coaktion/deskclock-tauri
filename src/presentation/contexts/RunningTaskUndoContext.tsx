import { createContext } from "react";
import { useTaskCancelController } from "@presentation/hooks/useTaskCancelController";
import { useTaskSwitchController } from "@presentation/hooks/useTaskSwitchController";
import { useUndoSlot } from "@presentation/hooks/useUndoSlot";

export type TaskSwitchContextValue = ReturnType<typeof useTaskSwitchController>;
export type TaskCancelContextValue = ReturnType<typeof useTaskCancelController>;

export const TaskSwitchContext = createContext<TaskSwitchContextValue | null>(null);
export const TaskCancelContext = createContext<TaskCancelContextValue | null>(null);

/**
 * O desfazer das ações sobre a tarefa ativa (trocar, cancelar), um por janela:
 * cada tela com o seu guardaria a própria ação, e um Ctrl+Z desfaria mais de
 * uma. As duas dividem uma vaga (`useUndoSlot`) — só a última se desfaz. Vive
 * dentro do `RunningTaskProvider`.
 */
export function RunningTaskUndoProvider({ children }: { children: React.ReactNode }) {
  const claimUndoSlot = useUndoSlot();
  const switchValue = useTaskSwitchController(claimUndoSlot);
  const cancelValue = useTaskCancelController(claimUndoSlot);
  return (
    <TaskSwitchContext.Provider value={switchValue}>
      <TaskCancelContext.Provider value={cancelValue}>{children}</TaskCancelContext.Provider>
    </TaskSwitchContext.Provider>
  );
}
