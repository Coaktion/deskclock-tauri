import type { Task } from "@domain/entities/Task";
import type { TaskStartInput } from "@shared/types/taskStart";
import type { Appearance } from "@shared/utils/theme";

export const OVERLAY_EVENTS = {
  RUNNING_TASK_CHANGED: "running-task-changed",
  OVERLAY_NAVIGATE_PLANNING: "overlay-navigate-planning",
  OVERLAY_FOCUS_TASK_EDIT: "overlay-focus-task-edit",
  OVERLAY_SET_MODE: "overlay-set-mode",
  OVERLAY_CONFIG_CHANGED: "overlay-config-changed",
  TASK_STOPPED: "task-stopped",
  TOAST_MESSAGE: "toast-message",
  NAVIGATE_SETTINGS: "navigate-settings",
  PLANNED_TASKS_CHANGED: "planned-tasks-changed",
  /** Botão "Desfazer" do toast (outra janela) → quem excluiu, no Planejamento. */
  PLANNED_TASKS_UNDO_DELETE: "planned-tasks:undo-delete",
  TASKS_CHANGED: "tasks-changed",
  /** Botão "Desfazer" do toast (outra janela) → a tela que excluiu o lançamento. */
  TASKS_UNDO_DELETE: "tasks:undo-delete",
  /**
   * popup → main: o ▶ de uma linha com outra tarefa ativa. A troca roda na
   * janela principal, porque as regras de parada e o envio só vivem lá.
   */
  TASK_SWITCH_REQUESTED: "tasks:switch-requested",
  /** Botão "Desfazer" do toast (outra janela) → a janela principal, que trocou. */
  TASK_SWITCH_UNDO: "tasks:switch-undo",
  /**
   * popup → main: o cancelar do popup. Roda na janela principal para o desfazer
   * morar num lugar só, junto com o da troca.
   */
  TASK_CANCEL_REQUESTED: "tasks:cancel-requested",
  /** Botão "Desfazer" do toast (outra janela) → a janela principal, que cancelou. */
  TASK_CANCEL_UNDO: "tasks:cancel-undo",
  PROJECTS_CHANGED: "projects-changed",
  CATEGORIES_CHANGED: "categories-changed",
  CUSTOM_FIELDS_CHANGED: "custom-fields-changed",
  PROJECT_CATEGORIES_CHANGED: "project-categories-changed",
  OVERLAY_OPEN_APP: "overlay-open-app",
  DEEPLINK_NAVIGATE: "deeplink:navigate",
  DEEPLINK_START_TASK: "deeplink:start-task",
  DEEPLINK_RETROACTIVE_PREFILL: "deeplink:retroactive-prefill",
  DEEPLINK_SHARE_TASK: "deeplink:share-task",
  OVERLAY_POPUP_CLOSED: "overlay-popup:closed",
  /** Rust → popup: uma tela cheia cobriu o overlay (`src-tauri/src/fullscreen`). */
  OVERLAY_POPUP_HIDE_FOR_FULLSCREEN: "overlay-popup:hide-for-fullscreen",
  MEETING_PROMPT: "meeting-prompt",
  MEETING_PROMPT_RESPONSE: "meeting-prompt:response",
  MEETING_TRACKER_SYNC_NOW: "meeting-tracker:sync-now",
  MEETING_TRACKER_SYNC_RESULT: "meeting-tracker:sync-result",
  MONDAY_IMPORT_SYNC_NOW: "monday-import:sync-now",
  MONDAY_IMPORT_SYNC_RESULT: "monday-import:sync-result",
  WORKSPACE_CHANGED: "workspace-changed",
} as const;

export interface RunningTaskChangedPayload {
  task: Task | null;
  source: string;
  plannedTaskId?: string | null;
}

export interface OverlaySetModePayload {
  mode: "execution" | "planning" | "compact";
}

export interface OverlayConfigChangedPayload {
  key: string;
  value: unknown;
}

export interface TaskStoppedPayload {
  task: Task;
  completed: boolean;
  plannedTaskId?: string | null;
}

/**
 * O pedido de troca do popup. `requestId` deduplica: o `listen` do Tauri pode
 * entregar o mesmo evento duas vezes sob StrictMode, e a segunda entrega, se
 * chegasse depois da primeira terminar, trocaria de novo — da nova para ela mesma.
 */
export interface TaskSwitchRequestedPayload {
  requestId: string;
  input: TaskStartInput;
}

export interface TaskCancelRequestedPayload {
  requestId: string;
}

/** Tipo de prompt de reunião: início do evento ou fim (ainda em andamento?). */
export type MeetingPromptKind = "start" | "end";

/** main → overlay-popup: solicita exibição de um prompt de reunião. */
export interface MeetingPromptPayload {
  kind: MeetingPromptKind;
  calendarEventId: string;
  title: string;
}

/**
 * overlay-popup → main: resposta do usuário ao prompt.
 * - kind "start": action "start" (iniciar) | "snooze" (adiar 5 min) | "dismiss" (não perguntar mais hoje)
 * - kind "end":   action "stop" (encerrar)  | "still-going" (ainda em andamento)
 */
export interface MeetingPromptResponsePayload {
  kind: MeetingPromptKind;
  calendarEventId: string;
  action: "start" | "snooze" | "dismiss" | "stop" | "still-going";
}

/**
 * Trocar de workspace ou mexer no cadastro em qualquer janela. Cada janela tem
 * seu próprio `WorkspaceProvider`, então sem este evento o overlay continuaria
 * mostrando o workspace antigo — e, pior, criando tarefas nele.
 */
export interface WorkspaceChangedPayload {
  activeWorkspaceId: string;
}

/**
 * Resposta do rastreador ao "Buscar itens agora" das Configurações. O botão vive
 * numa tela, a busca vive no `useMondayItemTracker`: sem este evento a tela não
 * teria como saber quando a busca terminou, e o botão só poderia adivinhar por
 * tempo. É emitido **sempre** — inclusive quando o rastreador nem roda por falta
 * de conexão —, ou o botão ficaria carregando para sempre.
 */
export interface MondayImportSyncResultPayload {
  ok: boolean;
  created: number;
  updated: number;
  removed: number;
  /** Preenchido quando `ok` é falso. */
  error?: string;
  /**
   * Causa técnica do erro, para o tooltip do ícone. Separada do `error` porque
   * a linha da tela precisa continuar legível — ver `errorDetail`.
   */
  errorDetail?: string;
  /** O ciclo automático já estava rodando: o clique não iniciou busca nenhuma. */
  busy?: boolean;
}

/**
 * Fim de um ciclo do rastreador de reuniões — automático ou pelo botão. A tela de
 * Integrações depende dele para mostrar e **limpar** a linha de erro: ler a config
 * depois de um tempo fixo mostra o estado anterior quando o ciclo demora, e um
 * ciclo de fundo bem-sucedido nunca apagaria da tela um erro que deixou de valer.
 */
export interface MeetingTrackerSyncResultPayload {
  tracked: number;
  plannedCreated: number;
  plannedLinked: number;
  /** Vazio quando o ciclo correu inteiro sem falha. */
  error: string;
}

export type ToastVariant = "success" | "error" | "info" | "update" | "warning";

export interface ToastMessagePayload {
  variant: ToastVariant;
  message: string;
  duration?: number;
  actionLabel?: string;
  actionEvent?: string;
  /**
   * A janela do toast não lê config nem banco — a aparência vem de quem levantou
   * o toast, que já a tem aplicada no próprio documento.
   */
  appearance?: Appearance;
}
