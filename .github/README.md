# .github

- `workflows/verify.yml`：推送到 `main` / `master`、PR 与手动触发时运行
  `verify`（版本 / 语法 / 文档 / 自检）、`smoke`（Playwright 冒烟）与
  `android`（Linux 构建 debug APK 并上传产物）三个任务。
- `dependabot.yml`：每周检查 npm 依赖与 GitHub Actions 版本，分组提 PR。
- `ISSUE_TEMPLATE/`：缺陷（`bug`）、改进（`enhancement`）、文档（`documentation`）
  三类模板。
- 标签约定：`bug`、`enhancement`、`documentation`。

本地门禁命令与 CI 完全一致，见 [../docs/RUNNING.md](../docs/RUNNING.md)。
