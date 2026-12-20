# app · 静态站点

可直接部署的离线 Web 应用，无构建步骤。

- `index.html` / `styles.css`：外壳与视觉系统
- `js/main.js`：Tab 与 hash 路由
- `js/views/`：10 个工具视图，外加首页与生活容器
- `js/data/`：纯数据与算法（不依赖 UI）
- `js/ui/`：卡片、底部面板、全局搜索
- `sw.js`：离线缓存；缓存名由 `npm run version:sync` 写入
- `manifest.webmanifest`、`icons/`：PWA 安装信息

部署时把本目录整体作为站点根目录。修改任何静态资源后必须运行
`npm run version:sync` 提升 Service Worker 缓存版本（或先改
`package.json` 的版本）。
