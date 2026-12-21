import type { Project } from "@domain/entities/Project";
import { Modal } from "@presentation/components/ui";
import type { DayGroup } from "@presentation/hooks/useHistory";
import { getProjectColor } from "@shared/utils/projectColor";
import { formatDurationShort, formatHHMMSS, formatTimeOfDay } from "@shared/utils/time";

import { projectColorOf } from "./projectColorOf";
import { buildTimelineLayout } from "./timelineLayout";

const cardClass = "bg-surface border border-border-subtle rounded-card";
const eyebrowClass = "text-overline uppercase text-fg-muted";
const laneRowClass = "grid grid-cols-[3rem_1fr_2.5rem] items-center gap-2";

function Timeline({ groups, projects }: { groups: DayGroup[]; projects: Project[] }) {
  const tasks = groups.flatMap((g) => g.tasks);
  const totalSeconds = tasks.reduce((s, t) => s + (t.durationSeconds ?? 0), 0);
  const { ticks, lanes } = buildTimelineLayout(groups);

  return (
    <div className={`${cardClass} p-3`}>
      <div className="flex justify-between items-start mb-2">
        <div>
          <div className={eyebrowClass}>Linha do tempo</div>
          <div className="font-mono tabular-nums text-base text-fg mt-0.5">
            {formatHHMMSS(totalSeconds)}
          </div>
        </div>
        <div className="flex gap-2 flex-wrap justify-end">
          {projects
            .filter((p) => tasks.some((t) => t.projectId === p.id))
            .map((p) => (
              <span key={p.id} className="flex items-center gap-1 text-xs text-fg-secondary">
                <span
                  className="inline-block w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: getProjectColor(p) }}
                />
                {p.name}
              </span>
            ))}
        </div>
      </div>
      {/* Uma pista por dia com registro, na ordem da lista. As colunas laterais
          se repetem na linha do eixo, vazias, para as horas caírem sob as pistas. */}
      <div className="flex flex-col gap-1">
        {lanes.map((lane) => (
          <div key={lane.dateISO} className={laneRowClass}>
            <span className="text-micro font-mono tabular-nums text-fg-muted">{lane.label}</span>
            {/* A pista é `raised` e não `canvas` porque tem de destacar do cartão
                nos dois modos: no claro a superfície é branca e o canvas quase branco. */}
            <div className="relative h-4 bg-raised rounded-chip overflow-hidden">
              {lane.bars.map(({ task, leftPct, widthPct }) => (
                <div
                  key={task.id}
                  className="absolute top-0.5 bottom-0.5 rounded-sm"
                  style={{
                    left: `${leftPct}%`,
                    width: `${widthPct}%`,
                    backgroundColor: projectColorOf(projects, task.projectId),
                  }}
                  title={`${task.name ?? "(sem nome)"} · ${formatTimeOfDay(task.startTime)}–${formatTimeOfDay(task.endTime!)}`}
                />
              ))}
            </div>
            <span className="text-micro font-mono tabular-nums text-fg-secondary text-right">
              {formatDurationShort(lane.totalSeconds)}
            </span>
          </div>
        ))}
        {/* Grudado no pé do corpo do modal: com muitos dias as pistas rolam, e o
            eixo continua à vista para dar a hora de qualquer uma delas. */}
        <div className={`${laneRowClass} sticky bottom-0 bg-surface pt-1`}>
          <span />
          <div className="flex justify-between">
            {ticks.map((h) => (
              <span key={h} className="text-xs font-mono tabular-nums text-fg-muted">
                {String(h).padStart(2, "0")}h
              </span>
            ))}
          </div>
          <span />
        </div>
      </div>
    </div>
  );
}

function ProjectDistribution({ groups, projects }: { groups: DayGroup[]; projects: Project[] }) {
  const totals: Record<string, { id: string | null; name: string; seconds: number }> = {};
  groups.forEach((g) =>
    g.tasks.forEach((t) => {
      const key = t.projectId ?? "__none__";
      const name = t.projectId
        ? (projects.find((p) => p.id === t.projectId)?.name ?? "—")
        : "Sem projeto";
      if (!totals[key]) totals[key] = { id: t.projectId ?? null, name, seconds: 0 };
      totals[key].seconds += t.durationSeconds ?? 0;
    })
  );
  const list = Object.values(totals).sort((a, b) => b.seconds - a.seconds);
  if (list.length === 0) return null;
  const max = Math.max(...list.map((x) => x.seconds));

  return (
    <div className={`${cardClass} p-3`}>
      <div className={`${eyebrowClass} mb-2`}>Por projeto</div>
      <div className="flex flex-col gap-2">
        {list.map((x) => {
          const h = Math.floor(x.seconds / 3600);
          const m = Math.floor((x.seconds % 3600) / 60);
          const color = projectColorOf(projects, x.id);
          return (
            // A `key` é a mesma chave do agrupamento, não o nome: projeto que
            // não está no catálogo vira "—", e dois ids órfãos diferentes
            // rendiam duas linhas com o mesmo nome.
            <div key={x.id ?? "__none__"} className="flex items-center gap-2">
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: color }}
              />
              <div className="flex-1 min-w-0">
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-fg truncate pr-2">{x.name}</span>
                  <span className="font-mono tabular-nums text-fg-secondary shrink-0">
                    {h}h{String(m).padStart(2, "0")}
                  </span>
                </div>
                <div className="h-1 bg-raised rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${(x.seconds / max) * 100}%`, backgroundColor: color }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface HistoryTimelineModalProps {
  groups: DayGroup[];
  projects: Project[];
  onClose: () => void;
}

/**
 * A linha do tempo e a distribuição por projeto do resultado da busca. Eram a
 * aba de KPIs, ao lado dos totalizadores; com os totalizadores compactos no
 * topo da lista, o detalhe passou a abrir do quinto cartão da faixa — é
 * consulta ocasional, e não precisa disputar a tela com as entradas.
 */
export function HistoryTimelineModal({ groups, projects, onClose }: HistoryTimelineModalProps) {
  return (
    <Modal title="Linha do tempo e projetos" size="xl" onClose={onClose}>
      <div className="grid grid-cols-[1.5fr_1fr] gap-3 items-start">
        <Timeline groups={groups} projects={projects} />
        <ProjectDistribution groups={groups} projects={projects} />
      </div>
    </Modal>
  );
}
