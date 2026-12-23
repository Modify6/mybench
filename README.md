# MyBench · 万物工作台

**一个可解释、纯离线的移动端工具箱**：汇率、单位、测量、科学计算、开发九件套、折扣、贷款、日期、坐标与投资账本。
每一处换算都摊开算法依据 —— 因子从哪来、中间量如何消元、精度边界在哪。

> **MyBench** = my + bench：把每一件度量工具摊开在自己的工作台上。

[![CI](https://github.com/Modify6/mybench/actions/workflows/verify.yml/badge.svg)](https://github.com/Modify6/mybench/actions/workflows/verify.yml)
[![Version](https://img.shields.io/github/v/tag/Modify6/mybench?label=version&sort=semver)](https://github.com/Modify6/mybench/tags)
[![Node](https://img.shields.io/badge/node-%E2%89%A524-339933?logo=node.js&logoColor=white)](.nvmrc)
[![PWA](https://img.shields.io/badge/PWA-offline%20ready-4ee0ff)](docs/ARCHITECTURE.md)
[![Android](https://img.shields.io/badge/Android-8.0%2B%20APK-3ddc84?logo=android&logoColor=white)](android/README.md)
[![License](https://img.shields.io/badge/license-personal%20use-lightgrey)](#许可)

**Languages**: 中文（主文档） · English summary at [the end](#english-summary)

---

## 目录

- [截图](#截图)
- [为什么是 MyBench](#为什么是-mybench)
- [功能特性](#功能特性)
- [工具一览](#工具一览)
- [在线体验与部署](#在线体验与部署)
- [技术栈](#技术栈)
- [目录结构](#目录结构)
- [本地运行](#本地运行)
- [使用说明](#使用说明)
- [构建 Android APK](#构建-android-apk)
- [质量保障与测试](#质量保障与测试)
- [版本与发布](#版本与发布)
- [常见问题](#常见问题)
- [参与贡献](#参与贡献)
- [数据来源与免责声明](#数据来源与免责声明)
- [设计约定](#设计约定)
- [致谢](#致谢)
- [许可](#许可)
- [English Summary](#english-summary)

---

## 截图

| 首页 · 全部工具 | 汇率 | 科学计算 |
| --- | --- | --- |
| <img src="app/screenshots/home.jpg" width="260" alt="首页：全部工具卡片与底部导航"> | <img src="app/screenshots/currency.jpg" width="260" alt="汇率：交叉汇率与手续费计算"> | <img src="app/screenshots/science.jpg" width="260" alt="科学：函数绘图与公式"> |

应用内实际截图，同时作为 PWA 安装预览。

---

## 为什么是 MyBench

普通计算器只给结果，MyBench 把过程也留在屏幕上：

- **纯离线**：无网络请求、无账号、无上传，汇率快照、单位因子、公式与全部代码都内置在包内
- **可解释**：每个单位类别标注 SI 定义来源与量纲，每个公式给出适用条件、代入过程与化简
- **零运行时依赖**：原生 HTML / CSS / ES Module，没有框架、没有打包器、没有构建步骤
- **移动优先**：深空玻璃视觉、光谱渐变、底部导航，可作为 PWA 安装，也有 Capacitor Android 壳
- **数据自己做主**：汇率快照支持导入自己的 CSV / JSON；仅保存在本机浏览器
- **工具箱式入口**：全局搜索一次找到货币、单位、公式与工具；结果可复制或调用系统分享
- **工程化克制**：401 项自检、语法与文档门禁、Playwright 浏览器冒烟、GitHub Actions 三任务 CI

---

## 功能特性

- **汇率**：41 种货币交叉汇率消元、手续费正算与反算、自制快照导入、快照历史与对比矩阵
- **单位**：14 类 159 个单位，SI 因子溯源、温度仿射换算、收藏与最近使用
- **测量**：屏幕标尺、水平仪、仰角测距、地图比例尺
- **科学**：逐像素函数绘图（自动断线渐近线）、12 个公式代入、7 个基本量量纲分析
- **开发九件套**：进制与位运算、JSON 格式化与校验、Base64 / URL 编解码、SHA 哈希、正则测试、时间戳、JWT 解析、UUID、命名转换
- **折扣**：成交价、满减封顶、临界价、券后价反推与换券方案对比，批量规则解析
- **贷款**：等额本息 / 等额本金逐期明细、目标月供反推、提前还款、组合贷、存款复利与目标反推、还款计划 CSV 导出
- **日期**：自然日 / 工作日差、年月日拆分、日期加减、年龄与下一个生日、生肖干支年份、出差天数与补贴估算
- **坐标**：大地坐标 ↔ ECEF ↔ 东北天、WGS84 等五种椭球、度分秒解析、三维示意与离线 SVG 回退、坐标小课堂
- **投资账本**：基金 / 股票交易账本、移动加权成本、已实现 / 未实现盈亏、XIRR、定投复利、再平衡建议、CSV 导入导出
- **通用能力**：首页置顶与最近使用、全局搜索（`Ctrl / Cmd + K`）、算式输入（`1000*1.05`、`2^10`）、结果复制 / 分享、深链接、新版本提示、键盘焦点圈闭、页面双指缩放

---

## 工具一览

首页按「换算 / 计算 / 生活」三组平铺全部 10 个工具；底部固定 6 个入口：
**首页、汇率、单位、科学、开发、生活**。折扣 / 贷款 / 日期 / 坐标收进「生活」，
投资账本使用首页卡片 + 隐藏路由，不挤占底部空间。

| 工具 | 入口 | 能做什么 | 详细说明 |
| --- | --- | --- | --- |
| 汇率 | `#/currency` | 交叉汇率消元、手续费正反算、快照对比与矩阵 | [docs/tools/currency.md](docs/tools/currency.md) |
| 单位 | `#/units` | SI 因子溯源、温度仿射、收藏与最近使用 | [docs/tools/units.md](docs/tools/units.md) |
| 测量 | `#/measure` | 屏幕标尺、水平仪、仰角测距、地图比例尺 | [docs/tools/measure.md](docs/tools/measure.md) |
| 科学 | `#/science` | 函数绘图、公式代入、量纲分析 | [docs/tools/science.md](docs/tools/science.md) |
| 开发工具 | `#/dev` | 进制 / JSON / 编码 / 哈希 / 正则 / 时间戳 / JWT / UUID / 命名 | [docs/tools/dev.md](docs/tools/dev.md) |
| 折扣 | `#/life?tool=discount` | 成交价、封顶、临界价、券后反推与方案对比 | [docs/tools/discount.md](docs/tools/discount.md) |
| 贷款 | `#/life?tool=loan` | 等额本息 / 本金、提前还款、组合贷、存款复利、计划导出 | [docs/tools/loan.md](docs/tools/loan.md) |
| 日期 | `#/life?tool=dates` | 日期间隔、加减、年龄生日、生肖与出差补贴 | [docs/tools/dates.md](docs/tools/dates.md) |
| 坐标 | `#/life?tool=coords` | LLA / ECEF / ENU、五种椭球与三维示意 | [docs/tools/coords.md](docs/tools/coords.md) |
| 投资账本 | `#/invest` | 交易账本、XIRR、定投复利与再平衡 | [docs/tools/invest.md](docs/tools/invest.md) |

所有工具索引见 [docs/tools/README.md](docs/tools/README.md)。

---

## 在线体验与部署

官方在线体验：[https://modify6.github.io/mybench/](https://modify6.github.io/mybench/)

每次推送到 `main`，[deploy-pages.yml](.github/workflows/deploy-pages.yml) 会把 `app/`
目录发布到 GitHub Pages。首次使用需在仓库 `Settings → Pages → Source` 选择
**GitHub Actions**；之后手机打开上面的 HTTPS 地址即可体验完整离线 PWA。

也可以任选其他方式托管或离线使用：

| 方式 | 说明 |
| --- | --- |
| 本地运行 | 见 [本地运行](#本地运行)，电脑与同一 Wi-Fi 下的手机都能访问 |
| GitHub Pages | 仓库已配置自动部署，也可手动把 `app/` 目录内容发布到 `gh-pages` 分支 |
| Cloudflare Pages | 构建目录填 `app`，无构建命令 |
| Vercel | 输出目录填 `app`，无构建命令 |
| 任意静态服务器 | 将 `app/` 整个目录上传，开启 HTTPS |
| Android APK | 任一 APK 直接安装，全部资源内置，无需联网（见 [构建 Android APK](#构建-android-apk)） |

**关于离线**：Service Worker 只在 **HTTPS** 或 `localhost` 下生效。通过局域网 HTTP
访问时网页可正常使用，但断网后无法从缓存启动；部署到 HTTPS 地址并首次加载后，
即可完全离线使用。唯一需要按需联网的是坐标页三维示意图：three.js 约 690 KB
不随首屏预缓存，首次打开坐标 3D 时联网加载并写入运行时缓存；离线且尚未缓存时
自动回退为 SVG 示意图。APK 内置全部前端资源（含 three.js），不受此限制。

---

## 技术栈

| 层 | 选型 |
| --- | --- |
| 前端 | 原生 HTML / CSS / ES Modules；无框架、无打包器、无 TypeScript 转译 |
| 离线 | Service Worker 预缓存 + 运行时缓存；Web App Manifest |
| 本地存储 | `localStorage`（统一前缀 `mybench:`），无服务端、无遥测 |
| 可视化 | Canvas 2D / SVG / 原生 DOM；坐标 3D 使用随仓库分发的 three.js（按需加载） |
| Android | Capacitor 9 + Gradle；`app/` 直接复制进 APK，不做额外构建 |
| 工具链 | Node.js 24+（仅开发脚本使用）、Playwright 无头 Chromium 冒烟、GitHub Actions CI |
| 依赖 | 运行时零第三方库；`@capacitor/*` 仅用于打包，`playwright` 仅用于测试 |

---

## 目录结构

```text
MyTools/
├── app/                     ← 可直接部署的静态站点（站点根目录）
│   ├── index.html
│   ├── styles.css           视觉系统（深空玻璃 + 光谱渐变）
│   ├── manifest.webmanifest PWA 清单与四个快捷方式
│   ├── sw.js                离线缓存（CORE 清单 + 运行时缓存）
│   ├── icons/               SVG + 生成的 PNG 图标
│   ├── screenshots/         首页 / 汇率 / 科学截图（PWA 安装预览）
│   ├── vendor/              three.js、OrbitControls、CSS2DRenderer
│   └── js/
│       ├── main.js          外壳、路由与按需加载视图
│       ├── routes.js        hash 路由解析（纯函数，可独立自检）
│       ├── util.js          DOM / 数字格式化 / 动画 / 存储
│       ├── expr.js          表达式解析器（绘图与求值）
│       ├── icons.js         内联 SVG 图标
│       ├── data/            汇率 / 手续费 / 单位 / 公式 / 开发 / 投资 / 折扣 / 贷款 / 日期 / 坐标数据
│       ├── ui/              通用组件（卡片、底部选择面板、全局搜索）
│       └── views/           10 个工具视图 + 首页 / 生活容器
├── tools/
│   ├── serve.mjs            零依赖静态服务器（打印局域网地址）
│   ├── selfcheck.mjs        数据 / 换算 / 表达式 / PWA 资产自检
│   ├── check-syntax.mjs     JS 语法与 JSON 门禁
│   ├── check-docs.mjs       Markdown 链接与残留占位符门禁
│   ├── sync-version.mjs     从 package.json 同步版本号
│   ├── build-apk.ps1        同步网页资源并构建 Android APK
│   └── make-icons.ps1       生成 PWA PNG 图标
├── tests/
│   └── smoke.mjs            Playwright 浏览器冒烟测试
├── android/                 Capacitor Android 工程（原生壳）
├── assets/                  APK 图标与启动屏源图
├── docs/
│   ├── ARCHITECTURE.md      分层、状态、离线模型、Android 容器
│   ├── RUNNING.md           环境、启动、自检、APK 构建、排错
│   ├── RELEASING.md         版本来源、发布步骤、产物命名、回滚
│   ├── tools/               10 篇工具详解 + 索引
│   └── standards/           通用工程规范对照与本项目裁剪说明
├── logs/                    按天切分的本地运行日志（已忽略）
├── dist/                    APK 与 SHA256 产物（已忽略，保留说明文件）
├── .github/
│   ├── workflows/verify.yml CI：verify / smoke / android
│   └── ISSUE_TEMPLATE/      缺陷 / 改进 / 文档模板
├── CHANGELOG.md             对外变更记录
├── capacitor.config.json
├── start.bat                Windows 双击启动入口（可选端口）
├── .nvmrc                   Node 版本提示（24）
├── .env.example             可选环境变量说明
└── package.json             版本唯一来源与脚本入口
```

---

## 本地运行

### 环境要求

| 用途 | 要求 |
| --- | --- |
| 运行网页 | 任意现代浏览器；本地静态服务器需要 Node.js 24+ |
| 开发与自检 | Node.js 24+、npm |
| 冒烟测试 | Node.js 24+、Playwright Chromium（`npx playwright install chromium`） |
| 构建 APK | JDK 21+、Android SDK Platform 37 与 Build-Tools 37、PowerShell |
| 正式签名 APK | `android/keystore/mybench-release.jks` 与 `android/keystore.properties`（不入库，需自行备份） |

### 快速开始

```powershell
# 方式一：Windows 双击 start.bat，或带端口 start.bat 23900

# 方式二：命令行（任选其一）
npm.cmd start                     # http://localhost:23888
node tools/serve.mjs 23900        # 指定端口
```

macOS / Linux 下将 `npm.cmd` 换成 `npm` 即可。终端会打印本机与局域网地址：

```text
本机:  http://localhost:23888
手机:  http://192.168.x.x:23888   (同一 Wi-Fi)
```

只运行网页不需要安装任何依赖；自检、冒烟与 APK 构建前执行一次：

```powershell
npm.cmd install
```

> **不要直接双击 `app/index.html`**：`file://` 协议下浏览器会因 ES Module 同源策略拒绝加载脚本，必须通过 HTTP 访问。

### 在手机上安装 PWA

1. 手机与电脑连接同一个 Wi-Fi，用手机浏览器打开终端里的局域网地址
2. **iOS Safari**：分享 → 添加到主屏幕
3. **Android Chrome**：菜单 → 安装应用 / 添加到主屏幕

安装后以全屏独立窗口运行，外观与原生 App 一致；Android 安装页会读取
`manifest` 里的三张应用截图作为预览。需要断网启动时，请使用 HTTPS 部署地址。

---

## 使用说明

### 首页与导航

- **置顶**：点工具卡片右下角 ☆ 可置顶（最多 8 个）
- **最近使用**：自动记录，细化到 UUID、JSON 等开发子工具；置顶与历史只保存在本机
- **底部入口**：首页、汇率、单位、科学、开发、生活；生活容器内切换折扣 / 贷款 / 日期 / 坐标
- **视图按需加载**：首页只加载首页视图，其余视图首次切入时才加载并缓存

### 全局搜索

顶栏放大镜或 `Ctrl / Cmd + K` 打开，一次搜索 41 种货币、159 个单位、12 个公式、
10 个工具与 9 个开发子工具；最近使用自动置顶，选中即跳转并带上参数。

### 输入与结果

- 金额与数值框支持简单算式：`1000*1.05`、`1/3`、`2^10`，由内置表达式解析器求值
- 每个结果区底部都有「复制 / 分享」，内容包含结果、关键推导与数据来源
- 安全上下文使用系统分享面板，局域网 HTTP 自动退回复制

### 深链接

支持直接打开指定工具与参数，便于收藏或从笔记跳转：

```text
#/home
#/currency?from=CNY&to=JPY
#/units?cat=length&from=ft
#/science?formula=ohm
#/dev?tool=base
#/life?tool=loan

# 折扣
#/discount?paid=32&zhe=7&cap=80                         按券后价反推
#/loan?principal=1000000&rate=3.1&years=30&method=equalPayment
#/loan?principal=1000000&rate=3.1&years=30&chart=cumulative   累计利息曲线
#/loan?mode=reverse&payment=4300&rate=3.1&years=30       按目标月供反推
#/loan?pp=60&prepay=200000&strategy=shorten              提前还款
#/loan?adv=combo&cpf=600000&cpfRate=2.85&commercial=400000&commercialRate=3.1
#/loan?adv=deposit&save=100000&saveRate=3&saveYears=10&freq=12&monthly=0
#/loan?adv=deposit&dmode=reverse&target=1000000&save=100000&saveRate=3&saveYears=10&freq=12

# 日期
#/dates?mode=diff&start=2024-01-01&end=2024-12-31
#/dates?mode=add&base=2026-12-07&n=30&unit=workday
#/dates?birth=1995-06-15&ref=2026-12-07
#/dates?zodiac=2026
#/dates?tripFrom=2026-12-07&tripTo=2026-12-11&rate=100&hotel=350
#/dates?tripFrom=2026-12-07&tripTo=2026-12-11&tripMode=half&pay=workday

# 坐标与投资
#/coords?lat=39.9087&lon=116.3975&h=44&ell=wgs84
#/invest
#/invest?tab=dca
#/invest?tab=rebalance
```

旧版 `#/discount`、`#/loan`、`#/dates`、`#/coords` 链接仍然可用，会自动折叠到
「生活」容器并选中对应工具。

### 数据与隐私

- 所有计算都在浏览器本地完成，**不发出任何网络请求**（部署后仅在首次加载静态资源时联网）
- 置顶、历史、收藏、账本、快照、设置保存在 `localStorage`，键统一以 `mybench:` 开头
- 清理浏览器站点数据、卸载应用或更换设备会丢失本地记录；投资账本等支持 CSV 导出，请自行备份
- 坐标 3D 的 three.js 通过站点自身静态文件加载，不访问第三方 CDN

### 键盘与可访问性

- 面板支持键盘焦点圈闭、`Esc` 关闭并把焦点还给触发按钮
- 尊重 `prefers-reduced-motion`，输入框字号不小于 16px 以防 iOS 自动缩放
- 页面允许双指缩放；防双击缩放的 `touchend` 拦截会跳过按钮、输入框、下拉、标签与可编辑元素

---

## 构建 Android APK

仓库包含 Capacitor 9 的 `android/` 工程、品牌图标与启动屏，打出的 APK 会把整个
`app/` 目录复制进安装包，运行时不需要联网。

前置条件：Node.js 24+、JDK 21+、Android SDK（Platform 37、Build-Tools 37）。
SDK 路径通过 `ANDROID_HOME` / `ANDROID_SDK_ROOT` 或 `android/local.properties` 指定；
JDK 路径通过 `JAVA_HOME` 指定。

```powershell
npm.cmd install
npm.cmd run android:apk          # release 正式签名
npm.cmd run android:apk:debug    # debug 调试卷
npm.cmd run android:sync         # 只同步网页资源，不出包
```

构建脚本会自动完成：

1. 从 `package.json` 同步版本号到 Service Worker、前端版本模块与 Android Gradle
2. 执行 `npm run verify`，门禁不通过立即停止
3. 执行 `cap sync android`，把 `app/` 复制到 `android/app/src/main/assets/public`
4. 调用 Gradle 构建 APK
5. 使用当前 build-tools 的 `apksigner verify` 与 `zipalign -c 4` 校验签名与 4 字节对齐，
   release 包要求证书为 `CN=MyBench`
6. 清理 `dist/` 中其它版本的 APK 与 `.sha256`，只保留当前产物

构建完成后得到：

```text
dist/MyBench-X.Y.Z-android.apk
dist/MyBench-X.Y.Z-android.apk.sha256
```

传到手机后允许「安装未知来源应用」即可安装。默认产物使用项目自己的 release
keystore 正式签名；从旧 debug 包升级需要先卸载一次。密钥不在版本库中，务必按
[android/keystore/README.md](android/keystore/README.md) 离线备份。

| 项 | 值 |
| --- | --- |
| 包名 | `com.mybench.app` |
| 应用名 | MyBench |
| 最低系统 | Android 8.0（API 26） |
| targetSdk / compileSdk | 37 |
| Web 资源目录 | `android/app/src/main/assets/public`（`cap sync` 生成，勿手改） |
| 图标 / 启动屏 | 由 `assets/icon.png`、`assets/splash.png` 生成 |

更详细的构建步骤、环境变量与排错见 [docs/RUNNING.md](docs/RUNNING.md)。

---

## 质量保障与测试

### 本地门禁

```powershell
npm.cmd run verify
```

依次执行四道门禁，任一失败即整体失败：

| 门禁 | 脚本 | 内容 |
| --- | --- | --- |
| 版本一致性 | `version:check` | `package.json` 版本与 `app/sw.js`、`app/js/version.js`、Android Gradle 一致 |
| 语法 | `check:syntax` | 对 `app/js`、`tools`、`tests`、`app/sw.js` 执行 `node --check`，并解析全部 JSON / Manifest |
| 文档 | `check:docs` | Markdown 相对链接目标存在，无本机绝对路径与残留规范占位符 |
| 自检 | `check` | 401 项自检，覆盖交叉汇率一致性、单位往返与温度定点、开发工具算法、表达式优先级、全局搜索索引覆盖、投资账本与 CSV 往返、快照历史、手续费互逆、坐标往返、日期边界、PWA 清单与缓存覆盖等 |

自检末尾会比对 `README.md` 标注的自检项数与实测通过数，不一致时门禁失败。

### 浏览器冒烟测试

```powershell
npx playwright install chromium   # 首次需要下载浏览器
npm.cmd run test:smoke
```

`tests/smoke.mjs` 启动本地静态服务器与无头 Chromium，验证 8 步：
首页渲染且只加载首页视图、五个底部 Tab 按需加载、生活容器切到坐标并加载 three.js、
贷款深链接、全局搜索命中公式、快速连点竞态、Service Worker 断网启动、
全程无控制台错误与未捕获异常。

### 持续集成

[.github/workflows/verify.yml](.github/workflows/verify.yml) 在推送到 `main` / `master`、
Pull Request 以及手动触发时运行三个任务：

| 任务 | 内容 |
| --- | --- |
| `verify` | `npm ci` 后执行 `npm run verify` |
| `smoke` | 安装 Playwright Chromium 后执行 `npm run test:smoke` |
| `android` | JDK 21 + Android SDK，`npx cap sync android` 后构建 debug APK 并上传产物 |

工作流使用各 Action 的当前主版本；`Dependabot` 每周检查 npm 依赖与 GitHub Actions
更新，并按组提交 PR，避免逐条升级噪声。新增或调整工作流后，推送一个小改动到
`main` 即可在 Actions 页面确认三个任务仍然通过。

---

## 版本与发布

- 版本号唯一来源是 `package.json`，遵循语义化版本（当前版本见 [package.json](package.json) 与 [CHANGELOG.md](CHANGELOG.md)）
- `npm.cmd run version:sync` 将版本同步到 Service Worker 缓存名、`app/js/version.js` 与 `android/app/build.gradle`
- 变更记录按 Keep a Changelog 风格维护在 [CHANGELOG.md](CHANGELOG.md)
- 已发布标签：`v1.36.0`、`v1.36.1`、`v1.36.2`、`v1.36.3`（见 [Tags](https://github.com/Modify6/mybench/tags)）

标准发布流程：

1. 在 `CHANGELOG.md` 的 `[Unreleased]` 下整理变更
2. `npm.cmd version patch --no-git-tag-version`（自动同步版本号并生成新版本条目）
3. `npm.cmd run verify` 与 `npm.cmd run test:smoke`
4. `npm.cmd run android:apk` 构建并校验 APK
5. 提交 `chore(release): vX.Y.Z`，打附注标签 `vX.Y.Z`，推送 `main` 与标签

完整检查表、产物命名与回滚方式见 [docs/RELEASING.md](docs/RELEASING.md)，
版本规范见 [docs/standards/VERSIONING.md](docs/standards/VERSIONING.md)。

---

## 常见问题

**为什么直接打开 `app/index.html` 是空白？**
浏览器在 `file://` 下禁止 ES Module 跨源加载，请通过 `start.bat`、`npm start` 或任意 HTTP 服务器访问。

**手机打不开局域网地址？**
确认手机与电脑处于同一 Wi-Fi，并允许系统防火墙放行 Node.js / 当前端口；可尝试 `start.bat 23900` 换端口。

**添加到主屏幕后断网为什么打不开？**
Service Worker 只在 HTTPS 或 `localhost` 生效。局域网 HTTP 仅适合临时访问，请部署到 HTTPS 地址后再安装。

**断网后坐标页没有 3D 示意图？**
three.js 不在首屏预缓存中。离线且未缓存时会自动显示 SVG 示意图；联网打开一次坐标页后即可缓存，或使用内置全部资源的 APK。

**APK 无法覆盖安装？**
正式包与 debug 包签名不同，或签名密钥发生变化时，需要先卸载旧包再安装；此后请一直使用同一份 keystore。

**构建 APK 提示找不到 JDK 或 Android SDK？**
安装 JDK 21+ 并设置 `JAVA_HOME`；安装 Android SDK Platform 37 与 Build-Tools 37，并设置 `ANDROID_HOME` 或在 `android/local.properties` 写入 SDK 路径。

**首次构建 Gradle 很慢？**
首次需要下载 Gradle 与依赖，之后会复用本地缓存；`android/gradle.properties` 已启用构建缓存与并行执行。

**数据存在哪里？如何清空？**
全部保存在当前浏览器 / WebView 的 `localStorage`（前缀 `mybench:`）。在浏览器站点设置中清除站点数据，或在 Android 系统设置中清除应用存储即可重置；操作前请先导出需要的账本或快照。

**可以把项目用于自己的网站或应用吗？**
见 [许可](#许可)。

---

## 参与贡献

这是一个个人学习与自用为主的项目，但欢迎通过 Issue 反馈问题或提出改进：

1. 提交 Issue 前先搜索是否已有相同问题；使用 [.github/ISSUE_TEMPLATE](.github/ISSUE_TEMPLATE) 中的缺陷 / 改进 / 文档模板
2. 修改代码前先读 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)，保持 `views → ui / data → util` 的依赖方向
3. 新增 `app/js/` 下的 JS 文件必须加入 `app/sw.js` 的 `CORE` 清单（自检会检查）；新增离线资源同理
4. 若增加或删除自检断言，同步更新本 README 中的自检项数，否则 `verify` 会失败
5. 用户可见行为变化需同步更新 `CHANGELOG.md` 的 `[Unreleased]` 与相关文档 / 工具详解
6. 提交前运行：

   ```powershell
   npm.cmd run verify
   npm.cmd run test:smoke
   ```

7. 不要提交 `dist/` 产物、`android/keystore*`、`*.jks`、`android/local.properties` 或其他本机路径与密钥

约定式提交前缀：`feat`、`fix`、`docs`、`chore`、`ci`、`refactor`。CI 会在 PR 上运行 `verify`、`smoke` 与 `android` 三个任务。

---

## 数据来源与免责声明

- 汇率是 **2026-12-09 的静态参考快照**，不联网更新，不可用于交易或结算
- 应用会按快照日期提示数据年龄，但不会自动联网校正
- 自制快照由用户自行提供，仅保存在本机浏览器，准确性由用户负责
- 单位因子取自 SI 手册（BIPM）与《国际码与磅协定》的定义值
- 屏幕标尺、水平仪、测距结果受设备校准与传感器噪声影响，仅供参考
- 贷款结果只是按月计息的数学计算，不含保险、手续费、提前还款违约金、利率浮动等合同条款
- 投资账本的现价、净值与目标仓位由用户手动维护，不使用实时行情；成本、盈亏、XIRR、
  定投与再平衡结果仅作记账与规划参考，不构成投资建议，也不保证未来收益
- 坐标换算基于所选椭球参数与标准公式，GNSS 实际定位误差不在本工具处理范围内

---

## 设计约定

| 项 | 值 |
| --- | --- |
| 背景 | `#05070d` + 三枚动态光晕 + 细网格 + 噪点 |
| 强调色 | `#4ee0ff → #8f7bff → #ff6ec7` 光谱渐变 |
| 卡片 | 半透明玻璃、1px 描边、顶部高光线、24px 圆角 |
| 数字 | `tabular-nums`，结果用渐变文字 |
| 动效 | 卡片错峰上浮 55ms、数字滚动 280ms、面板 340ms |
| 可访问性 | 尊重 `prefers-reduced-motion`，输入字号 ≥ 16px 防 iOS 缩放，键盘焦点圈闭与 Esc 回焦 |

---

## 致谢

- [three.js](https://threejs.org/)：坐标页 3D 示意图（随仓库分发的 MIT 许可文件，仅按需加载）
- [Capacitor](https://capacitorjs.com/)：Android 原生壳
- [Playwright](https://playwright.dev/)：浏览器冒烟测试
- BIPM SI 手册与《国际码与磅协定》：单位定义与换算因子
- [GitHub Actions](https://github.com/features/actions)：持续集成

---

## 许可

本项目**仅用于个人学习与自用**，仓库未附带开源许可证文件，默认保留所有权利。
如需复用代码、部署为公开服务或用于商业用途，请先通过 Issue 联系作者获得许可。
汇率快照与第三方数据仅作学习参考，不构成任何金融建议。

---

## English Summary

**MyBench** is an explainable, offline-first toolbox delivered as a vanilla
HTML/CSS/ES-module PWA plus a Capacitor Android shell. It bundles currency
conversion (41 currencies with a static snapshot), units (159 units across 14
categories), measurement helpers, a scientific calculator with function
plotting, eight developer utilities, discount and loan calculators, date math,
coordinate conversions with a 3D visualization, and an investment ledger with
XIRR and rebalancing. Every result shows its formula, factors and assumptions.

- **No runtime dependencies, no build step**: deploy `app/` as a static site, or
  run `start.bat` / `npm start` locally.
- **Fully local**: no network requests at runtime, no accounts, no telemetry;
  user data stays in `localStorage` under the `mybench:` prefix.
- **Quality gates**: `npm run verify` (version, syntax, docs, 401 self-checks),
  `npm run test:smoke` (Playwright headless Chromium), and GitHub Actions jobs
  for verify, smoke and a Linux debug APK build.
- **Android**: `npm run android:apk` produces a signed release APK under
  `dist/` after running the quality gate, `cap sync`, signing and alignment
  checks.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the design, and
[docs/RUNNING.md](docs/RUNNING.md) for setup and troubleshooting.

Licensed for personal learning and self-use only; no open-source license file
is included. Contact the author via Issues before reusing the code.
