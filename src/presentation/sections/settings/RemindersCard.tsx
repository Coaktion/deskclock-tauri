import { useEffect, useState } from "react";
import { SectionCard, SectionRow, Toggle } from "@presentation/components/ui";
import { useAppConfig } from "@presentation/contexts/ConfigContext";
import {
  IDLE_REMINDER_RANGE,
  LONG_TIMER_REMINDER_RANGE,
  type NumberRange,
} from "@domain/usecases/settings/settingsRules";
import { DEFAULT_REMINDERS } from "@shared/types/appConfig";
import { NumberInputWithCommit } from "./SettingsShared";

/** "Avisar depois de [N] unidade", logo abaixo da chave que o liga. */
function ThresholdRow({
  id,
  unit,
  range,
  committed,
  onCommit,
}: {
  id: string;
  unit: string;
  range: NumberRange;
  committed: number;
  onCommit: (v: number) => void;
}) {
  return (
    <div className="mt-3 flex items-center gap-2 text-sm text-fg-secondary">
      <label htmlFor={id}>Avisar depois de</label>
      {/* A caixa é sempre `w-full` (controlStyles): a largura mora no invólucro. */}
      <div className="w-20 shrink-0">
        <NumberInputWithCommit
          id={id}
          min={range.min}
          max={range.max}
          committed={committed}
          onCommit={onCommit}
          inputClassName="font-mono tabular-nums"
        />
      </div>
      <span>{unit}</span>
    </div>
  );
}

/**
 * Card "Avisos" da aba Geral: os dois avisos contra esquecimento (T8), cada um
 * com a chave e o limite. Estado próprio, para não crescer o `GeralTab`.
 */
export function RemindersCard() {
  const config = useAppConfig();
  const [longEnabled, setLongEnabled] = useState<boolean>(DEFAULT_REMINDERS.longTimerEnabled);
  const [longHours, setLongHours] = useState<number>(DEFAULT_REMINDERS.longTimerHours);
  const [idleEnabled, setIdleEnabled] = useState<boolean>(DEFAULT_REMINDERS.idleEnabled);
  const [idleMinutes, setIdleMinutes] = useState<number>(DEFAULT_REMINDERS.idleMinutes);

  useEffect(() => {
    if (!config.isLoaded) return;
    setLongEnabled(config.get("longTimerReminderEnabled"));
    setLongHours(config.get("longTimerReminderHours"));
    setIdleEnabled(config.get("idleReminderEnabled"));
    setIdleMinutes(config.get("idleReminderMinutes"));
  }, [config.isLoaded]); // eslint-disable-line react-hooks/exhaustive-deps

  async function saveLongEnabled(v: boolean) {
    setLongEnabled(v);
    await config.set("longTimerReminderEnabled", v);
  }

  async function saveLongHours(v: number) {
    setLongHours(v);
    await config.set("longTimerReminderHours", v);
  }

  async function saveIdleEnabled(v: boolean) {
    setIdleEnabled(v);
    await config.set("idleReminderEnabled", v);
  }

  async function saveIdleMinutes(v: number) {
    setIdleMinutes(v);
    await config.set("idleReminderMinutes", v);
  }

  return (
    <SectionCard title="Avisos" divided>
      <SectionRow>
        <Toggle
          label="Timer rodando há muito tempo"
          description="Avisa quando a tarefa roda sem pausa por mais tempo que o limite."
          checked={longEnabled}
          onChange={saveLongEnabled}
        />
        {longEnabled && (
          <ThresholdRow
            id="settings-long-timer-hours"
            unit="horas"
            range={LONG_TIMER_REMINDER_RANGE}
            committed={longHours}
            onCommit={saveLongHours}
          />
        )}
      </SectionRow>
      <SectionRow>
        <Toggle
          label="Nada rodando na jornada"
          description="Avisa quando, dentro da jornada, nenhuma tarefa roda há mais tempo que o limite."
          checked={idleEnabled}
          onChange={saveIdleEnabled}
        />
        {idleEnabled && (
          <ThresholdRow
            id="settings-idle-minutes"
            unit="minutos"
            range={IDLE_REMINDER_RANGE}
            committed={idleMinutes}
            onCommit={saveIdleMinutes}
          />
        )}
      </SectionRow>
      <SectionRow>
        <p className="text-xs text-fg-muted">
          Notificação do sistema, uma por episódio. Tarefa pausada conta como nada rodando.
        </p>
      </SectionRow>
    </SectionCard>
  );
}
