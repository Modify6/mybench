# 发布说明

## 1. 版本号来源

唯一来源：`package.json` 的 `version`，遵循 `MAJOR.MINOR.PATCH`。

以下位置由 `npm run version:sync` 自动生成，禁止手改：

- `app/sw.js` 的缓存名 `mybench-vX.Y.Z`
- `app/js/version.js` 的 `APP_VERSION`
- `android/app/build.gradle` 的 `versionName` / `versionCode`
- `package-lock.json` 的根版本

Android `versionCode = MAJOR * 1000000 + MINOR * 1000 + PATCH`。

## 2. 发布步骤

1. 确认 `npm run verify` 全部通过。
2. 提升版本号（二选一）：
   - `npm.cmd version patch --no-git-tag-version`（自动触发 `postversion` 同步）
   - 手动修改 `package.json` 后执行 `npm run version:sync`
3. 把 `CHANGELOG.md` 的 `[Unreleased]` 整理为
   `## [X.Y.Z] - YYYY-MM-DD`，并补一个空的 `[Unreleased]`。
4. 重新运行 `npm run verify`。
5. 构建 APK（默认正式签名）：

   ```powershell
   npm.cmd run android:apk
   ```

   仅本地调试可用 `npm.cmd run android:apk:debug`，产物名带 `-debug`。

   产物：`dist/MyBench-X.Y.Z-android.apk` 与对应 `.sha256`。

6. 记录产物校验值：

   ```powershell
   Get-Content dist\MyBench-X.Y.Z-android.apk.sha256
   ```

7. 校验签名与对齐：

   ```powershell
   $sdk = $env:ANDROID_HOME
   $bt = Get-ChildItem "$sdk\build-tools" -Directory | Sort-Object Name -Descending | Select-Object -First 1
   & "$($bt.FullName)\apksigner.bat" verify --print-certs "dist\MyBench-X.Y.Z-android.apk"
   & "$($bt.FullName)\zipalign.exe" -c 4 "dist\MyBench-X.Y.Z-android.apk"
   ```

   证书应为 `CN=MyBench`。`tools/build-apk.ps1` 在构建末尾已自动执行这两项
   校验（release 包校验 `CN=MyBench`），上面命令可用于独立复核。从 debug 包
   切换过来时，旧包需要先卸载，否则 Android 会以签名不一致拒绝覆盖安装。

8. 仓库启用 Git 后：提交、打 tag `vX.Y.Z`、发布说明引用对应版本段。

## 3. 签名密钥

- 正式签名使用 `android/keystore/mybench-release.jks`（RSA 4096，有效期 10000 天）。
- 密码、别名在 `android/keystore.properties`；两处都已在 `.gitignore`，**必须离线备份**。
- 丢失密钥后无法覆盖升级，只能更换 applicationId 重新发布。
- 证书 SHA-256 指纹：
  `3344C5B5A9A7EE3E208BAC0AD3845CCFEBD602CDC88074E7639A9C75C7351032`
- 详细说明见 `android/keystore/README.md`。

## 4. 产物命名

```text
MyBench-X.Y.Z-android.apk
MyBench-X.Y.Z-android-debug.apk
```

- 版本必须与 `package.json`、CHANGELOG 版本段、Git tag 一致。
- 每次发布附 SHA256，写入发布说明或 `dist/` 旁的文件。
- `-debug` 产物只用于本地调试，不对外分发。

## 5. 预发布与回滚

- 预发布版本使用 `-rc.N` 后缀，不写入正式版本段。
- 已发布版本不删除、不复用；修复后发布新的 PATCH。
- 回滚产物时保留原版本记录，并在新的版本段说明原因。

## 6. 发布检查表

每次发布按顺序勾选：

- [ ] `npm run verify` 全部通过，自检数量与 README 一致
- [ ] `package.json`、CHANGELOG 版本段、Android `versionName` / `versionCode` 一致
- [ ] 首页、生活容器、开发子工具的手动抽查通过，控制台无错误
- [ ] `manifest` 的截图存在，首页截图排在第一位
- [ ] `npm run android:apk` 构建成功，产物与 `.sha256` 已生成
- [ ] `apksigner verify --print-certs` 显示 `CN=MyBench`，证书指纹与本文一致（构建脚本已自动校验，可复核）
- [ ] `zipalign -c 4` 返回 0（构建脚本已自动校验，可复核）
- [ ] `dist/` 只保留当前版本的 APK、`.sha256` 与 `README.md`（构建脚本自动清理旧产物）
- [ ] 测试数据已清理，应用回到默认空状态
- [ ] keystore 与 `keystore.properties` 已在离线介质备份，并能成功恢复

### 首次切换到正式签名

debug 包与正式包证书不同，Android 不允许直接覆盖安装：

1. 先记录需要保留的自定义汇率快照、置顶与最近使用记录。
2. 卸载旧 debug 包，再安装 `MyBench-X.Y.Z-android.apk`。
3. 卸载会清空 WebView 的 `localStorage`，这是预期行为。
4. 之后同证书的新版本都可直接覆盖升级。

## 7. 当前仓库状态

本项目已初始化本地 Git 仓库（默认分支 `main`），首次提交覆盖 1.36.0 的源码、
文档与工程配置，并已在本地打上 `v1.36.0`；后续每个版本（1.36.1 起）发布时
同步更新版本号并打本地标签，当前版本为 `1.36.4`。尚未配置远端，推送与托管
平台上的 CI 运行待接入远端后启用。
`dist/` 产物、`android/app/src/main/assets/public/` 同步副本、
`android/keystore.properties` 与 `*.jks` 不入库，密钥需单独离线备份。
