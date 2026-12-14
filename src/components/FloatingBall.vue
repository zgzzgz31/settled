<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import appIconUrl from "../assets/app-icon.png";
import { useSettledStore } from "../composables/useSettledStore";
import {
  createSpringChannel,
  createSpringLoop,
} from "../composables/useSpring";
import { startPointerWindowDrag } from "../utils/desktopBridge";
import { formatClockHHMM } from "../utils/humanTime";

const store = useSettledStore();

const isHovered = ref(false);
const isDwelling = ref(false);
const isPressed = ref(false);
const isDragging = ref(false);
const liveClock = ref(formatClockHHMM(Date.now()));
let hoverTimer: ReturnType<typeof setTimeout> | null = null;
let clockInterval: ReturnType<typeof setInterval> | null = null;

// Authentic Apple Glass Lens + Magnetic Parallax Springs (from designbookmark.com/motion)
const orbX = createSpringChannel(0, 175, 15);
const orbY = createSpringChannel(0, 175, 15);
const coreX = createSpringChannel(0, 225, 16);
const coreY = createSpringChannel(0, 225, 16);
const orbScale = createSpringChannel(1, 380, 22);
const rimAngle = createSpringChannel(-38, 120, 16);

const orbTransform = ref("translate3d(0px, 0px, 0) scale(1)");
const coreTransform = ref("translate3d(0px, 0px, 0)");
const rimRotation = ref("rotate(-38deg)");

const springLoop = createSpringLoop(
  [orbX, orbY, coreX, coreY, orbScale, rimAngle],
  () => {
    orbTransform.value = `translate3d(${orbX.value.toFixed(2)}px, ${orbY.value.toFixed(2)}px, 0) scale(${orbScale.value.toFixed(4)})`;
    coreTransform.value = `translate3d(${coreX.value.toFixed(2)}px, ${coreY.value.toFixed(2)}px, 0)`;
    rimRotation.value = `rotate(${rimAngle.value.toFixed(1)}deg)`;
  }
);

const radius = 31;
const circumference = 2 * Math.PI * radius;

const isFocusing = computed(
  () => store.focusSession.status !== "idle"
);

const strokeDashoffset = computed(() => {
  const raw = isFocusing.value
    ? store.focusProgress.value
    : store.todayProgress.value;
  const p = Math.min(1, Math.max(0, raw));
  return circumference * (1 - p);
});

const pendingCount = computed(() => store.pendingTodos.value.length);

const hasSoonReminder = computed(() => {
  const now = store.nowTick.value;
  return store.pendingTodos.value.some(
    (t) => t.remindAt && t.remindAt - now <= 15 * 60_000
  );
});

const isUrgentState = computed(
  () => !isFocusing.value && (store.hasUrgentPending.value || hasSoonReminder.value)
);

const orbTooltip = computed(() => {
  if (store.focusSession.status === "running") {
    return `专注中 ${store.focusFormatted.value} · ${store.focusSession.todoTitle}（点击展开控制 · 拖动换位 · 右键主窗口）`;
  }
  if (store.focusSession.status === "paused") {
    return `专注已暂停 ${store.focusFormatted.value} · ${store.focusSession.todoTitle}（点击继续 · 右键主窗口）`;
  }
  if (store.focusSession.status === "completed") {
    return `专注已完成 · ${store.focusSession.todoTitle}（点击立即落定）`;
  }
  const count = pendingCount.value;
  if (count === 0) {
    return "落定 · 今日诸事皆已落定（点击还原窗口 · 拖动换位 · 右键直达主窗口）";
  }
  const top = store.pendingTodos.value[0];
  const brief = top ? ` · 首要：${top.title.slice(0, 18)}${top.title.length > 18 ? "…" : ""}` : "";
  return `待定 ${count} 项${brief}（点击还原原位 · 拖动换位 · 右键主窗口）`;
});

function clearHoverTimer() {
  isDwelling.value = false;
  if (hoverTimer) {
    clearTimeout(hoverTimer);
    hoverTimer = null;
  }
}

function onPointerEnter() {
  isHovered.value = true;
  orbScale.target = 1.055;
  springLoop.wake();

  if (store.settings.expandTrigger !== "hover" || isDragging.value) return;
  if (Date.now() - store.lastCollapsedAt.value < 750) return;

  clearHoverTimer();
  isDwelling.value = true;
  hoverTimer = setTimeout(() => {
    isDwelling.value = false;
    if (!isDragging.value && !isPressed.value) {
      void store.expandFromMini(false);
    }
  }, 270);
}

function onPointerMove(e: PointerEvent) {
  if (isDragging.value) return;
  const el = e.currentTarget as HTMLElement | null;
  if (!el) return;
  const r = el.getBoundingClientRect();
  const nx = ((e.clientX - r.left) / r.width) * 2 - 1; // -1..1
  const ny = ((e.clientY - r.top) / r.height) * 2 - 1;

  // Magnetic subtle pull on glass body + layered parallax on inner typography
  orbX.target = nx * 3.5;
  orbY.target = ny * 3.5;
  coreX.target = nx * 5.2;
  coreY.target = ny * 5.2;
  rimAngle.target = -38 + nx * 28 - ny * 18;
  springLoop.wake();
}

function onPointerLeave() {
  isHovered.value = false;
  isPressed.value = false;
  orbX.target = 0;
  orbY.target = 0;
  coreX.target = 0;
  coreY.target = 0;
  orbScale.target = 1;
  rimAngle.target = -38;
  springLoop.wake();
  clearHoverTimer();
}

function onPointerDown(e: PointerEvent) {
  clearHoverTimer();
  isPressed.value = true;
  orbScale.target = 0.935;
  springLoop.wake();

  startPointerWindowDrag(e, {
    threshold: 5,
    onDragStart: () => {
      isDragging.value = true;
      orbX.target = 0;
      orbY.target = 0;
      coreX.target = 0;
      coreY.target = 0;
      orbScale.target = 1.02;
      springLoop.wake();
      clearHoverTimer();
    },
    onDragEnd: () => {
      isDragging.value = false;
      isPressed.value = false;
      orbScale.target = isHovered.value ? 1.055 : 1;
      springLoop.wake();
    },
    onClick: () => {
      isPressed.value = false;
      orbScale.target = 1;
      springLoop.wake();
      void store.expandFromMini(false);
    },
  });
}

function onDoubleClick() {
  clearHoverTimer();
  void store.expandFromMini(true);
}

function onContextMenu() {
  clearHoverTimer();
  void store.expandFromMini(true);
}

onMounted(() => {
  clockInterval = setInterval(() => {
    liveClock.value = formatClockHHMM(Date.now());
  }, 10_000);
});

onBeforeUnmount(() => {
  clearHoverTimer();
  springLoop.stop();
  if (clockInterval) clearInterval(clockInterval);
});
</script>

<template>
  <div class="ball-stage">
    <div
      class="apple-glass-orb"
      :class="{
        hovered: isHovered,
        dwelling: isDwelling,
        dragging: isDragging,
        urgent: isUrgentState,
      }"
      :style="{ transform: orbTransform }"
      :title="orbTooltip"
      @pointerenter="onPointerEnter"
      @pointermove="onPointerMove"
      @pointerleave="onPointerLeave"
      @pointerdown="onPointerDown"
      @dblclick="onDoubleClick"
      @contextmenu.prevent="onContextMenu"
    >
      <!-- Opposing curved ~1px specular glass lens rim arcs (Glass lens style) -->
      <svg
        class="lens-specular-svg"
        width="72"
        height="72"
        viewBox="0 0 72 72"
        :style="{ transform: rimRotation }"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="arcTopLeft" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="rgba(255,255,255,0.95)" />
            <stop offset="100%" stop-color="rgba(255,255,255,0)" />
          </linearGradient>
          <linearGradient id="arcBottomRight" x1="100%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stop-color="rgba(255,255,255,0.72)" />
            <stop offset="100%" stop-color="rgba(255,255,255,0)" />
          </linearGradient>
        </defs>
        <!-- Top-left luminous outer glass bevel arc (r=34.8 right on outer rim) -->
        <path
          d="M 1.2 36 A 34.8 34.8 0 0 1 36 1.2"
          fill="none"
          stroke="url(#arcTopLeft)"
          stroke-width="1.5"
          stroke-linecap="round"
        />
        <!-- Opposing bottom-right refraction outer bevel arc -->
        <path
          d="M 70.8 36 A 34.8 34.8 0 0 1 36 70.8"
          fill="none"
          stroke="url(#arcBottomRight)"
          stroke-width="1.3"
          stroke-linecap="round"
        />
      </svg>

      <!-- Subtle whisper-clean semantic progress ring -->
      <svg class="progress-ring" width="72" height="72" viewBox="0 0 72 72">
        <circle
          class="ring-track"
          cx="36"
          cy="36"
          :r="radius"
          fill="none"
          stroke-width="1.8"
        />
        <circle
          class="ring-value"
          :class="{
            urgent: isUrgentState,
            paused: store.focusSession.status === 'paused',
          }"
          cx="36"
          cy="36"
          :r="radius"
          fill="none"
          stroke-width="2.2"
          stroke-linecap="round"
          :stroke-dasharray="circumference"
          :stroke-dashoffset="strokeDashoffset"
        />
      </svg>

      <!-- Subtle inner frosted sheen -->
      <span class="frost-top-sheen" aria-hidden="true" />

      <!-- Parallax Inner Core -->
      <div class="orb-core" :style="{ transform: coreTransform }">
        <template v-if="isFocusing">
          <span
            class="orb-focus-time"
            :class="{ paused: store.focusSession.status === 'paused' }"
          >
            {{
              store.focusSession.status === "completed"
                ? "完成"
                : store.focusFormatted.value
            }}
          </span>
          <span class="orb-clock">
            {{
              store.focusSession.status === "paused"
                ? "已暂停"
                : store.focusSession.status === "completed"
                ? "点击落定"
                : "专注中"
            }}
          </span>
        </template>
        <template v-else-if="pendingCount > 0">
          <span class="orb-count">{{
            pendingCount > 99 ? "99+" : pendingCount
          }}</span>
          <span class="orb-clock">{{ liveClock }}</span>
        </template>
        <template v-else>
          <img :src="appIconUrl" alt="落定" class="orb-settled-logo" />
          <span class="orb-clock">{{ liveClock }}</span>
        </template>
      </div>

      <!-- Restrained tiny coral semantic indicator when urgent/soon -->
      <span v-if="isUrgentState" class="urgent-indicator" />
    </div>
  </div>
</template>

<style scoped>
@keyframes orbAppear {
  0% {
    opacity: 0;
    filter: blur(4px);
  }
  100% {
    opacity: 1;
    filter: blur(0);
  }
}

.ball-stage {
  width: 100vw;
  height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: transparent;
}

.apple-glass-orb {
  position: relative;
  width: 72px;
  height: 72px;
  border-radius: 50%;
  /* Liquid Glass UI crystal clarity: light center refraction + bright prismatic specular bevel */
  background: linear-gradient(
    155deg,
    rgba(255, 255, 255, 0.64) 0%,
    rgba(246, 249, 252, 0.44) 55%,
    rgba(255, 255, 255, 0.58) 100%
  );
  backdrop-filter: blur(10px) saturate(195%) brightness(1.04);
  -webkit-backdrop-filter: blur(10px) saturate(195%) brightness(1.04);
  box-shadow:
    var(--lg-chromatic-rim),
    0 8px 18px rgba(15, 23, 28, 0.16),
    0 2px 5px rgba(15, 23, 28, 0.08);
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: grab;
  will-change: transform;
  animation: orbAppear 0.24s ease;
  transition: box-shadow 0.24s ease, background 0.22s ease;
}

[data-theme="dark"] .apple-glass-orb,
[data-theme="glass-dark"] .apple-glass-orb {
  background: linear-gradient(
    155deg,
    rgba(48, 56, 72, 0.62) 0%,
    rgba(18, 24, 36, 0.52) 55%,
    rgba(36, 44, 60, 0.58) 100%
  );
  box-shadow:
    var(--lg-chromatic-rim),
    0 10px 20px rgba(0, 0, 0, 0.44),
    0 2px 6px rgba(0, 0, 0, 0.28);
}

[data-theme="glass"] .apple-glass-orb {
  background:
    radial-gradient(circle at 28% 22%, rgba(255, 255, 255, 0.86) 0%, rgba(168, 228, 255, 0.24) 44%, transparent 72%),
    linear-gradient(155deg, rgba(255, 255, 255, 0.62) 0%, rgba(226, 242, 255, 0.36) 55%, rgba(235, 255, 249, 0.52) 100%);
  box-shadow:
    var(--lg-chromatic-rim),
    0 8px 18px rgba(18, 48, 86, 0.16),
    0 2px 5px rgba(18, 48, 86, 0.08);
}

.apple-glass-orb.hovered {
  box-shadow:
    inset 0 0 0 1px rgba(255, 255, 255, 0.95),
    inset 0 1.5px 3px rgba(255, 255, 255, 1),
    0 11px 22px rgba(15, 23, 28, 0.18),
    0 3px 8px rgba(15, 23, 28, 0.1);
}

[data-theme="dark"] .apple-glass-orb.hovered,
[data-theme="glass-dark"] .apple-glass-orb.hovered {
  box-shadow:
    var(--lg-chromatic-rim),
    0 12px 24px rgba(0, 0, 0, 0.5),
    0 3px 8px rgba(0, 0, 0, 0.32);
}

.apple-glass-orb.dragging {
  cursor: grabbing;
}

.apple-glass-orb.dwelling::after {
  content: "";
  position: absolute;
  inset: -4px;
  border-radius: 50%;
  border: 1.5px solid color-mix(in srgb, var(--jade) 58%, transparent);
  pointer-events: none;
  animation: orbDwellPulse 0.27s ease-out forwards;
}

@keyframes orbDwellPulse {
  0% {
    opacity: 0.25;
    transform: scale(0.95);
  }
  100% {
    opacity: 0.9;
    transform: scale(1.04);
  }
}

.lens-specular-svg {
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: 0.95;
}

[data-theme="dark"] .lens-specular-svg,
[data-theme="glass-dark"] .lens-specular-svg {
  opacity: 0.55;
}

.frost-top-sheen {
  position: absolute;
  top: 4px;
  left: 12px;
  right: 12px;
  height: 22px;
  border-radius: 50%;
  background: linear-gradient(
    180deg,
    rgba(255, 255, 255, 0.52) 0%,
    rgba(255, 255, 255, 0) 100%
  );
  pointer-events: none;
}

[data-theme="dark"] .frost-top-sheen,
[data-theme="glass-dark"] .frost-top-sheen {
  background: linear-gradient(
    180deg,
    rgba(255, 255, 255, 0.16) 0%,
    rgba(255, 255, 255, 0) 100%
  );
}

.progress-ring {
  position: absolute;
  inset: 0;
  transform: rotate(-90deg);
  pointer-events: none;
}

.ring-track {
  stroke: rgba(15, 23, 28, 0.07);
}

[data-theme="dark"] .ring-track,
[data-theme="glass-dark"] .ring-track {
  stroke: rgba(255, 255, 255, 0.1);
}

.ring-value {
  stroke: var(--jade);
  transition: stroke-dashoffset 0.4s var(--spring-smooth), stroke 0.25s ease;
}

.ring-value.urgent {
  stroke: var(--vermilion);
}

.ring-value.paused {
  stroke: var(--ochre);
}

.orb-focus-time {
  font-size: 14.5px;
  font-weight: 700;
  color: var(--jade);
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.4px;
}

.orb-focus-time.paused {
  color: var(--ochre);
}

.orb-core {
  position: relative;
  z-index: 2;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  line-height: 1.06;
  pointer-events: none;
  will-change: transform;
}

.orb-count {
  font-size: 20px;
  font-weight: 700;
  color: var(--ink-primary);
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.5px;
}

.orb-settled-logo {
  width: 24px;
  height: 24px;
  border-radius: 6px;
}

.orb-clock {
  margin-top: 2px;
  font-size: 9.5px;
  font-weight: 600;
  color: var(--ink-secondary);
  font-variant-numeric: tabular-nums;
}

.urgent-indicator {
  position: absolute;
  top: 7px;
  right: 8px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--vermilion);
  box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.9);
  pointer-events: none;
}

[data-theme="dark"] .urgent-indicator,
[data-theme="glass-dark"] .urgent-indicator {
  box-shadow: 0 0 0 2px rgba(20, 26, 38, 0.9);
}
</style>
