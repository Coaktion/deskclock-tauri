import { DEFAULT_PLANNING_VIEW, type PlanningView } from "@shared/types/appConfig";
import { usePersistedConfigValue } from "@presentation/hooks/usePersistedConfigValue";

/** A visão do Planejamento (Lista, Kanban ou Alocação), ligada à config. */
export function usePlanningView(): {
  view: PlanningView;
  setView: (next: PlanningView) => void;
} {
  const { value, set } = usePersistedConfigValue("planningView", DEFAULT_PLANNING_VIEW);
  return { view: value, setView: set };
}
