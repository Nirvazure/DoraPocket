# DoraPocket

> 说出要完成的事，找到值得先试的工具。

DoraPocket 是任务驱动的 AI 工具推荐助手。用户描述目标与限制，必要时补充条件，即可获得首选工具、备选工具和推荐理由；之后可以打开、收藏或评价。具体任务仍在外部工具中完成。

[在线体验](https://dorapocket.nirvazure.cn/) · [反馈问题](https://github.com/dorapocket/dorapocket/issues)

## 当前功能

- **任务推荐 `/analyse`** 支持文字和语音输入。需求过泛时可补充任务和偏好，后续明确的偏好覆盖旧选择。普通模式最多追问两次，简洁模式最多一次，均可跳过。追问轮不检索工具或调用模型排序，任务明确后直接推荐。可选“仅搜抽屉”或“混合模式”，混合模式会加入模型生成的库外候选，网址、价格和可用性需自行核验。没有合格候选时不会凑数。
- **抽屉 `/market`** 展示公开工具，支持搜索、收藏、评价和按用途浏览。仅在灵感专区展示的条目不参与常规推荐。历史上传者可以从卡片菜单取消公开，工具将保留在本人口袋，其他用户的收藏关联和评价保留。
- **个人中心 · 我的口袋 `/profile`** 右下角“添加收藏”将网址放入口袋。新工具默认同时放入抽屉，打开“仅自己可见”后只存入口袋。已公开的网址只建立个人收藏，原有私密收藏不会自动公开。按文件夹、资源分类和“全部 / 想用 / 在用”管理。添加时按网址和标题预选一个分类，支持改选和补充标签。只有添加者可确认公开、编辑公开资料或取消公开。个人别名、备注、评分和使用记录不会自动写入公开资料。旧链接 `/market?section=pocket` 继续跳转到口袋。

推荐和浏览可以匿名体验；收藏、公开工具和评价需要 GitHub 登录。语音功能需要阿里云服务配置。

## 技术与结构

应用使用 Next.js 16、React 19、TypeScript、Tailwind CSS、shadcn/ui 和 React Three Fiber；推荐链路使用 LangChain 与 Qwen；数据由 Prisma 7、PostgreSQL、Supabase Auth/Storage 支撑，客户端使用 Zustand 与 TanStack Query。

- `src/app`：页面与 API，包括推荐、抽屉和个人中心。
- `src/server`：Agent、认证、仓储、检索、存储与 Webhook。
- `src/shared`：跨端类型与领域规则；`src/lib`：客户端查询及通用能力。
- `src/components`、`src/store`：共享组件与客户端状态。
- `prisma`、`public`：数据库 schema/迁移及静态资源。

## 核心链路

1. `/analyse` 收集任务与限制，Agent 结合工具目录、检索结果和用户上下文筛选候选；登录用户的推荐会话与评价会持久化。
2. 抽屉只展示已公开的工具，新增统一经口袋。个人资料编辑不修改公开信息。历史待审核申请仍可通过 `yarn review:tool` 处理。
3. 添加收藏时自动识别标题、描述和图标。识别到内网或敏感链接时跳过预览并仅自己可见。首次公开、再次公开和编辑公开资料时，在事务内更新工具检索索引，响应后通过 Next.js after 同步向量。未变化的内容复用现有向量。取消公开只停用公共记录，保留工具 ID、索引和评价。

业务表位于共享 Supabase 项目的 `dorapocket` schema。`ToolIndex` 保存全文检索内容和 Qwen `text-embedding-v3` 的 1024 维向量；工具图片使用 `dorapocket-market-assets` Storage bucket。目前不使用 Vercel Cron，也不自动清理历史推荐会话与评价。

## 本地运行

需要 Node.js、Yarn 1.22.22、PostgreSQL/Supabase 和 Qwen API。复制 `.env.example` 为 `.env`，填写 `DATABASE_URL`、`SUPABASE_URL`、`SUPABASE_PUBLISHABLE_KEY`、`SUPABASE_SECRET_KEY`、`QWEN_API_KEY`。`.env` 不应提交。

```bash
yarn install
yarn prisma:generate
yarn dev
```

`DATABASE_URL` 应使用限定在 `dorapocket` schema 的运行账号。仅在需要部署数据库迁移时，通过进程环境变量提供具有 DDL 权限的 `MIGRATION_DATABASE_URL`，再运行 `yarn prisma:migrate`；不要对共享数据库使用 `migrate dev`、`db push` 或 reset。旧迁移脚本 `scripts/migrate-dorapocket.ts` 仅保留用于历史追溯，不是日常启动步骤。

GitHub OAuth 在 Supabase Dashboard 配置，回调地址为 `/api/auth/callback`。可选语音能力需要 `ALIYUN_AK_ID`、`ALIYUN_AK_SECRET` 和 `ALIYUN_NLS_APPKEY`。常用检查命令为 `yarn typecheck`、`yarn lint`、`yarn build`。

## 部署与工具同步

抽屉和口袋共用软件应用、在线工具、资讯阅读、官方网站、学习文档、资源素材、开源项目、AI 能力、创意灵感、其他十个一级分类。resourceType 负责分类，tags 记录用途与特点，旧 category 仅用于搜索和推荐兼容。部署前应用 20261231000000_collection_categories 迁移，允许 news 和 official。已扩展约束的数据库重复执行时保持不变。

从口袋公开工具不依赖数据库触发器。仅当还有其他工具写入来源时，可为 dorapocket.Tool 选配 /api/webhooks/supabase 和 SUPABASE_WEBHOOK_SECRET，按内容变化同步向量。该接口不抓取网站图标。

同步失败时，在具备数据库和 Qwen 配置的运维环境运行：

```bash
yarn retry:tool-sync --tool-id <工具 ID>
```

命令在配置缺失、工具不存在或同步失败时返回非零退出码；没有自动重试队列。

## 后续方向

继续提升推荐质量、反馈语义和工具目录治理。具体事项与验收条件见 [Todo.md](Todo.md)。项目使用 MIT License。

## 个人口袋与目录升级

新版服务端依赖 `prisma/migrations-dorapocket/20261230000000_library` 的结构。仅生成客户端不会改变数据库，结构未部署时请保持原应用版本。目录数据整理和索引重建与结构变更分别执行。旧类别键可兼容读取。
