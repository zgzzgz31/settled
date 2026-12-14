<script setup lang="ts">
import { computed, ref } from "vue";
import {
  Cpu,
  Download,
  FolderOpen,
  Keyboard,
  Monitor,
  Power,
  RefreshCw,
  Timer,
  Upload,
  Volume2,
  X,
} from "lucide-vue-next";
import type {
  ExpandTarget,
  ExpandTrigger,
  MiniForm,
  SoundPreset,
  ThemePreference,
} from "../types";
import { useSettledStore } from "../composables/useSettledStore";
import { bridgeQuitApp } from "../utils/desktopBridge";
import GlassButton from "./GlassButton.vue";
import GlassSegmented, { type SegmentOption } from "./GlassSegmented.vue";
import GlassSlider from "./GlassSlider.vue";
import GlassSwitch from "./GlassSwitch.vue";

const store = useSettledStore();

const recordingShortcut = ref(false);
const exportToast = ref("");
const importInputRef = ref<HTMLInputElement | null>(null);

const miniFormOptions: SegmentOption<MiniForm>[] = [
  { label: "桌面悬浮球", value: "ball" },
  { label: "贴边悬浮条", value: "bar" },
];

const idlePresetOptions: SegmentOption<number>[] = [
  { label: "10 秒", value: 10 },
  { label: "20 秒", value: 20 },
  { label: "30 秒", value: 30 },
  { label: "60 秒", value: 60 },
  { label: "3 分钟", value: 180 },
];

const triggerOptions: SegmentOption<ExpandTrigger>[] = [
  { label: "鼠标靠近展开", value: "hover" },
  { label: "点击展开", value: "click" },
];

const expandTargetOptions: SegmentOption<ExpandTarget>[] = [
  { label: "恢复原位置", value: "last" },
  { label: "紧凑悬浮窗", value: "compact" },
];

const themeOptions: SegmentOption<ThemePreference>[] = [
  { label: "宣纸白", value: "light" },
  { label: "流光玻璃", value: "glass" },
  { label: "墨石黑", value: "dark" },
  { label: "曜石玻璃", value: "glass-dark" },
  { label: "跟随系统", value: "system" },
];

const focusMinuteOptions: SegmentOption<number>[] = [
  { label: "15 分钟", value: 15 },
  { label: "25 分钟", value: 25 },
  { label: "45 分钟", value: 45 },
];

const soundPresetOptions: SegmentOption<SoundPreset>[] = [
  { label: "清润木鱼", value: "woodblock" },
  { label: "液态水滴", value: "droplet" },
  { label: "柔和风铃", value: "chime" },
];

function onSelectSoundPreset(preset: SoundPreset) {
  store.settings.soundPreset = preset;
  if (store.settings.soundEnabled) {
    store.previewSound(preset, "reminder");
  }
}

const gpuRuntimeBadge = computed(() => {
  const g = store.gpuStatus.value;
  if (!g.activeHardwareAcceleration) {
    return "当前：软件兼容渲染（已关闭显卡加速）";
  }
  const raster =
    g.rasterization === "enabled_force" || g.rasterization === "enabled"
      ? "GPU 光栅化已加速"
      : "GPU 合成已开启";
  return `当前：${g.gpuSummary} · ${raster}`;
});

function onIdlePresetChange(sec: number) {
  store.settings.idleSeconds = sec;
  store.markInteraction();
}

function startRecordShortcut() {
  recordingShortcut.value = true;
}

function onShortcutKeyDown(e: KeyboardEvent) {
  if (!recordingShortcut.value) return;
  e.preventDefault();
  e.stopPropagation();

  if (e.key === "Escape") {
    recordingShortcut.value = false;
    return;
  }

  const ignoredKeys = ["Control", "Alt", "Shift", "Meta"];
  if (ignoredKeys.includes(e.key)) return;

  const mods: string[] = [];
  if (e.ctrlKey) mods.push("Ctrl");
  if (e.altKey) mods.push("Alt");
  if (e.shiftKey) mods.push("Shift");
  if (e.metaKey) mods.push("Super");

  if (mods.length === 0) {
    mods.push("Alt");
  }

  const keyName =
    e.code.startsWith("Key")
      ? e.code.slice(3)
      : e.code.startsWith("Digit")
      ? e.code.slice(5)
      : e.key.length === 1
      ? e.key.toUpperCase()
      : e.key;

  const combo = `${mods.join("+")}+${keyName}`;
  recordingShortcut.value = false;
  void store.applyShortcut(combo);
}

function downloadExport(kind: "md" | "json") {
  const content =
    kind === "md"
      ? store.exportAsMarkdown()
      : JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            todos: store.todos.value,
          },
          null,
          2
        );
  const mime =
    kind === "md"
      ? "text/markdown;charset=utf-8"
      : "application/json;charset=utf-8";
  const ext = kind === "md" ? "md" : "json";
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `落定_Settled_${store.todayKey.value}.${ext}`;
  a.click();
  URL.revokeObjectURL(url);
  exportToast.value = `已导出 ${ext.toUpperCase()} 文件`;
  setTimeout(() => {
    exportToast.value = "";
  }, 2200);
}

function triggerImportJson() {
  importInputRef.value?.click();
}

async function onImportFileChange(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  try {
    const text = await file.text();
    const res = store.importFromJson(text);
    exportToast.value = res.message;
    setTimeout(() => {
      exportToast.value = "";
    }, 2800);
  } catch {
    exportToast.value = "读取文件失败";
  }
}
</script>

<template>
  <div
    class="modal-backdrop"
    @click.self="store.settingsOpen.value = false"
    @keydown="onShortcutKeyDown"
  >
    <div class="settings-dialog">
      <div class="dialog-header">
        <div>
          <h3 class="dialog-title">偏好设置</h3>
          <p class="dialog-sub">落定 (Settled) v1.0 · 纯净本地离线软件</p>
        </div>
        <div class="dialog-header-actions">
          <GlassButton size="xs" @click="store.settingsOpen.value = false">
            完成
          </GlassButton>
          <GlassButton
            size="icon"
            title="关闭设置 (Esc)"
            @click="store.settingsOpen.value = false"
          >
            <X :size="15" />
          </GlassButton>
        </div>
      </div>

      <div class="dialog-body">
        <!-- Section 1: Idle Morphing -->
        <section class="setting-group">
          <div class="group-title">闲置自动收起与悬浮形态</div>

          <div class="setting-row">
            <div>
              <div class="row-label">长时间不动自动收起</div>
              <div class="row-desc">无操作达到设定时长后，自动收起为桌面悬浮态</div>
            </div>
            <GlassSwitch v-model="store.settings.idleEnabled" />
          </div>

          <div class="setting-row">
            <div class="row-label">收起后的形态</div>
            <GlassSegmented
              v-model="store.settings.miniForm"
              :options="miniFormOptions"
            />
          </div>

          <div class="setting-row">
            <div class="row-label">闲置等待时长</div>
            <GlassSegmented
              :model-value="store.settings.idleSeconds"
              :options="idlePresetOptions"
              size="xs"
              @update:model-value="onIdlePresetChange"
            />
          </div>

          <div class="setting-row">
            <div class="row-label">悬浮态唤醒方式</div>
            <GlassSegmented
              v-model="store.settings.expandTrigger"
              :options="triggerOptions"
            />
          </div>

          <div class="setting-row">
            <div class="row-label">唤醒后打开界面</div>
            <GlassSegmented
              v-model="store.settings.expandTarget"
              :options="expandTargetOptions"
            />
          </div>
        </section>

        <!-- Section 2: Appearance -->
        <section class="setting-group">
          <div class="group-title">视觉与窗口</div>

          <div class="setting-row">
            <div class="row-label">主题色调（新增 Apple / ColorOS 玻璃风格）</div>
            <GlassSegmented
              v-model="store.settings.theme"
              :options="themeOptions"
              size="xs"
            />
          </div>

          <div class="setting-row">
            <div class="row-label">
              液态玻璃不透明度 ({{ Math.round(store.settings.opacity * 100) }}%)
            </div>
            <GlassSlider
              v-model="store.settings.opacity"
              :min="0.58"
              :max="1"
              :step="0.02"
            />
          </div>

          <div class="setting-row">
            <div class="row-label">完整主窗口始终置顶</div>
            <GlassSwitch
              :model-value="store.settings.alwaysOnTop"
              @change="store.toggleAlwaysOnTop()"
            />
          </div>

          <div class="setting-row">
            <div>
              <div class="row-label">开机自动启动</div>
              <div class="row-desc">随 Windows 启动常驻系统托盘</div>
            </div>
            <GlassSwitch
              :model-value="store.autoLaunch.value"
              @change="store.toggleAutoLaunch()"
            />
          </div>
        </section>

        <!-- Section 2.2: Pomodoro Focus & Synthesized Sound -->
        <section class="setting-group">
          <div class="group-title">番茄专注与纯代码合成提示音</div>

          <div class="setting-row">
            <div>
              <div class="row-label gpu-label">
                <Timer :size="13" />
                <span>默认专注时长</span>
              </div>
              <div class="row-desc">
                可在任意待办或主界面一键开启，收起后悬浮球实时显示倒计时圆环
              </div>
            </div>
            <GlassSegmented
              v-model="store.settings.focusMinutes"
              :options="focusMinuteOptions"
              size="xs"
            />
          </div>

          <div class="setting-row">
            <div>
              <div class="row-label gpu-label">
                <Volume2 :size="13" />
                <span>启用自定义合成提示音</span>
              </div>
              <div class="row-desc">
                已禁用 Windows 系统默认叮咚声，全程由 Web Audio 纯代码实时声学合成
              </div>
            </div>
            <GlassSwitch v-model="store.settings.soundEnabled" />
          </div>

          <template v-if="store.settings.soundEnabled">
            <div class="setting-row">
              <div class="row-label">提示音色风格</div>
              <div class="sound-picker-cluster">
                <GlassSegmented
                  :model-value="store.settings.soundPreset"
                  :options="soundPresetOptions"
                  size="xs"
                  @update:model-value="onSelectSoundPreset"
                />
                <GlassButton
                  size="xs"
                  title="试听提醒提示音"
                  @click="store.previewSound(undefined, 'reminder')"
                >
                  <Volume2 :size="11" />
                  <span>试听</span>
                </GlassButton>
              </div>
            </div>

            <div class="setting-row">
              <div class="row-label">
                提示音量 ({{ Math.round(store.settings.soundVolume * 100) }}%)
              </div>
              <div class="sound-picker-cluster">
                <GlassSlider
                  v-model="store.settings.soundVolume"
                  :min="0.2"
                  :max="1"
                  :step="0.05"
                />
                <GlassButton
                  size="xs"
                  title="试听番茄专注完成三连和声"
                  @click="store.previewSound(undefined, 'focus')"
                >
                  <span>完成音</span>
                </GlassButton>
              </div>
            </div>
          </template>
        </section>

        <!-- Section 2.5: GPU Hardware Acceleration & Performance -->
        <section class="setting-group">
          <div class="group-title">性能与显卡硬件加速</div>

          <div class="setting-row">
            <div>
              <div class="row-label gpu-label">
                <Cpu :size="13" />
                <span>启用显卡硬件加速 (GPU Acceleration)</span>
              </div>
              <div class="row-desc">{{ gpuRuntimeBadge }}</div>
            </div>
            <GlassSwitch
              :model-value="store.gpuStatus.value.hardwareAcceleration"
              @change="
                (val) => store.updateGpuConfig({ hardwareAcceleration: val })
              "
            />
          </div>

          <div
            v-if="store.gpuStatus.value.hardwareAcceleration"
            class="setting-row"
          >
            <div>
              <div class="row-label">高性能独立显卡优先</div>
              <div class="row-desc">
                双显卡设备上优先启用独显 D3D11 光栅化，提升缩放与液态玻璃流畅度
              </div>
            </div>
            <GlassSwitch
              :model-value="store.gpuStatus.value.highPerformanceGpu"
              @change="
                (val) => store.updateGpuConfig({ highPerformanceGpu: val })
              "
            />
          </div>

          <div
            v-if="store.gpuStatus.value.restartRequired"
            class="setting-row restart-banner"
          >
            <div class="row-desc">
              显卡加速配置已保存，重启软件后立即生效
            </div>
            <GlassButton
              variant="tinted"
              size="xs"
              @click="store.relaunchApp()"
            >
              <RefreshCw :size="12" />
              <span>立即重启生效</span>
            </GlassButton>
          </div>
        </section>

        <!-- Section 3: Shortcut & Local Storage -->
        <section class="setting-group">
          <div class="group-title">全局快捷键与本地数据</div>

          <div class="setting-row">
            <div>
              <div class="row-label">全局秒呼秒记快捷键</div>
              <div
                class="row-desc"
                :class="{ error: !store.shortcutStatus.value.ok }"
              >
                {{ store.shortcutStatus.value.message }}
              </div>
            </div>

            <GlassButton
              size="sm"
              :variant="recordingShortcut ? 'vermilion' : 'clear'"
              :active="recordingShortcut"
              @click="startRecordShortcut"
            >
              <Keyboard :size="13" />
              <span>
                {{
                  recordingShortcut
                    ? "请按下组合键 (Esc取消)…"
                    : store.settings.globalShortcut || "点击绑定"
                }}
              </span>
            </GlassButton>
          </div>

          <div class="setting-row">
            <div class="storage-col">
              <div class="row-label">数据本地存储目录（含 .bak 自动备份）</div>
              <div class="row-desc mono">{{ store.storageDir.value }}</div>
            </div>
            <GlassButton
              size="xs"
              title="在资源管理器中打开本地数据目录"
              @click="store.openStorageDirectory()"
            >
              <FolderOpen :size="12" />
              <span>打开目录</span>
            </GlassButton>
          </div>

          <div class="setting-row">
            <div class="export-group">
              <GlassButton
                size="sm"
                :merge-pulse="true"
                @click="downloadExport('md')"
              >
                <Download :size="13" />
                <span>导出 Markdown</span>
              </GlassButton>
              <GlassButton
                size="sm"
                :merge-pulse="true"
                @click="downloadExport('json')"
              >
                <Download :size="13" />
                <span>备份 JSON</span>
              </GlassButton>
              <GlassButton
                size="sm"
                :merge-pulse="true"
                @click="triggerImportJson"
              >
                <Upload :size="13" />
                <span>恢复 JSON</span>
              </GlassButton>
              <input
                ref="importInputRef"
                type="file"
                accept=".json,application/json"
                class="hidden-file-input"
                @change="onImportFileChange"
              />
              <GlassButton
                size="sm"
                :merge-pulse="true"
                @click="store.createDesktopShortcut()"
              >
                <Monitor :size="13" />
                <span>桌面快捷方式</span>
              </GlassButton>
              <span v-if="exportToast" class="toast-tip">{{ exportToast }}</span>
            </div>

            <GlassButton
              variant="vermilion"
              size="sm"
              @click="bridgeQuitApp()"
            >
              <Power :size="13" />
              <span>彻底退出程序</span>
            </GlassButton>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
@keyframes dialogSpringIn {
  0% {
    opacity: 0;
    transform: scale(0.94) translateY(8px);
  }
  100% {
    opacity: 1;
    transform: scale(1) translateY(0);
  }
}

.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 14, 12, 0.36);
  backdrop-filter: blur(6px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 60;
  padding: 20px;
  -webkit-app-region: no-drag !important;
}

.modal-backdrop * {
  -webkit-app-region: no-drag !important;
}

.dialog-header-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.settings-dialog {
  width: 100%;
  max-width: 564px;
  max-height: 90vh;
  border-radius: 18px;
  background: var(--dialog-bg);
  backdrop-filter: blur(22px) saturate(180%);
  -webkit-backdrop-filter: blur(22px) saturate(180%);
  border: 1px solid var(--lg-border-hover);
  box-shadow: var(--lg-chromatic-rim), var(--shadow-window);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  animation: dialogSpringIn 0.28s var(--spring-smooth);
}

.gpu-label {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.sound-picker-cluster {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.restart-banner {
  border-color: color-mix(in srgb, var(--jade) 42%, transparent);
  background: var(--jade-soft);
}

.dialog-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px 12px;
  border-bottom: 1px solid var(--border-subtle);
}

.dialog-title {
  margin: 0;
  font-size: 15.5px;
  font-weight: 700;
}

.dialog-sub {
  margin: 3px 0 0;
  font-size: 11.5px;
  color: var(--ink-muted);
}

.dialog-body {
  padding: 14px 20px 18px;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.setting-group {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.group-title {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--jade);
  letter-spacing: 0.8px;
}

.setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px 12px;
  padding: 9px 12px;
  border-radius: 12px;
  background: var(--card-bg);
  border: 1px solid var(--border-subtle);
}

.row-label {
  font-size: 13px;
  font-weight: 500;
  color: var(--ink-primary);
}

.row-desc {
  margin-top: 2px;
  font-size: 11px;
  color: var(--ink-muted);
}

.row-desc.error {
  color: var(--vermilion);
}

.row-desc.mono {
  font-family: Consolas, monospace;
  word-break: break-all;
}

.range-slider {
  width: 156px;
  accent-color: var(--jade);
  cursor: pointer;
}

/* Liquid Glass Tactile Spring Switch */
.switch {
  position: relative;
  display: inline-block;
  width: 40px;
  height: 22px;
  flex-shrink: 0;
}

.switch input {
  opacity: 0;
  width: 0;
  height: 0;
}

.slider {
  position: absolute;
  inset: 0;
  cursor: pointer;
  background: var(--lg-track-bg);
  border: 1px solid var(--border-strong);
  border-radius: 999px;
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.12);
  transition: background 0.25s ease, border-color 0.25s ease;
}

.slider::before {
  position: absolute;
  content: "";
  height: 16px;
  width: 16px;
  left: 2px;
  top: 2px;
  background: linear-gradient(180deg, #ffffff 0%, #edeae4 100%);
  border-radius: 999px;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.22), inset 0 1px 0.5px #ffffff;
  transition:
    transform 0.34s var(--spring-bouncy),
    width 0.16s ease;
}

.switch:active .slider::before {
  width: 20px;
}

.switch input:checked + .slider {
  background: var(--jade);
  border-color: color-mix(in srgb, var(--jade) 70%, #ffffff 30%);
  box-shadow: inset 0 1px 0.5px rgba(255, 255, 255, 0.35);
}

.switch input:checked + .slider::before {
  transform: translateX(18px);
}

.switch:active input:checked + .slider::before {
  transform: translateX(14px);
}

.export-group {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.storage-col {
  flex: 1;
  min-width: 180px;
}

.hidden-file-input {
  display: none;
}

.toast-tip {
  font-size: 11px;
  color: var(--jade);
}

/* Responsive Compact Window Fit */
@media (max-width: 540px) {
  .modal-backdrop {
    padding: 10px;
  }

  .settings-dialog {
    max-height: 94vh;
    border-radius: 15px;
  }

  .dialog-header {
    padding: 12px 14px 10px;
  }

  .dialog-body {
    padding: 10px 14px 14px;
    gap: 12px;
  }

  .setting-row {
    padding: 8px 10px;
    gap: 8px;
  }

  .row-label {
    font-size: 12.5px;
  }
}
</style>
