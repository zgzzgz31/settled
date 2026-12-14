<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from "vue";
import { useSettledStore } from "../composables/useSettledStore";
import {
  createSpringChannel,
  createSpringLoop,
} from "../composables/useSpring";
import {
  bridgeSnapBarToEdge,
  startPointerWindowDrag,
} from "../utils/desktopBridge";

const store = useSettledStore();

const isHovered = ref(false);
const isDragging = ref(false);
let hoverTimer: ReturnType<typeof setTimeout> | null = null;

// Apple Rubber Dock / Dynamic Island physics springs for width & vertical sheen
const widthSpring = createSpringChannel(32, 340, 24);
const sheenYSpring = createSpringChannel(50, 220, 20);
const barWidthPx = ref("32px");
const sheenYPercent = ref("50%");

const springLoop = createSpringLoop([widthSpring, sheenYSpring], () => {
  barWidthPx.value = `${widthSpring.value.toFixed(1)}px`;
  sheenYPercent.value = `${sheenYSpring.value.toFixed(1)}%`;
});

const isFocusing = computed(() => store.focusSession.status !== "idle");

const pendingCount = computed(() => store.pendingTodos.value.length);
const progressPct = computed(() =>
  Math.round(
    (isFocusing.value ? store.focusProgress.value : store.todayProgress.value) *
      100
  )
);

const focusShortLabel = computed(() => {
  if (store.focusSession.status === "completed") return "✓";
  const sec = store.focusSession.remainingSec;
  if (sec >= 60) return `${Math.ceil(sec / 60)}m`;
  return `${sec}s`;
});

const hasSoonReminder = computed(() => {
  const now = store.nowTick.value;
  return store.pendingTodos.value.some(
    (t) => t.remindAt && t.remindAt - now <= 15 * 60_000
  );
});

const isUrgentState = computed(
  () => !isFocusing.value && (store.hasUrgentPending.value || hasSoonReminder.value)
);

const barTooltip = computed(() => {
  if (store.focusSession.status === "running") {
    return `专注中 ${store.focusFormatted.value} · ${store.focusSession.todoTitle}（点击展开 · 右键主窗口）`;
  }
  if (store.focusSession.status === "paused") {
    return `专注已暂停 ${store.focusFormatted.value} · ${store.focusSession.todoTitle}`;
  }
  if (store.focusSession.status === "completed") {
    return `专注已完成 · ${store.focusSession.todoTitle}（点击落定）`;
  }
  const count = pendingCount.value;
  if (count === 0) {
    return "落定 · 今日诸事皆已落定（点击还原窗口 · 拖动切换左右边缘 · 右键主窗口）";
  }
  const top = store.pendingTodos.value[0];
  const brief = top ? ` · ${top.title.slice(0, 16)}${top.title.length > 16 ? "…" : ""}` : "";
  return `待定 ${count} 项${brief}（点击还原原位 · 拖动贴边 · 右键主窗口）`;
});

function clearHoverTimer() {
  if (hoverTimer) {
    clearTimeout(hoverTimer);
    hoverTimer = null;
  }
}

function onPointerEnter() {
  isHovered.value = true;
  widthSpring.target = 38;
  springLoop.wake();

  if (store.settings.expandTrigger !== "hover" || isDragging.value) return;
  if (Date.now() - store.lastCollapsedAt.value < 750) return;

  clearHoverTimer();
  hoverTimer = setTimeout(() => {
    if (!isDragging.value) {
      void store.expandFromMini(false);
    }
  }, 220);
}

function onPointerMove(e: PointerEvent) {
  const el = e.currentTarget as HTMLElement | null;
  if (!el) return;
  const r = el.getBoundingClientRect();
  sheenYSpring.target = Math.min(100, Math.max(0, ((e.clientY - r.top) / r.height) * 100));
  springLoop.wake();
}

function onPointerLeave() {
  isHovered.value = false;
  widthSpring.target = 32;
  sheenYSpring.target = 50;
  springLoop.wake();
  clearHoverTimer();
}

function onPointerDown(e: PointerEvent) {
  clearHoverTimer();
  widthSpring.target = 30;
  springLoop.wake();

  startPointerWindowDrag(e, {
    threshold: 5,
    onDragStart: () => {
      isDragging.value = true;
      widthSpring.target = 34;
      springLoop.wake();
      clearHoverTimer();
    },
    onDragEnd: async () => {
      isDragging.value = false;
      widthSpring.target = 32;
      springLoop.wake();
      store.barEdge.value = await bridgeSnapBarToEdge();
    },
    onClick: () => {
      widthSpring.target = 32;
      springLoop.wake();
      void store.expandFromMini(false);
    },
  });
}

function onContextMenu() {
  clearHoverTimer();
  void store.expandFromMini(true);
}

onBeforeUnmount(() => {
  clearHoverTimer();
  springLoop.stop();
});
</script>

<template>
  <div
    class="bar-stage"
    :class="[store.barEdge.value === 'left' ? 'edge-left' : 'edge-right']"
  >
    <div
      class="apple-glass-bar"
      :class="{
        hovered: isHovered,
        dragging: isDragging,
        urgent: isUrgentState,
      }"
      :style="{
        width: barWidthPx,
        '--sy': sheenYPercent,
      }"
      :title="barTooltip"
      @pointerenter="onPointerEnter"
      @pointermove="onPointerMove"
      @pointerleave="onPointerLeave"
      @pointerdown="onPointerDown"
      @contextmenu.prevent="onContextMenu"
    >
      <!-- Cursor-tracked frosted light reflection -->
      <span class="bar-frost-sheen" aria-hidden="true" />

      <!-- Restrained Apple-style top hairline grip pill -->
      <span
        class="bar-grip"
        :class="{
          urgent: isUrgentState,
          focusing: store.focusSession.status === 'running',
        }"
      />

      <div class="bar-label">
        <template v-if="isFocusing">
          <span>专</span>
          <span>注</span>
        </template>
        <template v-else>
          <span>落</span>
          <span>定</span>
        </template>
      </div>

      <div
        class="bar-badge"
        :class="{ urgent: isUrgentState, focusing: isFocusing }"
      >
        {{ isFocusing ? focusShortLabel : pendingCount > 0 ? pendingCount : "✓" }}
      </div>

      <!-- Razor-thin semantic progress filament -->
      <div class="bar-progress-track">
        <div
          class="bar-progress-fill"
          :class="{ urgent: isUrgentState }"
          :style="{ height: `${progressPct}%` }"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
@keyframes barAppear {
  0% {
    opacity: 0;
    transform: scaleY(0.88);
  }
  100% {
    opacity: 1;
    transform: scaleY(1);
  }
}

.bar-stage {
  width: 100vw;
  height: 100vh;
  display: flex;
  align-items: center;
  background: transparent;
}

.bar-stage.edge-right {
  justify-content: flex-end;
}

.bar-stage.edge-left {
  justify-content: flex-start;
}

.apple-glass-bar {
  --sy: 50%;
  position: relative;
  height: 168px;
  /* Liquid Glass UI crystal clarity + prismatic bevel edge */
  background: linear-gradient(
    180deg,
    rgba(255, 255, 255, 0.66) 0%,
    rgba(245, 248, 252, 0.48) 54%,
    rgba(255, 255, 255, 0.60) 100%
  );
  backdrop-filter: blur(10px) saturate(195%) brightness(1.04);
  -webkit-backdrop-filter: blur(10px) saturate(195%) brightness(1.04);
  box-shadow:
    var(--lg-chromatic-rim),
    0 6px 14px rgba(15, 23, 28, 0.15),
    0 1px 4px rgba(15, 23, 28, 0.08);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  padding: 15px 4px;
  cursor: grab;
  overflow: hidden;
  animation: barAppear 0.24s ease;
  transition: box-shadow 0.22s ease, border-radius 0.2s ease;
}

[data-theme="dark"] .apple-glass-bar,
[data-theme="glass-dark"] .apple-glass-bar {
  background: linear-gradient(
    180deg,
    rgba(46, 56, 74, 0.62) 0%,
    rgba(18, 24, 36, 0.52) 55%,
    rgba(34, 44, 62, 0.58) 100%
  );
  box-shadow:
    var(--lg-chromatic-rim),
    0 8px 16px rgba(0, 0, 0, 0.44),
    0 2px 5px rgba(0, 0, 0, 0.26);
}

[data-theme="glass"] .apple-glass-bar {
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.72) 0%, rgba(224, 242, 255, 0.42) 52%, rgba(236, 255, 248, 0.58) 100%);
  box-shadow:
    var(--lg-chromatic-rim),
    0 6px 14px rgba(18, 48, 86, 0.16),
    0 1px 4px rgba(18, 48, 86, 0.08);
}

.edge-right .apple-glass-bar {
  border-radius: 15px 0 0 15px;
}

.edge-left .apple-glass-bar {
  border-radius: 0 15px 15px 0;
}

.apple-glass-bar.dragging {
  cursor: grabbing;
  border-radius: 15px;
}

.bar-frost-sheen {
  position: absolute;
  inset: 0;
  background: radial-gradient(
    circle 44px at 50% var(--sy),
    rgba(255, 255, 255, 0.65),
    transparent 74%
  );
  opacity: 0;
  transition: opacity 0.2s ease;
  pointer-events: none;
}

[data-theme="dark"] .bar-frost-sheen,
[data-theme="glass-dark"] .bar-frost-sheen {
  background: radial-gradient(
    circle 44px at 50% var(--sy),
    rgba(255, 255, 255, 0.18),
    transparent 74%
  );
}

.apple-glass-bar.hovered .bar-frost-sheen {
  opacity: 1;
}

.bar-grip {
  width: 12px;
  height: 3px;
  border-radius: 999px;
  background: rgba(15, 23, 28, 0.18);
  transition: background 0.2s ease;
}

[data-theme="dark"] .bar-grip,
[data-theme="glass-dark"] .bar-grip {
  background: rgba(255, 255, 255, 0.28);
}

.bar-grip.urgent {
  background: var(--vermilion);
  animation: barUrgentBreathe 2.4s ease-in-out infinite;
}

.bar-grip.focusing {
  background: var(--jade);
  animation: barUrgentBreathe 2.6s ease-in-out infinite;
}

@keyframes barUrgentBreathe {
  0%,
  100% {
    opacity: 0.72;
    transform: scaleX(1);
  }
  50% {
    opacity: 1;
    transform: scaleX(1.22);
  }
}

.bar-label {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-primary);
  letter-spacing: 1px;
  pointer-events: none;
}

.bar-badge {
  position: relative;
  z-index: 1;
  min-width: 21px;
  height: 21px;
  padding: 0 4px;
  border-radius: 999px;
  background: rgba(15, 23, 28, 0.07);
  color: var(--ink-primary);
  font-size: 11px;
  font-weight: 700;
  display: flex;
  align-items: center;
  justify-content: center;
  font-variant-numeric: tabular-nums;
  pointer-events: none;
}

[data-theme="dark"] .bar-badge,
[data-theme="glass-dark"] .bar-badge {
  background: rgba(255, 255, 255, 0.14);
}

.bar-badge.urgent {
  background: var(--vermilion-soft);
  color: var(--vermilion);
}

.bar-badge.focusing {
  background: var(--jade-soft);
  color: var(--jade);
  font-size: 9.5px;
}

.bar-progress-track {
  position: relative;
  z-index: 1;
  width: 3px;
  height: 32px;
  border-radius: 999px;
  background: rgba(15, 23, 28, 0.08);
  display: flex;
  align-items: flex-end;
  overflow: hidden;
  pointer-events: none;
}

[data-theme="dark"] .bar-progress-track,
[data-theme="glass-dark"] .bar-progress-track {
  background: rgba(255, 255, 255, 0.12);
}

.bar-progress-fill {
  width: 100%;
  background: var(--jade);
  border-radius: 999px;
  transition: height 0.36s var(--spring-smooth), background 0.2s ease;
}

.bar-progress-fill.urgent {
  background: var(--vermilion);
}
</style>
