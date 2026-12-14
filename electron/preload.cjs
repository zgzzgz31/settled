const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("settledAPI", {
  isElectron: true,
  loadData: () => ipcRenderer.invoke("settled:load-data"),
  saveData: (payload) => ipcRenderer.invoke("settled:save-data", payload),
  getStorageDir: () => ipcRenderer.invoke("settled:get-storage-dir"),
  openStorageDir: () => ipcRenderer.invoke("settled:open-storage-dir"),
  setWindowMode: (mode, focusInput) =>
    ipcRenderer.invoke("settled:set-window-mode", mode, focusInput),
  snapBarEdge: () => ipcRenderer.invoke("settled:snap-bar-edge"),
  setAlwaysOnTop: (flag) =>
    ipcRenderer.invoke("settled:set-always-on-top", flag),
  updateShortcut: (shortcut) =>
    ipcRenderer.invoke("settled:update-shortcut", shortcut),
  getWindowBounds: () => ipcRenderer.invoke("settled:get-window-bounds"),
  beginNativeDrag: () => ipcRenderer.send("settled:begin-native-drag"),
  endNativeDrag: () => ipcRenderer.invoke("settled:end-native-drag"),
  beginNativeResize: (direction) =>
    ipcRenderer.send("settled:begin-native-resize", direction || "se"),
  endNativeResize: () => ipcRenderer.invoke("settled:end-native-resize"),
  setWindowTitle: (title) => ipcRenderer.invoke("settled:set-window-title", title),
  toggleMaximize: () => ipcRenderer.invoke("settled:toggle-maximize"),
  getGpuStatus: () => ipcRenderer.invoke("settled:get-gpu-status"),
  setGpuConfig: (patch) => ipcRenderer.invoke("settled:set-gpu-config", patch),
  relaunch: () => ipcRenderer.invoke("settled:relaunch"),
  createDesktopShortcut: () =>
    ipcRenderer.invoke("settled:create-desktop-shortcut"),
  hideToTray: () => ipcRenderer.invoke("settled:hide-to-tray"),
  minimize: () => ipcRenderer.invoke("settled:minimize"),
  quit: () => ipcRenderer.invoke("settled:quit"),
  setTrayTooltip: (text) => ipcRenderer.invoke("settled:set-tray-tooltip", text),
  getAutoLaunch: () => ipcRenderer.invoke("settled:get-auto-launch"),
  setAutoLaunch: (enabled) =>
    ipcRenderer.invoke("settled:set-auto-launch", enabled),
  notify: (title, body, silent) =>
    ipcRenderer.invoke("settled:notify", title, body, Boolean(silent)),
  onModeChanged: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on("settled://mode-changed", handler);
    return () => ipcRenderer.removeListener("settled://mode-changed", handler);
  },
  onMaximizeChanged: (callback) => {
    const handler = (_event, isMaximized) => callback(Boolean(isMaximized));
    ipcRenderer.on("settled://maximize-changed", handler);
    return () =>
      ipcRenderer.removeListener("settled://maximize-changed", handler);
  },
  onFocusQuickInput: (callback) => {
    const handler = () => callback();
    ipcRenderer.on("settled://focus-quick-input", handler);
    return () =>
      ipcRenderer.removeListener("settled://focus-quick-input", handler);
  },
});
