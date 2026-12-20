# 版本号与变更记录规范 · MyBench

配套模板：[CHANGELOG_TEMPLATE.md](CHANGELOG_TEMPLATE.md)。
工程约束见 [PROJECT_STANDARD.md](PROJECT_STANDARD.md) 第 1 节。

## 版本号格式

- 采用语义化版本 `MAJOR.MINOR.PATCH`，必要时加预发布后缀 `-rc.N`。
- `MAJOR`：不兼容的对外变更。
  正例：配置键重命名并废弃旧键。
- `MINOR`：向后兼容的新增。
  正例：新增日期模块的出差补贴估算。
- `PATCH`：向后兼容的修复。
  正例：修正 Android 安全区适配。
- 首次对外发布前可用 `0.y.z`，规则同上。

## 唯一来源

- 版本号只在 `package.json` 的 `version` 维护。
- 其他位置一律由 `npm run version:sync` 生成，禁止手改：
  - `app/sw.js` 的缓存名 `mybench-vX.Y.Z`
  - `app/js/version.js` 的 `APP_VERSION`
  - `android/app/build.gradle` 的 `versionName` / `versionCode`
  - `package-lock.json` 的根版本
- Android `versionCode = MAJOR * 1000000 + MINOR * 1000 + PATCH`。
- 反例：打包脚本里再写一份版本字符串。

## CHANGELOG 维护

- 使用 [CHANGELOG_TEMPLATE.md](CHANGELOG_TEMPLATE.md) 维护根目录 `CHANGELOG.md`。
- 开发期所有变更写在 `[Unreleased]`。
- 发布时把 `[Unreleased]` 改为 `[X.Y.Z] - YYYY-MM-DD`，
  并新建空的 `[Unreleased]`。
- 条目按 Added / Changed / Deprecated / Removed / Fixed / Security 分组。
- 面向使用者描述影响，不写内部实现细节。
  反例：`- 调整了变量名`。

## 发布流程

1. 确认 `npm run verify` 通过（见 [PROJECT_STANDARD.md](PROJECT_STANDARD.md) 第 6 节）。
2. 更新 `package.json` 的版本号，并运行 `npm run version:sync`。
3. 固化 `CHANGELOG.md` 并补日期。
4. 提交后打 tag `vX.Y.Z`。
5. 构建产物：`npm run android:apk`。
6. 产物命名 `MyBench-X.Y.Z-android.apk`，同目录生成 `.sha256`。
7. 发布说明引用该版本段，附 SHA256。
8. 回填发布记录，保持 tag、版本段、产物三者一致。

平台可替换：Android 产物使用 `.apk`；如增加 Web 压缩包，使用 `.zip`。
