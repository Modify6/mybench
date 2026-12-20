# tools · 工具链

| 脚本 | 作用 |
| --- | --- |
| `serve.mjs` | 零依赖静态服务器，默认 23888 |
| `selfcheck.mjs` | 数据、算法、PWA 资产与版本一致性自检 |
| `check-syntax.mjs` | JS/MJS 语法与 JSON 解析门禁 |
| `check-docs.mjs` | Markdown 链接、绝对路径与占位符门禁 |
| `sync-version.mjs` | 从 `package.json` 同步版本到 SW、前端与 Android |
| `build-apk.ps1` | 同步资源并构建 `dist/MyBench-<version>-android.apk` |
| `make-icons.ps1` | 生成 PWA PNG 图标 |

统一门禁：`npm run verify`。不要在这里放业务逻辑。
