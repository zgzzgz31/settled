<script setup lang="ts">
import { computed, ref } from "vue";
import { Clock, X } from "lucide-vue-next";
import { getHumanTimePresets } from "../utils/humanTime";

const props = defineProps<{
  modelValue: number | null | undefined;
}>();

const emit = defineEmits<{
  (e: "select", ts: number | null): void;
  (e: "close"): void;
}>();

const presets = computed(() => getHumanTimePresets(Date.now()));
const relativePresets = computed(() =>
  presets.value.filter((p) => p.group === "relative")
);
const todayPresets = computed(() =>
  presets.value.filter((p) => p.group === "today")
);
const tomorrowPresets = computed(() =>
  presets.value.filter((p) => p.group === "tomorrow")
);

const customDay = ref<"today" | "tomorrow">("today");
const customTime = ref(
  (() => {
    const d = new Date(Date.now() + 30 * 60_000);
    return `${String(d.getHours()).padStart(2, "0")}:${String(
      d.getMinutes()
    ).padStart(2, "0")}`;
  })()
);

function applyCustomTime() {
  const [hStr, mStr] = customTime.value.split(":");
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr, 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return;

  const d = new Date();
  if (customDay.value === "tomorrow") {
    d.setDate(d.getDate() + 1);
  }
  d.setHours(h, m, 0, 0);
  if (customDay.value === "today" && d.getTime() <= Date.now()) {
    d.setDate(d.getDate() + 1);
  }
  emit("select", d.getTime());
}
</script>

<template>
  <div class="time-popover" @click.stop>
    <div class="tp-header">
      <span class="tp-title">
        <Clock :size="12" />
        设定提醒时间
      </span>
      <button
        v-if="props.modelValue"
        type="button"
        class="tp-clear"
        @click="emit('select', null)"
      >
        <X :size="11" />
        清除
      </button>
    </div>

    <!-- Quick relative countdowns -->
    <div class="tp-section">
      <div class="tp-sec-label">稍后提醒</div>
      <div class="tp-grid-2">
        <button
          v-for="p in relativePresets"
          :key="p.id"
          type="button"
          class="tp-chip"
          @click="emit('select', p.timestamp)"
        >
          <span class="tp-chip-name">{{ p.label }}</span>
          <span class="tp-chip-time">{{ p.subLabel }}</span>
        </button>
      </div>
    </div>

    <!-- Today's remaining human slots -->
    <div v-if="todayPresets.length > 0" class="tp-section">
      <div class="tp-sec-label">今日时段</div>
      <div class="tp-grid-2">
        <button
          v-for="p in todayPresets"
          :key="p.id"
          type="button"
          class="tp-chip"
          @click="emit('select', p.timestamp)"
        >
          <span class="tp-chip-name">{{ p.label }}</span>
          <span class="tp-chip-time">{{ p.subLabel }}</span>
        </button>
      </div>
    </div>

    <!-- Tomorrow presets -->
    <div class="tp-section">
      <div class="tp-sec-label">明日安排</div>
      <div class="tp-grid-2">
        <button
          v-for="p in tomorrowPresets"
          :key="p.id"
          type="button"
          class="tp-chip"
          @click="emit('select', p.timestamp)"
        >
          <span class="tp-chip-name">{{ p.label }}</span>
          <span class="tp-chip-time">{{ p.subLabel }}</span>
        </button>
      </div>
    </div>

    <!-- Custom exact HH:MM -->
    <div class="tp-custom">
      <div class="tp-day-toggle">
        <button
          type="button"
          :class="{ active: customDay === 'today' }"
          @click="customDay = 'today'"
        >
          今天
        </button>
        <button
          type="button"
          :class="{ active: customDay === 'tomorrow' }"
          @click="customDay = 'tomorrow'"
        >
          明天
        </button>
      </div>
      <input v-model="customTime" type="time" class="tp-time-input" />
      <button type="button" class="tp-apply" @click="applyCustomTime">
        定
      </button>
    </div>
  </div>
</template>

<style scoped>
@keyframes tpFadeIn {
  0% {
    opacity: 0;
    transform: translateY(-4px) scale(0.96);
  }
  100% {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.time-popover {
  width: 224px;
  padding: 10px;
  border-radius: 14px;
  background: var(--dialog-bg);
  backdrop-filter: blur(20px) saturate(175%);
  -webkit-backdrop-filter: blur(20px) saturate(175%);
  border: 1px solid var(--lg-border-hover);
  box-shadow: var(--lg-specular-rim), var(--shadow-window);
  display: flex;
  flex-direction: column;
  gap: 8px;
  animation: tpFadeIn 0.2s var(--spring-smooth);
  z-index: 40;
}

.tp-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.tp-title {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11.5px;
  font-weight: 700;
  color: var(--ink-primary);
}

.tp-clear {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  border: none;
  background: var(--vermilion-soft);
  color: var(--vermilion);
  font-size: 10.5px;
  padding: 2px 6px;
  border-radius: 999px;
  cursor: pointer;
}

.tp-section {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.tp-sec-label {
  font-size: 10px;
  font-weight: 600;
  color: var(--ink-muted);
  letter-spacing: 0.5px;
}

.tp-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 4px;
}

.tp-chip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 5px 7px;
  border-radius: 8px;
  border: 1px solid var(--lg-border);
  background: var(--lg-bg);
  box-shadow: var(--lg-specular-rim);
  color: var(--ink-primary);
  cursor: pointer;
  transition: transform 0.24s var(--spring-bouncy), border-color 0.16s ease;
}

.tp-chip:hover {
  transform: translateY(-1px) scale(1.03);
  border-color: var(--jade);
}

.tp-chip:active {
  transform: scale(0.95);
}

.tp-chip-name {
  font-size: 11px;
  font-weight: 500;
}

.tp-chip-time {
  font-size: 10px;
  color: var(--ink-muted);
  font-variant-numeric: tabular-nums;
}

.tp-custom {
  display: flex;
  align-items: center;
  gap: 4px;
  padding-top: 6px;
  border-top: 1px dashed var(--border-subtle);
}

.tp-day-toggle {
  display: inline-flex;
  background: var(--lg-track-bg);
  padding: 2px;
  border-radius: 7px;
}

.tp-day-toggle button {
  border: none;
  background: transparent;
  color: var(--ink-muted);
  font-size: 10.5px;
  padding: 3px 5px;
  border-radius: 5px;
  cursor: pointer;
}

.tp-day-toggle button.active {
  background: var(--lg-lens-bg);
  color: var(--ink-primary);
  font-weight: 600;
}

.tp-time-input {
  flex: 1;
  min-width: 0;
  height: 24px;
  border-radius: 7px;
  border: 1px solid var(--border-strong);
  background: var(--input-bg);
  color: var(--ink-primary);
  font-size: 11px;
  padding: 0 5px;
  outline: none;
}

.tp-apply {
  height: 24px;
  padding: 0 8px;
  border-radius: 7px;
  border: none;
  background: var(--jade);
  color: #fff;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}
</style>
