import { useContext } from "react";
import {
  TaskSwitchContext,
  type TaskSwitchContextValue,
} from "@presentation/contexts/RunningTaskUndoContext";

/** O ▶ das linhas: inicia, ou troca com desfazer quando há tarefa ativa. */
export function useTaskSwitch(): TaskSwitchContextValue {
  const ctx = useContext(TaskSwitchContext);
  if (!ctx) throw new Error("useTaskSwitch must be inside RunningTaskUndoProvider");
  return ctx;
}
