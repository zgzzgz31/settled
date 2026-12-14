<script setup lang="ts" generic="T extends string | number">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import {
  resetGlassPointerVars,
  updateGlassPointerVars,
} from "../composables/useGlassPointer";
import {
  createSpringChannel,
  createSpringLoop,
} from "../composables/useSpring";

export interface SegmentOption<V = string | number> {
  label: string;
  value: V;
  tone?: "default" | "important" | "urgent";
}

const props = withDefaults(
  defineProps<{
    modelValue: T;
    options: SegmentOption<T>[];
    size?: "xs" | "sm";
  }>(),
  {
    size: "sm",
  }
);

const emit = defineEmits<{
  (e: "update:modelValue", value: T): void;
}>();

const trackRef = ref<HTMLElement | null>(null);
const btnRefs = ref<HTMLElement[]>([]);

// Dual-spring "Rubber" pill edges (leading edge fast & crisp, trailing edge elastic)
const leftSpring = createSpringChannel(0, 380, 30);
const rightSpring = createSpringChannel(0, 380, 30);

const lensStyle = ref({
  transform: "translate3d(0px, 0, 0) scaleY(1)",
  width: "0px",
  opacity: "0",
});

// State-driven Liquid Glass UI ("Solid at rest -> Clear swollen refractive lens in motion")
const isTraveling = ref(false);
let hasMeasured = false;
let resizeObserver: ResizeObserver | null = null;

const loop = createSpringLoop([leftSpring, rightSpring], () => {
  const x = leftSpring.value;
  const w = Math.max(8, rightSpring.value - leftSpring.value);
  const speed = Math.abs(leftSpring.velocity) + Math.abs(rightSpring.velocity);
  const travelingNow = speed > 18;
  isTraveling.value = travelingNow;
  const swellY = travelingNow ? 1 + Math.min(0.16, speed * 0.00022) : 1;

  lensStyle.value = {
    transform: `translate3d(${x.toFixed(2)}px, 0, 0) scaleY(${swellY.toFixed(3)})`,
    width: `${w.toFixed(2)}px`,
    opacity: "1",
  };
});

function syncLens(instant = false) {
  const idx = props.options.findIndex((o) => o.value === props.modelValue);
  const el = btnRefs.value[idx];
  if (!el) {
    lensStyle.value = { transform: "translate3d(0px, 0, 0)", width: "0px", opacity: "0" };
    return;
  }

  const nextLeft = el.offsetLeft;
  const nextRight = el.offsetLeft + el.offsetWidth;

  if (instant || !hasMeasured) {
    hasMeasured = true;
    leftSpring.value = nextLeft;
    leftSpring.target = nextLeft;
    leftSpring.velocity = 0;
    rightSpring.value = nextRight;
    rightSpring.target = nextRight;
    rightSpring.velocity = 0;
    lensStyle.value = {
      transform: `translate3d(${nextLeft}px, 0, 0)`,
      width: `${el.offsetWidth}px`,
      opacity: "1",
    };
    return;
  }

  const movingRight = nextLeft > leftSpring.target;
  // Leading edge leads sharply (560, 38), trailing edge stretches organically (185, 20)
  if (movingRight) {
    rightSpring.stiffness = 560;
    rightSpring.damping = 38;
    leftSpring.stiffness = 195;
    leftSpring.damping = 21;
  } else {
    leftSpring.stiffness = 560;
    leftSpring.damping = 38;
    rightSpring.stiffness = 195;
    rightSpring.damping = 21;
  }

  leftSpring.target = nextLeft;
  rightSpring.target = nextRight;
  loop.wake();
}

watch(
  () => [props.modelValue, props.options.length],
  async () => {
    await nextTick();
    syncLens(false);
  }
);

onMounted(async () => {
  await nextTick();
  syncLens(true);
  if (trackRef.value && typeof ResizeObserver !== "undefined") {
    resizeObserver = new ResizeObserver(() => syncLens(true));
    resizeObserver.observe(trackRef.value);
  }
});

onBeforeUnmount(() => {
  loop.stop();
  resizeObserver?.disconnect();
});

const activeTone = () =>
  props.options.find((o) => o.value === props.modelValue)?.tone ?? "default";
</script>

<template>
  <div
    ref="trackRef"
    class="lg-seg-track"
    :class="[`seg-${props.size}`]"
    @pointermove="updateGlassPointerVars"
    @pointerleave="resetGlassPointerVars"
  >
    <!-- Solid pill at rest -> swells into clear refractive crystal glass lens during travel -->
    <div
      class="lg-seg-lens"
      :class="[`tone-${activeTone()}`, { 'is-traveling': isTraveling }]"
      :style="lensStyle"
      aria-hidden="true"
    />

    <button
      v-for="(opt, index) in props.options"
      :key="String(opt.value)"
      :ref="(el) => { if (el) btnRefs[index] = el as HTMLElement; }"
      type="button"
      class="lg-seg-btn"
      :class="{
        active: opt.value === props.modelValue,
        [`tone-${opt.tone ?? 'default'}`]: opt.value === props.modelValue,
      }"
      @click="emit('update:modelValue', opt.value)"
    >
      <slot name="option" :option="opt">
        {{ opt.label }}
      </slot>
    </button>
  </div>
</template>

<style scoped>
.lg-seg-track {
  --mx: 50%;
  --my: 50%;
  position: relative;
  display: inline-flex;
  align-items: center;
  padding: 3px;
  border-radius: 9999px;
  background: var(--lg-track-bg);
  border: 1px solid var(--border-subtle);
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.05);
  isolation: isolate;
}

.lg-seg-lens {
  position: absolute;
  top: 3px;
  bottom: 3px;
  left: 0;
  border-radius: 9999px;
  /* Crisp solid pill at rest (Liquid Glass UI GlassTabs spec) */
  background: var(--lg-rest-pill-bg);
  border: 1px solid var(--border-subtle);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.09);
  pointer-events: none;
  z-index: 0;
  will-change: transform, width;
  transition: background 0.14s ease, border-color 0.14s ease, box-shadow 0.14s ease, opacity 0.14s ease;
}

/* Swollen crystal-clear refractive lens ONLY while traveling across options */
.lg-seg-lens.is-traveling {
  background: linear-gradient(
    180deg,
    rgba(255, 255, 255, 0.34) 0%,
    rgba(255, 255, 255, 0.12) 55%,
    rgba(255, 255, 255, 0.28) 100%
  ) !important;
  border-color: rgba(255, 255, 255, 0.85) !important;
  backdrop-filter: blur(2px) saturate(195%) brightness(1.08);
  -webkit-backdrop-filter: blur(2px) saturate(195%) brightness(1.08);
  box-shadow: var(--lg-chromatic-rim), 0 4px 12px rgba(0, 0, 0, 0.14) !important;
}

.lg-seg-lens.tone-important {
  background: var(--ochre-soft);
  border-color: color-mix(in srgb, var(--ochre) 38%, transparent);
}

.lg-seg-lens.tone-urgent {
  background: var(--vermilion-soft);
  border-color: color-mix(in srgb, var(--vermilion) 40%, transparent);
}

.lg-seg-btn {
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  border: none;
  background: transparent;
  color: var(--ink-secondary);
  font-family: inherit;
  font-weight: 500;
  cursor: pointer;
  border-radius: 8px;
  white-space: nowrap;
  transition: color 0.18s ease, transform 0.2s var(--spring-bouncy);
}

.seg-sm .lg-seg-btn {
  padding: 4px 10px;
  font-size: 11.5px;
}

.seg-xs .lg-seg-btn {
  padding: 3px 8px;
  font-size: 11px;
}

.lg-seg-btn:hover:not(.active) {
  color: var(--ink-primary);
}

.lg-seg-btn:active {
  transform: scale(0.95);
}

.lg-seg-btn.active {
  color: var(--ink-primary);
  font-weight: 600;
}

.lg-seg-btn.active.tone-important {
  color: var(--ochre);
}

.lg-seg-btn.active.tone-urgent {
  color: var(--vermilion);
}
</style>
