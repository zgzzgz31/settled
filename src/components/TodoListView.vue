<script setup lang="ts">
import { computed, nextTick, reactive, ref, watch } from "vue";
import {
  Bell,
  Check,
  ChevronDown,
  ChevronRight,
  Flame,
  GripVertical,
  ListChecks,
  Plus,
  Repeat,
  RotateCcw,
  Sparkles,
  Timer,
  Trash2,
  X,
} from "lucide-vue-next";
import type { TodoItem, UrgencyLevel } from "../types";
import { useSettledStore } from "../composables/useSettledStore";
import {
  formatHumanRemindTime,
  formatHumanSettledTime,
  formatRecurrenceLabel,
} from "../utils/humanTime";
import TimePickerPopover from "./TimePickerPopover.vue";

const props = withDefaults(
  defineProps<{
    items: TodoItem[];
    settledItems?: TodoItem[];
    compact?: boolean;
    allowReorder?: boolean;
    emptyText?: string;
  }>(),
  {
    settledItems: () => [],
    compact: false,
    allowReorder: true,
    emptyText: "此刻无挂碍，诸事皆落定",
  }
);

const store = useSettledStore();

const showSettled = ref(true);
const editingId = ref<string | null>(null);
const editTitle = ref("");
const editNote = ref("");
const editInputRef = ref<HTMLInputElement | null>(null);
const reminderMenuId = ref<string | null>(null);
const expandedSubtaskIds = reactive<Set<string>>(new Set());
const subtaskDrafts = reactive<Record<string, string>>({});

function toggleSubtaskDrawer(id: string) {
  if (expandedSubtaskIds.has(id)) {
    expandedSubtaskIds.delete(id);
  } else {
    expandedSubtaskIds.add(id);
  }
}

function submitSubtask(todoId: string) {
  const val = (subtaskDrafts[todoId] || "").trim();
  if (!val) return;
  store.addSubtask(todoId, val);
  subtaskDrafts[todoId] = "";
}

function subtaskDoneCount(item: TodoItem): number {
  return (item.subtasks ?? []).filter((s) => s.done).length;
}

function isTaskFocusing(id: string): boolean {
  return store.focusSession.status !== "idle" && store.focusSession.todoId === id;
}

function onFocusTaskClick(item: TodoItem) {
  if (isTaskFocusing(item.id)) {
    if (store.focusSession.status === "completed") {
      store.startFocus(item);
    } else {
      store.togglePauseFocus();
    }
  } else {
    store.startFocus(item);
  }
}

function onSelectTodoReminder(id: string, ts: number | null) {
  store.updateTodo(id, { remindAt: ts, reminded: false });
  reminderMenuId.value = null;
}

function getRemindMeta(ts: number) {
  return formatHumanRemindTime(ts, store.nowTick.value);
}

// Pointer-based smooth drag reorder state
const draggingId = ref<string | null>(null);
const localOrderIds = ref<string[]>([]);

watch(
  () => props.items.map((i) => i.id),
  (ids) => {
    if (!draggingId.value) {
      localOrderIds.value = [...ids];
    }
  },
  { immediate: true }
);

const renderedItems = computed(() => {
  if (!draggingId.value) return props.items;
  const map = new Map(props.items.map((item) => [item.id, item]));
  return localOrderIds.value
    .map((id) => map.get(id))
    .filter((x): x is TodoItem => Boolean(x));
});

function urgencyLabel(u: UrgencyLevel): string {
  if (u === "urgent") return "加急";
  if (u === "important") return "重要";
  return "日常";
}

async function beginEdit(item: TodoItem) {
  editingId.value = item.id;
  editTitle.value = item.title;
  editNote.value = item.note;
  await nextTick();
  editInputRef.value?.focus();
}

function commitEdit(id: string) {
  if (editingId.value !== id) return;
  store.updateTodo(id, {
    title: editTitle.value,
    note: editNote.value,
  });
  editingId.value = null;
}

function cancelEdit() {
  editingId.value = null;
}

function onGripPointerDown(e: PointerEvent, item: TodoItem) {
  if (!props.allowReorder || props.items.length < 2) return;
  e.preventDefault();
  draggingId.value = item.id;
  localOrderIds.value = props.items.map((i) => i.id);

  const onMove = (ev: PointerEvent) => {
    if (!draggingId.value) return;
    const el = document.elementFromPoint(ev.clientX, ev.clientY);
    const row = el?.closest("[data-todo-id]") as HTMLElement | null;
    const overId = row?.dataset.todoId;
    if (!overId || overId === draggingId.value) return;

    const currentIdx = localOrderIds.value.indexOf(draggingId.value);
    const targetIdx = localOrderIds.value.indexOf(overId);
    if (currentIdx === -1 || targetIdx === -1) return;

    const next = [...localOrderIds.value];
    next.splice(currentIdx, 1);
    next.splice(targetIdx, 0, draggingId.value);
    localOrderIds.value = next;
  };

  const onUp = () => {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    if (draggingId.value) {
      store.reorderPendingTodos([...localOrderIds.value]);
      draggingId.value = null;
    }
  };

  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
}

function formatTime(ts: number | null): string {
  if (!ts) return "";
  const d = new Date(ts);
  return `${String(d.getHours()).padStart(2, "0")}:${String(
    d.getMinutes()
  ).padStart(2, "0")}`;
}
</script>

<template>
  <div
    class="todo-scroll-area"
    :class="{ compact: props.compact }"
    @click="reminderMenuId = null"
  >
    <!-- Empty calm state -->
    <div v-if="renderedItems.length === 0" class="empty-calm">
      <div class="empty-seal">定</div>
      <p class="empty-text">{{ props.emptyText }}</p>
    </div>

    <!-- Active Pending List -->
    <TransitionGroup
      v-else
      name="todo-list"
      tag="div"
      class="todo-group"
    >
      <div
        v-for="item in renderedItems"
        :key="item.id"
        :data-todo-id="item.id"
        class="todo-card"
        :class="[
          `urgency-${item.urgency}`,
          {
            dragging: draggingId === item.id,
            settling: store.settlingIds.has(item.id),
            'has-note': Boolean(item.note),
          },
        ]"
      >
        <div class="todo-card-main">
          <!-- Drag Grip -->
          <button
            v-if="props.allowReorder"
            class="grip-handle"
            title="上下拖拽调整顺序"
            @pointerdown="(e) => onGripPointerDown(e, item)"
          >
            <GripVertical :size="props.compact ? 12 : 14" />
          </button>

          <!-- Settle Check Circle -->
          <button
            class="settle-check"
            :class="{ checked: store.settlingIds.has(item.id) }"
            title="点击落定此事项"
            @click="store.toggleSettleTodo(item.id)"
          >
            <Check v-if="store.settlingIds.has(item.id)" :size="13" />
          </button>

          <!-- Content / Inline Editor -->
          <div class="todo-body" @dblclick="beginEdit(item)">
            <template v-if="editingId === item.id">
              <input
                ref="editInputRef"
                v-model="editTitle"
                class="inline-edit-input"
                placeholder="事项内容"
                @compositionstart="store.isImeComposing.value = true"
                @compositionend="store.isImeComposing.value = false"
                @keydown.enter="commitEdit(item.id)"
                @keydown.esc="cancelEdit"
              />
              <input
                v-model="editNote"
                class="inline-edit-note"
                placeholder="补充备注（回车保存，Esc 取消）"
                @compositionstart="store.isImeComposing.value = true"
                @compositionend="store.isImeComposing.value = false"
                @keydown.enter="commitEdit(item.id)"
                @keydown.esc="cancelEdit"
                @blur="commitEdit(item.id)"
              />
            </template>
            <template v-else>
              <div class="todo-title-row">
                <span class="todo-title">{{ item.title }}</span>
              </div>

              <p v-if="item.note" class="todo-note">{{ item.note }}</p>

              <!-- Compact & Main Meta Tag Row -->
              <div
                v-if="
                  props.compact ||
                  (item.recurrence && item.recurrence !== 'none') ||
                  (item.subtasks && item.subtasks.length > 0) ||
                  item.remindAt
                "
                class="todo-meta-row"
              >
                <button
                  v-if="props.compact"
                  type="button"
                  class="meta-urgency-chip"
                  :class="`pill-${item.urgency}`"
                  title="点击切换优先级（日常 / 重要 / 加急）"
                  @click.stop="store.cycleUrgency(item.id)"
                >
                  <Flame v-if="item.urgency === 'urgent'" :size="10" />
                  <Sparkles v-else-if="item.urgency === 'important'" :size="10" />
                  <span>{{ urgencyLabel(item.urgency) }}</span>
                </button>

                <button
                  v-if="props.compact"
                  type="button"
                  class="meta-focus-chip"
                  :class="{ active: isTaskFocusing(item.id) }"
                  :title="
                    isTaskFocusing(item.id)
                      ? '正在专注此项（点击暂停/继续）'
                      : `开启 ${store.settings.focusMinutes} 分钟番茄专注`
                  "
                  @click.stop="onFocusTaskClick(item)"
                >
                  <Timer :size="10" />
                  <span>
                    {{
                      isTaskFocusing(item.id)
                        ? store.focusFormatted.value
                        : "专注"
                    }}
                  </span>
                </button>

                <button
                  v-if="item.recurrence && item.recurrence !== 'none'"
                  type="button"
                  class="recurrence-badge"
                  title="点击切换重复周期（每日 / 工作日 / 每周 / 取消）"
                  @click.stop="store.cycleRecurrence(item.id)"
                >
                  <Repeat :size="10" />
                  {{ formatRecurrenceLabel(item.recurrence) }}
                </button>

                <button
                  v-if="item.subtasks && item.subtasks.length > 0"
                  type="button"
                  class="subtask-count-badge"
                  :class="{ open: expandedSubtaskIds.has(item.id) }"
                  title="展开或收起子步骤清单"
                  @click.stop="toggleSubtaskDrawer(item.id)"
                >
                  <ListChecks :size="10" />
                  {{ subtaskDoneCount(item) }}/{{ item.subtasks.length }}
                </button>

                <span
                  v-if="item.remindAt"
                  class="remind-badge"
                  :class="[`status-${getRemindMeta(item.remindAt).status}`]"
                >
                  <Bell :size="10" />
                  {{ getRemindMeta(item.remindAt).text }}
                </span>
              </div>
            </template>
          </div>

          <!-- Vermilion Seal Stamp Animation Overlay -->
          <span
            v-if="store.settlingIds.has(item.id)"
            class="settled-stamp-badge"
          >
            落定
          </span>

          <!-- Right Meta Actions (Horizontal in Main, Slim Vertical Rail in Compact!) -->
          <div
            v-else
            class="todo-actions"
            :class="{
              'actions-vertical': props.compact,
              'single-col': props.compact && Boolean(item.note),
            }"
          >
            <button
              v-if="!props.compact"
              class="urgency-pill"
              :class="`pill-${item.urgency}`"
              title="点击切换紧急程度"
              @click="store.cycleUrgency(item.id)"
            >
              <Flame v-if="item.urgency === 'urgent'" :size="11" />
              <Sparkles v-else-if="item.urgency === 'important'" :size="11" />
              <span>{{ urgencyLabel(item.urgency) }}</span>
            </button>

            <div class="action-icon-group">
              <button
                v-if="!props.compact"
                class="icon-btn hover-tool-btn focus-tool-btn"
                :class="{ active: isTaskFocusing(item.id) }"
                :title="
                  isTaskFocusing(item.id)
                    ? `专注中 ${store.focusFormatted.value}（点击暂停/继续）`
                    : `开启 ${store.settings.focusMinutes} 分钟番茄专注`
                "
                @click.stop="onFocusTaskClick(item)"
              >
                <Timer :size="13" />
              </button>

              <button
                class="icon-btn hover-tool-btn"
                :class="{
                  active:
                    expandedSubtaskIds.has(item.id) ||
                    Boolean(item.subtasks && item.subtasks.length),
                }"
                title="轻量子任务拆解 (Checklist)"
                @click.stop="toggleSubtaskDrawer(item.id)"
              >
                <ListChecks :size="props.compact ? 11 : 13" />
              </button>

              <button
                class="icon-btn hover-tool-btn"
                :class="{ active: Boolean(item.recurrence && item.recurrence !== 'none') }"
                :title="
                  item.recurrence && item.recurrence !== 'none'
                    ? `重复周期：${formatRecurrenceLabel(item.recurrence)}（点击切换）`
                    : '设为重复待办（每日 / 工作日 / 每周）'
                "
                @click.stop="store.cycleRecurrence(item.id)"
              >
                <Repeat :size="props.compact ? 11 : 13" />
              </button>

              <div class="remind-anchor">
                <button
                  class="icon-btn remind-btn"
                  :class="{ active: Boolean(item.remindAt) }"
                  title="设置到点桌面提醒"
                  @click.stop="
                    reminderMenuId = reminderMenuId === item.id ? null : item.id
                  "
                >
                  <Bell :size="props.compact ? 11 : 13" />
                </button>

                <div
                  v-if="reminderMenuId === item.id"
                  class="remind-pop-wrap"
                  :class="{ 'pop-left': props.compact }"
                  @click.stop
                >
                  <TimePickerPopover
                    :model-value="item.remindAt"
                    @select="(ts) => onSelectTodoReminder(item.id, ts)"
                    @close="reminderMenuId = null"
                  />
                </div>
              </div>

              <button
                class="icon-btn danger delete-btn"
                title="删除"
                @click="store.removeTodo(item.id)"
              >
                <Trash2 :size="props.compact ? 11 : 13" />
              </button>
            </div>
          </div>
        </div>

        <!-- Full-Width Lightweight Subtasks Checklist Drawer -->
        <div
          v-if="expandedSubtaskIds.has(item.id) && editingId !== item.id"
          class="subtask-drawer"
          @click.stop
          @dblclick.stop
        >
          <div
            v-for="sub in item.subtasks ?? []"
            :key="sub.id"
            class="subtask-row"
            :class="{ done: sub.done }"
          >
            <button
              type="button"
              class="subtask-check"
              :class="{ checked: sub.done }"
              @click="store.toggleSubtask(item.id, sub.id)"
            >
              <Check v-if="sub.done" :size="10" />
            </button>
            <span
              class="subtask-title"
              @click="store.toggleSubtask(item.id, sub.id)"
            >
              {{ sub.title }}
            </span>
            <button
              type="button"
              class="subtask-del"
              title="删除子步骤"
              @click="store.removeSubtask(item.id, sub.id)"
            >
              <X :size="11" />
            </button>
          </div>

          <div class="subtask-add-row">
            <input
              v-model="subtaskDrafts[item.id]"
              class="subtask-add-input"
              placeholder="添加子步骤，回车确认（全部勾选自动落定）…"
              @compositionstart="store.isImeComposing.value = true"
              @compositionend="store.isImeComposing.value = false"
              @keydown.enter.prevent="submitSubtask(item.id)"
              @keydown.esc.stop="expandedSubtaskIds.delete(item.id)"
            />
            <button
              type="button"
              class="subtask-add-btn"
              :disabled="!(subtaskDrafts[item.id] || '').trim()"
              title="添加子步骤"
              @click="submitSubtask(item.id)"
            >
              <Plus :size="12" />
            </button>
          </div>
        </div>
      </div>
    </TransitionGroup>

    <!-- Settled Today Section -->
    <div v-if="props.settledItems.length > 0" class="settled-section">
      <div class="settled-header">
        <button class="settled-toggle" @click="showSettled = !showSettled">
          <ChevronDown v-if="showSettled" :size="14" />
          <ChevronRight v-else :size="14" />
          <span>今日已落定 ({{ props.settledItems.length }})</span>
        </button>

        <button
          v-if="!props.compact"
          class="clear-settled-btn"
          title="清理今日已落定记录"
          @click="store.clearTodaySettled()"
        >
          清理
        </button>
      </div>

      <div v-if="showSettled" class="settled-list">
        <div
          v-for="done in props.settledItems"
          :key="done.id"
          class="settled-row"
        >
          <button
            class="settle-check done"
            title="撤回至待办"
            @click="store.toggleSettleTodo(done.id)"
          >
            <Check :size="12" />
          </button>

          <div class="settled-body">
            <span class="settled-title">{{ done.title }}</span>
            <span v-if="done.settledAt" class="settled-time">
              {{ formatHumanSettledTime(done.settledAt, store.nowTick.value) }}
            </span>
          </div>

          <div class="settled-row-actions">
            <button
              class="icon-btn"
              title="重新移回待落定"
              @click="store.toggleSettleTodo(done.id)"
            >
              <RotateCcw :size="12" />
            </button>
            <button
              class="icon-btn danger"
              title="删除记录"
              @click="store.removeTodo(done.id)"
            >
              <Trash2 :size="12" />
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.todo-scroll-area {
  flex: 1;
  overflow-y: auto;
  padding: 4px 2px 14px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.empty-calm {
  padding: 44px 16px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  opacity: 0.78;
}

.empty-seal {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  border: 1.5px solid var(--border-strong);
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: "STKaiti", "KaiTi", "Songti SC", serif;
  font-size: 21px;
  color: var(--jade);
  background: var(--jade-soft);
}

.empty-text {
  margin: 0;
  font-size: 13px;
  color: var(--ink-secondary);
  letter-spacing: 0.6px;
}

.todo-group {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.todo-card {
  position: relative;
  display: flex;
  flex-direction: column;
  padding: 10px 11px 10px 8px;
  border-radius: 12px;
  background: var(--card-bg);
  border: 1px solid var(--border-subtle);
  transition: background 0.16s ease, border-color 0.16s ease,
    box-shadow 0.16s ease;
}

.compact .todo-card {
  padding: 9px 7px 9px 6px;
}

.todo-card-main {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  width: 100%;
}

.compact .todo-card-main {
  gap: 6px;
}

.todo-card:hover {
  background: var(--card-bg-hover);
  border-color: var(--border-strong);
}

.todo-card.urgency-urgent {
  border-left: 3px solid var(--vermilion);
}

.todo-card.urgency-important {
  border-left: 3px solid var(--ochre);
}

.todo-card.dragging {
  opacity: 0.86;
  border-color: var(--jade);
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.12);
  z-index: 5;
}

.grip-handle {
  margin-top: 2px;
  padding: 2px;
  border: none;
  background: transparent;
  color: var(--ink-muted);
  cursor: grab;
  opacity: 0.45;
  display: flex;
  align-items: center;
  transition: opacity 0.15s ease;
}

.todo-card:hover .grip-handle {
  opacity: 0.95;
}

.grip-handle:active {
  cursor: grabbing;
}

.settle-check {
  margin-top: 2px;
  width: 20px;
  height: 20px;
  flex-shrink: 0;
  border-radius: 7px;
  border: 1.5px solid var(--ink-muted);
  background: var(--lg-bg-subtle);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  padding: 0;
  transition:
    transform 0.3s var(--spring-bouncy),
    border-color 0.18s ease,
    background 0.18s ease,
    box-shadow 0.2s ease;
}

.settle-check:hover {
  transform: scale(1.12);
  border-color: var(--jade);
  background: var(--jade-soft);
  box-shadow: 0 0 0 3px var(--jade-soft);
}

.settle-check:active {
  transform: scale(0.86);
}

.settle-check.checked,
.settle-check.done {
  border-color: var(--jade);
  background: linear-gradient(180deg, color-mix(in srgb, var(--jade) 86%, #fff 14%) 0%, var(--jade) 100%);
  color: #fff;
  box-shadow: inset 0 1px 0.5px rgba(255, 255, 255, 0.45), 0 2px 6px var(--jade-soft);
}

.todo-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.todo-title {
  font-size: 13.5px;
  line-height: 1.45;
  color: var(--ink-primary);
  word-break: break-word;
}

.todo-note {
  margin: 0;
  font-size: 11.5px;
  line-height: 1.4;
  color: var(--ink-secondary);
  word-break: break-word;
}

.inline-edit-input,
.inline-edit-note {
  width: 100%;
  border-radius: 6px;
  border: 1px solid var(--jade);
  background: var(--input-bg);
  color: var(--ink-primary);
  padding: 4px 7px;
  font-size: 13px;
  outline: none;
}

.inline-edit-note {
  margin-top: 4px;
  font-size: 11.5px;
  border-color: var(--border-strong);
}

.todo-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.action-icon-group {
  display: flex;
  align-items: center;
  gap: 3px;
}

/* Compact Mode: Vertical small button dock so text gets ~2.6x more horizontal breathing room! */
.todo-actions.actions-vertical {
  flex-direction: column;
  align-items: center;
  justify-content: center;
  align-self: stretch;
  margin-left: 2px;
}

.todo-actions.actions-vertical .action-icon-group {
  display: grid;
  grid-template-columns: repeat(2, 21px);
  grid-auto-rows: 21px;
  gap: 3px;
  align-items: center;
  justify-items: center;
}

/* When card has note (taller card), stack into an ultra-slim single vertical column (22px wide!) */
.todo-actions.actions-vertical.single-col .action-icon-group {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
}

.todo-actions.actions-vertical .icon-btn {
  width: 20px;
  height: 20px;
  border-radius: 7px;
}

.todo-meta-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 3px;
}

.meta-urgency-chip {
  display: inline-flex;
  align-items: center;
  gap: 2.5px;
  height: 18px;
  padding: 0 6px;
  border-radius: 999px;
  border: 1px solid var(--lg-border);
  font-family: inherit;
  font-size: 10px;
  font-weight: 500;
  cursor: pointer;
  transition: transform 0.2s var(--spring-bouncy), opacity 0.16s ease;
}

.meta-urgency-chip:hover {
  transform: scale(1.06);
}

.meta-urgency-chip.pill-normal {
  background: var(--lg-track-bg);
  border-color: transparent;
  color: var(--ink-muted);
  opacity: 0;
  pointer-events: none;
}

.todo-card:hover .meta-urgency-chip.pill-normal {
  opacity: 0.9;
  pointer-events: auto;
}

.meta-focus-chip {
  display: inline-flex;
  align-items: center;
  gap: 2.5px;
  height: 18px;
  padding: 0 6px;
  border-radius: 999px;
  border: 1px solid transparent;
  background: var(--lg-track-bg);
  color: var(--ink-secondary);
  font-family: inherit;
  font-size: 10px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  opacity: 0;
  pointer-events: none;
  transition: transform 0.2s var(--spring-bouncy), opacity 0.16s ease, background 0.16s ease, color 0.16s ease;
}

.todo-card:hover .meta-focus-chip {
  opacity: 0.92;
  pointer-events: auto;
}

.meta-focus-chip:hover {
  background: var(--jade-soft);
  color: var(--jade);
  transform: scale(1.06);
}

.meta-focus-chip.active {
  opacity: 1;
  pointer-events: auto;
  background: var(--jade-soft);
  border-color: color-mix(in srgb, var(--jade) 38%, transparent);
  color: var(--jade);
  font-weight: 600;
}

.focus-tool-btn.active {
  color: var(--jade) !important;
  background: var(--jade-soft) !important;
  border-color: color-mix(in srgb, var(--jade) 38%, transparent) !important;
}

.urgency-pill {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 23px;
  padding: 0 8px;
  border-radius: 999px;
  border: 1px solid var(--lg-border);
  box-shadow: var(--lg-specular-rim);
  backdrop-filter: blur(8px) saturate(140%);
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  transition:
    transform 0.3s var(--spring-bouncy),
    box-shadow 0.2s ease,
    background 0.2s ease,
    opacity 0.18s ease;
}

.urgency-pill:hover {
  transform: translateY(-1px) scale(1.06);
  box-shadow: var(--lg-specular-rim), var(--lg-shadow);
}

.urgency-pill:active {
  transform: scale(0.92);
}

.pill-normal {
  background: var(--lg-bg);
  color: var(--ink-muted);
  opacity: 0;
}

.todo-card:hover .pill-normal {
  opacity: 1;
}

.pill-important {
  background: var(--ochre-soft);
  border-color: color-mix(in srgb, var(--ochre) 34%, transparent);
  color: var(--ochre);
}

.pill-urgent {
  background: var(--vermilion-soft);
  border-color: color-mix(in srgb, var(--vermilion) 36%, transparent);
  color: var(--vermilion);
}

.todo-title-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.remind-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 10.5px;
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--jade-soft);
  color: var(--jade);
}

.remind-badge.status-soon {
  background: var(--ochre-soft);
  color: var(--ochre);
}

.remind-badge.status-overdue {
  background: var(--vermilion-soft);
  color: var(--vermilion);
}

.recurrence-badge,
.subtask-count-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 10.5px;
  padding: 1px 6px;
  border-radius: 999px;
  border: none;
  cursor: pointer;
  font-family: inherit;
  transition: transform 0.2s var(--spring-bouncy), opacity 0.15s ease;
}

.recurrence-badge {
  background: var(--ochre-soft);
  color: var(--ochre);
}

.subtask-count-badge {
  background: var(--lg-track-bg);
  color: var(--ink-secondary);
}

.subtask-count-badge.open {
  background: var(--jade-soft);
  color: var(--jade);
}

.recurrence-badge:hover,
.subtask-count-badge:hover {
  transform: scale(1.06);
}

.subtask-drawer {
  margin-top: 8px;
  width: 100%;
  padding: 7px 9px;
  border-radius: 9px;
  background: rgba(var(--bg-sidebar-rgb), 0.42);
  border: 1px solid var(--border-subtle);
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.subtask-row {
  display: flex;
  align-items: center;
  gap: 7px;
  min-height: 22px;
}

.subtask-check {
  width: 15px;
  height: 15px;
  flex-shrink: 0;
  border-radius: 50%;
  border: 1.4px solid var(--ink-muted);
  background: transparent;
  color: #fff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  padding: 0;
  transition: transform 0.24s var(--spring-bouncy), background 0.16s ease, border-color 0.16s ease;
}

.subtask-check:hover {
  border-color: var(--jade);
  transform: scale(1.1);
}

.subtask-check.checked {
  border-color: var(--jade);
  background: var(--jade);
}

.subtask-title {
  flex: 1;
  min-width: 0;
  font-size: 12px;
  color: var(--ink-primary);
  cursor: pointer;
  word-break: break-word;
}

.subtask-row.done .subtask-title {
  color: var(--ink-muted);
  text-decoration: line-through;
}

.subtask-del {
  border: none;
  background: transparent;
  color: var(--ink-muted);
  cursor: pointer;
  width: 18px;
  height: 18px;
  border-radius: 5px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  opacity: 0;
  padding: 0;
  transition: opacity 0.15s ease, color 0.15s ease, background 0.15s ease;
}

.subtask-row:hover .subtask-del {
  opacity: 1;
}

.subtask-del:hover {
  color: var(--vermilion);
  background: var(--vermilion-soft);
}

.subtask-add-row {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-top: 2px;
  padding-top: 5px;
  border-top: 1px dashed var(--border-subtle);
}

.subtask-add-input {
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  color: var(--ink-primary);
  font-size: 11.5px;
  outline: none;
}

.subtask-add-input::placeholder {
  color: var(--ink-muted);
}

.subtask-add-btn {
  width: 20px;
  height: 20px;
  border-radius: 6px;
  border: none;
  background: var(--jade-soft);
  color: var(--jade);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  padding: 0;
  flex-shrink: 0;
  transition: transform 0.2s var(--spring-bouncy), opacity 0.15s ease;
}

.subtask-add-btn:disabled {
  opacity: 0.35;
  cursor: default;
}

.subtask-add-btn:not(:disabled):hover {
  transform: scale(1.08);
  background: var(--jade);
  color: #fff;
}

.hover-tool-btn {
  width: 24px;
  height: 24px;
  opacity: 0;
}

.todo-card:hover .hover-tool-btn,
.hover-tool-btn.active {
  opacity: 1;
}

.remind-anchor {
  position: relative;
}

.remind-btn {
  width: 24px;
  height: 24px;
  opacity: 0;
}

.todo-card:hover .remind-btn,
.remind-btn.active {
  opacity: 1;
}

.remind-pop-wrap {
  position: absolute;
  top: 30px;
  right: 0;
  z-index: 40;
}

.remind-pop-wrap.pop-left {
  top: -6px;
  right: 26px;
}

.delete-btn {
  width: 24px;
  height: 24px;
  opacity: 0;
}

.todo-card:hover .delete-btn {
  opacity: 1;
}

.settled-section {
  border-top: 1px dashed var(--border-subtle);
  padding-top: 10px;
}

.settled-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 6px;
}

.settled-toggle {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border: none;
  background: transparent;
  color: var(--ink-secondary);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  padding: 2px 4px;
}

.clear-settled-btn {
  border: none;
  background: transparent;
  color: var(--ink-muted);
  font-size: 11.5px;
  cursor: pointer;
  padding: 2px 6px;
  border-radius: 6px;
}

.clear-settled-btn:hover {
  color: var(--vermilion);
  background: var(--vermilion-soft);
}

.settled-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.settled-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  border-radius: 9px;
  background: rgba(var(--bg-sidebar-rgb), 0.35);
}

.settled-body {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.settled-title {
  font-size: 12.5px;
  color: var(--ink-muted);
  text-decoration: line-through;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.settled-time {
  font-size: 11px;
  color: var(--jade);
  flex-shrink: 0;
  opacity: 0.85;
}

.settled-row-actions {
  display: flex;
  align-items: center;
  gap: 2px;
  opacity: 0;
  transition: opacity 0.15s ease;
}

.settled-row:hover .settled-row-actions {
  opacity: 1;
}
</style>
