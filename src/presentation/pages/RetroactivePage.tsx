import type { PlannedTask } from "@domain/entities/PlannedTask";
import type { Task } from "@domain/entities/Task";
import { getPlannedTasksForDate } from "@domain/usecases/plannedTasks/GetPlannedTasksForDate";
import { getTasksForDate } from "@domain/usecases/tasks/GetTasksForDate";
import { setGroupBillable } from "@domain/usecases/tasks/SetGroupBillable";
import { launchPlannedTaskRetroactively } from "@domain/usecases/tasks/LaunchPlannedTaskRetroactively";
import { CollapsibleFormColumn } from "@presentation/components/CollapsibleFormColumn";
import { ResizeHandle } from "@presentation/components/ResizeHandle";
import { RetroactiveEntryForm } from "@presentation/components/RetroactiveEntryForm";
import { RetroactiveDayList } from "@presentation/components/retroactive/RetroactiveDayList";
import { RetroactiveDayStrip } from "@presentation/components/retroactive/RetroactiveDayStrip";
import { DatePickerInput, IconButton, PageHeader, SectionCard } from "@presentation/components/ui";
import { useAppConfig } from "@presentation/contexts/ConfigContext";
import { useRepositories } from "@presentation/contexts/RepositoriesContext";
import { useActiveWorkspaceId, useWorkspaces } from "@presentation/contexts/WorkspaceContext";
import { useCategories } from "@presentation/hooks/useCategories";
import { useCustomFields } from "@presentation/hooks/useCustomFields";
import { usePersistedFlag } from "@presentation/hooks/usePersistedFlag";
import { useProjects } from "@presentation/hooks/useProjects";
import { useResizablePanel } from "@presentation/hooks/useResizablePanel";
import { useRetroactiveEntryMode } from "@presentation/hooks/useRetroactiveEntryMode";
import { useRetroactiveDayTimeline } from "@presentation/hooks/useRetroactiveDayTimeline";
import { useRetroactiveForm } from "@presentation/hooks/useRetroactiveForm";
import { useTaskUndo } from "@presentation/hooks/useTaskUndo";
import { useTour } from "@presentation/hooks/useTour";
import { EditTaskModal } from "@presentation/modals/EditTaskModal";
import { MoveToWorkspaceModal } from "@presentation/modals/MoveToWorkspaceModal";
import { OVERLAY_EVENTS } from "@shared/types/overlayEvents";
import { getProjectColor } from "@shared/utils/projectColor";
import { notifyTasksChanged } from "@shared/utils/taskSync";
import { addDaysISO, formatDurationShort, todayISO } from "@shared/utils/time";
import { invoke } from "@tauri-apps/api/core";
import { emit, listen } from "@tauri-apps/api/event";
import { ChevronLeft, ChevronRight, ListChecks, Play } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

/**
 * Limites do arraste da lista de planejadas. O padrão é a altura que ela tinha
 * fixa (`max-h-36` = 144px), então quem nunca arrastar não vê diferença. O
 * mínimo cabe duas linhas — menos que isso a seção deixa de informar e só ocupa
 * espaço, e quem não a quer tem o dia sem planejadas, em que ela não aparece.
 */
const PLANNED_LIST_HEIGHT = { min: 72, max: 480, default: 144 } as const;

export function RetroactivePage() {
  const { taskRepo, plannedTaskRepo } = useRepositories();
  const workspaceId = useActiveWorkspaceId();
  const { workspaces } = useWorkspaces();
  const today = todayISO();
  const { projects } = useProjects();
  const { categories } = useCategories();
  const config = useAppConfig();

  const [selectedDate, setSelectedDate] = useState(today);
  // O dia junto da lista: a sugestão de início só vale quando a lista que chegou
  // é a do dia selecionado, e não a do anterior ainda na tela.
  const [day, setDay] = useState<{ date: string; tasks: Task[] }>({ date: "", tasks: [] });
  const tasks = day.tasks;
  const [plannedTasks, setPlannedTasks] = useState<PlannedTask[]>([]);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [launchingAll, setLaunchingAll] = useState(false);
  const [launchError, setLaunchError] = useState("");

  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [movingTasks, setMovingTasks] = useState<Task[] | null>(null);

  // Em ordem cronológica: é assim que o lote encadeia o início do formulário no
  // fim da última, e é a ordem em que as reuniões aconteceram.
  const timedPlannedTasks = useMemo(
    () =>
      plannedTasks
        .filter((t) => t.startTime && t.endTime)
        .sort((a, b) => a.startTime!.localeCompare(b.startTime!)),
    [plannedTasks]
  );

  // Pelos use cases, e sempre com o workspace ativo. Ir direto ao repositório
  // sem o terceiro argumento é o caminho das integrações (§6.7) e devolvia as
  // tarefas de todos os workspaces — a tela não mudava nada ao trocar de um
  // para outro. `workspaceId` nas dependências é o que faz a troca recarregar.
  const loadTasks = useCallback(async () => {
    const all = await getTasksForDate(taskRepo, selectedDate, workspaceId);
    setDay({ date: selectedDate, tasks: all.filter((t) => t.status === "completed") });
  }, [taskRepo, selectedDate, workspaceId]);

  const loadPlannedTasks = useCallback(async () => {
    const all = await getPlannedTasksForDate(plannedTaskRepo, selectedDate, workspaceId);
    setPlannedTasks(all.filter((t) => !t.completedDates.includes(selectedDate)));
  }, [plannedTaskRepo, selectedDate, workspaceId]);

  const { activeFields } = useCustomFields();
  const formColumn = usePersistedFlag("retroactiveFormCollapsed");
  const entryMode = useRetroactiveEntryMode();

  // ── Altura da lista de planejadas ──────────────────────────────────────────
  // O teto do arraste é o **conteúdo**, não o limite duro: passado ele não há
  // mais nada a revelar, e deixar o divisor seguir o cursor no vazio faz o
  // gesto parecer quebrado — arrasta-se 200px e nada se move, e o caminho de
  // volta só responde depois de recuperar os mesmos 200px. Parar onde a lista
  // acaba é a mesma resposta de bater no máximo.
  const plannedListRef = useRef<HTMLDivElement | null>(null);
  const [plannedContentHeight, setPlannedContentHeight] = useState<number>(PLANNED_LIST_HEIGHT.max);
  useLayoutEffect(() => {
    const el = plannedListRef.current;
    if (el) setPlannedContentHeight(el.scrollHeight);
  }, [plannedTasks]);

  const plannedPanel = useResizablePanel({
    key: "retroactivePlannedHeight",
    min: PLANNED_LIST_HEIGHT.min,
    // O `Math.max` protege a invariante do clamp: com uma planejada só, o
    // conteúdo é menor que o mínimo e um `max` abaixo do `min` inverteria os dois.
    max: Math.max(PLANNED_LIST_HEIGHT.min, Math.min(PLANNED_LIST_HEIGHT.max, plannedContentHeight)),
    defaultSize: PLANNED_LIST_HEIGHT.default,
    anchor: "top",
  });
  const form = useRetroactiveForm({
    selectedDate,
    projects,
    categories,
    onTaskAdded: async () => {
      await Promise.all([loadTasks(), loadPlannedTasks()]);
    },
  });

  const timeline = useRetroactiveDayTimeline({
    tasks,
    tasksDate: day.date,
    selectedDate,
    form,
  });

  useEffect(() => {
    void loadTasks();
    void loadPlannedTasks();
  }, [loadTasks, loadPlannedTasks]);

  // Esta tela era a única lista de tarefas que não escutava os dois avisos entre
  // janelas: concluir uma planejada pelo popup não sumia com a sugestão daqui, e
  // parar uma tarefa pelo overlay não trazia o registro para a lista do dia. As
  // recargas são as mesmas do efeito acima, então elas já recortam pelo dia
  // selecionado — e por isso os callbacks precisam ficar nas dependências: presos
  // ao mount, o listener recarregaria para sempre a data de quando a tela abriu.
  useEffect(() => {
    const unlistenPlanned = listen(OVERLAY_EVENTS.PLANNED_TASKS_CHANGED, () => {
      void loadPlannedTasks();
    });
    const unlistenTasks = listen(OVERLAY_EVENTS.TASKS_CHANGED, () => {
      void loadTasks();
    });
    return () => {
      unlistenPlanned.then((fn) => fn());
      unlistenTasks.then((fn) => fn());
    };
  }, [loadTasks, loadPlannedTasks]);

  // O listener do deeplink é registrado uma vez; sem o ref, ele leria para
  // sempre o dia de quando a tela abriu.
  const selectedDateRef = useRef(selectedDate);
  selectedDateRef.current = selectedDate;

  useEffect(() => {
    type Prefill = {
      date?: string | null;
      name?: string | null;
      projectName?: string | null;
      categoryName?: string | null;
      start?: string | null;
      end?: string | null;
    };

    function applyPrefill(p: Prefill) {
      // Preencher um formulário recolhido não teria efeito visível nenhum — quem
      // chegou por deeplink veio para conferir e completar os campos.
      formColumn.set(false);
      // Os campos que o deeplink preenche só existem na aba Formulário.
      entryMode.setMode("form");
      if (p.date) setSelectedDate(p.date);
      // O horário do link vence o início sugerido para o dia que ele abre.
      if (p.start || p.end) timeline.claimStart(p.date ?? selectedDateRef.current);
      if (p.name != null) form.setName(p.name);
      if (p.projectName != null) form.setProjectName(p.projectName);
      if (p.categoryName != null) form.setCategoryName(p.categoryName);
      if (p.start) form.handleStartChange(p.start);
      if (p.end) form.handleEndChange(p.end);
    }

    const unlisten = listen<Prefill>(OVERLAY_EVENTS.DEEPLINK_RETROACTIVE_PREFILL, ({ payload }) => {
      applyPrefill(payload);
    });

    invoke<Prefill | null>("get_pending_retroactive_prefill").then((p) => {
      if (p) applyPrefill(p);
    });

    return () => {
      unlisten.then((fn) => fn());
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const { removeWithUndo } = useTaskUndo(loadTasks);

  async function handleDelete(id: string) {
    await removeWithUndo([id]);
  }

  /**
   * Arrasta as irmãs do grupo junto, como a tela de Tarefas: `billable` não
   * compõe a chave de agrupamento (§6.3), então alternar só a clicada deixaria o
   * cabeçalho do grupo mentindo sobre as outras.
   */
  async function handleToggleBillable(task: Task) {
    await setGroupBillable(taskRepo, task, !task.billable, new Date().toISOString());
    void notifyTasksChanged();
    await loadTasks();
  }

  // Avisar as outras janelas e recarregar a tela é o mesmo desfecho para um
  // lançamento e para o lote inteiro — no lote, uma vez só no fim, em vez de uma
  // recarga por tarefa lançada.
  async function afterLaunch(lastEndHHMM: string | null) {
    void notifyTasksChanged();
    // O mesmo defeito na direção contrária: lançar direto conclui a planejada, e
    // sem o aviso ela seguia pendente no popup e no planejamento.
    void emit(OVERLAY_EVENTS.PLANNED_TASKS_CHANGED, {});
    // Nada lançado não move a cadeia — reaplicar o início atual só reescreveria
    // o fim do formulário que o usuário talvez já tenha ajustado.
    if (lastEndHHMM) form.advanceChainStart(lastEndHHMM);
    await Promise.all([loadTasks(), loadPlannedTasks()]);
  }

  async function handleDirectLaunch(task: PlannedTask) {
    await launchPlannedTaskRetroactively(
      taskRepo,
      plannedTaskRepo,
      task,
      selectedDate,
      new Date().toISOString()
    );
    await afterLaunch(task.endTime!);
  }

  /**
   * Lança de uma vez todas as planejadas do dia que já trazem horário — na
   * prática, as importadas do Google Agenda e do Monday. Elas não têm nada a
   * revisar: o intervalo veio do evento, e o clique a clique só repetia a mesma
   * confirmação por linha num dia cheio de reuniões.
   *
   * Falha de uma não interrompe as seguintes, pela mesma razão do envio de horas
   * (§5.7): o que já foi gravado fica, e o que não deu certo continua pendente na
   * lista para ser tentado de novo — abortar deixaria o resultado do lote
   * dependendo de qual tarefa falhou primeiro.
   */
  async function handleLaunchAllTimed() {
    if (launchingAll || timedPlannedTasks.length === 0) return;
    setLaunchingAll(true);
    setLaunchError("");

    const nowISO = new Date().toISOString();
    let lastEnd = "";
    let failed = 0;
    for (const task of timedPlannedTasks) {
      try {
        await launchPlannedTaskRetroactively(taskRepo, plannedTaskRepo, task, selectedDate, nowISO);
        if (task.endTime! > lastEnd) lastEnd = task.endTime!;
      } catch {
        failed += 1;
      }
    }

    setLaunchingAll(false);
    if (failed > 0) {
      setLaunchError(
        failed === 1
          ? "1 tarefa não pôde ser lançada."
          : `${failed} tarefas não puderam ser lançadas.`
      );
    }
    await afterLaunch(lastEnd || null);
  }

  // A faixa do dia traz o "quando"; a aba fica onde está, porque os horários são
  // os mesmos no Formulário e na IA. O foco espera a coluna recolhida remontar.
  function fillInterval(startHHMM: string, durationSeconds: number) {
    formColumn.set(false);
    form.fillInterval(startHHMM, durationSeconds);
    setTimeout(() => form.nameRef.current?.focus(), 0);
  }

  function toggleSelectTask(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function exitSelectMode() {
    setSelectMode(false);
    setSelectedIds(new Set());
  }

  // Um lote só: é o que dá um toast e um Desfazer para a seleção inteira.
  async function handleBulkDelete() {
    await removeWithUndo([...selectedIds]);
    exitSelectMode();
  }

  const { startTour, hasSeenTour } = useTour("retroactive");

  useEffect(() => {
    if (!hasSeenTour) {
      const t = setTimeout(() => startTour(), 400);
      return () => clearTimeout(t);
    }
  }, [hasSeenTour]); // eslint-disable-line react-hooks/exhaustive-deps

  const totalSeconds = tasks.reduce((acc, t) => acc + (t.durationSeconds ?? 0), 0);
  const dailyGoalHours = config.get("dailyGoalHours");

  // O aviso do lote descreve a lista de um dia — trocar de dia o deixaria falando
  // de tarefas que saíram da tela, como a mensagem do envio manual (§5.7).
  function goToDate(dateISO: string) {
    setLaunchError("");
    setSelectedDate(dateISO);
  }

  return (
    <div className="h-full flex flex-col">
      <PageHeader
        title="Lançamento manual"
        tourId="retroactive-header"
        onStartTour={startTour}
        context={
          <div className="flex items-center gap-3 min-w-0">
            <IconButton
              icon={<ChevronLeft size={16} />}
              title="Dia anterior"
              variant="neutral"
              size="sm"
              onClick={() => goToDate(addDaysISO(selectedDate, -1))}
            />
            <DatePickerInput
              value={selectedDate}
              onChange={goToDate}
              className="text-sm font-medium text-fg w-30"
              maxDate={new Date()}
            />
            <IconButton
              icon={<ChevronRight size={16} />}
              title="Dia seguinte"
              variant="neutral"
              size="sm"
              onClick={() => goToDate(addDaysISO(selectedDate, 1))}
              disabled={selectedDate >= today}
            />
          </div>
        }
        actions={
          <span className="text-xs text-fg-muted font-mono tabular-nums">
            {formatDurationShort(totalSeconds)} de {dailyGoalHours}h
          </span>
        }
      />

      {/* Formulário à esquerda, dia à direita: com campos personalizados o
          formulário cresce e, empilhado, empurrava a lista para fora da tela. */}
      <div className="flex-1 min-h-0 flex">
        <CollapsibleFormColumn
          collapsed={formColumn.value}
          onToggle={formColumn.toggle}
          label="Novo apontamento"
          widthKey="retroactiveFormWidth"
          tourId="retroactive-form"
        >
          <RetroactiveEntryForm
            form={form}
            projects={projects}
            categories={categories}
            customFields={activeFields}
            mode={entryMode.mode}
            onModeChange={entryMode.setMode}
            overlapWarning={timeline.overlapWarning}
          />
        </CollapsibleFormColumn>

        <div className="flex-1 min-w-0 flex flex-col p-5 gap-5">
          {plannedTasks.length > 0 && (
            <div>
              <SectionCard
                title="Planejadas para este dia"
                count={plannedTasks.length}
                className="border-b-0 rounded-b-none"
                action={
                  timedPlannedTasks.length > 1 && (
                    <button
                      onClick={() => void handleLaunchAllTimed()}
                      disabled={launchingAll}
                      title="Cria um apontamento para cada planejada que já traz horário, usando o intervalo do evento"
                      className="ml-auto flex items-center gap-1.5 text-sm text-accent-text hover:opacity-80 disabled:text-fg-muted/50 disabled:opacity-100 disabled:cursor-not-allowed transition-colors"
                    >
                      <ListChecks size={14} />
                      {launchingAll
                        ? "Lançando…"
                        : `Lançar ${timedPlannedTasks.length} com horário`}
                    </button>
                  )
                }
              >
                {/* Fora da rolagem: o lote pode falhar com a lista rolada, e
                    dentro dela o aviso nasceria fora de vista. */}
                {launchError && (
                  <p className="px-3 py-2 text-xs text-danger border-b border-border-subtle">
                    {launchError}
                  </p>
                )}
                <div
                  ref={plannedListRef}
                  className="overflow-y-auto"
                  style={{ maxHeight: plannedPanel.size }}
                >
                  {plannedTasks.map((task) => {
                    const project = projects.find((p) => p.id === task.projectId);
                    const projectName = project?.name;
                    const categoryName = categories.find((c) => c.id === task.categoryId)?.name;
                    const hasTime = !!(task.startTime && task.endTime);
                    return (
                      <div
                        key={task.id}
                        className="flex items-center gap-2.5 py-2.5 px-3 hover:bg-raised transition-colors border-b border-border-subtle last:border-b-0"
                      >
                        <div className="min-w-0 w-full flex items-center gap-2">
                          <span
                            className="shrink-0 w-1.5 h-1.5 rounded-full"
                            style={{ backgroundColor: getProjectColor(project) }}
                            aria-hidden
                          />
                          <div className="min-w-0 w-full">
                            <p className="text-sm text-fg truncate">{task.name}</p>
                            {(projectName || categoryName) && (
                              <p className="text-xs text-fg-muted truncate mt-px">
                                {projectName} {projectName && categoryName ? "·" : ""}{" "}
                                {categoryName}
                              </p>
                            )}
                          </div>
                        </div>
                        {hasTime && (
                          <span className="text-xs text-fg-muted font-mono tabular-nums shrink-0">
                            {task.startTime}–{task.endTime}
                          </span>
                        )}
                        <button
                          onClick={() => {
                            if (hasTime) {
                              void handleDirectLaunch(task);
                              return;
                            }
                            formColumn.set(false);
                            entryMode.setMode("form");
                            form.prefill(task);
                          }}
                          disabled={launchingAll}
                          title={hasTime ? "Lançar diretamente" : "Pré-preencher formulário"}
                          className={`shrink-0 p-1.5 rounded-control transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                            hasTime
                              ? "text-accent-text hover:bg-accent/10"
                              : "text-fg-muted hover:text-fg hover:bg-raised"
                          }`}
                        >
                          <Play size={14} />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </SectionCard>
              <ResizeHandle
                {...plannedPanel.handleProps}
                active={plannedPanel.isDragging}
                className="-mt-0.5"
                aria-label="Altura da lista de planejadas"
                title="Arraste para redimensionar. Duplo clique volta ao padrão."
              />
            </div>
          )}

          <RetroactiveDayStrip {...timeline.strip} projects={projects} onSelect={fillInterval} />

          {/* Lista de tarefas */}
          <div data-tour="retroactive-task-list" className="flex-1 min-h-0 flex flex-col">
            <RetroactiveDayList
              tasks={timeline.entries}
              projects={projects}
              categories={categories}
              selectMode={selectMode}
              selectedIds={selectedIds}
              onSelectModeChange={(on) => (on ? setSelectMode(true) : exitSelectMode())}
              onToggleSelect={toggleSelectTask}
              onSelectAll={(ids) => setSelectedIds(new Set(ids))}
              onMove={workspaces.length > 1 ? setMovingTasks : undefined}
              onBulkDelete={() => void handleBulkDelete()}
              onEdit={setEditingTask}
              onDelete={(task) => void handleDelete(task.id)}
              onToggleBillable={handleToggleBillable}
            />
          </div>
        </div>
      </div>

      {editingTask && (
        <EditTaskModal
          task={editingTask}
          projects={projects}
          categories={categories}
          onSave={loadTasks}
          onClose={() => setEditingTask(null)}
        />
      )}

      {movingTasks && (
        <MoveToWorkspaceModal
          tasks={movingTasks}
          projects={projects}
          categories={categories}
          onMoved={() => {
            // Mover tira a tarefa do workspace ativo, então some daqui — e
            // some também das listas das outras janelas, que só recarregam
            // pelo aviso, como em toda mutação desta tela.
            void notifyTasksChanged();
            exitSelectMode();
            void loadTasks();
          }}
          onClose={() => setMovingTasks(null)}
        />
      )}
    </div>
  );
}
