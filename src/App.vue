<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watchEffect } from "vue";
import { useSettledStore } from "./composables/useSettledStore";
import MainWorkspace from "./components/MainWorkspace.vue";
import CompactPanel from "./components/CompactPanel.vue";
import FloatingBall from "./components/FloatingBall.vue";
import FloatingBar from "./components/FloatingBar.vue";
import SettingsModal from "./components/SettingsModal.vue";

const store = useSettledStore();

const systemPrefersDark = ref(
  typeof window !== "undefined" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
);

let mediaQuery: MediaQueryList | null = null;
const onMediaChange = (e: MediaQueryListEvent) => {
  systemPrefersDark.value = e.matches;
};

const resolvedTheme = computed(() => {
  if (store.settings.theme === "system") {
    return systemPrefersDark.value ? "dark" : "light";
  }
  return store.settings.theme;
});

watchEffect(() => {
  if (typeof document !== "undefined") {
    document.documentElement.setAttribute("data-theme", resolvedTheme.value);
  }
});

onMounted(async () => {
  mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
  mediaQuery.addEventListener("change", onMediaChange);
  await store.initStore();
});

onBeforeUnmount(() => {
  mediaQuery?.removeEventListener("change", onMediaChange);
});
</script>

<template>
  <FloatingBall v-if="store.windowMode.value === 'ball'" />
  <FloatingBar v-else-if="store.windowMode.value === 'bar'" />
  <CompactPanel v-else-if="store.windowMode.value === 'compact'" />
  <MainWorkspace v-else />

  <SettingsModal
    v-if="
      store.settingsOpen.value &&
      (store.windowMode.value === 'main' || store.windowMode.value === 'compact')
    "
  />

  <!-- Liquid Glass Undo-Delete / Status Floating Toast -->
  <Transition name="toast-pop">
    <div
      v-if="
        store.lastDeletedTodo.value &&
        (store.windowMode.value === 'main' || store.windowMode.value === 'compact')
      "
      class="undo-toast"
    >
      <span class="undo-text">
        已删除「{{ store.lastDeletedTodo.value.title }}」
      </span>
      <button
        type="button"
        class="undo-btn"
        @click="store.undoDeleteTodo()"
      >
        撤销
      </button>
    </div>
    <div
      v-else-if="
        store.statusToast.value &&
        (store.windowMode.value === 'main' || store.windowMode.value === 'compact')
      "
      class="undo-toast status-only"
    >
      <span class="undo-text">{{ store.statusToast.value }}</span>
    </div>
  </Transition>
</template>

<style scoped>
.undo-toast {
  position: fixed;
  left: 50%;
  bottom: 28px;
  transform: translateX(-50%);
  display: inline-flex;
  align-items: center;
  gap: 10px;
  max-width: min(360px, 84vw);
  padding: 7px 10px 7px 14px;
  border-radius: 9999px;
  background: var(--lg-lens-bg);
  border: 1px solid var(--lg-border-hover);
  box-shadow: var(--lg-chromatic-rim), var(--shadow-window);
  backdrop-filter: blur(18px) saturate(180%);
  -webkit-app-region: no-drag;
  z-index: 55;
}

.undo-toast.status-only {
  padding: 7px 15px;
}

.undo-text {
  font-size: 12px;
  color: var(--ink-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.undo-btn {
  border: none;
  border-radius: 9999px;
  padding: 4px 11px;
  font-size: 11.5px;
  font-weight: 600;
  background: var(--jade);
  color: #ffffff;
  cursor: pointer;
  flex-shrink: 0;
  transition: transform 0.24s var(--spring-bouncy);
}

.undo-btn:hover {
  transform: scale(1.06);
}

.undo-btn:active {
  transform: scale(0.93);
}

.toast-pop-enter-active,
.toast-pop-leave-active {
  transition: all 0.26s var(--spring-smooth);
}

.toast-pop-enter-from,
.toast-pop-leave-to {
  opacity: 0;
  transform: translate(-50%, 10px) scale(0.94);
}
</style>
