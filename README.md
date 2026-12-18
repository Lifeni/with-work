<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/banner-dark.svg">
  <img src="assets/banner-light.svg" alt="With Work">
</picture>

# With Work

浏览器里的本地工作台，当前提供文字处理、随机工具与日程任务。

<p>
  <img alt="版本" src="https://img.shields.io/github/v/release/Lifeni/with-work?label=%E7%89%88%E6%9C%AC">
  <img alt="协议" src="https://img.shields.io/github/license/Lifeni/with-work?label=%E5%8D%8F%E8%AE%AE">
</p>

> 本项目由 AI 协作完成：代码、文档与迭代均经 AI 生成和优化。

## 功能

- **多工作区**：每个标签页独立保存内容和撤销历史；多标签页同时打开时状态栏提醒覆盖风险。
- **工作台与路由**：左侧应用栏由工作台注册表生成，当前提供「文字处理」「随机工具」与「日程任务」应用；文字工作区 ID 映射到 `/editor/:workspaceId`，随机工具使用 `/random/...` 独立路由，日程任务使用 `/schedule`，均支持刷新恢复、直达链接和浏览器前进后退。
- **双栏编辑器**：CodeMirror 6 内核，支持语法高亮、查找替换、正则、独立撤销历史和常用快捷键。
- **文本处理**：分割、组合、排序、去空行、转换大小写和提取差异。
- **随机工具**：随机转盘、随机数字、随机抽签、洗牌分组四个四字工具；支持骰子/硬币快捷模式、均衡分组、最近结果历史与本地持久化。
- **日程任务**：月历日程与任务清单，支持全天/时间段日程、按日查看与编辑、任务截止日期、优先级、完成切换与筛选，全部保存在当前浏览器。
- **暂存区**：复用文本、模板、排序规则和替换规则。
- **本地文件**：系统文件选择器打开到新工作区，可写回原文件、管理最近文件，也可直接拖入编辑器。
- **命令面板**：Ctrl/Cmd+K 或 Ctrl/Cmd+Shift+P 搜索工具、应用、最近文件、工作区和常用操作。
- **数据管理**：IndexedDB + localStorage 双层自动保存、完整备份和 JSON 导入导出。
- **离线使用**：安装 PWA 后离线可用；设置页可手动检查更新，新版本会先提示再刷新。

## 截图

<img src="docs/screenshot.png" alt="界面截图" width="900">

## 许可证

本项目使用 [MIT 许可证](LICENSE)。
