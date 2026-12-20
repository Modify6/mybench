# MyBench · 万物工作台

一个**可解释的**移动端工具集：汇率、单位、测量、科学计算、投资账本、折扣优惠、贷款月供、日期推算与坐标转换。
每一处换算都摊开算法依据 —— 因子从哪来、中间量如何消元、精度边界在哪。

> **MyBench** = my + bench：把每一件度量工具摊开在自己的工作台上。

- **纯离线**：无网络请求、无账号、无上传，所有数据内置在包内
- **可替换快照**：汇率支持导入自己的 CSV / JSON，文件只在本机解析与保存
- **零依赖**：原生 HTML / CSS / ES Module，没有构建步骤，没有框架
- **移动优先**：深空玻璃视觉、光谱渐变、底部导航、可安装为 PWA
- **可溯源**：每个单位类别都标注 SI 定义来源与量纲，每个公式都给出适用条件
- **工具箱式入口**：全局搜索一次找到货币、单位、公式与工具；结果可复制或系统分享
- **可收藏与可反算**：单位支持收藏与最近使用；手续费既能按汇出算到账，也能按到账反推汇出
- **优惠算到分**：折扣 / 最多减给出成交价、实际折扣与临界价，支持换券对比与券后价反推
- **月供算到分**：等额本息 / 等额本金、逐期本金与利息、总利息占比，支持用目标月供反推可贷额度；提前还款、组合贷、存款复利也能在同一页复算
- **日期算到天**：两个日期的自然日 / 工作日差、年 / 月 / 天拆分，支持按天、周、月、年与工作日推算，附出差天数、年龄、下一个生日与生肖年份图
- **投资算到每一笔**：基金 / 股票账本记录买入、卖出、分红与手动现价，按移动加权成本计算已实现 / 未实现盈亏与 XIRR；定投复利逐步推演，再平衡按目标仓位给出买卖建议，CSV 可导入导出
- **开发八件套**：底部「开发」Tab 内置进制与位运算、JSON、Base64 / URL、SHA 哈希、正则、时间戳、UUID 与命名转换，全部离线
- **坐标可复算**：大地坐标、ECEF 与东北天互转，支持 WGS84 等五种椭球与度分秒输入
- **坐标小课堂**：三张对照卡 + 度分秒图文 + 正北 1 km 演示 + 椭球差异实时对比 + 四题小测
- **可访问与可更新**：面板支持键盘焦点圈闭、Esc 回焦，页面允许双指缩放；
  Service Worker 发现新版本时会在底部提示，一键刷新即可生效

---

## 快速开始

```bash
# 方式一：双击
start.bat

# 方式二：命令行
npm start          # 或 node tools/serve.mjs 23888
```

终端会打印本机与局域网地址：

```
本机:  http://localhost:23888
手机:  http://192.168.x.x:23888   (同一 Wi-Fi)
```

> 必须通过 HTTP 访问。直接双击 `app/index.html`（`file://`）时，浏览器的
> ES Module 同源策略会阻止脚本加载。

### 自检

```bash
npm run check      # 或 node tools/selfcheck.mjs
```

校验 41 种货币的交叉汇率一致性、14 类单位的往返换算与温度定点值、
开发工具的进制 / 位运算 / JSON / Base64 / 命名 / 时间戳 / 正则 / UUID、
表达式解析优先级、数值输入中的简单算式、全局搜索索引是否覆盖全部
货币 / 单位 / 公式 / 开发工具、投资账本的持仓成本 / 已实现与未实现盈亏 / XIRR /
定投复利 / 再平衡偏离 / CSV 往返与去重、快照历史的保存 / 去重 / 上限 / 单条删除与对比数学、
快照轨迹的日期排序与汇率取值、手续费正算与反算的互逆性、折扣的正算 / 反推 /
封顶 / 临界价 / 方案对比 / 批量规则解析、坐标的大地↔ECEF↔ENU 往返与度分秒解析、
日期的闰年 / 月末夹取 / 工作日 / 年月日拆分 / 年龄与生日、生肖年份与干支、出差天数、
自制快照的解析与校验规则，以及 PWA 的清单 id、安装截图、缓存覆盖与缩放策略。

### 在手机上安装

1. 手机与电脑连同一个 Wi-Fi，用手机浏览器打开终端里的局域网地址
2. **iOS Safari**：分享 → 添加到主屏幕
3. **Android Chrome**：菜单 → 安装应用 / 添加到主屏幕

安装后以全屏独立窗口运行，外观与原生 App 一致。Android 的安装页会读取
`manifest` 里的三张应用截图（首页全部工具、汇率、科学计算）作为预览。

### 获得真正的离线能力

Service Worker 只在 **HTTPS** 或 `localhost` 下生效。局域网 HTTP 可以正常使用，
但断网后无法从缓存启动。任选一种方式上线即可获得完整离线：

| 方式 | 操作 |
| --- | --- |
| GitHub Pages | 把 `app/` 目录内容推到 `gh-pages` 分支 |
| Cloudflare Pages | 构建目录填 `app`，无构建命令 |
| Vercel | 输出目录填 `app` |
| 任意静态服务器 | 将 `app/` 整个目录上传，开启 HTTPS |

部署后手机访问 HTTPS 地址并"添加到主屏幕"，首次加载完成后即可完全离线使用。
唯一例外是坐标页的三维示意图：three.js 约 690 KB 不随首屏预缓存，首次打开
坐标页时联网加载并写入缓存；离线且尚未缓存时自动回退为 SVG 示意图。
APK 内置全部前端资源（含 three.js），安装后无需联网。

### 打包成 Android APK

仓库里已经包含 Capacitor 9 的 `android/` 工程、品牌图标与启动屏，
打出的 APK 会把整个 `app/` 目录复制进安装包，运行时不需要联网。

前置条件：Node 24+、JDK 21+、Android SDK（platform 37 与 build-tools 37）。

```powershell
npm.cmd install
npm.cmd run android:apk
```

构建完成后得到：

```text
dist/MyBench-X.Y.Z-android.apk
```

传到手机后允许「安装未知来源应用」即可安装。默认产物使用项目自己的
release keystore 正式签名；从旧 debug 包升级需要先卸载一次。密钥不在版本库中，
务必按 `android/keystore/README.md` 离线备份。

| 项 | 值 |
| --- | --- |
| 包名 | `com.mybench.app` |
| 应用名 | MyBench |
| 最低系统 | Android 8.0（API 26） |
| targetSdk | 37 |
| 资源目录 | `android/app/src/main/assets/public` |
| 图标 / 启动屏 | 由 `assets/icon.png`、`assets/splash.png` 生成 |

`npm.cmd run android:sync` 可只同步网页资源；如果改了 `app/` 下的文件，
记得重新执行 `android:apk`（脚本内部会先 `cap sync`）。

---

## 十个工具，六个底部入口

首页按换算 / 计算 / 生活三组平铺全部 10 个工具；底部固定 6 个入口：
**首页、汇率、单位、科学、开发、生活**。折扣 / 贷款 / 日期 / 坐标收进「生活」，
投资账本使用首页卡片 + 隐藏路由，都不再挤占底部空间。

- **首页置顶与最近**：点工具卡片右下角 ☆ 可置顶（最多 8 个）；最近使用会细化到
  UUID、JSON 这类开发子工具，置顶与历史都只保存在本机
- **全局搜索**：顶栏放大镜或 `Ctrl / Cmd + K`，一次搜 41 种货币、159 个单位、
  12 个公式、10 个工具与 8 个开发子工具；最近使用会自动置顶，选中即跳转并带上参数
- **结果复制 / 分享**：每个结果区底部都有「复制 / 分享」，内容包含结果、关键推导
  与数据来源；安全上下文用系统分享面板，局域网 HTTP 自动退回复制
- **算式输入**：金额与数值框直接输入 `1000*1.05`、`1/3`、`2^10`，由内置表达式解析器求值
- **深链接**：`#/home`、`#/currency?from=CNY&to=JPY`、`#/units?cat=length&from=ft`、
  `#/science?formula=ohm`、`#/dev?tool=base`、`#/life?tool=loan`；
  `#/discount?paid=32&zhe=7&cap=80`（按券后价反推）、
  `#/loan?principal=1000000&rate=3.1&years=30&method=equalPayment`、
  `#/loan?principal=1000000&rate=3.1&years=30&chart=cumulative`（累计利息曲线）、
  `#/loan?mode=reverse&payment=4300&rate=3.1&years=30`（按目标月供反推）、
  `#/loan?pp=60&prepay=200000&strategy=shorten`（提前还款）、
  `#/loan?adv=combo&cpf=600000&cpfRate=2.85&commercial=400000&commercialRate=3.1`（组合贷）、
  `#/loan?adv=deposit&save=100000&saveRate=3&saveYears=10&freq=12&monthly=0`（存款复利）、
  `#/loan?adv=deposit&dmode=reverse&target=1000000&save=100000&saveRate=3&saveYears=10&freq=12`（存款目标反推）、
  `#/dates?mode=diff&start=2024-01-01&end=2024-12-31`（日期间隔）、
  `#/dates?mode=add&base=2026-12-07&n=30&unit=workday`（日期加减）、
  `#/dates?birth=1995-06-15&ref=2026-12-07`（年龄与生日）、
  `#/dates?zodiac=2026`（生肖年份）、
  `#/dates?tripFrom=2026-12-07&tripTo=2026-12-11`（出差天数）、
  `#/dates?tripFrom=2026-12-07&tripTo=2026-12-11&tripMode=half`（首尾半天）、
  `#/dates?tripFrom=2026-12-07&tripTo=2026-12-11&rate=100&hotel=350`（补贴估算）、
  `#/dates?tripFrom=2026-12-07&tripTo=2026-12-11&rate=100&hotel=350&transport=800`（含交通）、
  `#/dates?tripFrom=2026-12-07&tripTo=2026-12-11&rate=100&pay=workday`（按工作日计补）、
  `#/coords?lat=39.9087&lon=116.3975&h=44&ell=wgs84` 可直接打开指定换算；
  `#/invest`、`#/invest?tab=dca`、`#/invest?tab=rebalance` 打开投资账本对应分段。
  旧版 `#/discount`、`#/loan`、`#/dates`、`#/coords` 链接仍可用，会自动折叠到
  「生活」容器并选中对应工具。

### 工具详解

每篇说明保留公式、适用条件、边界与本地存储行为，可按需展开：

| 工具 | 入口 | 详细说明 |
| --- | --- | --- |
| 汇率 | `#/currency` | [交叉汇率消元、手续费正反算、快照对比与矩阵](docs/tools/currency.md) |
| 单位 | `#/units` | [SI 因子溯源、温度仿射、收藏与最近使用](docs/tools/units.md) |
| 测量 | `#/measure` | [屏幕标尺、水平仪、仰角测距、地图比例尺](docs/tools/measure.md) |
| 科学 | `#/science` | [函数绘图、公式代入、量纲分析](docs/tools/science.md) |
| 开发工具 | `#/dev` | [进制 / JSON / 编码 / 哈希 / 正则 / 时间戳 / UUID / 命名](docs/tools/dev.md) |
| 折扣 | `#/life?tool=discount` | [成交价、封顶、临界价、券后反推与方案对比](docs/tools/discount.md) |
| 贷款 | `#/life?tool=loan` | [等额本息 / 本金、提前还款、组合贷、存款复利](docs/tools/loan.md) |
| 日期 | `#/life?tool=dates` | [日期间隔、加减、年龄生日、生肖与出差补贴](docs/tools/dates.md) |
| 坐标 | `#/life?tool=coords` | [LLA / ECEF / ENU、五种椭球与三维示意](docs/tools/coords.md) |
| 投资账本 | `#/invest` | [交易账本、XIRR、定投复利与再平衡](docs/tools/invest.md) |

---

## 目录结构

```
MyTools/
├── app/                     ← 可直接部署的静态站点
│   ├── index.html
│   ├── styles.css           视觉系统（深空玻璃 + 光谱渐变）
│   ├── manifest.webmanifest
│   ├── sw.js                离线缓存
│   ├── icons/               SVG + 生成的 PNG 图标
│   └── js/
│       ├── main.js          外壳与路由
│       ├── routes.js        hash 路由解析（纯函数，可独立自检）
│       ├── util.js          DOM / 数字格式化 / 动画 / 存储
│       ├── expr.js          表达式解析器（绘图与求值）
│       ├── icons.js         内联 SVG 图标
│       ├── data/            汇率 / 手续费 / 单位 / 公式 / 开发 / 投资 / 折扣 / 贷款 / 日期 / 坐标数据
│       ├── ui/              通用组件（卡片、底部选择面板、全局搜索）
│       └── views/           10 个工具视图 + 首页 / 生活容器
├── tools/
│   ├── serve.mjs            零依赖静态服务器（打印局域网地址）
│   ├── selfcheck.mjs        数据 / 换算 / 表达式 / PWA 资产自检
│   ├── check-syntax.mjs     JS 语法与 JSON 门禁
│   ├── sync-version.mjs     从 package.json 同步版本号
│   ├── build-apk.ps1        同步网页资源并构建 Android APK
│   └── make-icons.ps1       生成 PWA PNG 图标
├── tests/
│   └── smoke.mjs            Playwright 浏览器冒烟测试
├── android/                 Capacitor Android 工程（原生壳）
├── assets/                  APK 图标与启动屏源图
├── docs/                    架构 / 运行 / 发布 / 工具详解 / 规范对照
├── logs/                    按天切分的运行日志（已忽略）
├── dist/                    构建产物（APK 与 SHA256）
├── .github/                 CI 门禁与 Issue 模板
├── CHANGELOG.md             对外变更记录
├── capacitor.config.json
├── start.bat                唯一网页启动入口（可选端口）
└── package.json             版本唯一来源与脚本入口
```

## 质量门禁

```powershell
npm.cmd run verify
```

先后执行版本一致性校验、JS / JSON 语法门禁、文档链接门禁与 389 项自检；
CI 使用同一命令。另有 `npm run test:smoke`（Playwright 无头浏览器）覆盖 Tab
按需加载、深链接、搜索、连点竞态与断网启动，CI 的 `smoke` 任务会运行它；
`android` 任务在 Linux 上构建 debug APK 作为回归产物。
版本唯一来源是 `package.json`，用 `npm.cmd run version:sync` 同步到
Service Worker、前端版本模块与 Android Gradle。详细流程见
[docs/RUNNING.md](docs/RUNNING.md) 与 [docs/RELEASING.md](docs/RELEASING.md)。

## 数据与免责

- 汇率是 **2026-12-09 的静态参考快照**，不联网更新，不可用于交易或结算
- 应用会按快照日期提示数据年龄，但不会自动联网校正
- 自制快照由用户自行提供，仅保存在本机浏览器，准确性由用户负责
- 单位因子取自 SI 手册（BIPM）与《国际码与磅协定》的定义值
- 屏幕标尺、水平仪、测距结果受校准与传感器噪声影响，仅供参考
- 贷款结果只是按月计息的数学计算，不含保险、手续费、提前还款违约金、利率浮动等合同条款
- 投资账本的现价、净值与目标仓位由用户手动维护，不使用实时行情；成本、盈亏、XIRR、
  定投与再平衡结果仅作记账与规划参考，不构成投资建议，也不保证未来收益

## 设计约定

| 项 | 值 |
| --- | --- |
| 背景 | `#05070d` + 三枚动态光晕 + 细网格 + 噪点 |
| 强调色 | `#4ee0ff → #8f7bff → #ff6ec7` 光谱渐变 |
| 卡片 | 半透明玻璃、1px 描边、顶部高光线、24px 圆角 |
| 数字 | `tabular-nums`，结果用渐变文字 |
| 动效 | 卡片错峰上浮 55ms、数字滚动 280ms、面板 340ms |
| 可达性 | 尊重 `prefers-reduced-motion`，输入字号 ≥ 16px 防 iOS 缩放 |

## 许可

仅用于个人学习与自用。
