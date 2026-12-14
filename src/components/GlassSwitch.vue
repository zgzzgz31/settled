<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from "vue";
import {
  createSpringChannel,
  createSpringLoop,
} from "../composables/useSpring";

const props = defineProps<{
  modelValue: boolean;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", val: boolean): void;
  (e: "change", val: boolean): void;
}>();

const isPressed = ref(false);
const isCrossing = ref(false);

const xSpring = createSpringChannel(props.modelValue ? 18 : 0, 340, 24);
const scaleX = createSpringChannel(1, 420, 22);
const scaleY = createSpringChannel(1, 420, 22);

const thumbTransform = ref(
  `translate3d(${props.modelValue ? 18 : 0}px, 0, 0) scale(1, 1)`
);

let crossingTimer: ReturnType<typeof setTimeout> | null = null;

const loop = createSpringLoop([xSpring, scaleX, scaleY], () => {
  thumbTransform.value = `translate3d(${xSpring.value.toFixed(2)}px, 0, 0) scale(${scaleX.value.toFixed(3)}, ${scaleY.value.toFixed(3)})`;
  if (Math.abs(xSpring.velocity) < 12 && !isPressed.value) {
    isCrossing.value = false;
  }
});

watch(
  () => props.modelValue,
  (val) => {
    isCrossing.value = true;
    xSpring.target = val ? 18 : 0;
    scaleX.target = 1.42;
    scaleY.target = 1.24;
    loop.wake();

    if (crossingTimer) clearTimeout(crossingTimer);
    crossingTimer = setTimeout(() => {
      if (!isPressed.value) {
        scaleX.target = 1;
        scaleY.target = 1;
        isCrossing.value = false;
        loop.wake();
      }
    }, 170);
  }
);

function onPointerDown() {
  isPressed.value = true;
  isCrossing.value = true;
  scaleX.target = 1.44;
  scaleY.target = 1.26;
  loop.wake();
}

function onPointerUp() {
  if (!isPressed.value) return;
  isPressed.value = false;
  const next = !props.modelValue;
  emit("update:modelValue", next);
  emit("change", next);
}

function onPointerLeave() {
  if (!isPressed.value) return;
  isPressed.value = false;
  scaleX.target = 1;
  scaleY.target = 1;
  isCrossing.value = false;
  loop.wake();
}

onBeforeUnmount(() => {
  if (crossingTimer) clearTimeout(crossingTimer);
  loop.stop();
});
</script>

<template>
  <button
    type="button"
    role="switch"
    :aria-checked="props.modelValue"
    class="lg-switch"
    :class="{ checked: props.modelValue }"
    @pointerdown="onPointerDown"
    @pointerup="onPointerUp"
    @pointerleave="onPointerLeave"
  >
    <span
      class="lg-switch-thumb"
      :class="{ 'is-lens': isPressed || isCrossing }"
      :style="{ transform: thumbTransform }"
    />
  </button>
</template>

<style scoped>
.lg-switch {
  position: relative;
  width: 44px;
  height: 24px;
  border-radius: 9999px;
  border: 1px solid var(--border-subtle);
  background: rgba(120, 125, 134, 0.28);
  padding: 2px;
  cursor: pointer;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  overflow: visible;
  transition: background 0.24s ease, border-color 0.24s ease;
}

.lg-switch.checked {
  background: var(--jade);
  border-color: color-mix(in srgb, var(--jade) 80%, #ffffff 20%);
}

/* Solid opaque white pill at rest -> swells into clear refractive crystal lens while held/crossing */
.lg-switch-thumb {
  width: 20px;
  height: 18px;
  border-radius: 9999px;
  background: #ffffff;
  box-shadow:
    0 2px 5px rgba(0, 0, 0, 0.2),
    inset 0 1px 0.5px rgba(255, 255, 255, 1);
  will-change: transform;
  pointer-events: none;
  transition: background 0.14s ease, box-shadow 0.14s ease, backdrop-filter 0.14s ease;
}

.lg-switch-thumb.is-lens {
  background: linear-gradient(
    180deg,
    rgba(255, 255, 255, 0.42) 0%,
    rgba(255, 255, 255, 0.16) 52%,
    rgba(255, 255, 255, 0.34) 100%
  );
  backdrop-filter: blur(1.5px) saturate(190%) brightness(1.08);
  -webkit-backdrop-filter: blur(1.5px) saturate(190%) brightness(1.08);
  box-shadow:
    inset 0 1px 1px rgba(255, 255, 255, 0.96),
    inset 0 -1px 1px rgba(120, 230, 255, 0.34),
    inset 1px 0 1px rgba(255, 210, 180, 0.22),
    0 4px 12px rgba(0, 0, 0, 0.22);
}
</style>
