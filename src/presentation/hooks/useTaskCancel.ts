import { useContext } from "react";
import {
  TaskCancelContext,
  type TaskCancelContextValue,
} from "@presentation/contexts/RunningTaskUndoContext";

/** O cancelar da tarefa ativa, com desfazer. */
export function useTaskCancel(): TaskCancelContextValue {
  const ctx = useContext(TaskCancelContext);
  if (!ctx) throw new Error("useTaskCancel must be inside RunningTaskUndoProvider");
  return ctx;
}
