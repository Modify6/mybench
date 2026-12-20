# 架构说明

## 1. 目标与约束

MyBench 是一个移动优先的离线工具集，核心约束：

- 运行时无网络请求、无账号、无上传。
- 静态资源直接部署，不依赖打包器或框架。
- 每个换算结果都必须能复算，界面要给出公式、代入值与数据来源。
- Web 与 Android APK 共用同一套 `app/` 资源。

## 2. 分层

| 层 | 位置 | 职责 |
| --- | --- | --- |
| 外壳 | `app/index.html`、`app/styles.css` | 文档结构、视觉系统、安全区与响应式布局 |
| 路由 | `app/js/main.js`、`app/js/routes.js` | Tab 外壳；纯函数 hash 解析、旧链接折叠与规范链接生成 |
| 视图 | `app/js/views/` | 输入、状态、结果渲染；只调用数据层，不反向依赖 |
| 通用 UI | `app/js/ui/` | 卡片、底部面板、全局搜索等复用组件 |
| 数据与算法 | `app/js/data/` | 纯函数：汇率、单位、公式、投资、折扣、贷款、日期、坐标 |
| 基础设施 | `app/js/util.js`、`app/js/expr.js`、`app/js/icons.js` | DOM、格式化、存储、表达式解析、内联图标 |
| 离线 | `app/sw.js` | cache-first 缓存、版本切换、离线回退 |
| 原生壳 | `android/` | Capacitor WebView 容器，不承载业务逻辑 |
| 工具链 | `tools/` | 静态服务器、自检、版本同步、图标、APK 构建 |

依赖方向固定为 `views → ui / data → util`。`data/` 不导入 `views/`，
因此可以在 Node 自检中直接加载并验证。

`main.js` 按 Tab 动态 `import()` 视图：首页只加载 `views/home.js`，其余视图在
首次切换到对应 Tab 时再取并经 Service Worker 缓存；快速连续切换时以递增的
导航令牌丢弃过期加载结果，避免旧视图覆盖新视图。公式定义放在
`data/formulas.js`，由科学视图与 `ui/search.js` 共用。

## 3. 状态与路由

- 各视图把可恢复的输入写入 `localStorage`，键名以模块为前缀，例如
  `dates.state`、`loan.state`、`invest.ledger`；首页用 `home.recent` 记录最近使用、
  `home.pinned` 记录置顶，开发子工具以 `dev:uuid` 形式保存。
- 投资账本使用隐藏路由 `#/invest?tab=ledger|dca|rebalance`，底部高亮归属首页；
  账本、现价、目标仓位与定投参数都只存在本机。
- 深链接使用 hash 查询串，例如
  `#/loan?principal=1000000&rate=3.1&years=30`。
- `main.js` 负责解析参数并交给视图；视图只校验自己的字段。
- 路由使用 `history.pushState`，Android 返回键可回退到上一个工具。

## 4. 离线模型

- Service Worker 在安装阶段缓存 `CORE` 清单中的全部静态资源。
- `vendor/` 下的 three.js 三件套（约 690 KB）不在 `CORE` 清单中：首次打开
  坐标 3D 时经运行时缓存写入，离线且未缓存时回退 SVG 示意图；APK 因内置
  全部前端文件，不受此限制。
- 缓存名称为 `mybench-vX.Y.Z`；激活时删除旧版本缓存。
- 版本号由 `package.json` 单一来源生成，`npm run version:sync` 负责写入
  `app/sw.js`。
- 浏览器 / WebView 为安全上下文时注册 Service Worker；`file://` 直接打开
  不生效，必须通过 HTTP 或 HTTPS 访问。

## 5. Android 容器

- `capacitor.config.json` 指定 `webDir: "app"`，`npx cap sync android`
  会把 `app/` 复制到 `android/app/src/main/assets/public`。
- `tools/build-apk.ps1` 串起版本同步、资源同步、Gradle 构建、产物复制与
  SHA256 生成。
- 页面使用 `viewport-fit=cover`；Android 侧由 Capacitor 注入
  `--safe-area-inset-*`，Web 侧回退到 `env(safe-area-inset-*)`。
- 业务代码不感知 WebView 与浏览器的差异；原生工程不手写业务逻辑。

## 6. 质量边界

- `tools/selfcheck.mjs` 覆盖数据换算、表达式、日期、贷款、投资账本、定投、
  再平衡、CSV、坐标、搜索索引、PWA 资产与版本一致性。
- `tools/check-syntax.mjs` 对全部 JS / MJS 执行 `node --check`，并解析 JSON。
- `tools/check-docs.mjs` 校验 Markdown 相对链接、绝对路径与残留占位符。
- 自检末尾会比对 `README.md` 标注的“N 项自检”与实测通过数，不一致即失败。
- 三个门禁由 `npm run verify` 串联，本地与 CI 使用同一命令。
- `tests/smoke.mjs` 使用 Playwright 无头 Chromium 做端到端冒烟，独立命令
  `npm run test:smoke`，CI 以 `smoke` 任务运行；`android` 任务在 Linux
  构建 debug APK，不依赖正式签名密钥。
