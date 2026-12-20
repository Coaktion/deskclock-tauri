import { createContext } from "react";
import { useTaskSwitchController } from "@presentation/hooks/useTaskSwitchController";

export type TaskSwitchContextValue = ReturnType<typeof useTaskSwitchController>;

export const TaskSwitchContext = createContext<TaskSwitchContextValue | null>(null);

/**
 * Uma troca com desfazer por janela: cada tela com a sua guardaria a própria
 * troca, e um Ctrl+Z desfaria mais de uma. Vive dentro do `RunningTaskProvider`.
 */
export function TaskSwitchProvider({ children }: { children: React.ReactNode }) {
  const value = useTaskSwitchController();
  return <TaskSwitchContext.Provider value={value}>{children}</TaskSwitchContext.Provider>;
}
