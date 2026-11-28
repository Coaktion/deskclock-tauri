import { useAppConfig } from "@presentation/contexts/ConfigContext";
import type { AppConfig, ConfigKey } from "@shared/types/appConfig";
import { useCallback, useEffect, useState } from "react";

/**
 * Liga um estado de UI a uma chave da config. O estado local existe porque
 * `config.set` grava num ref e **não** re-renderiza ninguém: sem o espelho, o
 * controle mudaria a config e a tela continuaria igual.
 *
 * Enquanto a config não carregou, vale o `initial` — o valor real chega no
 * efeito. É a base do `usePersistedFlag`, do `useRetroactiveEntryMode` e do
 * `usePlanningView`, que eram o mesmo efeito escrito três vezes.
 */
export function usePersistedConfigValue<K extends ConfigKey>(
  key: K,
  initial: AppConfig[K]
): { value: AppConfig[K]; set: (next: AppConfig[K]) => void } {
  const config = useAppConfig();
  const [value, setValue] = useState<AppConfig[K]>(initial);

  // `config` fora das dependências de propósito: o provider devolve um objeto
  // novo a cada render, e reagir a ele faria o efeito reescrever o estado local
  // a cada render do pai. O que importa aqui é o momento em que o load termina.
  useEffect(() => {
    if (!config.isLoaded) return;
    setValue(config.get(key));
  }, [config.isLoaded, key]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = useCallback(
    (next: AppConfig[K]) => {
      setValue(next);
      void config.set(key, next);
    },
    [config, key]
  );

  return { value, set };
}
