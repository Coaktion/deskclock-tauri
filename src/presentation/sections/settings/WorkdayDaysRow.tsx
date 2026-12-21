import { useEffect, useState } from "react";
import { SectionRow } from "@presentation/components/ui";
import { useAppConfig } from "@presentation/contexts/ConfigContext";
import { toggleWorkdayDay } from "@domain/usecases/settings/settingsRules";
import { DEFAULT_WORKDAY_DAYS, type WeekStart } from "@shared/types/appConfig";
import { weekdayOptions } from "@shared/utils/weekdays";
import { ChoiceChip } from "./SettingsShared";

interface WorkdayDaysRowProps {
  /** A ordem das fichas segue o começo da semana escolhido na mesma tela. */
  weekStartsOn: WeekStart;
}

/**
 * "Dias da jornada" do card Jornada: sete fichas, gravando a cada clique. O
 * último dia ligado não desliga — quem não quer o aviso de nada rodando o
 * desliga no card Avisos.
 */
export function WorkdayDaysRow({ weekStartsOn }: WorkdayDaysRowProps) {
  const config = useAppConfig();
  const [days, setDays] = useState<number[]>([...DEFAULT_WORKDAY_DAYS]);

  useEffect(() => {
    if (config.isLoaded) setDays(config.get("workdayDays"));
  }, [config.isLoaded]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleToggle(day: number) {
    const next = toggleWorkdayDay(days, day);
    if (next === days) return;
    setDays(next);
    await config.set("workdayDays", next);
  }

  return (
    <SectionRow>
      <p className="text-sm text-fg-secondary mb-2">Dias da jornada</p>
      <div className="flex flex-wrap gap-1.5">
        {weekdayOptions(true, weekStartsOn).map((d) => (
          <ChoiceChip
            key={d.value}
            title={d.title}
            active={days.includes(d.value)}
            onClick={() => handleToggle(d.value)}
          >
            {d.label}
          </ChoiceChip>
        ))}
      </div>
    </SectionRow>
  );
}
