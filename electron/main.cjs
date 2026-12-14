const {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  Tray,
  screen,
  globalShortcut,
  nativeImage,
  Notification,
  shell,
} = require("electron");
const path = require("path");
const fs = require("fs");

// Enforce single instance
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
  process.exit(0);
}

app.setAppUserModelId("com.settled.todo");

// --- Pre-Ready GPU / Hardware Acceleration Bootstrap ---
const DEFAULT_GPU_CONFIG = {
  hardwareAcceleration: true,
  highPerformanceGpu: true,
};

function getGpuConfigPath() {
  return path.join(app.getPath("userData"), "gpu-config.json");
}

function readGpuConfigSync() {
  try {
    const p = getGpuConfigPath();
    if (fs.existsSync(p)) {
      const parsed = JSON.parse(fs.readFileSync(p, "utf-8"));
      return {
        hardwareAcceleration:
          typeof parsed.hardwareAcceleration === "boolean"
            ? parsed.hardwareAcceleration
            : true,
        highPerformanceGpu:
          typeof parsed.highPerformanceGpu === "boolean"
            ? parsed.highPerformanceGpu
            : true,
      };
    }
  } catch {
    // ignore corrupt config
  }
  return { ...DEFAULT_GPU_CONFIG };
}

function writeGpuConfigSync(cfg) {
  const dir = app.getPath("userData");
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(getGpuConfigPath(), JSON.stringify(cfg, null, 2), "utf-8");
}

const activeGpuConfig = readGpuConfigSync();
let savedGpuConfig = { ...activeGpuConfig };
let gpuRestartRequired = false;

if (!activeGpuConfig.hardwareAcceleration) {
  app.disableHardwareAcceleration();
} else {
  app.commandLine.appendSwitch("ignore-gpu-blocklist");
  app.commandLine.appendSwitch("enable-gpu-rasterization");
  app.commandLine.appendSwitch("enable-accelerated-2d-canvas");
  app.commandLine.appendSwitch("use-angle", "d3d11");
  if (activeGpuConfig.highPerformanceGpu) {
    app.commandLine.appendSwitch("force_high_performance_gpu");
  }
}

let mainWindow = null;
let tray = null;
let isQuitting = false;
let isTransitioningMode = false;
let nativeDragTimer = null;
let nativeDragOriginCursor = null;
let nativeDragOriginPos = null;
let nativeDragLockedSize = null;
let nativeDragLastPos = null;
let nativeResizeTimer = null;
let nativeResizeOriginCursor = null;
let nativeResizeOriginBounds = null;
let nativeResizeDirection = "se";
let nativeResizeMinSize = { width: 680, height: 480 };
let nativeResizeLastSize = null;
let resizeAwaitingPaint = false;
let resizeLastDispatchAt = 0;

const geo = {
  currentMode: "main", // 'main' | 'compact' | 'ball' | 'bar'
  lastExpandedMode: "main",
  userAlwaysOnTop: false,
  isSoftMaximized: false,
  preMaxRect: null,
  mainRect: null,
  compactRect: null,
  ballPos: null,
  barY: null,
  barEdge: "right", // 'left' | 'right'
  currentShortcut: null,
};

let geoSaveTimer = null;

function getGeoFilePath() {
  return path.join(getDataDir(), "window-geo.json");
}

function loadSavedGeometry() {
  try {
    const p = getGeoFilePath();
    if (!fs.existsSync(p)) return;
    const raw = JSON.parse(fs.readFileSync(p, "utf-8"));
    const isValidRect = (r, minW, minH) =>
      r &&
      typeof r.x === "number" &&
      typeof r.y === "number" &&
      typeof r.width === "number" &&
      typeof r.height === "number" &&
      r.width >= minW &&
      r.height >= minH;
    if (isValidRect(raw.mainRect, 700, 500)) {
      geo.mainRect = { ...raw.mainRect };
      geo.preMaxRect = { ...raw.mainRect };
    }
    if (isValidRect(raw.compactRect, 336, 420)) {
      geo.compactRect = { ...raw.compactRect };
    }
    if (raw.ballPos && typeof raw.ballPos.x === "number" && typeof raw.ballPos.y === "number") {
      geo.ballPos = { x: Math.round(raw.ballPos.x), y: Math.round(raw.ballPos.y) };
    }
    if (typeof raw.barY === "number") {
      geo.barY = Math.round(raw.barY);
    }
    if (raw.barEdge === "left" || raw.barEdge === "right") {
      geo.barEdge = raw.barEdge;
    }
  } catch {
    // ignore corrupt geometry file
  }
}

function saveGeometryNow() {
  try {
    const payload = {
      mainRect: geo.mainRect,
      compactRect: geo.compactRect,
      ballPos: geo.ballPos,
      barY: geo.barY,
      barEdge: geo.barEdge,
    };
    fs.writeFileSync(getGeoFilePath(), JSON.stringify(payload, null, 2), "utf-8");
  } catch {
    // ignore write error
  }
}

function scheduleGeometrySave() {
  if (geoSaveTimer) clearTimeout(geoSaveTimer);
  geoSaveTimer = setTimeout(() => {
    geoSaveTimer = null;
    saveGeometryNow();
  }, 350);
}

function clampRectAcrossDisplays(x, y, width, height) {
  const displays = screen.getAllDisplays();
  const cx = x + width / 2;
  const cy = y + height / 2;
  let targetArea = screen.getPrimaryDisplay().workArea;
  for (const d of displays) {
    const a = d.workArea;
    if (cx >= a.x && cx <= a.x + a.width && cy >= a.y && cy <= a.y + a.height) {
      targetArea = a;
      break;
    }
  }
  return clampRect(x, y, width, height, targetArea);
}

function getIcoPath() {
  const candidates = [
    path.join(process.resourcesPath || "", "icon.ico"),
    path.join(__dirname, "..", "assets", "icon.ico"),
  ];
  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  return null;
}

function getIconPath() {
  const candidates = [
    path.join(process.resourcesPath || "", "icon.png"),
    path.join(__dirname, "..", "assets", "icon.png"),
  ];
  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  return null;
}

function getWorkAreaForWindow(win) {
  try {
    if (win && !win.isDestroyed()) {
      const b = win.getBounds();
      return screen.getDisplayMatching(b).workArea;
    }
  } catch {
    // fallback below
  }
  return screen.getPrimaryDisplay().workArea;
}

function clampRect(x, y, width, height, area) {
  const maxX = Math.max(area.x, area.x + area.width - width);
  const maxY = Math.max(area.y, area.y + area.height - height);
  return {
    x: Math.round(Math.min(Math.max(x, area.x), maxX)),
    y: Math.round(Math.min(Math.max(y, area.y), maxY)),
    width: Math.round(width),
    height: Math.round(height),
  };
}

function getCanonicalSizeForMode(mode, area) {
  if (mode === "ball") return { width: 112, height: 112 };
  if (mode === "bar") return { width: 52, height: 196 };
  if (mode === "compact") {
    return {
      width: geo.compactRect ? Math.max(geo.compactRect.width, 336) : 396,
      height: geo.compactRect ? Math.max(geo.compactRect.height, 420) : 556,
    };
  }
  const maxW = Math.max(700, area.width - 40);
  const maxH = Math.max(500, area.height - 40);
  if (geo.mainRect) {
    return {
      width: Math.min(maxW, Math.max(700, geo.mainRect.width)),
      height: Math.min(maxH, Math.max(500, geo.mainRect.height)),
    };
  }
  return {
    width: Math.min(880, maxW),
    height: Math.min(640, maxH),
  };
}

function snapshotCurrentGeometry(includeSize = false) {
  if (!mainWindow || mainWindow.isDestroyed() || isTransitioningMode) return;
  const b = mainWindow.getBounds();
  const area = getWorkAreaForWindow(mainWindow);

  if (geo.currentMode === "main") {
    // NEVER overwrite saved normal mainRect with a maximized or near-fullscreen rect
    const isNearFull = b.width >= area.width - 12 && b.height >= area.height - 12;
    if (!geo.isSoftMaximized && !mainWindow.isMaximized() && !isNearFull && b.width >= 500 && b.height >= 380) {
      const prevSize = geo.mainRect
        ? { width: geo.mainRect.width, height: geo.mainRect.height }
        : getCanonicalSizeForMode("main", area);
      geo.mainRect = {
        x: b.x,
        y: b.y,
        width: includeSize ? b.width : prevSize.width,
        height: includeSize ? b.height : prevSize.height,
      };
    }
  } else if (geo.currentMode === "compact") {
    if (b.width >= 260 && b.height >= 300) {
      const prevSize = geo.compactRect
        ? { width: geo.compactRect.width, height: geo.compactRect.height }
        : getCanonicalSizeForMode("compact", area);
      geo.compactRect = {
        x: b.x,
        y: b.y,
        width: includeSize ? b.width : prevSize.width,
        height: includeSize ? b.height : prevSize.height,
      };
    }
  } else if (geo.currentMode === "ball") {
    geo.ballPos = { x: b.x, y: b.y };
  } else if (geo.currentMode === "bar") {
    const centerX = b.x + b.width / 2;
    geo.barEdge = centerX < area.x + area.width / 2 ? "left" : "right";
    geo.barY = b.y;
  }
}

function setSoftMaximizedState(flag) {
  if (geo.isSoftMaximized === flag) return;
  geo.isSoftMaximized = flag;
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("settled://maximize-changed", flag);
  }
}

function toggleSoftMaximize() {
  if (!mainWindow || mainWindow.isDestroyed() || geo.currentMode !== "main") {
    return false;
  }
  const area = getWorkAreaForWindow(mainWindow);
  if (geo.isSoftMaximized) {
    const fallback = getCanonicalSizeForMode("main", area);
    const restore = geo.preMaxRect || geo.mainRect || {
      x: Math.round(area.x + (area.width - fallback.width) / 2),
      y: Math.round(area.y + (area.height - fallback.height) / 2),
      width: fallback.width,
      height: fallback.height,
    };
    const clamped = clampRect(
      restore.x,
      restore.y,
      Math.min(area.width - 40, Math.max(restore.width, 700)),
      Math.min(area.height - 40, Math.max(restore.height, 500)),
      area
    );
    isTransitioningMode = true;
    setFramelessBounds(clamped);
    setSoftMaximizedState(false);
    geo.mainRect = clamped;
    setTimeout(() => {
      isTransitioningMode = false;
    }, 60);
    return false;
  } else {
    const cur = mainWindow.getBounds();
    const size = getCanonicalSizeForMode("main", area);
    geo.preMaxRect = {
      x: cur.x,
      y: cur.y,
      width: size.width,
      height: size.height,
    };
    geo.mainRect = { ...geo.preMaxRect };
    isTransitioningMode = true;
    setFramelessBounds({
      x: area.x,
      y: area.y,
      width: area.width,
      height: area.height,
    });
    setSoftMaximizedState(true);
    setTimeout(() => {
      isTransitioningMode = false;
    }, 60);
    return true;
  }
}

function setFramelessBounds(rect) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  // NEVER call setResizable(true/false) dynamically on Windows frameless transparent windows.
  // Keep thickFrame:true + hasShadow:false + roundedCorners:false so DWM never paints a ghost white titlebar.
  mainWindow.setBounds(rect, false);
}

function applyWindowMode(targetMode, focusInput = false) {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return {
      mode: targetMode,
      barEdge: geo.barEdge,
      alwaysOnTop: geo.userAlwaysOnTop,
      focusInput,
    };
  }

  const area = getWorkAreaForWindow(mainWindow);
  const prevMode = geo.currentMode;

  snapshotCurrentGeometry();

  if (
    (prevMode === "main" || prevMode === "compact") &&
    (targetMode === "ball" || targetMode === "bar")
  ) {
    geo.lastExpandedMode = prevMode;
  }

  if (mainWindow.isMaximized() && targetMode !== "main") {
    mainWindow.unmaximize();
  }
  if (targetMode !== "main" && geo.isSoftMaximized) {
    setSoftMaximizedState(false);
  }
  if (mainWindow.isMinimized()) {
    mainWindow.restore();
  }

  let targetRect;
  let alwaysOnTop = true;
  // Floating Ball & Edge Bar live quietly in the system tray (hidden from bottom taskbar);
  // Expanded Main Window & Compact Floating Panel show on the bottom taskbar.
  const skipTaskbar = targetMode === "ball" || targetMode === "bar";

  if (targetMode === "main") {
    alwaysOnTop = geo.userAlwaysOnTop;

    if (geo.mainRect) {
      targetRect = clampRect(
        geo.mainRect.x,
        geo.mainRect.y,
        Math.max(geo.mainRect.width, 700),
        Math.max(geo.mainRect.height, 500),
        area
      );
    } else {
      const w = Math.min(880, area.width - 40);
      const h = Math.min(640, area.height - 40);
      targetRect = {
        x: Math.round(area.x + (area.width - w) / 2),
        y: Math.round(area.y + (area.height - h) / 2),
        width: Math.round(w),
        height: Math.round(h),
      };
    }
  } else if (targetMode === "compact") {
    alwaysOnTop = true;

    const w = geo.compactRect ? Math.max(geo.compactRect.width, 330) : 396;
    const h = geo.compactRect ? Math.max(geo.compactRect.height, 400) : 556;

    // Always restore compact window to its saved position (never force-stick to right edge)
    if (geo.compactRect) {
      targetRect = clampRect(geo.compactRect.x, geo.compactRect.y, w, h, area);
    } else if (geo.mainRect) {
      const cx = geo.mainRect.x + Math.round((geo.mainRect.width - w) / 2);
      const cy = geo.mainRect.y + Math.round((geo.mainRect.height - h) / 2);
      targetRect = clampRect(cx, cy, w, h, area);
    } else {
      targetRect = clampRect(
        area.x + Math.round((area.width - w) / 2),
        area.y + Math.round((area.height - h) / 2),
        w,
        h,
        area
      );
    }
  } else if (targetMode === "ball") {
    alwaysOnTop = true;

    if (geo.ballPos) {
      targetRect = clampRect(geo.ballPos.x, geo.ballPos.y, 112, 112, area);
    } else {
      targetRect = clampRect(
        area.x + area.width - 134,
        area.y + Math.round(area.height * 0.28),
        112,
        112,
        area
      );
    }
  } else {
    // 'bar'
    alwaysOnTop = true;

    if (prevMode === "compact" || prevMode === "ball") {
      const b = mainWindow.getBounds();
      const centerX = b.x + b.width / 2;
      geo.barEdge = centerX < area.x + area.width / 2 ? "left" : "right";
      if (geo.barY === null) {
        geo.barY = b.y;
      }
    }

    const rawY =
      geo.barY !== null ? geo.barY : area.y + Math.round(area.height * 0.3);
    const rawX =
      geo.barEdge === "right" ? area.x + area.width - 52 : area.x;
    const clamped = clampRect(rawX, rawY, 52, 196, area);
    targetRect = { x: rawX, y: clamped.y, width: 52, height: 196 };
  }

  isTransitioningMode = true;
  setFramelessBounds(targetRect);
  mainWindow.setSkipTaskbar(skipTaskbar);
  mainWindow.setAlwaysOnTop(alwaysOnTop, alwaysOnTop ? "floating" : "normal");

  if (!mainWindow.isVisible()) {
    mainWindow.show();
  }
  if (targetMode === "main" || targetMode === "compact") {
    mainWindow.focus();
  }

  geo.currentMode = targetMode;
  scheduleGeometrySave();
  setTimeout(() => {
    isTransitioningMode = false;
  }, 80);

  const payload = {
    mode: targetMode,
    barEdge: geo.barEdge,
    alwaysOnTop,
    focusInput,
  };
  mainWindow.webContents.send("settled://mode-changed", payload);
  return payload;
}

function snapBarToEdge() {
  if (!mainWindow || mainWindow.isDestroyed() || geo.currentMode !== "bar") {
    return geo.barEdge;
  }
  const b = mainWindow.getBounds();
  const area = getWorkAreaForWindow(mainWindow);
  const centerX = b.x + b.width / 2;
  geo.barEdge = centerX < area.x + area.width / 2 ? "left" : "right";
  const targetX =
    geo.barEdge === "right" ? area.x + area.width - 52 : area.x;
  const clamped = clampRect(targetX, b.y, 52, 196, area);
  geo.barY = clamped.y;

  setFramelessBounds({ x: targetX, y: clamped.y, width: 52, height: 196 });
  scheduleGeometrySave();
  return geo.barEdge;
}

function handleSummonShortcut() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const visible = mainWindow.isVisible();
  const focused = mainWindow.isFocused();

  if (!visible || geo.currentMode === "ball" || geo.currentMode === "bar") {
    const target =
      geo.currentMode === "ball" || geo.currentMode === "bar"
        ? geo.lastExpandedMode
        : geo.currentMode;
    applyWindowMode(target, true);
  } else if (!focused) {
    mainWindow.show();
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
    mainWindow.webContents.send("settled://focus-quick-input");
  } else {
    // Already focused & expanded: quick-focus input (user can press Esc to collapse)
    mainWindow.webContents.send("settled://focus-quick-input");
  }
}

function registerShortcut(shortcutStr) {
  if (geo.currentShortcut) {
    try {
      globalShortcut.unregister(geo.currentShortcut);
    } catch {
      // ignore
    }
    geo.currentShortcut = null;
  }

  const trimmed = (shortcutStr || "").trim();
  if (!trimmed) return "";

  const normalized = trimmed.replace(/\bCtrl\b/gi, "CommandOrControl");
  const ok = globalShortcut.register(normalized, handleSummonShortcut);
  if (!ok) {
    throw new Error(`快捷键已被其他程序占用或格式不支持 (${trimmed})`);
  }
  geo.currentShortcut = normalized;
  return trimmed;
}

function getDataDir() {
  const dir = path.join(app.getPath("userData"), "data");
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function loadSettledData() {
  const dir = getDataDir();
  const mainFile = path.join(dir, "settled-store.json");
  const bakFile = path.join(dir, "settled-store.bak.json");

  if (fs.existsSync(mainFile)) {
    try {
      const raw = fs.readFileSync(mainFile, "utf-8");
      JSON.parse(raw);
      return raw;
    } catch {
      // fallback to backup
    }
  }

  if (fs.existsSync(bakFile)) {
    try {
      const raw = fs.readFileSync(bakFile, "utf-8");
      JSON.parse(raw);
      fs.writeFileSync(mainFile, raw, "utf-8");
      return raw;
    } catch {
      // ignore
    }
  }
  return null;
}

function saveSettledData(payload) {
  JSON.parse(payload); // validate JSON first
  const dir = getDataDir();
  const mainFile = path.join(dir, "settled-store.json");
  const tmpFile = path.join(dir, "settled-store.tmp.json");
  const bakFile = path.join(dir, "settled-store.bak.json");

  fs.writeFileSync(tmpFile, payload, "utf-8");
  if (fs.existsSync(mainFile)) {
    try {
      fs.copyFileSync(mainFile, bakFile);
    } catch {
      // ignore backup error
    }
  }
  fs.renameSync(tmpFile, mainFile);
}

function createTray() {
  // Prefer multi-resolution .ico on Windows for razor-sharp DPI-native tray rendering
  const icoPath = getIcoPath();
  const pngPath = getIconPath();
  const icon = icoPath
    ? nativeImage.createFromPath(icoPath)
    : pngPath
    ? nativeImage.createFromPath(pngPath).resize({ width: 32, height: 32 })
    : nativeImage.createEmpty();

  tray = new Tray(icon);
  tray.setToolTip("落定 (Settled) — 点击唤起待办");

  const contextMenu = Menu.buildFromTemplate([
    {
      label: "还原展开窗口",
      click: () => applyWindowMode(geo.lastExpandedMode || "main", true),
    },
    { type: "separator" },
    {
      label: "打开完整主窗口",
      click: () => applyWindowMode("main", false),
    },
    {
      label: "切换紧凑悬浮面板",
      click: () => applyWindowMode("compact", false),
    },
    {
      label: "收起为悬浮球（隐藏底部任务栏）",
      click: () => applyWindowMode("ball", false),
    },
    {
      label: "收起为贴边悬浮条（隐藏底部任务栏）",
      click: () => applyWindowMode("bar", false),
    },
    { type: "separator" },
    {
      label: "快速记一条待办",
      click: () => handleSummonShortcut(),
    },
    {
      label: "打开本地数据目录",
      click: () => {
        void shell.openPath(getDataDir());
      },
    },
    { type: "separator" },
    {
      label: "退出落定",
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);
  tray.on("click", () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (!mainWindow.isVisible()) {
      applyWindowMode(
        geo.currentMode === "ball" || geo.currentMode === "bar"
          ? geo.lastExpandedMode
          : geo.currentMode,
        true
      );
    } else if (geo.currentMode === "ball" || geo.currentMode === "bar") {
      applyWindowMode(geo.lastExpandedMode, true);
    } else {
      mainWindow.focus();
      mainWindow.webContents.send("settled://focus-quick-input");
    }
  });
}

function createWindow() {
  loadSavedGeometry();
  const area = screen.getPrimaryDisplay().workArea;
  const initRect = geo.mainRect
    ? clampRectAcrossDisplays(
        geo.mainRect.x,
        geo.mainRect.y,
        Math.min(geo.mainRect.width, area.width - 40),
        Math.min(geo.mainRect.height, area.height - 40)
      )
    : (() => {
        const w = Math.min(880, area.width - 40);
        const h = Math.min(640, area.height - 40);
        return {
          x: Math.round(area.x + (area.width - w) / 2),
          y: Math.round(area.y + (area.height - h) / 2),
          width: w,
          height: h,
        };
      })();

  geo.mainRect = { ...initRect };
  geo.preMaxRect = { ...initRect };

  mainWindow = new BrowserWindow({
    width: initRect.width,
    height: initRect.height,
    x: initRect.x,
    y: initRect.y,
    title: "落定 · Settled",
    icon: getIconPath() || undefined,
    frame: false,
    // CRITICAL on Windows 11: thickFrame:true preserves DWM composition so losing focus
    // (WM_NCACTIVATE / WM_NCPAINT) NEVER falls back to painting a legacy white titlebar strip,
    // while hasShadow:false + roundedCorners:false eliminates any outer rectangular DWM frame box.
    thickFrame: true,
    transparent: true,
    hasShadow: false,
    roundedCorners: false,
    resizable: false,
    backgroundColor: "#00000000",
    show: false,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  // Prevent HTML <title> changes or Win32 WM_SETTEXT from repainting a classic caption bar
  mainWindow.on("page-title-updated", (e) => {
    e.preventDefault();
  });

  mainWindow.on("moved", () => {
    if (!nativeDragTimer && !nativeResizeTimer) {
      snapshotCurrentGeometry(false);
    }
  });

  mainWindow.on("resized", () => {
    resizeAwaitingPaint = false;
  });

  mainWindow.once("ready-to-show", () => {
    mainWindow.show();
    mainWindow.focus();
  });

  mainWindow.on("close", (e) => {
    if (!isQuitting) {
      e.preventDefault();
      mainWindow.hide();
    }
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, "..", "dist", "index.html"));
  }
}

function stopNativeDragLoop() {
  if (nativeDragTimer) {
    clearInterval(nativeDragTimer);
    nativeDragTimer = null;
  }
  nativeDragOriginCursor = null;
  nativeDragOriginPos = null;
  nativeDragLockedSize = null;
  nativeDragLastPos = null;
}

function startNativeDragLoop() {
  stopNativeDragLoop();
  if (!mainWindow || mainWindow.isDestroyed()) return;

  const curNow = screen.getCursorScreenPoint();
  const area = getWorkAreaForWindow(mainWindow);

  let originX;
  let originY;
  let lockedSize;

  // If the main window is maximized (soft or OS), seamlessly unmaximize to canonical preMaxRect right beneath cursor!
  if (geo.currentMode === "main" && (geo.isSoftMaximized || mainWindow.isMaximized())) {
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
    }
    const base = geo.preMaxRect || getCanonicalSizeForMode("main", area);
    const restoreW = Math.max(700, Math.min(base.width, area.width - 40));
    const restoreH = Math.max(500, Math.min(base.height, area.height - 40));
    const ratioX = Math.min(0.85, Math.max(0.15, (curNow.x - area.x) / Math.max(1, area.width)));
    originX = Math.round(curNow.x - restoreW * ratioX);
    originY = Math.max(area.y, Math.round(curNow.y - 28));
    lockedSize = { width: restoreW, height: restoreH };

    setSoftMaximizedState(false);
    isTransitioningMode = true;
    mainWindow.setBounds(
      { x: originX, y: originY, width: lockedSize.width, height: lockedSize.height },
      false
    );
    geo.mainRect = { x: originX, y: originY, width: lockedSize.width, height: lockedSize.height };
    setTimeout(() => {
      isTransitioningMode = false;
    }, 40);
  } else {
    const curBounds = mainWindow.getBounds();
    originX = curBounds.x;
    originY = curBounds.y;
    // CRITICAL on Windows fractional DPI (125%/150%/175%): lock width/height to canonical DIP size
    // and call setBounds({ x, y, width, height }) instead of setPosition(x, y), eliminating Electron's
    // fractional-DPI +1px/tick window-growth bug completely!
    lockedSize = getCanonicalSizeForMode(geo.currentMode, area);
  }

  nativeDragOriginCursor = curNow;
  nativeDragOriginPos = { x: originX, y: originY };
  nativeDragLockedSize = lockedSize;
  nativeDragLastPos = { x: originX, y: originY };

  nativeDragTimer = setInterval(() => {
    if (
      !mainWindow ||
      mainWindow.isDestroyed() ||
      !nativeDragOriginCursor ||
      !nativeDragOriginPos ||
      !nativeDragLockedSize
    ) {
      stopNativeDragLoop();
      return;
    }
    const cur = screen.getCursorScreenPoint();
    const nx = Math.round(nativeDragOriginPos.x + (cur.x - nativeDragOriginCursor.x));
    const ny = Math.round(nativeDragOriginPos.y + (cur.y - nativeDragOriginCursor.y));
    if (nx !== nativeDragLastPos.x || ny !== nativeDragLastPos.y) {
      nativeDragLastPos = { x: nx, y: ny };
      mainWindow.setBounds(
        {
          x: nx,
          y: ny,
          width: nativeDragLockedSize.width,
          height: nativeDragLockedSize.height,
        },
        false
      );
    }
  }, 8);
}

function stopNativeResizeLoop() {
  if (nativeResizeTimer) {
    clearInterval(nativeResizeTimer);
    nativeResizeTimer = null;
  }
  resizeAwaitingPaint = false;
  if (mainWindow && !mainWindow.isDestroyed() && nativeResizeOriginBounds && nativeResizeLastSize) {
    // Commit exact target DIP size directly without getBounds() DPI round-trip drift
    if (geo.currentMode === "main") {
      geo.mainRect = {
        x: nativeResizeOriginBounds.x,
        y: nativeResizeOriginBounds.y,
        width: nativeResizeLastSize.width,
        height: nativeResizeLastSize.height,
      };
      geo.preMaxRect = { ...geo.mainRect };
    } else if (geo.currentMode === "compact") {
      geo.compactRect = {
        x: nativeResizeOriginBounds.x,
        y: nativeResizeOriginBounds.y,
        width: nativeResizeLastSize.width,
        height: nativeResizeLastSize.height,
      };
    }
    scheduleGeometrySave();
  }
  nativeResizeOriginCursor = null;
  nativeResizeOriginBounds = null;
  nativeResizeLastSize = null;
}

function startNativeResizeLoop(direction = "se") {
  stopNativeResizeLoop();
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (geo.currentMode !== "main" && geo.currentMode !== "compact") return;

  if (geo.isSoftMaximized) {
    setSoftMaximizedState(false);
  }

  const area = getWorkAreaForWindow(mainWindow);
  const canonical = getCanonicalSizeForMode(geo.currentMode, area);
  const curBounds = mainWindow.getBounds();

  nativeResizeDirection = direction === "e" || direction === "s" ? direction : "se";
  nativeResizeMinSize =
    geo.currentMode === "main"
      ? { width: 700, height: 500 }
      : { width: 336, height: 420 };
  nativeResizeOriginCursor = screen.getCursorScreenPoint();
  nativeResizeOriginBounds = {
    x: curBounds.x,
    y: curBounds.y,
    width: canonical.width,
    height: canonical.height,
  };
  nativeResizeLastSize = { width: canonical.width, height: canonical.height };
  resizeAwaitingPaint = false;
  resizeLastDispatchAt = 0;

  let lastW = canonical.width;
  let lastH = canonical.height;

  // Backpressure-aware frame-paced resize: never floods DWM/Chromium swapchain reallocation queue
  nativeResizeTimer = setInterval(() => {
    if (!mainWindow || mainWindow.isDestroyed() || !nativeResizeOriginCursor || !nativeResizeOriginBounds) {
      stopNativeResizeLoop();
      return;
    }
    const now = Date.now();
    // Skip tick if previous resize frame hasn't finished yet (max 32ms fallback so it never stalls)
    if (resizeAwaitingPaint && now - resizeLastDispatchAt < 32) {
      return;
    }

    const cur = screen.getCursorScreenPoint();
    const allowW = nativeResizeDirection === "se" || nativeResizeDirection === "e";
    const allowH = nativeResizeDirection === "se" || nativeResizeDirection === "s";

    const nw = allowW
      ? Math.max(
          nativeResizeMinSize.width,
          Math.round(nativeResizeOriginBounds.width + (cur.x - nativeResizeOriginCursor.x))
        )
      : lastW;
    const nh = allowH
      ? Math.max(
          nativeResizeMinSize.height,
          Math.round(nativeResizeOriginBounds.height + (cur.y - nativeResizeOriginCursor.y))
        )
      : lastH;

    if (Math.abs(nw - lastW) >= 2 || Math.abs(nh - lastH) >= 2) {
      lastW = nw;
      lastH = nh;
      nativeResizeLastSize = { width: nw, height: nh };
      resizeAwaitingPaint = true;
      resizeLastDispatchAt = now;
      mainWindow.setBounds(
        { x: nativeResizeOriginBounds.x, y: nativeResizeOriginBounds.y, width: nw, height: nh },
        false
      );
    }
  }, 12);
}

function setupIpc() {
  ipcMain.handle("settled:load-data", () => loadSettledData());
  ipcMain.handle("settled:save-data", (_e, payload) => {
    saveSettledData(payload);
    return true;
  });
  ipcMain.handle("settled:get-storage-dir", () => getDataDir());
  ipcMain.handle("settled:open-storage-dir", async () => {
    await shell.openPath(getDataDir());
    return true;
  });

  ipcMain.handle("settled:set-window-mode", (_e, mode, focusInput) =>
    applyWindowMode(mode, Boolean(focusInput))
  );

  ipcMain.handle("settled:snap-bar-edge", () => snapBarToEdge());

  ipcMain.handle("settled:set-always-on-top", (_e, flag) => {
    geo.userAlwaysOnTop = Boolean(flag);
    if (mainWindow && !mainWindow.isDestroyed()) {
      const effective =
        geo.currentMode === "main" ? geo.userAlwaysOnTop : true;
      mainWindow.setAlwaysOnTop(effective, effective ? "floating" : "normal");
    }
    return geo.userAlwaysOnTop;
  });

  ipcMain.handle("settled:update-shortcut", (_e, shortcut) =>
    registerShortcut(shortcut)
  );

  ipcMain.handle("settled:get-window-bounds", () => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      return { x: 0, y: 0, width: 860, height: 620 };
    }
    return mainWindow.getBounds();
  });

  ipcMain.on("settled:begin-native-drag", () => {
    startNativeDragLoop();
  });

  ipcMain.handle("settled:end-native-drag", () => {
    const finalPos = nativeDragLastPos ? { ...nativeDragLastPos } : null;
    stopNativeDragLoop();
    if (mainWindow && !mainWindow.isDestroyed()) {
      if (finalPos && geo.currentMode === "main" && geo.mainRect && !geo.isSoftMaximized) {
        geo.mainRect.x = finalPos.x;
        geo.mainRect.y = finalPos.y;
      } else if (finalPos && geo.currentMode === "compact" && geo.compactRect) {
        geo.compactRect.x = finalPos.x;
        geo.compactRect.y = finalPos.y;
      } else if (finalPos && geo.currentMode === "ball") {
        geo.ballPos = { x: finalPos.x, y: finalPos.y };
      } else {
        snapshotCurrentGeometry(false);
      }
      scheduleGeometrySave();
    }
    return true;
  });

  ipcMain.on("settled:begin-native-resize", (_e, direction) => {
    startNativeResizeLoop(direction || "se");
  });

  ipcMain.handle("settled:end-native-resize", () => {
    stopNativeResizeLoop();
    return true;
  });

  ipcMain.handle("settled:set-window-title", () => {
    // Intentionally a no-op on Win32 frameless transparent windows.
  });

  ipcMain.handle("settled:toggle-maximize", () => {
    return toggleSoftMaximize();
  });

  ipcMain.handle("settled:get-gpu-status", async () => {
    const feat = app.getGPUFeatureStatus();
    let gpuSummary = "标准渲染引擎";
    try {
      const info = await app.getGPUInfo("basic");
      const vendors = new Set();
      for (const dev of info.gpuDevice || []) {
        if (dev.vendorId === 0x10de) vendors.add("NVIDIA");
        else if (dev.vendorId === 0x1002) vendors.add("AMD");
        else if (dev.vendorId === 0x8086) vendors.add("Intel");
      }
      if (vendors.size > 0) {
        gpuSummary = Array.from(vendors).join(" / ") + " GPU";
      }
    } catch {
      // ignore
    }
    return {
      hardwareAcceleration: savedGpuConfig.hardwareAcceleration,
      highPerformanceGpu: savedGpuConfig.highPerformanceGpu,
      activeHardwareAcceleration: activeGpuConfig.hardwareAcceleration,
      activeHighPerformanceGpu: activeGpuConfig.highPerformanceGpu,
      restartRequired: gpuRestartRequired,
      compositing: feat.gpu_compositing || "unknown",
      rasterization: feat.rasterization || "unknown",
      gpuSummary,
    };
  });

  ipcMain.handle("settled:set-gpu-config", (_e, patch) => {
    const next = {
      hardwareAcceleration:
        typeof patch?.hardwareAcceleration === "boolean"
          ? patch.hardwareAcceleration
          : savedGpuConfig.hardwareAcceleration,
      highPerformanceGpu:
        typeof patch?.highPerformanceGpu === "boolean"
          ? patch.highPerformanceGpu
          : savedGpuConfig.highPerformanceGpu,
    };
    savedGpuConfig = next;
    writeGpuConfigSync(next);
    gpuRestartRequired =
      next.hardwareAcceleration !== activeGpuConfig.hardwareAcceleration ||
      next.highPerformanceGpu !== activeGpuConfig.highPerformanceGpu;
    return {
      ...next,
      restartRequired: gpuRestartRequired,
    };
  });

  ipcMain.handle("settled:relaunch", () => {
    isQuitting = true;
    app.relaunch();
    app.exit(0);
  });

  ipcMain.handle("settled:create-desktop-shortcut", () => {
    try {
      const desktopDir = app.getPath("desktop");
      const shortcutPath = path.join(desktopDir, "落定 (Settled).lnk");
      const icoPath = getIcoPath();
      const targetExe = app.isPackaged
        ? process.execPath
        : path.join(__dirname, "..", "release", "win-unpacked", "Settled.exe");
      const finalTarget = fs.existsSync(targetExe) ? targetExe : process.execPath;
      const ok = shell.writeShortcutLink(shortcutPath, "replace", {
        target: finalTarget,
        cwd: path.dirname(finalTarget),
        icon: icoPath || finalTarget,
        iconIndex: 0,
        description: "落定 (Settled) — 极简液态玻璃桌面待办",
      });
      return { ok, path: shortcutPath };
    } catch (err) {
      return { ok: false, error: String(err) };
    }
  });

  ipcMain.handle("settled:hide-to-tray", () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.hide();
    }
  });

  ipcMain.handle("settled:minimize", () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.minimize();
    }
  });

  ipcMain.handle("settled:quit", () => {
    isQuitting = true;
    app.quit();
  });

  ipcMain.handle("settled:set-tray-tooltip", (_e, text) => {
    if (tray) {
      tray.setToolTip(String(text || "落定 (Settled)"));
    }
  });

  ipcMain.handle("settled:get-auto-launch", () => {
    try {
      return app.getLoginItemSettings().openAtLogin;
    } catch {
      return false;
    }
  });

  ipcMain.handle("settled:set-auto-launch", (_e, enabled) => {
    try {
      app.setLoginItemSettings({ openAtLogin: Boolean(enabled) });
      return app.getLoginItemSettings().openAtLogin;
    } catch {
      return false;
    }
  });

  ipcMain.handle("settled:notify", (_e, title, body, silent = false) => {
    if (Notification.isSupported()) {
      const n = new Notification({
        title: title || "落定 (Settled)",
        body: body || "",
        icon: getIconPath() || undefined,
        silent: Boolean(silent),
      });
      n.on("click", () => {
        if (!mainWindow || mainWindow.isDestroyed()) return;
        const target =
          geo.currentMode === "ball" || geo.currentMode === "bar"
            ? geo.lastExpandedMode || "main"
            : geo.currentMode;
        applyWindowMode(target, false);
      });
      n.show();
    }
  });
}

app.on("second-instance", () => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  applyWindowMode(
    geo.currentMode === "ball" || geo.currentMode === "bar"
      ? geo.lastExpandedMode || "main"
      : geo.currentMode,
    true
  );
});

app.whenReady().then(() => {
  setupIpc();
  createWindow();
  createTray();

  // Keep window reachable if a monitor is unplugged or display resolution changes
  const ensureOnScreen = () => {
    if (!mainWindow || mainWindow.isDestroyed() || !mainWindow.isVisible()) return;
    if (geo.isSoftMaximized) {
      const area = getWorkAreaForWindow(mainWindow);
      setFramelessBounds({ x: area.x, y: area.y, width: area.width, height: area.height });
      return;
    }
    const b = mainWindow.getBounds();
    const area = getWorkAreaForWindow(mainWindow);
    const sz = getCanonicalSizeForMode(geo.currentMode, area);
    const clamped = clampRectAcrossDisplays(b.x, b.y, sz.width, sz.height);
    if (clamped.x !== b.x || clamped.y !== b.y) {
      setFramelessBounds(clamped);
    }
  };
  screen.on("display-removed", ensureOnScreen);
  screen.on("display-metrics-changed", ensureOnScreen);

  try {
    registerShortcut("Alt+S");
  } catch {
    // non-fatal if another app holds Alt+S
  }
});

app.on("before-quit", () => {
  saveGeometryNow();
});

app.on("will-quit", () => {
  stopNativeDragLoop();
  stopNativeResizeLoop();
  globalShortcut.unregisterAll();
});

app.on("window-all-closed", () => {
  // Keep alive in system tray on Windows
});
