import { DEFAULT_RETROACTIVE_ENTRY_MODE, type RetroactiveEntryMode } from "@shared/types/appConfig";
import { usePersistedConfigValue } from "@presentation/hooks/usePersistedConfigValue";

/**
 * A aba da coluna de entrada do Lançamento Manual, ligada à config.
 *
 * Mora na página, e não no formulário, porque o pré-preenchimento (planejada ou
 * deeplink) também troca a aba: ele preenche campos que só o formulário mostra.
 */
export function useRetroactiveEntryMode(): {
  mode: RetroactiveEntryMode;
  setMode: (next: RetroactiveEntryMode) => void;
} {
  const { value, set } = usePersistedConfigValue(
    "retroactiveEntryMode",
    DEFAULT_RETROACTIVE_ENTRY_MODE
  );
  return { mode: value, setMode: set };
}
