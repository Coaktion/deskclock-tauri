import type { AppConfig, ConfigKey } from "@shared/types/appConfig";
import { useCallback } from "react";
import { usePersistedConfigValue } from "@presentation/hooks/usePersistedConfigValue";

/** Só as chaves booleanas da config — as outras não têm o que alternar. */
export type BooleanConfigKey = {
  [K in ConfigKey]: AppConfig[K] extends boolean ? K : never;
}[ConfigKey];

/**
 * Liga um booleano de UI a uma chave da config (`usePersistedConfigValue`).
 *
 * Enquanto a config não carregou, vale o `false`. Para uma coluna que se
 * recolhe, isso significa aparecer aberta por um instante e então recolher, que
 * é a ordem menos incômoda das duas.
 */
export function usePersistedFlag(key: BooleanConfigKey): {
  value: boolean;
  toggle: () => void;
  set: (next: boolean) => void;
} {
  const { value, set } = usePersistedConfigValue<BooleanConfigKey>(key, false);

  const toggle = useCallback(() => set(!value), [set, value]);

  return { value, toggle, set };
}
