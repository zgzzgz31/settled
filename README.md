<div align="center">

<img src="./assets/icon.png" alt="落定 Settled Logo" width="96" height="96" />

<h1>落定 · Settled</h1>

<p>
  <strong>事缓则圆，一事一落定。</strong><br />
  面向 Windows 10/11 的纯净、克制、本地优先「液态玻璃」桌面待办与专注软件
</p>

<p>
  <a href="https://github.com/zgzzgz31/settled/actions/workflows/build.yml">
    <img src="https://img.shields.io/github/actions/workflow/status/zgzzgz31/settled/build.yml?branch=main&style=flat-square&logo=githubactions&logoColor=white&label=CI%20Build&color=10a97e" alt="CI Build" />
  </a>
  <a href="https://github.com/zgzzgz31/settled/releases">
    <img src="https://img.shields.io/github/v/release/zgzzgz31/settled?include_prereleases&style=flat-square&logo=github&label=Release&color=0ea5e9" alt="Release" />
  </a>
  <img src="https://img.shields.io/badge/Electron-39-47848F?style=flat-square&logo=electron&logoColor=white" alt="Electron 39" />
  <img src="https://img.shields.io/badge/Vue-3.5-4FC08D?style=flat-square&logo=vuedotjs&logoColor=white" alt="Vue 3" />
  <img src="https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Platform-Windows%2010%2F11-0078D4?style=flat-square&logo=windows11&logoColor=white" alt="Windows 10/11" />
  <a href="./LICENSE">
    <img src="https://img.shields.io/badge/License-MIT-10a97e?style=flat-square" alt="MIT License" />
  </a>
</p>

<p>
  <a href="#-界面预览">界面预览</a> ·
  <a href="#-核心特性">核心特性</a> ·
  <a href="#-中文自然语言解析与快捷键">智能输入与快捷键</a> ·
  <a href="#-纯代码声学合成引擎">声学合成</a> ·
  <a href="#-技术架构">技术架构</a> ·
  <a href="#-快速开始与打包">快速开始</a> ·
  <a href="https://github.com/zgzzgz31/settled/releases">下载安装包</a>
</p>

<br />

<img src="./docs/screenshots/hero-glass.png" alt="落定 Settled — 流光玻璃主窗口预览" width="92%" />

<p><sub>流光玻璃（Apple / ColorOS 光学玻璃风格）主窗口 · 实时番茄专注胶囊 · 轻量子任务拆解</sub></p>

</div>

---

## 🎯 设计哲学

市面上大多数桌面待办工具要么充斥订阅弹窗、同步广告与花哨社交，要么只是简陋的网页套壳。**落定 (Settled)** 回归桌面效率软件的本质：

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>🧊 克制的光学液态玻璃（Liquid Glass）</strong><br />
      <sub>参考 Apple Liquid Glass 与 ColorOS 光韵质感，内置「宣纸白 / 流光玻璃 / 墨石黑 / 曜石玻璃 / 跟随系统」五套主题，搭配自研零依赖双弹簧物理动效，静止克制、交互通透。</sub>
    </td>
    <td width="50%" valign="top">
      <strong>🫧 四态无感变形，招之即来</strong><br />
      <sub>支持「完整主窗口 ↔ 紧凑悬浮窗 ↔ 悬浮球 ↔ 贴边悬浮条」丝滑切换；闲置自动收起并隐藏底部任务栏仅驻留托盘，点击/悬停即刻原位还原。</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>🔒 100% 本地优先，零外链零打扰</strong><br />
      <sub>无账号登录、无遥测上传、无广告打赏。所有数据与窗口位置采用本地原子写入 + <code>.bak</code> 双备份，支持 Markdown 导出、日报复制与 JSON 一键恢复。</sub>
    </td>
    <td width="50%" valign="top">
      <strong>🎵 纯代码 Web Audio 声学合成</strong><br />
      <sub>彻底屏蔽刺耳的 Windows 默认叮咚声，零外部音频文件，实时程序化合成「清润木鱼 / 液态水滴 / 柔和风铃」三套温润提示音色。</sub>
    </td>
  </tr>
</table>

---

## 🖼️ 界面预览

### 曜石玻璃 · 深色通透主窗口
<div align="center">
  <img src="./docs/screenshots/dark-glass.png" alt="落定 Settled — 曜石玻璃深色主题" width="92%" />
</div>

### 四态变形 · 紧凑悬浮窗 / 悬浮球 / 番茄倒计时 / 贴边条
<div align="center">
  <img src="./docs/screenshots/four-states.png" alt="落定 Settled — 四态悬浮预览" width="92%" />
</div>

---

## ✨ 核心特性

| 维度 | 能力说明 |
| :--- | :--- |
| **四态窗口与任务栏隔离** | 支持 **完整主窗口 / 紧凑悬浮窗 / 悬浮球 / 贴边悬浮条** 四种形态；收起为悬浮球或贴边条时自动隐藏底部 Windows 任务栏、仅在右下角保留高清多分辨率托盘图标，展开后恢复任务栏显示。 |
| **120Hz 原生跟手与高分屏适配** | 自研主进程 120Hz 光标级拖拽循环与规范 DIP 尺寸锁定，根治 Windows 125%–200% 分数缩放下拖拽膨胀与失焦白条；支持最大化状态下直接拖动顶栏自动还原并跟手移动，右/下/右下三边防堆积平滑缩放。 |
| **显卡硬件加速与性能调节** | 偏好设置内置 **GPU 硬件加速开关** 与 **高性能独立显卡优先（ANGLE D3D11 + GPU 光栅化）**，实时展示当前显卡合成状态并支持一键重启生效。 |
| **轻度番茄专注（四态联动）** | 任意待办或侧边栏一键开启 `15 / 25 / 45` 分钟番茄专注；收起后**悬浮球自动切换为实时倒计时进度圆环**，贴边条与系统托盘同步显示剩余时间，结束播放三连和声并支持一键「落定此项」。 |
| **重复待办 & 子任务拆解** | 支持 **每日 / 工作日（周五自动跳至下周一）/ 每周** 重复待办；每条待办可展开全宽轻量子步骤清单（Checklist），全部子步骤勾选完毕自动触发父任务朱砂 **「落定」印章动效**。 |
| **归档时间线与本地安全** | 按日期聚合历史已落定记录、实时关键词检索、**一键复制今日日报**；删除防误触撤销浮条；支持 Markdown 导出、JSON 备份与一键恢复、一键创建桌面快捷方式与开机自启。 |

---

## ⌨️ 中文自然语言解析与快捷键

### 智能时间与周期识别
在主窗口或悬浮窗输入框直接按日常口语输入，按下回车即可自动剥离时间/周期并设定提醒：

| 输入示例 | 自动识别结果 |
| :--- | :--- |
| `半小时后 喝水休息` | ⏰ 30 分钟后提醒 · 标题 `喝水休息` |
| `下午3点半 产品评审` | ⏰ 今日 15:30 提醒（智能推断上下午）· 标题 `产品评审` |
| `下班前 提交周报` | ⏰ 今日 17:30 提醒 · 标题 `提交周报` |
| `每天 早上9点 晨会同步` | 🔁 每日重复 + ⏰ 09:00 提醒 · 标题 `晨会同步` |
| `工作日 18点 写今日复盘` | 🔁 工作日重复（自动跳过周末）+ ⏰ 18:00 提醒 |
| `每周 下午4点 团队复盘` | 🔁 每周重复 + ⏰ 16:00 提醒 |

### 快捷操作一览

| 快捷键 / 手势 | 功能 |
| :--- | :--- |
| `Alt + S`（可自定义） | 全局秒呼秒记，任意应用下瞬间唤起并聚焦输入框 |
| `Esc` | 展开状态下快速收起为悬浮球或贴边悬浮条 |
| `/` 或 `Ctrl + N` | 主窗口内一键聚焦至新建待办输入框 |
| 双击待办标题 | 原地行内编辑标题与备注 |
| 拖拽左侧手柄 | 指针级丝滑上下排序 |
| 悬浮球 / 贴边条右键 | 直达完整主窗口（单击/悬停则还原至上次位置） |

---

## 🎵 纯代码声学合成引擎

位于 [`src/utils/soundSynth.ts`](./src/utils/soundSynth.ts)，**不打包任何 `.mp3` / `.wav` 音频资源**，完全基于浏览器 Web Audio API 在本地实时程序化合成，并在通知层强制静默 Windows 系统默认音效：

| 音色预设 | 声学合成原理 | 适用氛围 |
| :--- | :--- | :--- |
| **清润木鱼**（默认） | 空腔三角波基频微降 + 五度泛音 + 14ms 带通滤波木质瞬态敲击 | 沉静、禅意、久听不腻 |
| **液态水滴** | 模拟物理气泡 Minnaert 共振上行频移（540Hz → 1240Hz）+ 玻璃泛音涟漪 | 清澈、通透、契合液态玻璃 |
| **柔和风铃** | 五声音阶双音提醒（`E5 → B5`）与三连和声专注完成音（`C5 → E5 → G5`） | 轻盈、舒缓、明快 |

---

## 🏗️ 技术架构

```mermaid
flowchart LR
  subgraph Renderer["Renderer Process (Vue 3 + TypeScript + Vite)"]
    UI["4-Mode Views<br/>Main · Compact · Ball · Bar"]
    LG["Liquid Glass & Spring Engine<br/>useSpring · GlassSegmented/Switch/Slider"]
    Store["Reactive Store<br/>Todos · Recurrence · Subtasks · Pomodoro"]
    Audio["Procedural Sound Synth<br/>Web Audio API (Zero Assets)"]
    UI --> Store
    UI --> LG
    Store --> Audio
  end

  Bridge["ContextBridge IPC<br/>preload.cjs · desktopBridge.ts"]

  subgraph Main["Main Process (Electron 39 · Node.js)"]
    WinMgr["Frameless Window Manager<br/>120Hz DPI-Safe Drag · Backpressure Resize"]
    GPU["Pre-Ready GPU Bootstrap<br/>D3D11 · GPU Rasterization Toggle"]
    Tray["DPI-Native Tray & Global Shortcut<br/>Taskbar Isolation · Silent Notifications"]
    FS["Local Atomic Storage<br/>settled-store.json + .bak + window-geo.json"]
  end

  Store <--> Bridge
  UI <--> Bridge
  Bridge <--> WinMgr
  Bridge <--> Tray
  Bridge <--> FS
  Bridge <--> GPU
```

### 目录结构

```text
settled/
├── assets/                     # 应用图标 (多分辨率 .ico / .png)
├── docs/screenshots/           # README 高清界面预览图
├── electron/
│   ├── main.cjs                # Electron 39 主进程（四态几何、120Hz 拖拽、GPU 启动、托盘、原子存储）
│   └── preload.cjs             # 安全 contextBridge IPC 暴露层
├── src/
│   ├── components/             # MainWorkspace / CompactPanel / FloatingBall / FloatingBar / Liquid Glass 控件库
│   ├── composables/            # useSettledStore / useSpring / useGlassPointer
│   ├── styles/theme.css        # 宣纸白 / 流光玻璃 / 墨石黑 / 曜石玻璃 光学 Token 系统
│   └── utils/                  # desktopBridge / humanTime / soundSynth
├── build-exe.bat               # Windows 一键全套打包脚本（含镜像加速）
└── package.json                # 依赖与 electron-builder (dir / portable / nsis) 配置
```

---

## 🚀 快速开始与打包

### 直接下载使用
前往 [**Releases**](https://github.com/zgzzgz31/settled/releases) 页面下载最新 Windows 产物：
- **绿色便携单文件**：`落定-Settled-x.x.x-绿色便携版.exe`（免安装，双击即用）
- **标准安装包**：`落定-Settled-x.x.x-安装包.exe`（向导式安装，自动创建桌面与开始菜单快捷方式）

### 从源码运行与构建

> 环境要求：Node.js `>= 20`，pnpm `>= 9`

```bash
# 1. 克隆仓库
git clone https://github.com/zgzzgz31/settled.git
cd settled

# 2. 安装依赖
pnpm install

# 3. 本地构建并启动桌面端
pnpm desktop
```

```bash
# 打包免安装目录 (release/win-unpacked/Settled.exe)
pnpm build:exe

# 打包全套分发产物（免安装目录 + 绿色便携单文件 + NSIS 安装包）
pnpm build:dist
```

<details>
<summary>🇨🇳 Windows 国内网络镜像加速提示</summary>

```powershell
$env:ELECTRON_MIRROR = "https://npmmirror.com/mirrors/electron/"
$env:ELECTRON_BUILDER_BINARIES_MIRROR = "https://npmmirror.com/mirrors/electron-builder-binaries/"
pnpm build:dist
```

或直接双击项目根目录的 `build-exe.bat`。

</details>

---

## 🤝 参与贡献与开源协议

欢迎提交 [Issue](https://github.com/zgzzgz31/settled/issues) 反馈体验细节或发起 Pull Request。本项目基于 [MIT License](./LICENSE) 开源。

<div align="center">
  <br />
  <sub>Made with calm focus · 事缓则圆，一事一落定</sub>
</div>
