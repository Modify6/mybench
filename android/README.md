# android · Capacitor 原生壳

由 Capacitor 9 生成，负责 WebView 容器、图标、启动屏与 APK 构建。
业务代码全部在 `app/`，不要在本目录实现功能。

- 网页资源：`app/src/main/assets/public/`（`cap sync` 生成，勿手改）
- 版本号：由 `tools/sync-version.mjs` 从 `package.json` 写入
  `app/build.gradle`
- 构建：`npm run android:apk`
- 本机 SDK 路径：`local.properties`（脚本生成，已忽略）

需要 Android SDK Platform 37 与 Build-Tools 37；详细步骤见
[../docs/RUNNING.md](../docs/RUNNING.md)。
