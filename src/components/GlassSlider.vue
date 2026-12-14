<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from "vue";
import {
  createSpringChannel,
  createSpringLoop,
} from "../composables/useSpring";

const props = withDefaults(
  defineProps<{
    modelValue: number;
    min?: number;
    max?: number;
    step?: number;
  }>(),
  {
    min: 0.58,
    max: 1,
    step: 0.02,
  }
);

const emit = defineEmits<{
  (e: "update:modelValue", value: number): void;
}>();

const trackRef = ref<HTMLElement | null>(null);
const isDragging = ref(false);

const scaleX = createSpringChannel(1, 380, 22);
const scaleY = createSpringChannel(1, 380, 22);
const thumbScaleStyle = ref("scale(1, 1)");

const loop = createSpringLoop([scaleX, scaleY], () => {
  thumbScaleStyle.value = `scale(${scaleX.value.toFixed(3)}, ${scaleY.value.toFixed(3)})`;
});

const ratio = computed(() => {
  const span = props.max - props.min;
  if (span <= 0) return 0;
  return Math.min(1, Math.max(0, (props.modelValue - props.min) / span));
});

let lastClientX = 0;

function updateFromPointer(clientX: number) {
  const el = trackRef.value;
  if (!el) return;
  const r = el.getBoundingClientRect();
  const rawRatio = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
  const rawVal = props.min + rawRatio * (props.max - props.min);
  const stepped = Math.round(rawVal / props.step) * props.step;
  const clamped = Number(
    Math.min(props.max, Math.max(props.min, stepped)).toFixed(4)
  );
  if (clamped !== props.modelValue) {
    emit("update:modelValue", clamped);
  }
}

function onPointerDown(e: PointerEvent) {
  if (e.button !== 0) return;
  isDragging.value = true;
  lastClientX = e.clientX;
  scaleX.target = 1.42;
  scaleY.target = 1.28;
  loop.wake();

  const el = e.currentTarget as HTMLElement | null;
  try {
    el?.setPointerCapture(e.pointerId);
  } catch {
    // ignore
  }
  updateFromPointer(e.clientX);

  const onMove = (ev: PointerEvent) => {
    const vel = Math.min(28, Math.abs(ev.clientX - lastClientX));
    lastClientX = ev.clientX;
    // Velocity-driven liquid stretch while sliding
    scaleX.target = 1.4 + vel * 0.014;
    scaleY.target = Math.max(1.12, 1.28 - vel * 0.008);
    loop.wake();
    updateFromPointer(ev.clientX);
  };

  const onUp = () => {
    isDragging.value = false;
    scaleX.target = 1;
    scaleY.target = 1;
    loop.wake();
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onUp);
    try {
      el?.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);
}

onBeforeUnmount(() => {
  loop.stop();
});
</script>

<template>
  <div
    ref="trackRef"
    class="lg-slider-wrap"
    @pointerdown="onPointerDown"
  >
    <div class="lg-slider-track">
      <div
        class="lg-slider-fill"
        :style="{ width: `${(ratio * 100).toFixed(2)}%` }"
      />
    </div>

    <!-- Solid white pill at rest -> morphs into crystal clear refractive lens while dragged -->
    <div
      class="lg-slider-thumb-pos"
      :style="{ left: `${(ratio * 100).toFixed(2)}%` }"
    >
      <div
        class="lg-slider-thumb"
        :class="{ 'is-lens': isDragging }"
        :style="{ transform: thumbScaleStyle }"
      />
    </div>
  </div>
</template>

<style scoped>
.lg-slider-wrap {
  position: relative;
  width: 156px;
  height: 24px;
  display: flex;
  align-items: center;
  cursor: pointer;
  touch-action: none;
}

.lg-slider-track {
  width: 100%;
  height: 8px;
  border-radius: 9999px;
  background: var(--lg-track-bg);
  border: 1px solid var(--border-subtle);
  overflow: hidden;
}

.lg-slider-fill {
  height: 100%;
  border-radius: 9999px;
  background: linear-gradient(90deg, var(--jade), color-mix(in srgb, var(--jade) 78%, #6ff5ce 22%));
}

.lg-slider-thumb-pos {
  position: absolute;
  top: 50%;
  transform: translate(-50%, -50%);
  pointer-events: none;
}

.lg-slider-thumb {
  width: 24px;
  height: 16px;
  border-radius: 9999px;
  background: #ffffff;
  box-shadow:
    0 2px 6px rgba(0, 0, 0, 0.2),
    inset 0 1px 0.5px rgba(255, 255, 255, 1);
  will-change: transform;
  transition: background 0.14s ease, box-shadow 0.14s ease;
}

.lg-slider-thumb.is-lens {
  background: linear-gradient(
    180deg,
    rgba(255, 255, 255, 0.36) 0%,
    rgba(255, 255, 255, 0.12) 50%,
    rgba(255, 255, 255, 0.3) 100%
  );
  backdrop-filter: blur(1.5px) saturate(200%) brightness(1.08);
  -webkit-backdrop-filter: blur(1.5px) saturate(200%) brightness(1.08);
  box-shadow:
    inset 0 1px 1px rgba(255, 255, 255, 0.96),
    inset 0 -1px 1px rgba(125, 232, 255, 0.36),
    inset 1px 0 1px rgba(255, 215, 185, 0.24),
    0 5px 14px rgba(0, 0, 0, 0.22);
}
</style>
