# 参与贡献

感谢你对 with-work 感兴趣！以下是参与开发的简要指南。

## 开发环境

- Node.js `^22.22.2`、`^24.15.0` 或 `>=26.0.0`（推荐 24，见 `.nvmrc`），pnpm 12.29.0

## 快速开始

```bash
pnpm install    # 安装依赖
pnpm dev        # 启动开发服务器 → http://localhost:5173
pnpm exec playwright install chromium  # 首次运行 E2E 前安装浏览器
pnpm verify:pwa-update  # 改动 PWA 注册/更新逻辑后验证双版本更新链路
```

## 代码规范

- 遵循 `AGENTS.md` 中的约定与目录结构。
- 提交前确保代码格式符合 Prettier 配置（`.prettierrc.json`）。

## 提交规范

提交信息遵循 Conventional Commits，主题行与正文使用中文（前缀保留英文）：

```
feat: 新增用户资料页
fix: 修复日历时区显示错误
docs: 更新部署指南
```

- 主题行 ≤ 50 字符，祈使句，结尾无标点。
- 如需要说明，主题下空一行写正文，每行 ≤ 72 字符。

## PR 流程

1. Fork 本仓库并创建功能分支（如 `feat/user-profile`）。
2. 本地完成开发与验证（`pnpm format:check`、`pnpm lint`、`pnpm test`、`pnpm build`；
   涉及浏览器交互时再跑 `pnpm test:e2e`）。
3. 提交 PR，在描述中说明改动内容与动机。
4. 通过 Review 后合并。CI 只在推送 tag 时运行，日常改动以本地四项校验为准。
