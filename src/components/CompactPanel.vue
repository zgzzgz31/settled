<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import {
  Check,
  CircleDot,
  Clock,
  Flame,
  Maximize2,
  Minimize2,
  Moon,
  Pause,
  Play,
  Plus,
  Repeat,
  Settings,
  Sparkles,
  Square,
  Sun,
  Timer,
  X,
} from "lucide-vue-next";
import appIconUrl from "../assets/app-icon.png";
import type { MiniForm, ThemePreference, UrgencyLevel } from "../types";
import { useSettledStore } from "../composables/useSettledStore";
import {
  resetGlassPointerVars,
  updateGlassPointerVars,
} from "../composables/useGlassPointer";
import {
  formatHumanRemindTime,
  formatRecurrenceLabel,
  parseHumanTimeFromText,
  parseRecurrenceFromText,
} from "../utils/humanTime";
import {
  startPointerWindowDrag,
  startPointerWindowResize,
} from "../utils/desktopBridge";
import GlassButton from "./GlassButton.vue";
import GlassSegmented, { type SegmentOption } from "./GlassSegmented.vue";
import TimePickerPopover from "./TimePickerPopover.vue";
import TodoListView from "./TodoListView.vue";

const store = useSettledStore();

const draftTitle = ref("");
const draftUrgency = ref<UrgencyLevel>("normal");
const draftRemindAt = ref<number | null>(null);
const showCompactTimePicker = ref(false);
const justAdded = ref(false);
const quickInputRef = ref<HTMLInputElement | null>(null);

const miniFormOptions: SegmentOption<MiniForm>[] = [
  { label: "悬浮球", value: "ball" },
  { label: "贴边条", value: "bar" },
];

const selectedMiniForm = computed({
  get: () => store.settings.miniForm,
  set: (val: MiniForm) => {
    store.settings.miniForm = val;
    void store.switchMode(val);
  },
});

watch(
  () => store.focusInputTick.value,
  async () => {
    await nextTick();
    quickInputRef.value?.focus();
  }
);

const detectedCompactRecurrence = computed(() =>
  parseRecurrenceFromText(draftTitle.value)
);

const detectedCompactTime = computed(() => {
  if (draftRemindAt.value !== null) return null;
  return parseHumanTimeFromText(draftTitle.value, store.nowTick.value);
});

const compactRemindLabel = computed(() => {
  if (draftRemindAt.value !== null) {
    return formatHumanRemindTime(draftRemindAt.value, store.nowTick.value).text;
  }
  return detectedCompactTime.value?.humanLabel ?? "";
});

function submitQuickTodo() {
  if (!draftTitle.value.trim()) return;
  let title = draftTitle.value.trim();
  const rec = detectedCompactRecurrence.value?.rule ?? "none";
  if (detectedCompactRecurrence.value) {
    title = detectedCompactRecurrence.value.cleanedTitle;
  }
  let finalRemind = draftRemindAt.value;
  if (finalRemind === null) {
    const parsedTime = parseHumanTimeFromText(title, store.nowTick.value);
    if (parsedTime) {
      title = parsedTime.cleanedTitle;
      finalRemind = parsedTime.remindAt;
    }
  }
  store.addTodo(title, draftUrgency.value, "", finalRemind, rec);
  draftTitle.value = "";
  draftRemindAt.value = null;
  showCompactTimePicker.value = false;
  draftUrgency.value = "normal";
  justAdded.value = true;
  setTimeout(() => {
    justAdded.value = false;
  }, 560);
}

function toggleIdlePauseCompact() {
  store.idlePausedTemporarily.value = !store.idlePausedTemporarily.value;
  store.showStatusToast(
    store.idlePausedTemporarily.value ? "已锁定常驻，暂停自动收起" : "已恢复闲置自动收起",
    1800
  );
}

function cycleDraftUrgency() {
  const order: UrgencyLevel[] = ["normal", "important", "urgent"];
  const idx = order.indexOf(draftUrgency.value);
  draftUrgency.value = order[(idx + 1) % order.length];
}

const themeOrder: ThemePreference[] = ["light", "glass", "dark", "glass-dark"];
const themeLabelMap: Record<ThemePreference, string> = {
  light: "宣纸白",
  glass: "流光玻璃",
  dark: "墨石黑",
  "glass-dark": "曜石玻璃",
  system: "跟随系统",
};

function toggleThemeQuick() {
  const idx = themeOrder.indexOf(store.settings.theme);
  const next = themeOrder[(idx + 1) % themeOrder.length];
  store.settings.theme = next;
  store.showStatusToast(`已切换主题：${themeLabelMap[next]}`, 1800);
}

function onCompactHeaderPointerDown(e: PointerEvent) {
  if (store.settingsOpen.value) return;
  startPointerWindowDrag(e, {
    threshold: 4,
    ignoreSelector: "button, input, .header-tools",
  });
}
</script>

<template>
  <div class="compact-stage" @click="showCompactTimePicker = false">
    <div
      class="compact-shell"
      :style="{
        backgroundColor: `rgba(var(--bg-rgb), calc(${store.settings.opacity} * var(--glass-alpha-scale, 1)))`,
      }"
    >
      <!-- Draggable Top Bar (120Hz OS Cursor Drag — zero click-swallowing, smooth everywhere) -->
      <header
        class="compact-header"
        @pointerdown="onCompactHeaderPointerDown"
      >
        <div class="brand-cluster">
          <img :src="appIconUrl" alt="落定" class="compact-icon-img" />
          <span class="brand-title">落定</span>
          <span class="count-chip">
            {{ store.pendingTodos.value.length }} 待办
          </span>
        </div>

        <div class="header-tools">
          <button
            class="icon-btn"
            :class="{ active: store.focusSession.status !== 'idle' }"
            :title="
              store.focusSession.status === 'idle'
                ? `一键开启 ${store.settings.focusMinutes} 分钟番茄专注`
                : `番茄专注 ${store.focusFormatted.value}（点击暂停/继续）`
            "
            @pointermove="updateGlassPointerVars"
            @pointerleave="resetGlassPointerVars"
            @click="
              store.focusSession.status === 'idle' ||
              store.focusSession.status === 'completed'
                ? store.startFocus(null)
                : store.togglePauseFocus()
            "
          >
            <Timer :size="13" />
          </button>

          <button
            class="icon-btn"
            :class="{ active: store.idlePausedTemporarily.value }"
            :title="
              store.idlePausedTemporarily.value
                ? '已锁定不自动收起（点击恢复自动收起）'
                : `闲置 ${store.idleRemainingSec.value}s 后收起为${
                    store.settings.miniForm === 'ball' ? '悬浮球' : '贴边条'
                  }`
            "
            @pointermove="updateGlassPointerVars"
            @pointerleave="resetGlassPointerVars"
            @click="toggleIdlePauseCompact"
          >
            <Pause v-if="!store.idlePausedTemporarily.value" :size="13" />
            <Play v-else :size="13" />
          </button>

          <button
            class="icon-btn"
            :title="`切换主题：${themeLabelMap[store.settings.theme] || '宣纸白'}（宣纸白 / 流光玻璃 / 墨石黑 / 曜石玻璃）`"
            @pointermove="updateGlassPointerVars"
            @pointerleave="resetGlassPointerVars"
            @click="toggleThemeQuick"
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
            <Settings :size="13" />
          </button>

          <button
            class="icon-btn"
            title="展开为完整主窗口"
            @pointermove="updateGlassPointerVars"
            @pointerleave="resetGlassPointerVars"
            @click="store.switchMode('main')"
          >
            <Maximize2 :size="14" />
          </button>

          <button
            class="icon-btn"
            :title="`立即收起为${
              store.settings.miniForm === 'ball' ? '悬浮球' : '贴边条'
            }`"
            @pointermove="updateGlassPointerVars"
            @pointerleave="resetGlassPointerVars"
            @click="store.collapseToMini()"
          >
            <Minimize2 :size="14" />
          </button>
        </div>
      </header>

      <!-- Quick Input -->
      <div class="compact-input-box">
        <GlassButton
          size="icon"
          :variant="
            draftUrgency === 'urgent'
              ? 'vermilion'
              : draftUrgency === 'important'
              ? 'ochre'
              : 'subtle'
          "
          :title="`当前优先级：${
            draftUrgency === 'urgent'
              ? '加急'
              : draftUrgency === 'important'
              ? '重要'
              : '日常'
          }（点击切换）`"
          @click="cycleDraftUrgency"
        >
          <Flame v-if="draftUrgency === 'urgent'" :size="13" />
          <Sparkles v-else-if="draftUrgency === 'important'" :size="13" />
          <span v-else class="dot-plain" />
        </GlassButton>

        <input
          ref="quickInputRef"
          v-model="draftTitle"
          class="quick-input"
          placeholder="如「半小时后 喝水」或「18点 复盘」…"
          @compositionstart="store.isImeComposing.value = true"
          @compositionend="store.isImeComposing.value = false"
          @keydown.enter="submitQuickTodo"
        />

        <div class="compact-time-anchor" @click.stop>
          <GlassButton
            size="icon"
            variant="subtle"
            :active="Boolean(compactRemindLabel)"
            title="选择提醒时间"
            @click="showCompactTimePicker = !showCompactTimePicker"
          >
            <Clock :size="13" />
          </GlassButton>
          <div v-if="showCompactTimePicker" class="compact-time-pop">
            <TimePickerPopover
              :model-value="draftRemindAt"
              @select="
                (ts) => {
                  draftRemindAt = ts;
                  showCompactTimePicker = false;
                }
              "
              @close="showCompactTimePicker = false"
            />
          </div>
        </div>

        <GlassButton
          variant="tinted"
          size="icon"
          :merge-pulse="true"
          :disabled="!draftTitle.trim() && !justAdded"
          title="添加待办"
          @click="submitQuickTodo"
        >
          <Check v-if="justAdded" :size="14" />
          <Plus v-else :size="15" />
        </GlassButton>
      </div>

      <div
        v-if="compactRemindLabel || detectedCompactRecurrence"
        class="compact-smart-row"
      >
        <div v-if="compactRemindLabel" class="compact-smart-time">
          <Clock :size="11" />
          <span>提醒：{{ compactRemindLabel }}</span>
          <button
            v-if="draftRemindAt !== null"
            type="button"
            class="compact-chip-clear"
            @click.stop="draftRemindAt = null"
          >
            <X :size="9" />
          </button>
        </div>
        <div v-if="detectedCompactRecurrence" class="compact-smart-time rec">
          <Repeat :size="11" />
          <span>{{ formatRecurrenceLabel(detectedCompactRecurrence.rule) }}</span>
        </div>
      </div>

      <!-- Compact Active Pomodoro Focus Strip -->
      <div
        v-if="store.focusSession.status !== 'idle'"
        class="compact-focus-bar"
        :class="`status-${store.focusSession.status}`"
      >
        <div class="cf-left">
          <Timer :size="12" class="cf-icon" />
          <span class="cf-time">
            {{
              store.focusSession.status === "completed"
                ? "完成"
                : store.focusFormatted.value
            }}
          </span>
          <span class="cf-title">{{ store.focusSession.todoTitle }}</span>
        </div>

        <div class="cf-actions">
          <template v-if="store.focusSession.status === 'completed'">
            <button
              v-if="store.focusSession.todoId"
              type="button"
              class="cf-pill primary"
              @click="store.completeFocusAndSettle()"
            >
              落定
            </button>
            <button
              type="button"
              class="cf-pill"
              @click="store.stopFocus()"
            >
              关闭
            </button>
          </template>
          <template v-else>
            <button
              type="button"
              class="cf-icon-btn"
              :title="store.focusSession.status === 'running' ? '暂停专注' : '继续专注'"
              @click="store.togglePauseFocus()"
            >
              <Pause v-if="store.focusSession.status === 'running'" :size="11" />
              <Play v-else :size="11" />
            </button>
            <button
              type="button"
              class="cf-icon-btn"
              title="收起为专注悬浮球"
              @click="
                store.settings.miniForm = 'ball';
                store.switchMode('ball');
              "
            >
              <CircleDot :size="11" />
            </button>
            <button
              type="button"
              class="cf-icon-btn danger"
              title="结束专注"
              @click="store.stopFocus()"
            >
              <Square :size="10" />
            </button>
          </template>
        </div>

        <div class="cf-progress">
          <div
            class="cf-progress-fill"
            :style="{ width: `${Math.round(store.focusProgress.value * 100)}%` }"
          />
        </div>
      </div>

      <!-- Task List -->
      <TodoListView
        :items="store.pendingTodos.value"
        :settled-items="store.todaySettledTodos.value"
        :compact="true"
      />

      <!-- Subtle Bottom Bar with sliding Liquid Glass mini-mode switcher -->
      <footer class="compact-footer">
        <span class="footer-hint">
          <template v-if="!store.settings.idleEnabled">
            自动收起已关闭
          </template>
          <template v-else-if="store.idlePausedTemporarily.value">
            窗口已锁定常驻
          </template>
          <template v-else>
            静置 {{ store.idleRemainingSec.value }}s →
            {{ store.settings.miniForm === "ball" ? "悬浮球" : "贴边条" }}
          </template>
        </span>

        <GlassSegmented
          v-model="selectedMiniForm"
          :options="miniFormOptions"
          size="xs"
        />
      </footer>

      <div
        class="resize-edge-e"
        title="拖拽调整悬浮窗宽度"
        @pointerdown="(e) => startPointerWindowResize(e, 'e')"
      />
      <div
        class="resize-edge-s"
        title="拖拽调整悬浮窗高度"
        @pointerdown="(e) => startPointerWindowResize(e, 's')"
      />
      <div
        class="resize-corner"
        title="拖拽调整悬浮窗大小"
        @pointerdown="(e) => startPointerWindowResize(e, 'se')"
      />
    </div>
  </div>
</template>

<style scoped>
.compact-stage {
  width: 100vw;
  height: 100vh;
  padding: 16px;
  background: transparent;
}

.compact-shell {
  position: relative;
  width: 100%;
  height: 100%;
  border-radius: 18px;
  backdrop-filter: blur(24px) saturate(145%);
  border: 1px solid var(--border-strong);
  box-shadow: var(--lg-specular-rim), var(--shadow-window);
  display: flex;
  flex-direction: column;
  padding: 10px 12px 9px;
  overflow: hidden;
}

.resize-edge-e {
  position: absolute;
  top: 16px;
  right: 0;
  bottom: 16px;
  width: 6px;
  cursor: ew-resize;
  z-index: 34;
}

.resize-edge-s {
  position: absolute;
  left: 16px;
  right: 16px;
  bottom: 0;
  height: 6px;
  cursor: ns-resize;
  z-index: 34;
}

.resize-corner {
  position: absolute;
  right: 1px;
  bottom: 1px;
  width: 16px;
  height: 16px;
  cursor: nwse-resize;
  z-index: 36;
}

.resize-corner::after {
  content: "";
  position: absolute;
  right: 4px;
  bottom: 4px;
  width: 5px;
  height: 5px;
  border-right: 1.5px solid var(--ink-muted);
  border-bottom: 1.5px solid var(--ink-muted);
  border-radius: 0 0 2px 0;
  opacity: 0.3;
  transition: opacity 0.16s ease;
}

.resize-corner:hover::after {
  opacity: 0.85;
}

.drag-region {
  -webkit-app-region: drag;
}

.header-tools,
.header-tools * {
  -webkit-app-region: no-drag;
}

.compact-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 8px;
  cursor: move;
}

.compact-smart-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  margin: -3px 0 7px 2px;
}

.compact-smart-time {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 10.5px;
  background: var(--jade-soft);
  color: var(--jade);
}

.compact-smart-time.rec {
  background: var(--ochre-soft);
  color: var(--ochre);
}

.compact-time-anchor {
  position: relative;
  flex-shrink: 0;
}

.compact-time-pop {
  position: absolute;
  top: 34px;
  right: 0;
  z-index: 45;
}

.compact-chip-clear {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: none;
  background: rgba(0, 0, 0, 0.1);
  color: inherit;
  cursor: pointer;
  padding: 0;
}

.compact-focus-bar {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 6px 8px 8px;
  margin-bottom: 7px;
  border-radius: 10px;
  background: var(--jade-soft);
  border: 1px solid color-mix(in srgb, var(--jade) 34%, transparent);
  overflow: hidden;
}

.compact-focus-bar.status-paused {
  background: var(--ochre-soft);
  border-color: color-mix(in srgb, var(--ochre) 36%, transparent);
}

.cf-left {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  flex: 1;
}

.cf-icon,
.cf-time {
  color: var(--jade);
  flex-shrink: 0;
}

.compact-focus-bar.status-paused .cf-icon,
.compact-focus-bar.status-paused .cf-time {
  color: var(--ochre);
}

.cf-time {
  font-size: 12.5px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.cf-title {
  font-size: 11px;
  color: var(--ink-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cf-actions {
  display: flex;
  align-items: center;
  gap: 3px;
  flex-shrink: 0;
}

.cf-icon-btn {
  width: 21px;
  height: 21px;
  border-radius: 6px;
  border: none;
  background: rgba(255, 255, 255, 0.22);
  color: var(--ink-primary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  padding: 0;
  transition: transform 0.2s var(--spring-bouncy), background 0.15s ease;
}

.cf-icon-btn:hover {
  transform: scale(1.08);
  background: rgba(255, 255, 255, 0.42);
}

.cf-icon-btn.danger:hover {
  background: var(--vermilion-soft);
  color: var(--vermilion);
}

.cf-pill {
  height: 20px;
  padding: 0 8px;
  border-radius: 999px;
  border: none;
  background: rgba(255, 255, 255, 0.35);
  color: var(--ink-primary);
  font-size: 10.5px;
  font-weight: 600;
  cursor: pointer;
}

.cf-pill.primary {
  background: var(--jade);
  color: #fff;
}

.cf-progress {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 2px;
  background: rgba(0, 0, 0, 0.06);
}

.cf-progress-fill {
  height: 100%;
  background: var(--jade);
  transition: width 0.5s linear;
}

.compact-focus-bar.status-paused .cf-progress-fill {
  background: var(--ochre);
}

.brand-cluster {
  display: flex;
  align-items: center;
  gap: 7px;
}

.compact-icon-img {
  width: 24px;
  height: 24px;
  border-radius: 7px;
  filter: drop-shadow(0 2px 6px rgba(0, 0, 0, 0.2));
}

.brand-title {
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 1px;
}

.count-chip {
  font-size: 11px;
  padding: 1px 7px;
  border-radius: 999px;
  background: var(--jade-soft);
  color: var(--jade);
  font-weight: 600;
}

.header-tools {
  display: flex;
  align-items: center;
  gap: 2px;
}

.compact-input-box {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 6px;
  border-radius: 12px;
  background: var(--input-bg);
  border: 1px solid var(--lg-border);
  box-shadow: var(--lg-specular-rim), var(--lg-shadow);
  margin-bottom: 8px;
}

.dot-plain {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--ink-muted);
}

.quick-input {
  flex: 1;
  border: none;
  background: transparent;
  color: var(--ink-primary);
  font-size: 13px;
  outline: none;
}

.quick-input::placeholder {
  color: var(--ink-muted);
}

.compact-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-top: 7px;
  border-top: 1px solid var(--border-subtle);
}

.footer-hint {
  font-size: 11px;
  color: var(--ink-muted);
}
</style>
