<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import {
  Archive,
  Check,
  CheckCircle2,
  CircleDot,
  Clock,
  Copy,
  Droplets,
  Flame,
  ListTodo,
  Maximize2,
  Minimize2,
  Minus,
  Moon,
  PanelRightClose,
  Pause,
  Pin,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Search,
  Settings,
  Sparkles,
  Square,
  Sun,
  Timer,
  Trash2,
  X,
} from "lucide-vue-next";
import appIconUrl from "../assets/app-icon.png";
import type { RecurrenceRule, ThemePreference, UrgencyLevel } from "../types";
import { useSettledStore } from "../composables/useSettledStore";
import {
  resetGlassPointerVars,
  updateGlassPointerVars,
} from "../composables/useGlassPointer";
import {
  bridgeHideToTray,
  bridgeMinimizeWindow,
  bridgeToggleMaximize,
  startPointerWindowDrag,
  startPointerWindowResize,
} from "../utils/desktopBridge";
import {
  formatHumanRemindTime,
  formatRecurrenceLabel,
  getHumanPeriodGreeting,
  parseHumanTimeFromText,
  parseRecurrenceFromText,
} from "../utils/humanTime";
import GlassButton from "./GlassButton.vue";
import GlassSegmented, { type SegmentOption } from "./GlassSegmented.vue";
import GlassSlider from "./GlassSlider.vue";
import TimePickerPopover from "./TimePickerPopover.vue";
import TodoListView from "./TodoListView.vue";

const store = useSettledStore();

type NavTab = "today" | "urgent" | "archive";

const activeTab = ref<NavTab>("today");
const draftTitle = ref("");
const draftNote = ref("");
const draftRemindAt = ref<number | null>(null);
const draftRecurrence = ref<RecurrenceRule>("none");
const ignoredAutoTimeText = ref("");
const ignoredAutoRecText = ref("");
const showComposerTimePicker = ref(false);
const showNoteInput = ref(false);
const draftUrgency = ref<UrgencyLevel>("normal");
const justAdded = ref(false);
const archiveQuery = ref("");
const showOpacityPopover = ref(false);
const mainInputRef = ref<HTMLInputElement | null>(null);

const detectedRecurrence = computed(() => {
  if (draftRecurrence.value !== "none") return null;
  const parsed = parseRecurrenceFromText(draftTitle.value);
  if (parsed && parsed.matchedText === ignoredAutoRecText.value) return null;
  return parsed;
});

const effectiveDraftRecurrence = computed<RecurrenceRule>(() =>
  draftRecurrence.value !== "none"
    ? draftRecurrence.value
    : detectedRecurrence.value?.rule ?? "none"
);

const detectedTime = computed(() => {
  if (draftRemindAt.value !== null) return null;
  const parsed = parseHumanTimeFromText(draftTitle.value, store.nowTick.value);
  if (parsed && parsed.matchedText === ignoredAutoTimeText.value) return null;
  return parsed;
});

const activeDraftRemindLabel = computed(() => {
  if (draftRemindAt.value !== null) {
    return formatHumanRemindTime(draftRemindAt.value, store.nowTick.value).text;
  }
  return detectedTime.value?.humanLabel ?? "";
});

const humanGreeting = computed(() =>
  getHumanPeriodGreeting(store.nowTick.value)
);

const urgencyOptions: SegmentOption<UrgencyLevel>[] = [
  { label: "日常", value: "normal", tone: "default" },
  { label: "重要", value: "important", tone: "important" },
  { label: "加急", value: "urgent", tone: "urgent" },
];

const navIndex = computed(() => {
  if (activeTab.value === "today") return 0;
  if (activeTab.value === "urgent") return 1;
  return 2;
});

watch(
  () => store.focusInputTick.value,
  async () => {
    activeTab.value = "today";
    await nextTick();
    mainInputRef.value?.focus();
  }
);

const weekdayLabel = computed(() => {
  const days = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  const now = new Date();
  return `${now.getMonth() + 1}月${now.getDate()}日 · ${days[now.getDay()]}`;
});

const progressPercent = computed(() =>
  Math.round(store.todayProgress.value * 100)
);

const filteredArchives = computed(() => {
  const q = archiveQuery.value.trim().toLowerCase();
  if (!q) return store.archivedGroups.value;
  return store.archivedGroups.value
    .map((group) => ({
      date: group.date,
      items: group.items.filter(
        (i) =>
          i.title.toLowerCase().includes(q) || i.note.toLowerCase().includes(q)
      ),
    }))
    .filter((g) => g.items.length > 0);
});

function handleCreateTodo() {
  if (!draftTitle.value.trim()) return;
  let finalTitle = draftTitle.value.trim();
  let finalRemind = draftRemindAt.value;
  let finalRecurrence = draftRecurrence.value;

  if (finalRecurrence === "none" && detectedRecurrence.value) {
    finalRecurrence = detectedRecurrence.value.rule;
    finalTitle = detectedRecurrence.value.cleanedTitle;
  }

  if (finalRemind === null) {
    const parsedTime = parseHumanTimeFromText(finalTitle, store.nowTick.value);
    if (parsedTime && parsedTime.matchedText !== ignoredAutoTimeText.value) {
      finalRemind = parsedTime.remindAt;
      finalTitle = parsedTime.cleanedTitle;
    }
  }

  store.addTodo(
    finalTitle,
    draftUrgency.value,
    draftNote.value,
    finalRemind,
    finalRecurrence
  );
  draftTitle.value = "";
  draftNote.value = "";
  draftRemindAt.value = null;
  draftRecurrence.value = "none";
  ignoredAutoTimeText.value = "";
  ignoredAutoRecText.value = "";
  showComposerTimePicker.value = false;
  draftUrgency.value = "normal";
  justAdded.value = true;
  setTimeout(() => {
    justAdded.value = false;
  }, 680);
}

function cycleDraftRecurrence() {
  const order: RecurrenceRule[] = ["none", "daily", "weekdays", "weekly"];
  const cur = effectiveDraftRecurrence.value;
  const next = order[(order.indexOf(cur) + 1) % order.length];
  draftRecurrence.value = next;
  if (next === "none" && detectedRecurrence.value) {
    ignoredAutoRecText.value = detectedRecurrence.value.matchedText;
  }
}

function clearDraftRecurrence() {
  if (draftRecurrence.value !== "none") {
    draftRecurrence.value = "none";
  } else if (detectedRecurrence.value) {
    ignoredAutoRecText.value = detectedRecurrence.value.matchedText;
  }
}

function clearDraftRemind() {
  if (draftRemindAt.value !== null) {
    draftRemindAt.value = null;
  } else if (detectedTime.value) {
    ignoredAutoTimeText.value = detectedTime.value.matchedText;
  }
}

const themeOrder: ThemePreference[] = ["light", "glass", "dark", "glass-dark"];
const themeLabelMap: Record<ThemePreference, string> = {
  light: "宣纸白",
  glass: "流光玻璃",
  dark: "墨石黑",
  "glass-dark": "曜石玻璃",
  system: "跟随系统",
};

const currentThemeLabel = computed(
  () => themeLabelMap[store.settings.theme] ?? "宣纸白"
);

function cycleTheme() {
  const idx = themeOrder.indexOf(store.settings.theme);
  const next = themeOrder[(idx + 1) % themeOrder.length];
  store.settings.theme = next;
  store.showStatusToast(`已切换主题：${themeLabelMap[next]}`, 1800);
}

let lastHeaderDragAt = 0;

function onHeaderPointerDown(e: PointerEvent) {
  if (store.settingsOpen.value) return;
  startPointerWindowDrag(e, {
    threshold: 4,
    ignoreSelector: "button, input, textarea, .window-controls, .popover-anchor",
    onDragStart: () => {
      lastHeaderDragAt = Date.now();
    },
    onDragEnd: () => {
      lastHeaderDragAt = Date.now();
    },
  });
}

function onTitlebarDoubleClick(e: MouseEvent) {
  if (Date.now() - lastHeaderDragAt < 500) return;
  const el = e.target as HTMLElement;
  if (el.closest("button") || el.closest("input") || el.closest(".window-controls")) return;
  void bridgeToggleMaximize();
}

function toggleIdlePauseMain() {
  store.idlePausedTemporarily.value = !store.idlePausedTemporarily.value;
  store.showStatusToast(
    store.idlePausedTemporarily.value ? "已锁定常驻，暂停自动收起" : "已恢复闲置自动收起",
    1800
  );
}

async function copyTodayDailyReport() {
  const done = store.todaySettledTodos.value;
  const pending = store.pendingTodos.value;
  const lines: string[] = [
    `【落定今日日报 · ${store.todayKey.value}】`,
    ``,
    `已完成 (${done.length})：`,
  ];
  if (done.length === 0) {
    lines.push("- 暂无已完成项");
  } else {
    done.forEach((item, i) => {
      lines.push(`${i + 1}. ${item.title}${item.note ? `（${item.note}）` : ""}`);
    });
  }
  if (pending.length > 0) {
    lines.push(``);
    lines.push(`进行中 / 待推进 (${pending.length})：`);
    pending.forEach((item, i) => {
      lines.push(`${i + 1}. ${item.title}`);
    });
  }
  try {
    await navigator.clipboard.writeText(lines.join("\n"));
    store.showStatusToast("已复制今日日报到剪贴板", 2200);
  } catch {
    store.showStatusToast("复制失败，请检查剪贴板权限", 2200);
  }
}

function onMainKeydown(e: KeyboardEvent) {
  if (store.settingsOpen.value) return;
  const active = document.activeElement as HTMLElement | null;
  const inInput =
    active &&
    (active.tagName === "INPUT" ||
      active.tagName === "TEXTAREA" ||
      active.isContentEditable);

  if ((e.ctrlKey && e.key.toLowerCase() === "n") || (!inInput && e.key === "/")) {
    e.preventDefault();
    activeTab.value = "today";
    void nextTick(() => mainInputRef.value?.focus());
  }
}

onMounted(() => {
  window.addEventListener("keydown", onMainKeydown);
});

onBeforeUnmount(() => {
  window.removeEventListener("keydown", onMainKeydown);
});
</script>

<template>
  <div
    class="main-stage"
    :class="{ 'is-maximized': store.isMaximized.value }"
    @click="
      showOpacityPopover = false;
      showComposerTimePicker = false;
    "
  >
    <div
      class="main-window"
      :style="{
        backgroundColor: `rgba(var(--bg-rgb), calc(${store.settings.opacity} * var(--glass-alpha-scale, 1)))`,
      }"
    >
      <!-- Left Sidebar -->
      <aside
        class="sidebar"
        :style="{
          backgroundColor: `rgba(var(--bg-sidebar-rgb), calc(${Math.min(
            1,
            store.settings.opacity * 0.9
          )} * var(--glass-alpha-scale, 1)))`,
        }"
      >
        <div class="sidebar-top">
          <div
            class="brand-row"
            title="按住拖动窗口位置"
            @pointerdown="onHeaderPointerDown"
            @dblclick="onTitlebarDoubleClick"
          >
            <img :src="appIconUrl" alt="落定" class="brand-icon-img" />
            <div>
              <div class="brand-cn">落定</div>
              <div class="brand-en">SETTLED</div>
            </div>
          </div>

          <div class="date-card">
            <div class="clock-hero">
              <span class="clock-time">{{ humanGreeting.clock }}</span>
              <span class="clock-period">{{ humanGreeting.period }}</span>
            </div>
            <div class="date-row">
              <span class="date-text">{{ weekdayLabel }}</span>
              <span class="progress-text">
                已定 {{ store.todaySettledTodos.value.length }}/{{
                  store.todayTotalCount.value
                }}
              </span>
            </div>
            <div class="progress-bar">
              <div
                class="progress-fill"
                :style="{ width: `${progressPercent}%` }"
              />
            </div>
            <div class="calm-motto">{{ humanGreeting.motto }}</div>
            <button
              type="button"
              class="sidebar-focus-btn"
              :class="{ active: store.focusSession.status !== 'idle' }"
              :title="
                store.focusSession.status === 'idle'
                  ? `一键开启 ${store.settings.focusMinutes} 分钟番茄专注`
                  : '点击暂停或继续当前专注'
              "
              @click="
                store.focusSession.status === 'idle'
                  ? store.startFocus(null)
                  : store.focusSession.status === 'completed'
                  ? store.startFocus(null)
                  : store.togglePauseFocus()
              "
            >
              <Timer :size="12" />
              <span v-if="store.focusSession.status === 'idle'">
                番茄专注 · {{ store.settings.focusMinutes }} 分钟
              </span>
              <span v-else-if="store.focusSession.status === 'completed'">
                专注圆满 · 再来一轮
              </span>
              <span v-else class="focus-mono">
                {{
                  store.focusSession.status === "paused" ? "已暂停" : "专注中"
                }}
                {{ store.focusFormatted.value }}
              </span>
            </button>
          </div>
        </div>

        <!-- Sidebar Navigation with sliding Liquid Glass lens ("Travel" verb) -->
        <nav class="nav-list">
          <div
            class="nav-glass-lens"
            :style="{ transform: `translateY(${navIndex * 43}px)` }"
            aria-hidden="true"
          />

          <button
            class="nav-item"
            :class="{ active: activeTab === 'today' }"
            @pointermove="updateGlassPointerVars"
            @pointerleave="resetGlassPointerVars"
            @click="activeTab = 'today'"
          >
            <ListTodo :size="16" />
            <span>今日待办</span>
            <span v-if="store.pendingTodos.value.length" class="nav-count">
              {{ store.pendingTodos.value.length }}
            </span>
          </button>

          <button
            class="nav-item"
            :class="{ active: activeTab === 'urgent' }"
            @pointermove="updateGlassPointerVars"
            @pointerleave="resetGlassPointerVars"
            @click="activeTab = 'urgent'"
          >
            <Flame :size="16" />
            <span>重点加急</span>
            <span
              v-if="store.urgentPendingTodos.value.length"
              class="nav-count urgent"
            >
              {{ store.urgentPendingTodos.value.length }}
            </span>
          </button>

          <button
            class="nav-item"
            :class="{ active: activeTab === 'archive' }"
            @pointermove="updateGlassPointerVars"
            @pointerleave="resetGlassPointerVars"
            @click="activeTab = 'archive'"
          >
            <Archive :size="16" />
            <span>落定归档</span>
          </button>
        </nav>

        <!-- Bottom Morph Quick Panel -->
        <div class="morph-panel">
          <div class="morph-status">
            <span
              class="status-dot"
              :class="{
                paused:
                  !store.settings.idleEnabled ||
                  store.idlePausedTemporarily.value,
              }"
            />
            <span v-if="!store.settings.idleEnabled">闲置自动收起已关</span>
            <span v-else-if="store.idlePausedTemporarily.value">当前已锁定常驻</span>
            <span v-else>
              静置 {{ store.idleRemainingSec.value }}s →
              {{ store.settings.miniForm === "ball" ? "悬浮球" : "贴边条" }}
            </span>
          </div>

          <div class="morph-buttons">
            <GlassButton
              class="morph-lg-btn"
              size="xs"
              title="切换为紧凑桌面悬浮清单"
              @click="store.switchMode('compact')"
            >
              <div class="morph-stack">
                <PanelRightClose :size="13" />
                <span>悬浮窗</span>
              </div>
            </GlassButton>

            <GlassButton
              class="morph-lg-btn"
              size="xs"
              :active="store.settings.miniForm === 'ball'"
              title="立即收起为桌面悬浮球"
              @click="
                store.settings.miniForm = 'ball';
                store.switchMode('ball');
              "
            >
              <div class="morph-stack">
                <CircleDot :size="13" />
                <span>悬浮球</span>
              </div>
            </GlassButton>

            <GlassButton
              class="morph-lg-btn"
              size="xs"
              :active="store.settings.miniForm === 'bar'"
              title="立即收起为贴边悬浮条"
              @click="
                store.settings.miniForm = 'bar';
                store.switchMode('bar');
              "
            >
              <div class="morph-stack">
                <span class="bar-glyph" />
                <span>贴边条</span>
              </div>
            </GlassButton>
          </div>
        </div>
      </aside>

      <!-- Right Workspace Content -->
      <main class="workspace">
        <!-- Draggable Custom Window Header (120Hz Native OS Cursor Drag; works even when maximized) -->
        <header
          class="workspace-header"
          @pointerdown="onHeaderPointerDown"
          @dblclick="onTitlebarDoubleClick"
        >
          <div class="view-heading">
            <h2 class="view-title">
              {{
                activeTab === "today"
                  ? "今日待办"
                  : activeTab === "urgent"
                  ? "重点与加急"
                  : "已落定归档"
              }}
            </h2>
            <span class="shortcut-hint">
              全局唤起 {{ store.settings.globalShortcut || "未设置" }}
            </span>
          </div>

          <div class="window-controls">
            <button
              class="icon-btn"
              :class="{ active: store.idlePausedTemporarily.value }"
              :title="
                store.idlePausedTemporarily.value
                  ? '已暂停自动收起（点击恢复）'
                  : '点击临时锁定窗口，暂停自动收起'
              "
              @pointermove="updateGlassPointerVars"
              @pointerleave="resetGlassPointerVars"
              @click="toggleIdlePauseMain"
            >
              <Pause v-if="!store.idlePausedTemporarily.value" :size="14" />
              <Play v-else :size="14" />
            </button>

            <button
              class="icon-btn"
              :class="{ active: store.settings.alwaysOnTop }"
              title="窗口始终置顶"
              @pointermove="updateGlassPointerVars"
              @pointerleave="resetGlassPointerVars"
              @click="store.toggleAlwaysOnTop()"
            >
              <Pin :size="14" />
            </button>

            <div class="popover-anchor" @click.stop>
              <button
                class="icon-btn"
                :class="{ active: showOpacityPopover }"
                title="调节窗口透明度"
                @pointermove="updateGlassPointerVars"
                @pointerleave="resetGlassPointerVars"
                @click="showOpacityPopover = !showOpacityPopover"
              >
                <Droplets :size="14" />
              </button>
              <div v-if="showOpacityPopover" class="opacity-popover">
                <span>透明度 {{ Math.round(store.settings.opacity * 100) }}%</span>
                <GlassSlider
                  v-model="store.settings.opacity"
                  :min="0.58"
                  :max="1"
                  :step="0.02"
                />
              </div>
            </div>

            <button
              class="icon-btn"
              :title="`当前主题：${currentThemeLabel}（点击切换 宣纸白 / 流光玻璃 / 墨石黑 / 曜石玻璃）`"
              @pointermove="updateGlassPointerVars"
              @pointerleave="resetGlassPointerVars"
              @click="cycleTheme"
            >
              <Sparkles
                v-if="
                  store.settings.theme === 'glass' ||
                  store.settings.theme === 'glass-dark'
                "
                :size="14"
              />
              <Sun v-else-if="store.settings.theme === 'dark'" :size="14" />
              <Moon v-else :size="14" />
            </button>

            <button
              class="icon-btn"
              title="偏好设置"
              @pointermove="updateGlassPointerVars"
              @pointerleave="resetGlassPointerVars"
              @click="store.settingsOpen.value = true"
            >
              <Settings :size="14" />
            </button>

            <span class="ctrl-divider" />

            <button
              class="icon-btn"
              title="最小化窗口"
              @pointermove="updateGlassPointerVars"
              @pointerleave="resetGlassPointerVars"
              @click="bridgeMinimizeWindow()"
            >
              <Minus :size="15" />
            </button>

            <button
              class="icon-btn"
              :title="store.isMaximized.value ? '还原窗口大小' : '最大化窗口'"
              @pointermove="updateGlassPointerVars"
              @pointerleave="resetGlassPointerVars"
              @click="bridgeToggleMaximize()"
            >
              <Minimize2 v-if="store.isMaximized.value" :size="13" />
              <Maximize2 v-else :size="13" />
            </button>

            <button
              class="icon-btn danger"
              title="隐藏至系统托盘（右键托盘可退出）"
              @pointermove="updateGlassPointerVars"
              @pointerleave="resetGlassPointerVars"
              @click="bridgeHideToTray()"
            >
              <X :size="15" />
            </button>
          </div>
        </header>

        <!-- Active Pomodoro Focus Capsule Banner -->
        <div
          v-if="store.focusSession.status !== 'idle'"
          class="focus-banner"
          :class="`status-${store.focusSession.status}`"
        >
          <div class="focus-banner-left">
            <Timer :size="15" class="focus-banner-icon" />
            <span class="focus-banner-clock">
              {{
                store.focusSession.status === "completed"
                  ? "00:00"
                  : store.focusFormatted.value
              }}
            </span>
            <span class="focus-banner-title">
              {{
                store.focusSession.status === "completed"
                  ? `专注圆满 · ${store.focusSession.todoTitle}`
                  : store.focusSession.status === "paused"
                  ? `已暂停 · ${store.focusSession.todoTitle}`
                  : `专注中 · ${store.focusSession.todoTitle}`
              }}
            </span>
          </div>

          <div class="focus-banner-actions">
            <template v-if="store.focusSession.status === 'completed'">
              <GlassButton
                v-if="store.focusSession.todoId"
                variant="tinted"
                size="xs"
                @click="store.completeFocusAndSettle()"
              >
                <Check :size="12" />
                <span>落定此项</span>
              </GlassButton>
              <GlassButton
                size="xs"
                @click="
                  store.startFocus(
                    store.todos.value.find(
                      (t) => t.id === store.focusSession.todoId && !t.completed
                    ) || null
                  )
                "
              >
                <RotateCcw :size="11" />
                <span>再来一轮</span>
              </GlassButton>
              <GlassButton size="xs" @click="store.stopFocus()">
                关闭
              </GlassButton>
            </template>

            <template v-else>
              <GlassButton size="xs" @click="store.togglePauseFocus()">
                <Pause
                  v-if="store.focusSession.status === 'running'"
                  :size="11"
                />
                <Play v-else :size="11" />
                <span>{{
                  store.focusSession.status === "running" ? "暂停" : "继续"
                }}</span>
              </GlassButton>
              <GlassButton
                size="xs"
                title="收起为悬浮球实时显示倒计时圆环"
                @click="
                  store.settings.miniForm = 'ball';
                  store.switchMode('ball');
                "
              >
                <CircleDot :size="11" />
                <span>专注球</span>
              </GlassButton>
              <GlassButton
                size="xs"
                variant="vermilion"
                title="结束本次专注"
                @click="store.stopFocus()"
              >
                <Square :size="10" />
                <span>结束</span>
              </GlassButton>
            </template>
          </div>

          <div class="focus-banner-progress">
            <div
              class="focus-banner-progress-fill"
              :style="{ width: `${Math.round(store.focusProgress.value * 100)}%` }"
            />
          </div>
        </div>

        <!-- Today & Urgent Views -->
        <template v-if="activeTab !== 'archive'">
          <!-- Quick Add Composer -->
          <div class="composer-card">
            <div class="composer-main-row">
              <input
                ref="mainInputRef"
                v-model="draftTitle"
                class="composer-input"
                placeholder="试着输入「下午3点半 评审」或「半小时后 喝水」，回车落案…"
                @compositionstart="store.isImeComposing.value = true"
                @compositionend="store.isImeComposing.value = false"
                @keydown.enter="handleCreateTodo"
              />

              <div class="composer-right">
                <div class="popover-anchor" @click.stop>
                  <GlassButton
                    size="icon"
                    :active="Boolean(activeDraftRemindLabel)"
                    title="设定提醒时间（也支持在输入框直接打「下班前 / 15:30 / 半小时后」）"
                    @click="showComposerTimePicker = !showComposerTimePicker"
                  >
                    <Clock :size="14" />
                  </GlassButton>
                  <div v-if="showComposerTimePicker" class="composer-time-pop">
                    <TimePickerPopover
                      :model-value="draftRemindAt"
                      @select="
                        (ts) => {
                          draftRemindAt = ts;
                          showComposerTimePicker = false;
                        }
                      "
                      @close="showComposerTimePicker = false"
                    />
                  </div>
                </div>

                <GlassButton
                  size="icon"
                  :active="effectiveDraftRecurrence !== 'none'"
                  :title="
                    effectiveDraftRecurrence === 'none'
                      ? '设置重复周期（点击切换：每日 / 工作日 / 每周）'
                      : `重复周期：${formatRecurrenceLabel(effectiveDraftRecurrence)}（点击切换）`
                  "
                  @click="cycleDraftRecurrence"
                >
                  <Repeat :size="14" />
                </GlassButton>

                <GlassSegmented
                  v-model="draftUrgency"
                  :options="urgencyOptions"
                  size="xs"
                >
                  <template #option="{ option }">
                    <Sparkles v-if="option.value === 'important'" :size="11" />
                    <Flame v-else-if="option.value === 'urgent'" :size="11" />
                    <span>{{ option.label }}</span>
                  </template>
                </GlassSegmented>

                <GlassButton
                  size="sm"
                  :active="showNoteInput || Boolean(draftNote)"
                  @click="showNoteInput = !showNoteInput"
                >
                  备注
                </GlassButton>

                <GlassButton
                  variant="tinted"
                  size="sm"
                  :merge-pulse="true"
                  :disabled="!draftTitle.trim() && !justAdded"
                  @click="handleCreateTodo"
                >
                  <Check v-if="justAdded" :size="14" />
                  <Plus v-else :size="14" />
                  <span>{{ justAdded ? "已落案" : "添加" }}</span>
                </GlassButton>
              </div>
            </div>

            <div
              v-if="activeDraftRemindLabel || effectiveDraftRecurrence !== 'none'"
              class="smart-time-row"
            >
              <span v-if="activeDraftRemindLabel" class="smart-time-pill">
                <Clock :size="11" />
                <span>
                  {{
                    draftRemindAt !== null
                      ? `已选提醒：${activeDraftRemindLabel}`
                      : `智能识别提醒：${activeDraftRemindLabel}`
                  }}
                </span>
                <button
                  type="button"
                  class="smart-time-clear"
                  title="取消此次提醒"
                  @click="clearDraftRemind"
                >
                  <X :size="10" />
                </button>
              </span>

              <span
                v-if="effectiveDraftRecurrence !== 'none'"
                class="smart-time-pill recurrence-pill"
              >
                <Repeat :size="11" />
                <span>
                  重复：{{ formatRecurrenceLabel(effectiveDraftRecurrence) }}
                </span>
                <button
                  type="button"
                  class="smart-time-clear"
                  title="取消重复周期"
                  @click="clearDraftRecurrence"
                >
                  <X :size="10" />
                </button>
              </span>
            </div>

            <input
              v-if="showNoteInput"
              v-model="draftNote"
              class="composer-note-input"
              placeholder="补充细节备注（可选）…"
              @compositionstart="store.isImeComposing.value = true"
              @compositionend="store.isImeComposing.value = false"
              @keydown.enter="handleCreateTodo"
            />
          </div>

          <TodoListView
            v-if="activeTab === 'today'"
            :items="store.pendingTodos.value"
            :settled-items="store.todaySettledTodos.value"
            :allow-reorder="true"
            empty-text="今日待办皆已落定，心安事圆"
          />

          <TodoListView
            v-else
            :items="store.urgentPendingTodos.value"
            :settled-items="[]"
            :allow-reorder="false"
            empty-text="当前没有重要或加急事项"
          />
        </template>

        <!-- Archive Timeline View -->
        <div v-else class="archive-container">
          <div class="archive-toolbar">
            <div class="archive-search">
              <Search :size="14" class="search-icon" />
              <input
                v-model="archiveQuery"
                placeholder="检索已落定的历史事项…"
              />
            </div>

            <GlassButton
              size="sm"
              :merge-pulse="true"
              title="一键复制今日已完成与待推进事项日报"
              @click="copyTodayDailyReport"
            >
              <Copy :size="13" />
              <span>复制今日日报</span>
            </GlassButton>
          </div>

          <div v-if="filteredArchives.length === 0" class="archive-empty">
            暂无已落定归档记录
          </div>

          <div v-else class="archive-timeline">
            <div
              v-for="group in filteredArchives"
              :key="group.date"
              class="archive-day-group"
            >
              <div class="archive-day-title">
                <span>{{ group.date }}</span>
                <span class="day-count">{{ group.items.length }} 项落定</span>
              </div>

              <div class="archive-items">
                <div
                  v-for="item in group.items"
                  :key="item.id"
                  class="archive-item"
                >
                  <CheckCircle2 :size="15" class="archive-check-icon" />
                  <div class="archive-item-body">
                    <div class="archive-item-title">
                      {{ item.title }}
                      <span
                        v-if="item.recurrence && item.recurrence !== 'none'"
                        class="archive-meta-chip"
                      >
                        ↻ {{ formatRecurrenceLabel(item.recurrence) }}
                      </span>
                      <span
                        v-if="item.subtasks?.length"
                        class="archive-meta-chip"
                      >
                        {{ item.subtasks.filter((s) => s.done).length }}/{{
                          item.subtasks.length
                        }}
                        子步骤
                      </span>
                    </div>
                    <div v-if="item.note" class="archive-item-note">
                      {{ item.note }}
                    </div>
                  </div>
                  <div class="archive-item-actions">
                    <button
                      class="icon-btn"
                      title="撤回至待办清单"
                      @click="store.toggleSettleTodo(item.id)"
                    >
                      <RotateCcw :size="13" />
                    </button>
                    <button
                      class="icon-btn danger"
                      title="永久删除"
                      @click="store.removeTodo(item.id)"
                    >
                      <Trash2 :size="13" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      <!-- Multi-edge & corner smooth GPU-paced resize handles -->
      <template v-if="!store.isMaximized.value">
        <div
          class="resize-edge-e"
          title="拖拽调整窗口宽度"
          @pointerdown="(e) => startPointerWindowResize(e, 'e')"
        />
        <div
          class="resize-edge-s"
          title="拖拽调整窗口高度"
          @pointerdown="(e) => startPointerWindowResize(e, 's')"
        />
        <div
          class="resize-corner"
          title="拖拽调整窗口大小"
          @pointerdown="(e) => startPointerWindowResize(e, 'se')"
        />
      </template>
    </div>
  </div>
</template>

<style scoped>
.main-stage {
  width: 100vw;
  height: 100vh;
  padding: 18px;
  background: transparent;
}

.main-stage.is-maximized {
  padding: 0;
}

.main-stage.is-maximized .main-window {
  border-radius: 0;
  border: none;
  box-shadow: none;
}

.main-window {
  position: relative;
  width: 100%;
  height: 100%;
  border-radius: 18px;
  backdrop-filter: blur(24px) saturate(145%);
  border: 1px solid var(--border-strong);
  box-shadow: var(--lg-specular-rim), var(--shadow-window);
  display: flex;
  overflow: hidden;
}

.resize-edge-e {
  position: absolute;
  top: 18px;
  right: 0;
  bottom: 18px;
  width: 7px;
  cursor: ew-resize;
  z-index: 34;
}

.resize-edge-s {
  position: absolute;
  left: 18px;
  right: 18px;
  bottom: 0;
  height: 7px;
  cursor: ns-resize;
  z-index: 34;
}

.resize-corner {
  position: absolute;
  right: 1px;
  bottom: 1px;
  width: 18px;
  height: 18px;
  cursor: nwse-resize;
  z-index: 36;
}

.resize-corner::after {
  content: "";
  position: absolute;
  right: 5px;
  bottom: 5px;
  width: 6px;
  height: 6px;
  border-right: 1.5px solid var(--ink-muted);
  border-bottom: 1.5px solid var(--ink-muted);
  border-radius: 0 0 2px 0;
  opacity: 0.32;
  transition: opacity 0.16s ease;
}

.resize-corner:hover::after {
  opacity: 0.85;
}

.sidebar {
  width: 222px;
  flex-shrink: 0;
  border-right: 1px solid var(--border-subtle);
  padding: 16px 13px 13px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
}

.sidebar-top {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.drag-region {
  -webkit-app-region: drag;
}

.window-controls,
.window-controls *,
.popover-anchor,
.popover-anchor * {
  -webkit-app-region: no-drag;
}

.clock-hero {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 4px;
}

.clock-time {
  font-size: 22px;
  font-weight: 700;
  letter-spacing: -0.5px;
  font-variant-numeric: tabular-nums;
  color: var(--ink-primary);
}

.clock-period {
  font-size: 11px;
  font-weight: 600;
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--jade-soft);
  color: var(--jade);
}

.composer-time-pop {
  position: absolute;
  top: 34px;
  right: 0;
  z-index: 40;
}

.smart-time-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.smart-time-pill.recurrence-pill {
  background: var(--ochre-soft);
  color: var(--ochre);
  border-color: color-mix(in srgb, var(--ochre) 30%, transparent);
}

.smart-time-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  font-weight: 500;
  padding: 3px 9px;
  border-radius: 999px;
  background: var(--jade-soft);
  color: var(--jade);
  border: 1px solid color-mix(in srgb, var(--jade) 28%, transparent);
}

.smart-time-clear {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 15px;
  height: 15px;
  border-radius: 50%;
  border: none;
  background: rgba(0, 0, 0, 0.08);
  color: inherit;
  cursor: pointer;
  padding: 0;
}

.brand-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 3px;
  cursor: move;
}

.brand-icon-img {
  width: 38px;
  height: 38px;
  border-radius: 10px;
  filter: drop-shadow(0 4px 10px rgba(0, 0, 0, 0.22));
  transition: transform 0.32s var(--spring-bouncy);
}

.brand-row:hover .brand-icon-img {
  transform: scale(1.06) rotate(-2deg);
}

.brand-cn {
  font-size: 16px;
  font-weight: 700;
  letter-spacing: 1.5px;
}

.brand-en {
  font-size: 9.5px;
  letter-spacing: 2px;
  color: var(--ink-muted);
  margin-top: 1px;
}

.date-card {
  padding: 11px 12px;
  border-radius: 13px;
  background: var(--lg-bg);
  border: 1px solid var(--lg-border);
  box-shadow: var(--lg-specular-rim), var(--lg-shadow);
  backdrop-filter: blur(12px) saturate(150%);
}

.date-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  font-weight: 600;
}

.progress-text {
  color: var(--jade);
}

.progress-bar {
  margin: 8px 0 7px;
  height: 5px;
  border-radius: 999px;
  background: var(--border-subtle);
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, var(--jade), color-mix(in srgb, var(--jade) 72%, #8ff0d2 28%));
  border-radius: 999px;
  transition: width 0.42s var(--spring-smooth);
}

.calm-motto {
  font-size: 11px;
  color: var(--ink-muted);
  letter-spacing: 0.4px;
}

.sidebar-focus-btn {
  margin-top: 8px;
  width: 100%;
  height: 28px;
  border-radius: 9999px;
  border: 1px solid var(--lg-border);
  background: var(--lg-bg);
  box-shadow: var(--lg-specular-rim);
  color: var(--ink-secondary);
  font-family: inherit;
  font-size: 11px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  cursor: pointer;
  transition: transform 0.24s var(--spring-bouncy), color 0.16s ease, border-color 0.16s ease, background 0.16s ease;
}

.sidebar-focus-btn:hover {
  transform: translateY(-1px) scale(1.02);
  color: var(--jade);
  border-color: color-mix(in srgb, var(--jade) 42%, transparent);
}

.sidebar-focus-btn.active {
  background: var(--jade-soft);
  border-color: color-mix(in srgb, var(--jade) 44%, transparent);
  color: var(--jade);
}

.focus-mono {
  font-variant-numeric: tabular-nums;
}

.focus-banner {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 12px 10px;
  margin-bottom: 10px;
  border-radius: 13px;
  background: var(--jade-soft);
  border: 1px solid color-mix(in srgb, var(--jade) 36%, transparent);
  box-shadow: var(--lg-specular-rim);
  overflow: hidden;
}

.focus-banner.status-paused {
  background: var(--ochre-soft);
  border-color: color-mix(in srgb, var(--ochre) 38%, transparent);
}

.focus-banner-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1;
}

.focus-banner-icon {
  color: var(--jade);
  flex-shrink: 0;
}

.focus-banner.status-paused .focus-banner-icon,
.focus-banner.status-paused .focus-banner-clock {
  color: var(--ochre);
}

.focus-banner-clock {
  font-size: 15px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--jade);
  flex-shrink: 0;
}

.focus-banner-title {
  font-size: 12px;
  font-weight: 500;
  color: var(--ink-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.focus-banner-actions {
  display: flex;
  align-items: center;
  gap: 5px;
  flex-shrink: 0;
}

.focus-banner-progress {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 2.5px;
  background: rgba(0, 0, 0, 0.06);
}

.focus-banner-progress-fill {
  height: 100%;
  background: var(--jade);
  transition: width 0.5s linear;
}

.focus-banner.status-paused .focus-banner-progress-fill {
  background: var(--ochre);
}

.nav-list {
  position: relative;
  margin-top: 14px;
  margin-bottom: auto;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.nav-glass-lens {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 38px;
  border-radius: 11px;
  background: var(--lg-lens-bg);
  border: 1px solid var(--lg-border-hover);
  box-shadow: var(--lg-lens-shadow);
  backdrop-filter: blur(12px) saturate(160%);
  pointer-events: none;
  z-index: 0;
  transition: transform 0.36s var(--spring-smooth);
}

.nav-item {
  --mx: 50%;
  --my: 50%;
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  height: 38px;
  padding: 0 11px;
  border-radius: 11px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--ink-secondary);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  overflow: hidden;
  transition: color 0.18s ease, transform 0.28s var(--spring-bouncy);
  text-align: left;
}

.nav-item::before {
  content: "";
  position: absolute;
  inset: 0;
  background: radial-gradient(circle 68px at var(--mx) var(--my), var(--lg-caustic-color), transparent 75%);
  opacity: 0;
  transition: opacity 0.2s ease;
  pointer-events: none;
}

.nav-item:hover {
  color: var(--ink-primary);
}

.nav-item:hover::before {
  opacity: 0.65;
}

.nav-item:active {
  transform: scale(0.96);
}

.nav-item.active {
  color: var(--ink-primary);
  font-weight: 600;
}

.nav-count {
  margin-left: auto;
  font-size: 11px;
  font-weight: 700;
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--jade-soft);
  color: var(--jade);
}

.nav-count.urgent {
  background: var(--vermilion-soft);
  color: var(--vermilion);
}

.morph-panel {
  padding: 10px;
  border-radius: 14px;
  background: var(--lg-bg);
  border: 1px solid var(--lg-border);
  box-shadow: var(--lg-specular-rim), var(--lg-shadow);
  display: flex;
  flex-direction: column;
  gap: 9px;
}

.morph-status {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: var(--ink-secondary);
}

.status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--jade);
  box-shadow: 0 0 6px var(--jade);
}

.status-dot.paused {
  background: var(--ochre);
  box-shadow: 0 0 6px var(--ochre);
}

.morph-buttons {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 5px;
}

.morph-lg-btn {
  height: auto !important;
  padding: 7px 2px !important;
  border-radius: 10px !important;
}

.morph-stack {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  font-size: 10.5px;
}

.bar-glyph {
  width: 4px;
  height: 12px;
  border-radius: 2px;
  background: currentColor;
}

.workspace {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  padding: 12px 18px 14px;
}

.workspace-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 12px;
  cursor: move;
}

.view-heading {
  display: flex;
  align-items: baseline;
  gap: 10px;
}

.view-title {
  margin: 0;
  font-size: 17px;
  font-weight: 700;
  letter-spacing: 0.5px;
}

.shortcut-hint {
  font-size: 11px;
  color: var(--ink-muted);
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--lg-track-bg);
  border: 1px solid var(--border-subtle);
}

.window-controls {
  display: flex;
  align-items: center;
  gap: 3px;
}

.ctrl-divider {
  width: 1px;
  height: 14px;
  background: var(--border-subtle);
  margin: 0 4px;
}

.popover-anchor {
  position: relative;
}

.opacity-popover {
  position: absolute;
  top: 36px;
  right: 0;
  width: 184px;
  padding: 11px 13px;
  border-radius: 13px;
  background: var(--dialog-bg);
  backdrop-filter: blur(20px) saturate(175%);
  border: 1px solid var(--lg-border-hover);
  box-shadow: var(--lg-specular-rim), var(--shadow-window);
  display: flex;
  flex-direction: column;
  gap: 7px;
  font-size: 11.5px;
  z-index: 30;
}

.opacity-popover input {
  width: 100%;
  accent-color: var(--jade);
}

.composer-card {
  padding: 9px 11px;
  border-radius: 14px;
  background: var(--input-bg);
  border: 1px solid var(--lg-border);
  box-shadow: var(--lg-specular-rim), var(--lg-shadow);
  margin-bottom: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;
}

.composer-card:focus-within {
  border-color: color-mix(in srgb, var(--jade) 45%, transparent);
  box-shadow: var(--lg-specular-rim), 0 4px 16px color-mix(in srgb, var(--jade) 14%, transparent);
}

.composer-main-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.composer-input {
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  color: var(--ink-primary);
  font-size: 13.5px;
  outline: none;
}

.composer-input::placeholder {
  color: var(--ink-muted);
}

.composer-right {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.composer-note-input {
  border: none;
  border-top: 1px dashed var(--border-subtle);
  padding-top: 7px;
  background: transparent;
  color: var(--ink-secondary);
  font-size: 12px;
  outline: none;
}

.archive-container {
  flex: 1;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.archive-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
}

.archive-search {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-radius: 12px;
  background: var(--input-bg);
  border: 1px solid var(--lg-border);
  box-shadow: var(--lg-specular-rim);
}

.search-icon {
  color: var(--ink-muted);
}

.archive-search input {
  flex: 1;
  border: none;
  background: transparent;
  color: var(--ink-primary);
  font-size: 13px;
  outline: none;
}

.archive-empty {
  padding: 48px 0;
  text-align: center;
  font-size: 13px;
  color: var(--ink-muted);
}

.archive-timeline {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding-bottom: 12px;
}

.archive-day-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
  font-weight: 700;
  color: var(--ink-secondary);
  margin-bottom: 6px;
}

.day-count {
  font-weight: 500;
  color: var(--jade);
}

.archive-items {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.archive-item {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 9px 11px;
  border-radius: 11px;
  background: var(--card-bg);
  border: 1px solid var(--border-subtle);
}

.archive-check-icon {
  color: var(--jade);
  flex-shrink: 0;
}

.archive-item-body {
  flex: 1;
  min-width: 0;
}

.archive-item-title {
  font-size: 13px;
  color: var(--ink-primary);
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.archive-meta-chip {
  font-size: 10.5px;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--jade-soft);
  color: var(--jade);
  font-weight: 500;
}

.archive-item-note {
  font-size: 11.5px;
  color: var(--ink-muted);
  margin-top: 2px;
}

.archive-item-actions {
  display: flex;
  gap: 2px;
  opacity: 0;
  transition: opacity 0.15s ease;
}

.archive-item:hover .archive-item-actions {
  opacity: 1;
}
</style>
