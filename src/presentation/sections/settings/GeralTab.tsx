import { useEffect, useState } from "react";
import { useAppConfig } from "@presentation/contexts/ConfigContext";
import { ALL_ROUNDING_SLOTS } from "@shared/utils/roundDuration";
import type { RoundingSlot } from "@shared/utils/roundDuration";
import {
  Input,
  SectionCard,
  SectionRow,
  SegmentedControl,
  SettingLabel,
  Toggle,
} from "@presentation/components/ui";
import {
  DEFAULT_SHOW_WEEKEND,
  DEFAULT_WEEK_START,
  DEFAULT_WORKDAY,
  type WeekStart,
} from "@shared/types/appConfig";
import {
  DAILY_GOAL_RANGE,
  ROUNDING_TOLERANCE_OPTIONS,
  WEEKLY_GOAL_RANGE,
  isHHMM,
  toggleRoundingSlot,
  workdayRangeError,
} from "@domain/usecases/settings/settingsRules";
import {
  resetWindowPositions,
  saveShowWeekend,
  saveStartOnBoot,
  saveWeekStartsOn,
  tauriSettingsSystem,
} from "@presentation/settings/settingsEffects";
import { NumberInputWithCommit, TimeInputWithCommit } from "./SettingsShared";

/** Os dois modos da semana. O valor é o `WeekStart` em texto, e não um rótulo
 * paralelo: uma segunda grafia da mesma tabela é uma para sair de sincronia. */
const WEEK_START_OPTIONS = [
  { value: "1", label: "Segunda" },
  { value: "0", label: "Domingo" },
] as const;

/** Escolha dentro de um grupo — retangular, ao contrário da pílula de filtro. */
function ChoiceChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`px-2.5 py-1 rounded-chip text-sm font-medium border transition-colors ${
        active
          ? "bg-accent/10 border-accent/40 text-accent-text"
          : "bg-raised border-border text-fg-muted hover:border-fg-muted hover:text-fg"
      }`}
    >
      {children}
    </button>
  );
}

export function GeralTab() {
  const config = useAppConfig();

  const [userName, setUserName] = useState("");
  const [startOnBoot, setStartOnBoot] = useState(false);
  const [closeOnFocusLoss, setCloseOnFocusLoss] = useState(false);
  const [discardTasksUnderOneMinute, setDiscardTasksUnderOneMinute] = useState(false);
  const [showIntegrationsRail, setShowIntegrationsRail] = useState(true);
  const [roundingEnabled, setRoundingEnabled] = useState(false);
  const [roundingSlots, setRoundingSlots] = useState<RoundingSlot[]>([15, 30, 45, 60]);
  const [roundingTolerance, setRoundingTolerance] = useState(0);
  const [dailyGoalHours, setDailyGoalHours] = useState(8);
  const [weeklyGoalHours, setWeeklyGoalHours] = useState(40);
  const [workdayStart, setWorkdayStart] = useState<string>(DEFAULT_WORKDAY.start);
  const [workdayEnd, setWorkdayEnd] = useState<string>(DEFAULT_WORKDAY.end);
  const [weekStartsOn, setWeekStartsOn] = useState<WeekStart>(DEFAULT_WEEK_START);
  const [showWeekend, setShowWeekend] = useState(DEFAULT_SHOW_WEEKEND);

  useEffect(() => {
    if (!config.isLoaded) return;
    setUserName(config.get("userName"));
    setCloseOnFocusLoss(config.get("closeOnFocusLoss"));
    setDiscardTasksUnderOneMinute(config.get("discardTasksUnderOneMinute"));
    setShowIntegrationsRail(config.get("showIntegrationsRail"));
    setRoundingEnabled(config.get("roundingEnabled"));
    setRoundingSlots(config.get("roundingSlots"));
    setRoundingTolerance(config.get("roundingTolerance"));
    setDailyGoalHours(config.get("dailyGoalHours"));
    setWeeklyGoalHours(config.get("weeklyGoalHours"));
    setWorkdayStart(config.get("workdayStart"));
    setWorkdayEnd(config.get("workdayEnd"));
    setWeekStartsOn(config.get("weekStartsOn"));
    setShowWeekend(config.get("showWeekend"));
    tauriSettingsSystem.autostart
      .isEnabled()
      .then(setStartOnBoot)
      .catch(() => {});
  }, [config.isLoaded]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleToggle(
    key: "closeOnFocusLoss" | "discardTasksUnderOneMinute" | "showIntegrationsRail",
    setter: (v: boolean) => void,
    value: boolean
  ) {
    setter(value);
    await config.set(key, value);
  }

  async function handleWeekStart(value: WeekStart) {
    setWeekStartsOn(value);
    await saveWeekStartsOn(config, tauriSettingsSystem, value);
  }

  async function handleShowWeekend(value: boolean) {
    setShowWeekend(value);
    await saveShowWeekend(config, tauriSettingsSystem, value);
  }

  async function handleStartOnBoot(value: boolean) {
    setStartOnBoot(value);
    await saveStartOnBoot(config, tauriSettingsSystem, value);
  }

  async function handleRoundingEnabled(value: boolean) {
    setRoundingEnabled(value);
    await config.set("roundingEnabled", value);
  }

  async function handleRoundingSlotToggle(slot: RoundingSlot) {
    const next = toggleRoundingSlot(roundingSlots, slot);
    setRoundingSlots(next);
    await config.set("roundingSlots", next);
  }

  async function handleRoundingTolerance(value: number) {
    setRoundingTolerance(value);
    await config.set("roundingTolerance", value);
  }

  async function handleUserNameBlur() {
    await config.set("userName", userName);
  }

  return (
    <div className="space-y-5">
      <SectionCard title="Conta">
        <SectionRow className="flex items-center justify-between gap-4">
          <SettingLabel
            label="Seu nome"
            description="Aparece no cabeçalho da tela de Tarefas"
            htmlFor="settings-user-name"
          />
          {/* A largura mora no invólucro: o campo é `w-full` por dentro, e uma
              classe de largura nele perde para essa na cascata. */}
          <div className="w-45 shrink-0">
            <Input
              id="settings-user-name"
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
              onBlur={handleUserNameBlur}
            />
          </div>
        </SectionRow>
      </SectionCard>

      <SectionCard title="Comportamento" divided>
        <SectionRow>
          <Toggle
            label="Iniciar na inicialização do computador"
            description="Abre o DeskClock automaticamente ao ligar o computador"
            checked={startOnBoot}
            onChange={handleStartOnBoot}
          />
        </SectionRow>
        <SectionRow>
          <Toggle
            label="Fechar ao perder foco"
            description="Oculta a janela automaticamente ao clicar fora dela. Use o pin na barra de título para fixá-la temporariamente."
            checked={closeOnFocusLoss}
            onChange={(v) => handleToggle("closeOnFocusLoss", setCloseOnFocusLoss, v)}
          />
        </SectionRow>
        <SectionRow>
          <Toggle
            label="Mostrar rail de integrações"
            description="Exibe uma coluna estreita à direita com atalhos para as integrações conectadas (Sheets, Agenda, Clockify)."
            checked={showIntegrationsRail}
            onChange={(v) => handleToggle("showIntegrationsRail", setShowIntegrationsRail, v)}
          />
        </SectionRow>
      </SectionCard>

      <SectionCard title="Duração" divided>
        <SectionRow>
          <Toggle
            label="Descartar tarefas com menos de 1 minuto"
            description="Ao parar uma tarefa com duração inferior a 1 minuto, ela é descartada automaticamente."
            checked={discardTasksUnderOneMinute}
            onChange={(v) =>
              handleToggle("discardTasksUnderOneMinute", setDiscardTasksUnderOneMinute, v)
            }
          />
        </SectionRow>
        <SectionRow>
          <Toggle
            label="Arredondar duração ao parar"
            description="Arredonda a duração registrada para o slot de tempo ativo mais próximo."
            checked={roundingEnabled}
            onChange={handleRoundingEnabled}
          />
          {roundingEnabled && (
            <div className="mt-3 space-y-3">
              <div>
                <p className="text-sm text-fg-secondary mb-2">Slots ativos</p>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_ROUNDING_SLOTS.map((slot) => (
                    <ChoiceChip
                      key={slot}
                      active={roundingSlots.includes(slot)}
                      onClick={() => handleRoundingSlotToggle(slot)}
                    >
                      {slot === 60 ? "1h" : `${slot}m`}
                    </ChoiceChip>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-sm text-fg-secondary mb-1">Tolerância</p>
                <p className="text-xs text-fg-muted mb-2">
                  Quando uma tarefa passa de um slot ativo, se for encerrada ainda dentro desta
                  tolerância, é arredondada para o slot recém ultrapassado. Do contrário, irá para o
                  próximo slot.
                </p>
                <div className="flex gap-1.5 flex-wrap">
                  {ROUNDING_TOLERANCE_OPTIONS.map((min) => (
                    <ChoiceChip
                      key={min}
                      active={roundingTolerance === min}
                      onClick={() => handleRoundingTolerance(min)}
                    >
                      {min === 0 ? "0m (sempre sobe)" : `${min}m`}
                    </ChoiceChip>
                  ))}
                </div>
              </div>
            </div>
          )}
        </SectionRow>
      </SectionCard>

      <SectionCard title="Jornada">
        <SectionRow className="flex gap-4">
          <NumberInputWithCommit
            label="Meta diária (horas)"
            min={DAILY_GOAL_RANGE.min}
            max={DAILY_GOAL_RANGE.max}
            committed={dailyGoalHours}
            onCommit={async (v) => {
              setDailyGoalHours(v);
              await config.set("dailyGoalHours", v);
            }}
          />
          <NumberInputWithCommit
            label="Meta semanal (horas)"
            min={WEEKLY_GOAL_RANGE.min}
            max={WEEKLY_GOAL_RANGE.max}
            committed={weeklyGoalHours}
            onCommit={async (v) => {
              setWeeklyGoalHours(v);
              await config.set("weeklyGoalHours", v);
            }}
          />
        </SectionRow>
        <SectionRow className="flex flex-col gap-2">
          <div className="flex gap-4">
            <TimeInputWithCommit
              label="Início da jornada"
              committed={workdayStart}
              accept={(v) => isHHMM(v) && !workdayRangeError(v, workdayEnd)}
              onCommit={async (v) => {
                setWorkdayStart(v);
                await config.set("workdayStart", v);
              }}
            />
            <TimeInputWithCommit
              label="Fim da jornada"
              committed={workdayEnd}
              accept={(v) => isHHMM(v) && !workdayRangeError(workdayStart, v)}
              onCommit={async (v) => {
                setWorkdayEnd(v);
                await config.set("workdayEnd", v);
              }}
            />
          </div>
          <p className="text-xs text-fg-muted">
            Delimita as lacunas do Lançamento manual. O fim vem depois do início.
          </p>
        </SectionRow>
        <SectionRow className="flex items-center justify-between gap-4">
          <SettingLabel
            label="Primeiro dia da semana"
            description="Vale para o total da semana, os atalhos de período, o Planejamento e o calendário"
          />
          <SegmentedControl
            ariaLabel="Primeiro dia da semana"
            value={String(weekStartsOn)}
            onChange={(v) => handleWeekStart(Number(v) as WeekStart)}
            options={WEEK_START_OPTIONS}
          />
        </SectionRow>
        <SectionRow>
          <Toggle
            label="Exibir fim de semana"
            description="Sábado e domingo entram no Planejamento e nos dias da recorrência."
            checked={showWeekend}
            onChange={handleShowWeekend}
          />
        </SectionRow>
      </SectionCard>

      <SectionCard title="Janelas">
        <SectionRow>
          <button
            onClick={() => resetWindowPositions(config)}
            className="text-sm text-fg-secondary hover:text-fg underline underline-offset-2 transition-colors"
          >
            Redefinir posições salvas das janelas
          </button>
        </SectionRow>
      </SectionCard>
    </div>
  );
}
