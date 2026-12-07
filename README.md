# CCCP · Komari 监控主题（Central Telemetry Bureau of Polaris-VI）

以 `komari-zen-verge` 为蓝本、采用 **CCCP（Central Command Centre of Polaris-VI）** 构成主义 / 工业现代主义设计规范打造的 Komari 服务器监控主题。

## 特性
- **完整沿用 CCCP 视觉系统**：深红 / 米白 / 工业黑 / 哑光金、Polaris-VI 内收六芒星徽标、日班/夜班切换、25 段矩形工业遥测刻度盘。
- **已规避全部已知坑点**：零 `-webkit-text-stroke`、锁定滚动条槽位（`scrollbar-gutter: stable`）、头部顶部对齐零跳动、防缓存 favicon 与静态资源版本号、单行防异常换行页脚。
- **Komari 原生对接**：自动请求 `/api/public`、`/api/nodes` 并建立 `/api/clients` WebSocket 实时推送；离线预览或附加 `?demo` 参数时自动进入高仿真动态遥测演示模式。
- **丰富交互**：按战区分组筛选、关键词搜索、按 CPU/内存/实时吞吐排序、卡片矩阵 / 工业表格双视图切换、节点遥测档案详情弹窗（含 CPU 实时折线图）。

## 上传安装
直接在 Komari 后台 → **外观 / 主题管理** 上传 `CCCP-komari-theme-v1.0.0.zip` 即可启用。
