# 工程总规范 · MyBench

适用于 MyBench 这个 Web / PWA / Android WebView 项目。原规范面向 Python，
本项目按第 8 节做等价裁剪；版本规则见 [VERSIONING.md](VERSIONING.md)，
变更记录见 [CHANGELOG_TEMPLATE.md](CHANGELOG_TEMPLATE.md)。

每个板块包含「要求」与「检查项」。检查项可直接复制为评审清单。

## 1. 版本与变更记录

### 要求

- 版本号唯一来源：`package.json` 的 `version`。
  反例：README、构建脚本、Android Gradle 各写一个版本号。
- 其他位置由 `npm run version:sync` 从唯一来源生成：
  `app/sw.js`、`app/js/version.js`、`android/app/build.gradle`、
  `package-lock.json`。
- 每次对外可见变更都要在 `CHANGELOG.md` 的 `[Unreleased]` 下补一行。
  正例：`- 新增出差天数的按工作日计补`。
- 发布时把 `[Unreleased]` 固化为版本段，并打 tag `vX.Y.Z`。
  正例：`## [1.16.9] - 2026-12-09`。

### 检查项

- [ ] 版本号只有一个来源，其他位置引用它
- [ ] `CHANGELOG.md` 存在且含 `[Unreleased]`
- [ ] 最新版本段与 git tag 一致（仓库启用 Git 后）
- [ ] 版本段内条目按 Added / Changed / Fixed 分组

## 2. 目录与文档

### 要求

- 静态站点、工具链、原生壳、文档分离：
  `app/`、`tools/`、`android/`、`docs/`、`assets/`、`dist/`、`logs/`。
  反例：功能文件平铺在项目根。
- `app/js/data/` 只放与界面无关的纯逻辑，`app/js/views/` 只放展示与输入。
  正例：`app/js/data/dates.js` 被 `app/js/views/dates.js` 调用，反向不成立。
- `docs/` 至少包含架构、运行、发布三篇文档。
  反例：只有一份 README 承担全部说明。
- 根目录只放入口、配置、`README`、`CHANGELOG`、规范文件。
  反例：根目录散落临时脚本与构建产物。
- 每个一级目录有简短 `README.md` 说明职责。

### 检查项

- [ ] 顶层目录与约定一致
- [ ] `app/js/data/` 未导入 `views/` 或 `ui/`
- [ ] `docs/` 三篇文档齐全且与代码一致
- [ ] 根目录无临时文件与构建产物
- [ ] 每个一级目录有职责说明

## 3. 运行环境

### 要求

- 在 `package.json` 声明 `engines.node >= 24`，与 `.nvmrc`、CI 一致。
- 运行依赖（Capacitor 运行时）与开发依赖（CLI / 资源生成）分开声明。
- 提供 `package-lock.json`，CI 使用 `npm ci`。
- 环境变量集中在 `.env.example`，键名大写蛇形。
- 代码与脚本禁止硬编码绝对路径。
  正例：用 `import.meta.url`、`$PSScriptRoot`、`$env:JAVA_HOME` 推导。

### 检查项

- [ ] `engines` 与 `.nvmrc`、CI 版本一致
- [ ] 运行 / 开发依赖已分离
- [ ] 存在锁定文件且 CI 使用
- [ ] `.env.example` 列出全部变量
- [ ] 全文无硬编码盘符或用户目录

## 4. 启动与运维

### 要求

- 唯一入口 `start.bat`，双击与命令行行为一致；可选端口参数。
  反例：多个脚本各自拼装启动参数。
- 启动脚本依次完成：检查 Node → 校验主版本 → 准备日志 → 启动 →
  透传退出码。
- 运行日志写入 `logs/mybench-YYYYMMDD.log`，按天切分。
- 退出码约定：0 成功，非 0 失败；脚本原样透传。
- 启动失败时输出可执行的下一步，而非堆栈。
  正例：`下一步：安装 Node.js 24 或更高版本 https://nodejs.org`。

### 检查项

- [ ] 只有一个启动入口
- [ ] 启动脚本检查解释器与版本
- [ ] 日志路径与命名符合约定
- [ ] 退出码被正确透传
- [ ] 失败提示包含下一步操作

## 5. 界面对外一致性

### 要求

- 用户可见文案、单位、日期格式集中定义，不散落硬编码。
- 版本号展示从唯一来源读取（`app/js/version.js`）。
- 配置键名在文档、代码、界面三处一致。
  正例：`tripFrom` / `tripTo` / `tripMode`。
- 错误提示包含「发生了什么 + 下一步」。
- 网页与 Android APK 对同一操作的输出语义一致。

### 检查项

- [ ] 文案与格式有集中定义
- [ ] 版本展示来自单一来源
- [ ] 配置键三处一致
- [ ] 错误提示含下一步
- [ ] 网页与 APK 语义一致

## 6. 质量门禁

### 要求

- 合并前必须通过 `npm run verify`，它依次执行：
  - `version:check`：五处版本一致；
  - `check:syntax`：全部 JS/MJS `node --check`，JSON 可解析；
  - `check`：数据、算法、PWA 资产与版本一致性自检。
- 关键模块覆盖率以断言语义覆盖为准，阈值与范围写在
  `tools/selfcheck.mjs` 与 [../ARCHITECTURE.md](../ARCHITECTURE.md) 第 6 节。
- 禁止提交密钥、令牌、个人路径。
- 本地与 CI 使用同一套命令。
- 门禁失败不得合并，也不得用跳过标记绕过。

### 检查项

- [ ] 三项命令在 CI 中全部执行
- [ ] 覆盖率范围有文档说明
- [ ] 无密钥与个人路径
- [ ] 本地与 CI 命令一致
- [ ] 跳过标记均有理由

## 7. 发布与追踪

### 要求

- 发布严格按 [VERSIONING.md](VERSIONING.md) 执行。
- 产物命名 `MyBench-X.Y.Z-android.apk`：
  `MyBench-1.16.9-android.apk`，版本与 tag 一致。
- 每次发布对应一个 tag、一个变更记录段、一条发布说明。
- 问题与需求使用统一模板，标签至少区分 `bug` / `enhancement` /
  `documentation`。
- 发布后回填产物校验值（SHA256）。

### 检查项

- [ ] 产物命名符合规则
- [ ] tag、版本段、发布说明三者一致
- [ ] 存在 issue 模板与标签规范
- [ ] 产物校验值已记录
- [ ] 发布步骤可复现

## 8. 裁剪说明

| 原规范 | 本项目等价做法 |
| --- | --- |
| `core/` | `app/js/data/`（纯函数，可被 Node 直接加载） |
| `ui/` | `app/js/views/`、`app/js/ui/` |
| `tests/` | `tools/selfcheck.mjs` 断言式自检 |
| `scripts/` | `tools/` |
| `pyproject.toml` | `package.json` |
| `requires-python` | `engines.node` + `.nvmrc` |
| `ruff check` / `ruff format` | `node --check` + JSON 解析（`check-syntax.mjs`） |
| `pytest` | `selfcheck.mjs` |
| 覆盖率阈值 | 自检断言覆盖范围（见第 6 节） |
| `PYTHON_STANDARD.md` | 不适用，Web 代码风格沿用现有 ES Module 约定 |

当前仓库已初始化本地 Git（`main` 分支），`v1.36.0` 已打本地 tag；
尚未配置远端，推送、远端 tag 与托管平台 CI 待接入远端后启用。
