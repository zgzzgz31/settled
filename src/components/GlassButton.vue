<script setup lang="ts">
import { ref } from "vue";
import {
  resetGlassPointerVars,
  updateGlassPointerVars,
} from "../composables/useGlassPointer";

const props = withDefaults(
  defineProps<{
    variant?: "clear" | "tinted" | "vermilion" | "ochre" | "subtle";
    size?: "xs" | "sm" | "md" | "icon";
    active?: boolean;
    disabled?: boolean;
    pill?: boolean;
    title?: string;
    mergePulse?: boolean;
  }>(),
  {
    variant: "clear",
    size: "sm",
    active: false,
    disabled: false,
    pill: false,
    title: undefined,
    mergePulse: false,
  }
);

const emit = defineEmits<{
  (e: "click", event: MouseEvent): void;
}>();

const merging = ref(false);

function handleClick(e: MouseEvent) {
  if (props.disabled) return;
  if (props.mergePulse) {
    merging.value = true;
    setTimeout(() => {
      merging.value = false;
    }, 520);
  }
  emit("click", e);
}
</script>

<template>
  <button
    type="button"
    class="lg-btn"
    :class="[
      `lg-v-${props.variant}`,
      `lg-s-${props.size}`,
      {
        'is-active': props.active,
        'is-pill': props.pill,
        'is-merging': merging,
      },
    ]"
    :disabled="props.disabled"
    :title="props.title"
    @pointermove="updateGlassPointerVars"
    @pointerleave="resetGlassPointerVars"
    @click="handleClick"
  >
    <span class="lg-caustic" aria-hidden="true" />
    <span class="lg-rim" aria-hidden="true" />
    <span class="lg-content">
      <slot />
    </span>
  </button>
</template>

<style scoped>
.lg-btn {
  --mx: 50%;
  --my: 22%;
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--lg-border);
  background: var(--lg-bg);
  color: var(--ink-primary);
  backdrop-filter: blur(14px) saturate(165%);
  -webkit-backdrop-filter: blur(14px) saturate(165%);
  box-shadow: var(--lg-shadow);
  cursor: pointer;
  overflow: hidden;
  isolation: isolate;
  font-family: inherit;
  font-weight: 500;
  white-space: nowrap;
  transform: translateZ(0) scale(1);
  transition:
    transform 0.34s var(--spring-bouncy),
    box-shadow 0.24s ease,
    border-color 0.22s ease,
    background 0.22s ease,
    color 0.2s ease,
    opacity 0.2s ease;
}

.lg-btn:hover:not(:disabled) {
  transform: translateY(-1px) scale(1.032);
  border-color: var(--lg-border-hover);
  box-shadow: var(--lg-shadow-hover);
}

.lg-btn:active:not(:disabled) {
  transform: translateY(0.5px) scale(0.94);
  transition: transform 0.09s cubic-bezier(0.2, 0, 0, 1);
}

.lg-btn:disabled {
  opacity: 0.4;
  cursor: default;
  box-shadow: none;
}

.lg-btn.is-merging {
  animation: lgDropletMerge 0.48s var(--spring-bouncy);
}

/* Sizes — Liquid Glass UI capsule/pill geometry */
.lg-s-xs {
  height: 25px;
  padding: 0 10px;
  border-radius: 9999px;
  font-size: 11px;
  gap: 4px;
}

.lg-s-sm {
  height: 30px;
  padding: 0 13px;
  border-radius: 9999px;
  font-size: 12px;
  gap: 5px;
}

.lg-s-md {
  height: 35px;
  padding: 0 16px;
  border-radius: 9999px;
  font-size: 12.5px;
  gap: 6px;
}

.lg-s-icon {
  width: 30px;
  height: 30px;
  padding: 0;
  border-radius: 9999px;
}

.lg-btn.is-pill {
  border-radius: 999px;
}

/* Variants */
.lg-v-subtle {
  background: var(--lg-bg-subtle);
  border-color: transparent;
  box-shadow: none;
  color: var(--ink-secondary);
}

.lg-v-subtle:hover:not(:disabled) {
  background: var(--lg-bg);
  color: var(--ink-primary);
  border-color: var(--lg-border);
  box-shadow: var(--lg-shadow);
}

.lg-v-tinted {
  background: linear-gradient(
    180deg,
    color-mix(in srgb, var(--jade) 88%, #ffffff 12%) 0%,
    var(--jade) 100%
  );
  border-color: color-mix(in srgb, var(--jade) 70%, #ffffff 30%);
  color: #ffffff;
  box-shadow:
    inset 0 1px 0.5px rgba(255, 255, 255, 0.52),
    inset 0 -1px 1px rgba(0, 0, 0, 0.16),
    0 4px 12px color-mix(in srgb, var(--jade) 32%, transparent);
}

.lg-v-tinted:hover:not(:disabled) {
  border-color: rgba(255, 255, 255, 0.55);
  box-shadow:
    inset 0 1px 1px rgba(255, 255, 255, 0.65),
    0 7px 18px color-mix(in srgb, var(--jade) 42%, transparent);
}

.lg-v-vermilion {
  background: var(--vermilion-soft);
  border-color: color-mix(in srgb, var(--vermilion) 34%, transparent);
  color: var(--vermilion);
}

.lg-v-vermilion:hover:not(:disabled) {
  background: color-mix(in srgb, var(--vermilion) 18%, transparent);
  border-color: color-mix(in srgb, var(--vermilion) 52%, transparent);
  box-shadow:
    inset 0 1px 0.5px rgba(255, 255, 255, 0.45),
    0 4px 14px color-mix(in srgb, var(--vermilion) 22%, transparent);
}

.lg-v-ochre {
  background: var(--ochre-soft);
  border-color: color-mix(in srgb, var(--ochre) 34%, transparent);
  color: var(--ochre);
}

.lg-btn.is-active {
  background: var(--lg-active-bg);
  border-color: var(--lg-active-border);
  color: var(--vermilion);
  box-shadow: var(--lg-shadow);
}

/* Specular pointer-tracked caustic light */
.lg-caustic {
  position: absolute;
  inset: -1px;
  background: radial-gradient(
    circle 58px at var(--mx) var(--my),
    var(--lg-caustic-color),
    transparent 72%
  );
  opacity: 0;
  transition: opacity 0.22s ease;
  pointer-events: none;
  z-index: 0;
}

.lg-btn:hover:not(:disabled) .lg-caustic {
  opacity: 1;
}

/* Top/left optical glass specular edge + subtle chromatic dispersion rim */
.lg-rim {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  box-shadow: var(--lg-chromatic-rim);
  pointer-events: none;
  z-index: 1;
}

.lg-content {
  position: relative;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: inherit;
}

@keyframes lgDropletMerge {
  0% {
    transform: scale(1);
  }
  30% {
    transform: scale(0.91, 1.07);
  }
  65% {
    transform: scale(1.06, 0.96);
  }
  100% {
    transform: scale(1);
  }
}
</style>
