import type {
  BarEdge,
  GpuStatusInfo,
  ModeChangedPayload,
  ResizeDirection,
  WindowMode,
} from "../types";

export type UnlistenFn = () => void;

export interface ElectronSettledAPI {
  isElectron: boolean;
  loadData: () => Promise<string | null>;
  saveData: (payload: string) => Promise<boolean>;
  getStorageDir: () => Promise<string>;
  openStorageDir: () => Promise<boolean>;
  setWindowMode: (
    mode: WindowMode,
    focusInput: boolean
  ) => Promise<ModeChangedPayload>;
  snapBarEdge: () => Promise<BarEdge>;
  setAlwaysOnTop: (flag: boolean) => Promise<boolean>;
  updateShortcut: (shortcut: string) => Promise<string>;
  getWindowBounds: () => Promise<{
    x: number;
    y: number;
    width: number;
    height: number;
  }>;
  beginNativeDrag: () => void;
  endNativeDrag: () => Promise<boolean>;
  beginNativeResize: (direction?: ResizeDirection) => void;
  endNativeResize: () => Promise<boolean>;
  setWindowTitle: (title: string) => Promise<void>;
  toggleMaximize: () => Promise<boolean>;
  getGpuStatus: () => Promise<GpuStatusInfo>;
  setGpuConfig: (patch: {
    hardwareAcceleration?: boolean;
    highPerformanceGpu?: boolean;
  }) => Promise<{
    hardwareAcceleration: boolean;
    highPerformanceGpu: boolean;
    restartRequired: boolean;
  }>;
  relaunch: () => Promise<void>;
  createDesktopShortcut: () => Promise<{
    ok: boolean;
    path?: string;
    error?: string;
  }>;
  hideToTray: () => Promise<void>;
  minimize: () => Promise<void>;
  quit: () => Promise<void>;
  setTrayTooltip: (text: string) => Promise<void>;
  getAutoLaunch: () => Promise<boolean>;
  setAutoLaunch: (enabled: boolean) => Promise<boolean>;
  notify: (title: string, body: string, silent?: boolean) => Promise<void>;
  onModeChanged: (cb: (payload: ModeChangedPayload) => void) => () => void;
  onMaximizeChanged: (cb: (isMaximized: boolean) => void) => () => void;
  onFocusQuickInput: (cb: () => void) => () => void;
}

declare global {
  interface Window {
    settledAPI?: ElectronSettledAPI;
  }
}

export function isElectronRuntime(): boolean {
  return typeof window !== "undefined" && Boolean(window.settledAPI?.isElectron);
}

const LOCAL_FALLBACK_KEY = "settled_store_v1";

export async function bridgeLoadData(): Promise<string | null> {
  if (isElectronRuntime()) {
    return await window.settledAPI!.loadData();
  }
  return localStorage.getItem(LOCAL_FALLBACK_KEY);
}

export async function bridgeSaveData(payload: string): Promise<void> {
  if (isElectronRuntime()) {
    await window.settledAPI!.saveData(payload);
    return;
  }
  localStorage.setItem(LOCAL_FALLBACK_KEY, payload);
}

export async function bridgeGetStorageDirectory(): Promise<string> {
  if (isElectronRuntime()) {
    return await window.settledAPI!.getStorageDir();
  }
  return "浏览器本地存储 (LocalStorage 预览模式)";
}

export async function bridgeOpenStorageDirectory(): Promise<void> {
  if (isElectronRuntime()) {
    await window.settledAPI!.openStorageDir();
  }
}

export async function bridgeSetWindowMode(
  mode: WindowMode,
  focusInput = false
): Promise<ModeChangedPayload> {
  if (isElectronRuntime()) {
    return await window.settledAPI!.setWindowMode(mode, focusInput);
  }
  return {
    mode,
    barEdge: "right",
    alwaysOnTop: mode !== "main",
    focusInput,
  };
}

export async function bridgeSnapBarToEdge(): Promise<BarEdge> {
  if (isElectronRuntime()) {
    return await window.settledAPI!.snapBarEdge();
  }
  return "right";
}

export async function bridgeSetAlwaysOnTop(
  alwaysOnTop: boolean
): Promise<boolean> {
  if (isElectronRuntime()) {
    return await window.settledAPI!.setAlwaysOnTop(alwaysOnTop);
  }
  return alwaysOnTop;
}

export async function bridgeUpdateGlobalShortcut(
  shortcut: string
): Promise<string> {
  if (isElectronRuntime()) {
    return await window.settledAPI!.updateShortcut(shortcut);
  }
  return shortcut;
}

export async function bridgeToggleMaximize(): Promise<boolean> {
  if (isElectronRuntime()) {
    return await window.settledAPI!.toggleMaximize();
  }
  return false;
}

export async function bridgeGetGpuStatus(): Promise<GpuStatusInfo> {
  if (isElectronRuntime()) {
    return await window.settledAPI!.getGpuStatus();
  }
  return {
    hardwareAcceleration: true,
    highPerformanceGpu: true,
    activeHardwareAcceleration: true,
    activeHighPerformanceGpu: true,
    restartRequired: false,
    compositing: "enabled",
    rasterization: "enabled",
    gpuSummary: "浏览器预览模式",
  };
}

export async function bridgeSetGpuConfig(patch: {
  hardwareAcceleration?: boolean;
  highPerformanceGpu?: boolean;
}): Promise<{
  hardwareAcceleration: boolean;
  highPerformanceGpu: boolean;
  restartRequired: boolean;
}> {
  if (isElectronRuntime()) {
    return await window.settledAPI!.setGpuConfig(patch);
  }
  return {
    hardwareAcceleration: patch.hardwareAcceleration ?? true,
    highPerformanceGpu: patch.highPerformanceGpu ?? true,
    restartRequired: false,
  };
}

export async function bridgeRelaunchApp(): Promise<void> {
  if (isElectronRuntime()) {
    await window.settledAPI!.relaunch();
  }
}

export async function bridgeCreateDesktopShortcut(): Promise<{
  ok: boolean;
  path?: string;
  error?: string;
}> {
  if (isElectronRuntime()) {
    return await window.settledAPI!.createDesktopShortcut();
  }
  return { ok: false, error: "仅在桌面版可用" };
}

export function bridgeOnMaximizeChanged(
  handler: (isMaximized: boolean) => void
): UnlistenFn {
  if (isElectronRuntime()) {
    return window.settledAPI!.onMaximizeChanged(handler);
  }
  return () => {};
}

export async function bridgeHideToTray(): Promise<void> {
  if (isElectronRuntime()) {
    await window.settledAPI!.hideToTray();
  }
}

export async function bridgeMinimizeWindow(): Promise<void> {
  if (isElectronRuntime()) {
    await window.settledAPI!.minimize();
  }
}

export async function bridgeQuitApp(): Promise<void> {
  if (isElectronRuntime()) {
    await window.settledAPI!.quit();
    return;
  }
  window.close();
}

export async function bridgeSetTrayTooltip(text: string): Promise<void> {
  if (isElectronRuntime()) {
    await window.settledAPI!.setTrayTooltip(text);
  }
}

export async function bridgeSetWindowTitle(title: string): Promise<void> {
  if (isElectronRuntime()) {
    await window.settledAPI!.setWindowTitle(title);
  }
}

export async function bridgeGetAutoLaunch(): Promise<boolean> {
  if (isElectronRuntime()) {
    return await window.settledAPI!.getAutoLaunch();
  }
  return false;
}

export async function bridgeSetAutoLaunch(enabled: boolean): Promise<boolean> {
  if (isElectronRuntime()) {
    return await window.settledAPI!.setAutoLaunch(enabled);
  }
  return false;
}

export async function bridgeNotify(
  title: string,
  body: string,
  silent = false
): Promise<void> {
  if (isElectronRuntime()) {
    await window.settledAPI!.notify(title, body, silent);
    return;
  }
  if (typeof Notification !== "undefined" && Notification.permission === "granted") {
    new Notification(title, { body, silent });
  }
}

export async function bridgeOnModeChanged(
  handler: (payload: ModeChangedPayload) => void
): Promise<UnlistenFn> {
  if (isElectronRuntime()) {
    return window.settledAPI!.onModeChanged(handler);
  }
  return () => {};
}

export async function bridgeOnFocusQuickInput(
  handler: () => void
): Promise<UnlistenFn> {
  if (isElectronRuntime()) {
    return window.settledAPI!.onFocusQuickInput(handler);
  }
  return () => {};
}

/**
 * Zero-lag native window dragging helper across all 4 window modes:
 * Hands drag off to a 120Hz OS cursor-driven loop in Electron main process
 * with locked canonical DIP bounds (zero fractional-DPI drift, zero IPC flood).
 */
export function startPointerWindowDrag(
  e: PointerEvent,
  options: {
    threshold?: number;
    ignoreSelector?: string;
    onClick?: () => void;
    onDragStart?: () => void;
    onDragEnd?: () => void;
  } = {}
): void {
  if (e.button !== 0) return;
  if (options.ignoreSelector) {
    const src = e.target as HTMLElement | null;
    if (src?.closest(options.ignoreSelector)) return;
  }
  const threshold = options.threshold ?? 5;
  const target = e.currentTarget as HTMLElement | null;
  const pointerId = e.pointerId;
  const startScreenX = e.screenX;
  const startScreenY = e.screenY;

  let active = true;
  let dragging = false;

  try {
    target?.setPointerCapture(pointerId);
  } catch {
    // ignore
  }

  const onMove = (ev: PointerEvent) => {
    if (!active || dragging) return;
    const dx = ev.screenX - startScreenX;
    const dy = ev.screenY - startScreenY;

    if (Math.hypot(dx, dy) >= threshold) {
      dragging = true;
      options.onDragStart?.();
      if (isElectronRuntime()) {
        window.settledAPI!.beginNativeDrag();
      }
    }
  };

  const finishDrag = async () => {
    if (!active) return;
    active = false;
    cleanup();
    if (dragging) {
      if (isElectronRuntime()) {
        await window.settledAPI!.endNativeDrag();
      }
      options.onDragEnd?.();
    } else {
      options.onClick?.();
    }
  };

  const onUp = () => {
    void finishDrag();
  };

  const cleanup = () => {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onUp);
    window.removeEventListener("blur", onUp);
    try {
      target?.releasePointerCapture(pointerId);
    } catch {
      // ignore
    }
  };

  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);
  window.addEventListener("blur", onUp);
}

export function startPointerWindowResize(
  e: PointerEvent,
  direction: ResizeDirection = "se"
): void {
  if (e.button !== 0 || !isElectronRuntime()) return;
  e.preventDefault();
  e.stopPropagation();
  const target = e.currentTarget as HTMLElement | null;
  const pointerId = e.pointerId;
  try {
    target?.setPointerCapture(pointerId);
  } catch {
    // ignore
  }
  document.documentElement.classList.add("is-resizing");
  window.settledAPI!.beginNativeResize(direction);

  const onUp = () => {
    window.removeEventListener("pointerup", onUp);
    window.removeEventListener("pointercancel", onUp);
    window.removeEventListener("blur", onUp);
    document.documentElement.classList.remove("is-resizing");
    try {
      target?.releasePointerCapture(pointerId);
    } catch {
      // ignore
    }
    void window.settledAPI!.endNativeResize();
  };

  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);
  window.addEventListener("blur", onUp);
}
