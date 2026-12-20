# 运行说明

## 1. 环境要求

| 用途 | 要求 |
| --- | --- |
| 本地预览 / 自检 | Node.js 24+ |
| 构建 Android APK | JDK 21+、Android SDK Platform 37、Build-Tools 37 |
| 浏览器 | 支持 ES Module 与 Service Worker 的现代浏览器 |

Node 版本写在 `package.json` 的 `engines` 与 `.nvmrc` 中。

## 2. 启动网页

```powershell
# 双击，或在命令行运行（默认 23888）
start.bat

# 指定端口
start.bat 23900

# 直接用 npm
npm start
```

启动后终端会打印本机与局域网地址。手机与电脑连同一 Wi-Fi 即可访问。

运行日志写入：

```text
logs/mybench-YYYYMMDD.log
```

脚本会检查 Node 主版本、创建日志目录、透传服务进程退出码；失败时输出
可执行的下一步。

## 3. 自检与门禁

```powershell
npm.cmd run verify
```

等价于依次执行：

1. `npm run version:check`：`package.json`、`package-lock`、Service Worker、
   前端版本模块、Android Gradle 五处版本一致。
2. `npm run check:syntax`：全部 JS / MJS 通过 `node --check`，JSON 可解析。
3. `npm run check:docs`：Markdown 相对链接有效、无本机绝对路径与残留占位符。
4. `npm run check`：数据、算法与 PWA 资产自检。

### 浏览器冒烟测试

```powershell
npx playwright install chromium   # 首次需要下载浏览器
npm.cmd run test:smoke
```

`tests/smoke.mjs` 用 Playwright 启动本地静态服务器与无头 Chromium，覆盖首页、
按需加载的 Tab 切换、生活容器、深链接、搜索公式、快速连点竞态与 Service Worker
断网启动，并断言全程没有控制台错误。该测试依赖开发依赖 `playwright`，不进入
`npm run verify`；CI 的 `smoke` 任务会单独运行它。

## 4. 构建 Android APK

```powershell
npm.cmd install
npm.cmd run android:apk
```

脚本会自动：

- 执行 `npm run verify`，门禁不通过时停止出包；
- 从 `package.json` 同步版本到 Service Worker 与 Android Gradle；
- 复制 `app/` 到 Android 工程；
- 执行 Gradle `assembleRelease`（默认正式签名）；`npm run android:apk:debug`
  改为执行 `assembleDebug`，产物名带 `-debug`；
- 输出到 `dist/MyBench-X.Y.Z-android.apk`，并生成 `.sha256`；
- 调用当前 build-tools 的 `apksigner verify` 与 `zipalign -c 4` 校验签名与
  4 字节对齐，release 包要求证书为 `CN=MyBench`，校验失败时脚本报错退出；
- 清理 `dist/` 中其它版本的 APK 与 `.sha256`，只保留当前版本产物与说明。

安装：

```powershell
adb install "dist\MyBench-X.Y.Z-android.apk"
```

或把 APK 传到手机后允许「安装未知来源应用」。

## 5. 常见问题

| 现象 | 处理 |
| --- | --- |
| 端口被占用 | 换端口：`start.bat 23900` |
| 页面空白 / 模块加载失败 | 确认通过 `http://` 访问，不要直接双击 `index.html` |
| 修改后仍看到旧页面 | 开发者工具中注销 Service Worker 并清空 Cache Storage，再强制刷新 |
| APK 构建提示找不到 JDK | 安装 JDK 21+，设置 `JAVA_HOME`，或让脚本在默认目录中找到 |
| APK 构建提示找不到 SDK | 安装 Android SDK，设置 `ANDROID_HOME` |
| 手机安装被拦截 | 在系统设置中允许当前文件管理器 / 浏览器安装未知来源应用 |
