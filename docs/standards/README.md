# 工程规范对照

本项目采用通用工程规范包 **v1.0.0（2026-12-02）**，并按 Web / PWA 技术栈
做了等价裁剪。原规范面向 Python，本文说明每个板块在本项目中的落点与差异。

规范文件：

- [PROJECT_STANDARD.md](PROJECT_STANDARD.md)：工程总规范（七个板块）
- [VERSIONING.md](VERSIONING.md)：版本号与发布流程
- [CHANGELOG_TEMPLATE.md](CHANGELOG_TEMPLATE.md)：变更记录模板
- 原 `PYTHON_STANDARD.md` 不适用于本项目，等价条款见本文第 6 节与
  [PROJECT_STANDARD.md](PROJECT_STANDARD.md) 第 6 节。

引入日期：2026-12-09。

## 1. 版本与变更记录

| 规范要求 | 本项目做法 |
| --- | --- |
| 版本号唯一来源 | `package.json` 的 `version`（JS 项目等价于 `pyproject.toml`） |
| 其他位置引用来源 | `npm run version:sync` 生成到 `app/sw.js`、`app/js/version.js`、Android Gradle、lock 文件 |
| 变更记录 | 根目录 `CHANGELOG.md`，开发期写在 `[Unreleased]` |
| 发布固化 | `docs/RELEASING.md` 第 2 节 |
| 版本校验 | `npm run version:check`，并纳入 `npm run verify` 与自检 |

## 2. 目录与文档

| 规范目录 | 本项目目录 | 说明 |
| --- | --- | --- |
| `core/` | `app/js/data/` | 纯数据与算法，不依赖 UI，可被 Node 直接加载 |
| `ui/` | `app/js/views/`、`app/js/ui/` | 视图与复用组件 |
| `tests/` | `tools/selfcheck.mjs` | 断言式自检，覆盖核心算法与 PWA 资产 |
| `docs/` | `docs/` | 架构、运行、发布三篇文档 |
| `scripts/` | `tools/` | 服务器、版本同步、语法门禁、图标、APK 构建 |
| 入口脚本 | `start.bat` | 唯一网页启动入口 |

差异说明：

- Web 项目的静态资源必须位于 `app/`，因此没有把 `core/`、`ui/` 放在仓库顶层；
  分层通过 `app/js/data` 与 `app/js/views` 保证，依赖方向见
  [ARCHITECTURE.md](../ARCHITECTURE.md) 第 2 节。
- 根目录保留 `capacitor.config.json` 与 `package.json` 等必要配置；
  运行日志在 `logs/`，构建产物在 `dist/`，均由 `.gitignore` 排除。
- 每个一级目录提供简短 `README.md`。

## 3. 运行环境

| 规范要求 | 本项目做法 |
| --- | --- |
| 声明最低运行时版本 | `package.json` 的 `engines.node >= 24`，`.nvmrc` 固定 24 |
| 运行 / 开发依赖分离 | `dependencies`（Capacitor 运行时）与 `devDependencies`（CLI / 资源生成） |
| 锁定文件 | `package-lock.json`；CI 使用 `npm ci` |
| 环境变量集中 | 本项目无运行时环境变量，`.env.example` 仅作声明 |
| 禁止硬编码绝对路径 | 工具脚本通过 `import.meta.url`、`$env:JAVA_HOME`、`$env:ANDROID_HOME` 推导；`local.properties` 由脚本生成并忽略 |

## 4. 启动与运维

- 唯一入口：`start.bat [port]`，默认 23888。
- 依次检查 Node 是否存在、主版本是否 ≥ 24、创建日志目录、启动服务。
- 日志：`logs/mybench-YYYYMMDD.log`，按天追加。
- 退出码：0 成功，非 0 原样透传；失败时提示下一步。
- `tools/serve.mjs` 对非法端口与端口占用给出可执行提示。

## 5. 界面对外一致性

- 版本展示：搜索面板底部读取 `app/js/version.js`，该文件由唯一来源生成。
- 错误提示统一为「发生了什么 + 下一步」，例如端口占用、日期顺序有误。
- Web 与 Android 使用同一套文案与结果格式。
- 配置键在文档、代码、界面三处保持一致（如 `tripFrom` / `tripTo`）。

## 6. 质量门禁

原规范的 `ruff` / `pytest` 不适用于本项目，等价替换为：

| 原门禁 | 本项目命令 |
| --- | --- |
| `ruff check` + `ruff format --check` | `npm run check:syntax`：全部 JS/MJS `node --check` + JSON 解析 |
| 文档与链接检查 | `npm run check:docs`：相对链接、绝对路径、占位符 |
| `pytest` | `npm run check`：`tools/selfcheck.mjs` 断言全部通过 |
| 统一入口 | `npm run verify` |
| CI | `.github/workflows/verify.yml` 使用 `npm ci` + `npm run verify` |

覆盖率说明：静态工具项目不使用行覆盖率作为阈值，自检以「核心数据、换算、
边界、PWA 资产、版本一致性」全部断言通过为准。跳过标记不得无说明长期存在。

## 7. 发布与追踪

- 产物命名：`MyBench-X.Y.Z-android.apk`，符合
  `name-version-platform.ext` 规则。
- 每次发布对应一个版本段与一个 tag；仓库已初始化（`main` 分支），`v1.36.0`
  已在本地打标，接入远端后推送。
- 每次构建生成 SHA256 并保存在 `dist/`。
- Issue 模板位于 `.github/ISSUE_TEMPLATE/`，标签约定：
  `bug`（缺陷）、`enhancement`（改进）、`documentation`（文档）。

## 8. 维护方式

- 修改规范相关内容时，同步更新本文件、[docs/RELEASING.md](../RELEASING.md)
  与 `CHANGELOG.md`。
- 引入新工具或新目录时，先确认是否符合上述分层，再补目录 README。
- 规范升级时，逐条重跑 `npm run verify` 与本文检查项，记录差异。
