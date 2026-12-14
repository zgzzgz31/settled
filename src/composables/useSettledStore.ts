import { computed, reactive, ref, watch } from "vue";
import type {
  BarEdge,
  FocusSessionState,
  GpuStatusInfo,
  PersistedStoreData,
  RecurrenceRule,
  SettledSettings,
  SoundPreset,
  SubtaskItem,
  TodoItem,
  UrgencyLevel,
  WindowMode,
} from "../types";
import {
  bridgeCreateDesktopShortcut,
  bridgeGetAutoLaunch,
  bridgeGetGpuStatus,
  bridgeGetStorageDirectory,
  bridgeLoadData,
  bridgeNotify,
  bridgeOnFocusQuickInput,
  bridgeOnMaximizeChanged,
  bridgeOnModeChanged,
  bridgeOpenStorageDirectory,
  bridgeRelaunchApp,
  bridgeSaveData,
  bridgeSetAlwaysOnTop,
  bridgeSetAutoLaunch,
  bridgeSetGpuConfig,
  bridgeSetTrayTooltip,
  bridgeSetWindowMode,
  bridgeSetWindowTitle,
  bridgeUpdateGlobalShortcut,
} from "../utils/desktopBridge";
import {
  computeNextRecurrenceRemindAt,
  formatRecurrenceLabel,
} from "../utils/humanTime";
import {
  playFocusCompleteSound,
  playFocusStartSound,
  playReminderSound,
} from "../utils/soundSynth";

export function formatFocusMMSS(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function formatDayKey(ts = Date.now()): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

const DEFAULT_SETTINGS: SettledSettings = {
  theme: "light",
  opacity: 0.94,
  alwaysOnTop: false,
  idleEnabled: true,
  idleSeconds: 30,
  miniForm: "ball",
  expandTrigger: "hover",
  expandTarget: "last",
  globalShortcut: "Alt+S",
  focusMinutes: 25,
  soundEnabled: true,
  soundPreset: "woodblock",
  soundVolume: 0.65,
};

function createSeedTodos(): TodoItem[] {
  const today = formatDayKey();
  const now = Date.now();
  return [
    {
      id: `t-${now}-1`,
      title: "梳理今日最重要的三件事，逐一落定",
      note: "双击标题可修改，点击右侧清单图标可拆解子步骤，按住左侧手柄上下排序",
      urgency: "important",
      completed: false,
      createdAt: now - 3600_000,
      settledAt: null,
      recurrence: "daily",
      subtasks: [
        { id: `st-${now}-1`, title: "确定今日最核心的一件事", done: true },
        { id: `st-${now}-2`, title: "拆分可执行的小步骤并逐个划掉", done: false },
      ],
      dayKey: today,
      order: 0,
    },
    {
      id: `t-${now}-2`,
      title: "静置窗口不操作，体验自动收起为悬浮球或贴边条",
      note: "可在右上角设置中自由切换「悬浮球 / 贴边悬浮条」与闲置秒数",
      urgency: "urgent",
      completed: false,
      createdAt: now - 2400_000,
      settledAt: null,
      dayKey: today,
      order: 1,
    },
    {
      id: `t-${now}-3`,
      title: "按下 Alt+S 全局快捷键，随时秒呼秒记",
      note: "",
      urgency: "normal",
      completed: true,
      createdAt: now - 7200_000,
      settledAt: now - 1800_000,
      dayKey: today,
      order: 2,
    },
  ];
}

const todos = ref<TodoItem[]>([]);
const settings = reactive<SettledSettings>({ ...DEFAULT_SETTINGS });

const windowMode = ref<WindowMode>("main");
const isMaximized = ref(false);
const lastExpandedMode = ref<"main" | "compact">("main");
const barEdge = ref<BarEdge>("right");
const isLoaded = ref(false);
const settingsOpen = ref(false);
const idlePausedTemporarily = ref(false);
const idleRemainingSec = ref(DEFAULT_SETTINGS.idleSeconds);
const storageDir = ref("");
const autoLaunch = ref(false);
const gpuStatus = ref<GpuStatusInfo>({
  hardwareAcceleration: true,
  highPerformanceGpu: true,
  activeHardwareAcceleration: true,
  activeHighPerformanceGpu: true,
  restartRequired: false,
  compositing: "enabled",
  rasterization: "enabled",
  gpuSummary: "GPU 加速就绪",
});
const shortcutStatus = ref<{ ok: boolean; message: string }>({
  ok: true,
  message: "全局唤起已就绪",
});

// Track recently settled item IDs to play the vermilion "[落定]" seal stamp animation
const settlingIds = reactive< Set<string> >(new Set());
// Collapse cooldown timestamp so immediate mouse overlap right after collapsing won't bounce open
const lastCollapsedAt = ref(0);
// Focus trigger counter watched by QuickAdd input boxes
const focusInputTick = ref(0);
// Track active IME composition so idle collapse never interrupts typing
const isImeComposing = ref(false);
// Live clock tick updated periodically so relative human times stay fresh
const nowTick = ref(Date.now());
// Undo delete toast buffer (prevents accidental loss)
const lastDeletedTodo = ref<TodoItem | null>(null);
let undoTimer: ReturnType<typeof setTimeout> | null = null;
// General non-blocking status toast (e.g. recurring task spawned / shortcut created)
const statusToast = ref("");
let statusToastTimer: ReturnType<typeof setTimeout> | null = null;

// Lightweight Pomodoro Focus Timer (wall-clock accurate across background/minimized states)
const focusSession = reactive<FocusSessionState>({
  status: "idle",
  todoId: null,
  todoTitle: "",
  durationSec: DEFAULT_SETTINGS.focusMinutes * 60,
  remainingSec: DEFAULT_SETTINGS.focusMinutes * 60,
});
let focusEndAt: number | null = null;

let saveTimer: ReturnType<typeof setTimeout> | null = null;
let idleInterval: ReturnType<typeof setInterval> | null = null;
let lastInteractionAt = Date.now();
let initialized = false;

export function useSettledStore() {
  const todayKey = ref(formatDayKey());

  const pendingTodos = computed(() =>
    [...todos.value]
      .filter((t) => !t.completed)
      .sort((a, b) => a.order - b.order || b.createdAt - a.createdAt)
  );

  const urgentPendingTodos = computed(() =>
    pendingTodos.value.filter((t) => t.urgency === "urgent" || t.urgency === "important")
  );

  const todaySettledTodos = computed(() =>
    [...todos.value]
      .filter((t) => t.completed && t.dayKey === todayKey.value)
      .sort((a, b) => (b.settledAt ?? 0) - (a.settledAt ?? 0))
  );

  const archivedGroups = computed(() => {
    const settledAll = [...todos.value]
      .filter((t) => t.completed)
      .sort((a, b) => (b.settledAt ?? b.createdAt) - (a.settledAt ?? a.createdAt));

    const map = new Map<string, TodoItem[]>();
    for (const item of settledAll) {
      const key = item.settledAt ? formatDayKey(item.settledAt) : item.dayKey;
      const bucket = map.get(key) ?? [];
      bucket.push(item);
      map.set(key, bucket);
    }
    return Array.from(map.entries()).map(([date, items]) => ({
      date,
      items,
    }));
  });

  const todayTotalCount = computed(
    () => pendingTodos.value.length + todaySettledTodos.value.length
  );

  const todayProgress = computed(() => {
    if (todayTotalCount.value === 0) return 1;
    return todaySettledTodos.value.length / todayTotalCount.value;
  });

  const hasUrgentPending = computed(() =>
    pendingTodos.value.some((t) => t.urgency === "urgent")
  );

  const focusProgress = computed(() => {
    if (focusSession.status === "idle" || focusSession.durationSec <= 0) return 0;
    if (focusSession.status === "completed") return 1;
    return Math.min(
      1,
      Math.max(0, 1 - focusSession.remainingSec / focusSession.durationSec)
    );
  });

  const focusFormatted = computed(() =>
    formatFocusMMSS(focusSession.remainingSec)
  );

  function startFocus(todo?: TodoItem | null, minutes?: number) {
    markInteraction();
    const mins = Math.max(1, Math.min(180, Math.round(minutes ?? settings.focusMinutes)));
    const totalSec = mins * 60;
    focusSession.todoId = todo?.id ?? null;
    focusSession.todoTitle = todo?.title ?? "自由专注";
    focusSession.durationSec = totalSec;
    focusSession.remainingSec = totalSec;
    focusSession.status = "running";
    focusEndAt = Date.now() + totalSec * 1000;
    if (settings.soundEnabled) {
      playFocusStartSound(settings.soundPreset, settings.soundVolume);
    }
    showStatusToast(`已开启 ${mins} 分钟专注 · ${focusSession.todoTitle}`);
  }

  function pauseFocus() {
    if (focusSession.status !== "running") return;
    markInteraction();
    if (focusEndAt !== null) {
      focusSession.remainingSec = Math.max(
        1,
        Math.ceil((focusEndAt - Date.now()) / 1000)
      );
    }
    focusEndAt = null;
    focusSession.status = "paused";
  }

  function resumeFocus() {
    if (focusSession.status !== "paused") return;
    markInteraction();
    focusEndAt = Date.now() + focusSession.remainingSec * 1000;
    focusSession.status = "running";
  }

  function togglePauseFocus() {
    if (focusSession.status === "running") pauseFocus();
    else if (focusSession.status === "paused") resumeFocus();
  }

  function stopFocus() {
    markInteraction();
    focusEndAt = null;
    focusSession.status = "idle";
    focusSession.todoId = null;
    focusSession.todoTitle = "";
    focusSession.durationSec = settings.focusMinutes * 60;
    focusSession.remainingSec = settings.focusMinutes * 60;
  }

  function completeFocusAndSettle() {
    const linkedId = focusSession.todoId;
    stopFocus();
    if (linkedId) {
      const target = todos.value.find((t) => t.id === linkedId && !t.completed);
      if (target) {
        toggleSettleTodo(linkedId);
      }
    }
  }

  function previewSound(preset?: SoundPreset, kind: "reminder" | "focus" = "reminder") {
    markInteraction();
    const p = preset ?? settings.soundPreset;
    if (kind === "focus") {
      playFocusCompleteSound(p, settings.soundVolume);
    } else {
      playReminderSound(p, settings.soundVolume);
    }
  }

  function showStatusToast(msg: string, duration = 2600) {
    statusToast.value = msg;
    if (statusToastTimer) clearTimeout(statusToastTimer);
    statusToastTimer = setTimeout(() => {
      statusToast.value = "";
    }, duration);
  }

  function markInteraction() {
    lastInteractionAt = Date.now();
    idleRemainingSec.value = settings.idleSeconds;
  }

  function scheduleSave() {
    if (!isLoaded.value) return;
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      const payload: PersistedStoreData = {
        version: 2,
        lastActiveDay: formatDayKey(),
        todos: todos.value,
        settings: { ...settings },
      };
      try {
        await bridgeSaveData(JSON.stringify(payload, null, 2));
      } catch (err) {
        console.error("Failed to persist Settled data:", err);
      }
    }, 220);
  }

  async function switchMode(target: WindowMode, focusInput = false) {
    if (windowMode.value === "main" || windowMode.value === "compact") {
      lastExpandedMode.value = windowMode.value;
    }
    if (target === "ball" || target === "bar") {
      lastCollapsedAt.value = Date.now();
    } else {
      markInteraction();
    }

    windowMode.value = target;
    try {
      const res = await bridgeSetWindowMode(target, focusInput);
      windowMode.value = res.mode;
      barEdge.value = res.barEdge;
      if (focusInput || res.focusInput) {
        focusInputTick.value++;
      }
    } catch (err) {
      console.error("Window mode transition failed:", err);
    }
  }

  async function collapseToMini() {
    settingsOpen.value = false;
    await switchMode(settings.miniForm, false);
  }

  async function expandFromMini(forceMain = false) {
    if (forceMain) {
      await switchMode("main", false);
      return;
    }
    const target =
      settings.expandTarget === "compact" ? "compact" : lastExpandedMode.value;
    await switchMode(target, false);
  }

  function addTodo(
    title: string,
    urgency: UrgencyLevel = "normal",
    note = "",
    remindAt: number | null = null,
    recurrence: RecurrenceRule = "none",
    subtasks: SubtaskItem[] = []
  ) {
    const clean = title.trim();
    if (!clean) return null;
    markInteraction();

    const minOrder =
      pendingTodos.value.length > 0
        ? Math.min(...pendingTodos.value.map((t) => t.order)) - 1
        : 0;

    const item: TodoItem = {
      id: `t-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: clean,
      note: note.trim(),
      urgency,
      completed: false,
      createdAt: Date.now(),
      settledAt: null,
      remindAt,
      reminded: false,
      recurrence,
      subtasks: subtasks.length > 0 ? subtasks : undefined,
      dayKey: formatDayKey(),
      order: minOrder,
    };

    todos.value.unshift(item);
    normalizePendingOrder();
    scheduleSave();
    return item;
  }

  function toggleSettleTodo(id: string) {
    markInteraction();
    const item = todos.value.find((t) => t.id === id);
    if (!item) return;

    if (!item.completed) {
      if (settlingIds.has(id)) return;
      settlingIds.add(id);
      setTimeout(() => {
        settlingIds.delete(id);
        const target = todos.value.find((t) => t.id === id);
        if (target && !target.completed) {
          const now = Date.now();
          target.completed = true;
          target.settledAt = now;
          target.dayKey = formatDayKey(now);

          // Auto-spawn next cycle when completing a recurring task
          const rule = target.recurrence ?? "none";
          if (rule !== "none") {
            const nextRemindAt = computeNextRecurrenceRemindAt(
              rule,
              target.remindAt,
              now
            );
            const resetSubtasks = target.subtasks?.length
              ? target.subtasks.map((st, idx) => ({
                  id: `st-${now}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
                  title: st.title,
                  done: false,
                }))
              : undefined;
            const maxOrder =
              pendingTodos.value.length > 0
                ? Math.max(...pendingTodos.value.map((t) => t.order)) + 1
                : 0;
            const nextItem: TodoItem = {
              id: `t-${now}-r-${Math.random().toString(36).slice(2, 6)}`,
              title: target.title,
              note: target.note,
              urgency: target.urgency,
              completed: false,
              createdAt: now,
              settledAt: null,
              remindAt: nextRemindAt,
              reminded: false,
              recurrence: rule,
              subtasks: resetSubtasks,
              dayKey: formatDayKey(now),
              order: maxOrder,
            };
            target.spawnedNextId = nextItem.id;
            todos.value.push(nextItem);
            showStatusToast(`已落定 · 已生成下一次「${formatRecurrenceLabel(rule)}」待办`);
          }

          scheduleSave();
        }
      }, 420);
    } else {
      // If unchecking a recurring item whose freshly spawned next item is still untouched, remove duplicate
      if (item.spawnedNextId) {
        const spawned = todos.value.find((t) => t.id === item.spawnedNextId);
        if (spawned && !spawned.completed) {
          todos.value = todos.value.filter((t) => t.id !== item.spawnedNextId);
        }
        item.spawnedNextId = null;
      }
      item.completed = false;
      item.settledAt = null;
      item.dayKey = formatDayKey();
      item.order =
        pendingTodos.value.length > 0
          ? Math.max(...pendingTodos.value.map((t) => t.order)) + 1
          : 0;
      scheduleSave();
    }
  }

  function updateTodo(
    id: string,
    patch: Partial<
      Pick<TodoItem, "title" | "note" | "urgency" | "remindAt" | "reminded" | "recurrence" | "subtasks">
    >
  ) {
    markInteraction();
    const item = todos.value.find((t) => t.id === id);
    if (!item) return;
    if (patch.title !== undefined) {
      const t = patch.title.trim();
      if (t) item.title = t;
    }
    if (patch.note !== undefined) {
      item.note = patch.note.trim();
    }
    if (patch.urgency !== undefined) {
      item.urgency = patch.urgency;
    }
    if (patch.remindAt !== undefined) {
      item.remindAt = patch.remindAt;
      item.reminded = false;
    }
    if (patch.reminded !== undefined) {
      item.reminded = patch.reminded;
    }
    if (patch.recurrence !== undefined) {
      item.recurrence = patch.recurrence;
    }
    if (patch.subtasks !== undefined) {
      item.subtasks = patch.subtasks;
    }
    scheduleSave();
  }

  function cycleRecurrence(id: string) {
    const item = todos.value.find((t) => t.id === id);
    if (!item) return;
    const order: RecurrenceRule[] = ["none", "daily", "weekdays", "weekly"];
    const cur = item.recurrence ?? "none";
    const next = order[(order.indexOf(cur) + 1) % order.length];
    updateTodo(id, { recurrence: next });
    showStatusToast(
      next === "none" ? "已取消重复周期" : `已设为「${formatRecurrenceLabel(next)}」重复`
    );
  }

  function addSubtask(todoId: string, title: string) {
    const clean = title.trim();
    if (!clean) return;
    markInteraction();
    const item = todos.value.find((t) => t.id === todoId);
    if (!item) return;
    if (!item.subtasks) {
      item.subtasks = [];
    }
    item.subtasks.push({
      id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: clean,
      done: false,
    });
    scheduleSave();
  }

  function toggleSubtask(todoId: string, subtaskId: string) {
    markInteraction();
    const item = todos.value.find((t) => t.id === todoId);
    if (!item || !item.subtasks) return;
    const sub = item.subtasks.find((s) => s.id === subtaskId);
    if (!sub) return;
    sub.done = !sub.done;
    scheduleSave();

    // Auto-settle parent task smoothly when every subtask in the checklist is checked
    if (!item.completed && item.subtasks.length > 0 && item.subtasks.every((s) => s.done)) {
      toggleSettleTodo(todoId);
    }
  }

  function removeSubtask(todoId: string, subtaskId: string) {
    markInteraction();
    const item = todos.value.find((t) => t.id === todoId);
    if (!item || !item.subtasks) return;
    item.subtasks = item.subtasks.filter((s) => s.id !== subtaskId);
    if (item.subtasks.length === 0) {
      item.subtasks = undefined;
    }
    scheduleSave();
  }

  async function updateGpuConfig(patch: {
    hardwareAcceleration?: boolean;
    highPerformanceGpu?: boolean;
  }) {
    markInteraction();
    const res = await bridgeSetGpuConfig(patch);
    gpuStatus.value = {
      ...gpuStatus.value,
      hardwareAcceleration: res.hardwareAcceleration,
      highPerformanceGpu: res.highPerformanceGpu,
      restartRequired: res.restartRequired,
    };
  }

  async function relaunchApp() {
    await bridgeRelaunchApp();
  }

  async function createDesktopShortcut() {
    markInteraction();
    const res = await bridgeCreateDesktopShortcut();
    if (res.ok) {
      showStatusToast("已在桌面创建「落定 (Settled)」快捷方式");
    } else {
      showStatusToast(res.error || "创建桌面快捷方式失败");
    }
    return res;
  }

  async function openStorageDirectory() {
    markInteraction();
    await bridgeOpenStorageDirectory();
  }

  function importFromJson(rawJson: string): { ok: boolean; count: number; message: string } {
    try {
      const parsed = JSON.parse(rawJson) as { todos?: unknown };
      const list = Array.isArray(parsed) ? parsed : parsed?.todos;
      if (!Array.isArray(list)) {
        return { ok: false, count: 0, message: "JSON 格式不匹配：缺少 todos 数组" };
      }
      const valid: TodoItem[] = [];
      const seen = new Set<string>();
      for (let i = 0; i < list.length; i++) {
        const row = list[i] as Partial<TodoItem>;
        if (!row || typeof row.title !== "string" || !row.title.trim()) continue;
        const id =
          typeof row.id === "string" && row.id && !seen.has(row.id)
            ? row.id
            : `t-imp-${Date.now()}-${i}`;
        seen.add(id);
        valid.push({
          id,
          title: row.title.trim(),
          note: typeof row.note === "string" ? row.note : "",
          urgency:
            row.urgency === "urgent" || row.urgency === "important"
              ? row.urgency
              : "normal",
          completed: Boolean(row.completed),
          createdAt: typeof row.createdAt === "number" ? row.createdAt : Date.now(),
          settledAt: typeof row.settledAt === "number" ? row.settledAt : null,
          remindAt: typeof row.remindAt === "number" ? row.remindAt : null,
          reminded: Boolean(row.reminded),
          recurrence:
            row.recurrence === "daily" ||
            row.recurrence === "weekdays" ||
            row.recurrence === "weekly"
              ? row.recurrence
              : "none",
          subtasks: Array.isArray(row.subtasks)
            ? row.subtasks
                .filter((s): s is SubtaskItem => Boolean(s && typeof s.title === "string"))
                .map((s, idx) => ({
                  id: s.id || `st-imp-${i}-${idx}`,
                  title: s.title.trim(),
                  done: Boolean(s.done),
                }))
            : undefined,
          dayKey: typeof row.dayKey === "string" ? row.dayKey : formatDayKey(),
          order: typeof row.order === "number" ? row.order : i,
        });
      }
      if (valid.length === 0) {
        return { ok: false, count: 0, message: "备份文件中没有可恢复的待办事项" };
      }
      todos.value = valid;
      normalizePendingOrder();
      scheduleSave();
      showStatusToast(`已成功恢复 ${valid.length} 条待办记录`);
      return { ok: true, count: valid.length, message: `已恢复 ${valid.length} 条待办` };
    } catch {
      return { ok: false, count: 0, message: "JSON 解析失败，请选择有效的落定备份文件" };
    }
  }

  async function toggleAutoLaunch() {
    markInteraction();
    autoLaunch.value = await bridgeSetAutoLaunch(!autoLaunch.value);
  }

  function cycleUrgency(id: string) {
    const item = todos.value.find((t) => t.id === id);
    if (!item) return;
    const nextMap: Record<UrgencyLevel, UrgencyLevel> = {
      normal: "important",
      important: "urgent",
      urgent: "normal",
    };
    updateTodo(id, { urgency: nextMap[item.urgency] });
  }

  function removeTodo(id: string) {
    markInteraction();
    const target = todos.value.find((t) => t.id === id);
    if (target) {
      lastDeletedTodo.value = { ...target };
      if (undoTimer) clearTimeout(undoTimer);
      undoTimer = setTimeout(() => {
        lastDeletedTodo.value = null;
      }, 4500);
    }
    todos.value = todos.value.filter((t) => t.id !== id);
    scheduleSave();
  }

  function undoDeleteTodo() {
    if (!lastDeletedTodo.value) return;
    markInteraction();
    todos.value.unshift(lastDeletedTodo.value);
    lastDeletedTodo.value = null;
    if (undoTimer) {
      clearTimeout(undoTimer);
      undoTimer = null;
    }
    scheduleSave();
  }

  function clearTodaySettled() {
    markInteraction();
    const tk = todayKey.value;
    todos.value = todos.value.filter((t) => !(t.completed && t.dayKey === tk));
    scheduleSave();
  }

  function reorderPendingTodos(orderedIds: string[]) {
    markInteraction();
    const rank = new Map<string, number>();
    orderedIds.forEach((id, index) => rank.set(id, index));
    for (const item of todos.value) {
      if (!item.completed && rank.has(item.id)) {
        item.order = rank.get(item.id)!;
      }
    }
    scheduleSave();
  }

  function normalizePendingOrder() {
    const sorted = [...todos.value]
      .filter((t) => !t.completed)
      .sort((a, b) => a.order - b.order);
    sorted.forEach((item, idx) => {
      item.order = idx;
    });
  }

  async function applyShortcut(shortcut: string) {
    try {
      const applied = await bridgeUpdateGlobalShortcut(shortcut);
      settings.globalShortcut = applied;
      shortcutStatus.value = {
        ok: true,
        message: applied ? `已绑定全局快捷键 ${applied}` : "已关闭全局快捷键",
      };
      scheduleSave();
    } catch (err) {
      shortcutStatus.value = {
        ok: false,
        message: String(err),
      };
    }
  }

  async function toggleAlwaysOnTop() {
    markInteraction();
    settings.alwaysOnTop = !settings.alwaysOnTop;
    await bridgeSetAlwaysOnTop(settings.alwaysOnTop);
    scheduleSave();
  }

  function exportAsMarkdown(): string {
    const lines: string[] = [
      `# 落定 (Settled) 待办清单导出`,
      ``,
      `> 导出日期：${formatDayKey()}`,
      ``,
      `## 待落定 (${pendingTodos.value.length})`,
    ];
    if (pendingTodos.value.length === 0) {
      lines.push(`- （暂无未完成事项，诸事已落定）`);
    } else {
      for (const item of pendingTodos.value) {
        const tag =
          item.urgency === "urgent"
            ? "[加急] "
            : item.urgency === "important"
            ? "[重要] "
            : "";
        const recTag =
          item.recurrence && item.recurrence !== "none"
            ? `[${formatRecurrenceLabel(item.recurrence)}] `
            : "";
        lines.push(`- [ ] ${tag}${recTag}${item.title}${item.note ? ` — ${item.note}` : ""}`);
        if (item.subtasks?.length) {
          for (const st of item.subtasks) {
            lines.push(`  - [${st.done ? "x" : " "}] ${st.title}`);
          }
        }
      }
    }
    lines.push(``);
    lines.push(`## 已落定归档`);
    for (const group of archivedGroups.value) {
      lines.push(`### ${group.date}`);
      for (const item of group.items) {
        lines.push(`- [x] ${item.title}${item.note ? ` — ${item.note}` : ""}`);
      }
      lines.push(``);
    }
    return lines.join("\n");
  }

  function startIdleWatcher() {
    if (idleInterval) clearInterval(idleInterval);
    let tickCount = 0;
    idleInterval = setInterval(() => {
      const now = Date.now();
      tickCount++;
      if (tickCount % 10 === 0) {
        nowTick.value = now;
      }
      todayKey.value = formatDayKey(now);

      // Check due reminders cleanly (use pure-code synthesized audio + silent OS notification)
      for (const item of todos.value) {
        if (
          !item.completed &&
          item.remindAt &&
          !item.reminded &&
          now >= item.remindAt
        ) {
          item.reminded = true;
          if (settings.soundEnabled) {
            playReminderSound(settings.soundPreset, settings.soundVolume);
          }
          // Always pass silent=true so Windows' harsh default ding never plays
          void bridgeNotify("落定提醒", item.title, true);
          scheduleSave();
        }
      }

      // Update wall-clock accurate Pomodoro Focus timer
      if (focusSession.status === "running" && focusEndAt !== null) {
        const remain = Math.max(0, Math.ceil((focusEndAt - now) / 1000));
        focusSession.remainingSec = remain;
        if (remain <= 0) {
          focusEndAt = null;
          focusSession.status = "completed";
          if (settings.soundEnabled) {
            playFocusCompleteSound(settings.soundPreset, settings.soundVolume);
          }
          const body = focusSession.todoId
            ? `「${focusSession.todoTitle}」专注已完成，点击决定是否落定`
            : `本轮 ${Math.round(focusSession.durationSec / 60)} 分钟专注已完成，稍作歇息`;
          void bridgeNotify("专注圆满 · 落定", body, true);
          // Gently bring back window if currently collapsed into ball/bar so user can settle immediately
          if (windowMode.value === "ball" || windowMode.value === "bar") {
            void expandFromMini(false);
          }
        }
      }

      if (
        !settings.idleEnabled ||
        idlePausedTemporarily.value ||
        settingsOpen.value ||
        isImeComposing.value ||
        windowMode.value === "ball" ||
        windowMode.value === "bar"
      ) {
        lastInteractionAt = now;
        idleRemainingSec.value = settings.idleSeconds;
        return;
      }

      const elapsedSec = Math.floor((now - lastInteractionAt) / 1000);
      const remain = Math.max(0, settings.idleSeconds - elapsedSec);
      idleRemainingSec.value = remain;

      if (elapsedSec >= settings.idleSeconds) {
        void collapseToMini();
      }
    }, 500);
  }

  async function initStore() {
    if (initialized) return;
    initialized = true;

    try {
      const raw = await bridgeLoadData();
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<PersistedStoreData>;
        if (Array.isArray(parsed.todos)) {
          todos.value = parsed.todos;
        } else {
          todos.value = createSeedTodos();
        }
        if (parsed.settings) {
          Object.assign(settings, DEFAULT_SETTINGS, parsed.settings);
          // Migrate v1 default ("compact") to v2 ("last") so clicking ball/bar returns to original window & position
          if ((parsed.version ?? 1) < 2 && parsed.settings.expandTarget === "compact") {
            settings.expandTarget = "last";
          }
        }
      } else {
        todos.value = createSeedTodos();
      }
    } catch {
      todos.value = createSeedTodos();
    }

    // Carry forward uncompleted tasks seamlessly across days
    todayKey.value = formatDayKey();
    isLoaded.value = true;
    idleRemainingSec.value = settings.idleSeconds;

    storageDir.value = await bridgeGetStorageDirectory();
    autoLaunch.value = await bridgeGetAutoLaunch();
    gpuStatus.value = await bridgeGetGpuStatus();
    await bridgeSetAlwaysOnTop(settings.alwaysOnTop);
    if (settings.globalShortcut) {
      await applyShortcut(settings.globalShortcut);
    }

    bridgeOnMaximizeChanged((flag) => {
      isMaximized.value = flag;
    });

    await bridgeOnModeChanged((payload) => {
      if (windowMode.value === "main" || windowMode.value === "compact") {
        lastExpandedMode.value = windowMode.value;
      }
      if (payload.mode === "ball" || payload.mode === "bar") {
        lastCollapsedAt.value = Date.now();
      } else {
        markInteraction();
      }
      windowMode.value = payload.mode;
      barEdge.value = payload.barEdge;
      if (payload.focusInput) {
        focusInputTick.value++;
      }
    });

    await bridgeOnFocusQuickInput(() => {
      markInteraction();
      focusInputTick.value++;
    });

    const activityEvents: (keyof WindowEventMap)[] = [
      "pointermove",
      "pointerdown",
      "keydown",
      "wheel",
      "touchstart",
    ];
    for (const evt of activityEvents) {
      window.addEventListener(evt, () => markInteraction(), { passive: true });
    }

    // Pressing Esc when not typing collapses smoothly into mini floating form
    window.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (settingsOpen.value) {
        settingsOpen.value = false;
        return;
      }
      if (windowMode.value === "ball" || windowMode.value === "bar") return;
      const active = document.activeElement as HTMLElement | null;
      if (
        active &&
        (active.tagName === "INPUT" || active.tagName === "TEXTAREA") &&
        (active as HTMLInputElement).value.trim().length > 0
      ) {
        return;
      }
      void collapseToMini();
    });

    watch(
      () => [
        pendingTodos.value.length,
        todaySettledTodos.value.length,
        focusSession.status,
        Math.floor(focusSession.remainingSec / 10),
      ],
      ([pending, done]) => {
        const pCount = Number(pending);
        const dCount = Number(done);
        let tip: string;
        if (focusSession.status === "running") {
          tip = `落定 · 专注中 ${formatFocusMMSS(focusSession.remainingSec)} — ${focusSession.todoTitle}`;
        } else if (focusSession.status === "paused") {
          tip = `落定 · 专注已暂停 (${formatFocusMMSS(focusSession.remainingSec)}) — ${focusSession.todoTitle}`;
        } else if (focusSession.status === "completed") {
          tip = `落定 · 本轮专注已完成 — ${focusSession.todoTitle}`;
        } else {
          tip =
            pCount > 0
              ? `落定 (Settled) · ${pCount} 项待落定，今日已落定 ${dCount} 项`
              : `落定 (Settled) · 今日诸事皆已落定 (${dCount})`;
        }
        const winTitle =
          pCount > 0 ? `落定 · ${pCount} 项待定` : `落定 · 诸事已定`;
        void bridgeSetTrayTooltip(tip);
        void bridgeSetWindowTitle(winTitle);
      },
      { immediate: true }
    );

    watch(
      () => ({ ...settings }),
      () => {
        scheduleSave();
      },
      { deep: true }
    );

    startIdleWatcher();
    scheduleSave();
  }

  return {
    todos,
    settings,
    windowMode,
    isMaximized,
    barEdge,
    todayKey,
    isLoaded,
    settingsOpen,
    idlePausedTemporarily,
    idleRemainingSec,
    storageDir,
    autoLaunch,
    gpuStatus,
    shortcutStatus,
    settlingIds,
    lastCollapsedAt,
    focusInputTick,
    isImeComposing,
    nowTick,
    lastDeletedTodo,
    statusToast,
    focusSession,
    focusProgress,
    focusFormatted,
    pendingTodos,
    urgentPendingTodos,
    todaySettledTodos,
    archivedGroups,
    todayTotalCount,
    todayProgress,
    hasUrgentPending,
    initStore,
    markInteraction,
    showStatusToast,
    switchMode,
    collapseToMini,
    expandFromMini,
    addTodo,
    toggleSettleTodo,
    updateTodo,
    cycleUrgency,
    cycleRecurrence,
    addSubtask,
    toggleSubtask,
    removeSubtask,
    removeTodo,
    undoDeleteTodo,
    clearTodaySettled,
    reorderPendingTodos,
    applyShortcut,
    toggleAlwaysOnTop,
    toggleAutoLaunch,
    updateGpuConfig,
    relaunchApp,
    createDesktopShortcut,
    openStorageDirectory,
    importFromJson,
    exportAsMarkdown,
    startFocus,
    pauseFocus,
    resumeFocus,
    togglePauseFocus,
    stopFocus,
    completeFocusAndSettle,
    previewSound,
  };
}
