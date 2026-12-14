export type UrgencyLevel = "normal" | "important" | "urgent";

export type WindowMode = "main" | "compact" | "ball" | "bar";

export type MiniForm = "ball" | "bar";

export type BarEdge = "left" | "right";

export type ThemePreference = "light" | "dark" | "glass" | "glass-dark" | "system";

export type SoundPreset = "woodblock" | "droplet" | "chime";

export type FocusStatus = "idle" | "running" | "paused" | "completed";

export interface FocusSessionState {
  status: FocusStatus;
  todoId: string | null;
  todoTitle: string;
  durationSec: number;
  remainingSec: number;
}

export type RecurrenceRule = "none" | "daily" | "weekdays" | "weekly";

export type ResizeDirection = "se" | "e" | "s";

export interface SubtaskItem {
  id: string;
  title: string;
  done: boolean;
}

export interface GpuStatusInfo {
  hardwareAcceleration: boolean;
  highPerformanceGpu: boolean;
  activeHardwareAcceleration: boolean;
  activeHighPerformanceGpu: boolean;
  restartRequired: boolean;
  compositing: string;
  rasterization: string;
  gpuSummary: string;
}

export type ExpandTarget = "compact" | "last";

export type ExpandTrigger = "hover" | "click";

export interface TodoItem {
  id: string;
  title: string;
  note: string;
  urgency: UrgencyLevel;
  completed: boolean;
  createdAt: number;
  settledAt: number | null;
  remindAt?: number | null;
  reminded?: boolean;
  recurrence?: RecurrenceRule;
  subtasks?: SubtaskItem[];
  spawnedNextId?: string | null;
  dayKey: string; // YYYY-MM-DD
  order: number;
}

export interface SettledSettings {
  theme: ThemePreference;
  opacity: number; // 0.55 ~ 1.0
  alwaysOnTop: boolean;
  idleEnabled: boolean;
  idleSeconds: number; // e.g., 15, 30, 60, 180
  miniForm: MiniForm; // "ball" | "bar"
  expandTrigger: ExpandTrigger; // "hover" | "click"
  expandTarget: ExpandTarget; // "compact" | "last"
  globalShortcut: string; // e.g., "Alt+S"
  focusMinutes: number; // 15 | 25 | 45
  soundEnabled: boolean;
  soundPreset: SoundPreset; // "woodblock" | "droplet" | "chime"
  soundVolume: number; // 0.2 ~ 1.0
}

export interface PersistedStoreData {
  version: number;
  lastActiveDay: string;
  todos: TodoItem[];
  settings: SettledSettings;
}

export interface ModeChangedPayload {
  mode: WindowMode;
  barEdge: BarEdge;
  alwaysOnTop: boolean;
  focusInput: boolean;
}
