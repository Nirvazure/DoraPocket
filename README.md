# DoraPocket

> 说出要完成的事，找到值得先试的工具。

DoraPocket 是任务驱动的 AI 工具推荐助手。用户描述目标与限制，必要时补充条件，即可获得首选工具、备选工具和推荐理由；之后可以打开、收藏或评价。具体任务仍在外部工具中完成。

[在线体验](https://dorapocket.nirvazure.cn/) · [反馈问题](https://github.com/dorapocket/dorapocket/issues)

## 当前功能

- **任务推荐 `/analyse`** 支持文字和语音输入。需求过泛时可补充任务和偏好，后续明确的偏好覆盖旧选择。普通模式最多追问两次，简洁模式最多一次，均可跳过。追问轮不检索工具或调用模型排序，任务明确后直接推荐。可选“仅找库中”或“混合模式”，混合模式会加入模型生成的库外候选，网址、价格和可用性需自行核验。没有合格候选时不会凑数。
- **工具市场 `/market`**：默认显示全部工具，通过分组侧栏浏览用途分类、GitHub 项目、AI Skills、资源市场和灵感网站，支持中文单字搜索。工具创建者可从卡片菜单下架公共工具，已有收藏和评价仍保留。仅在灵感专区展示的条目不参与常规推荐。新网址直接进入工具库，同址变更需审核，投稿记录保留在个人活动历史中。
- **个人中心 · 我的口袋 `/profile`** 从右上角头像或账户菜单进入。旧链接 `/market?section=pocket` 自动跳转。 支持收藏市场工具和手动添加私人资源，按文件夹、类型、状态整理，支持按时间、次数、评分或名称排序，记录个人评分、备注、置顶、购买和归档。个人评分独立于公开评价。私人资源不进入市场、检索索引或推荐上下文。

推荐和浏览可以匿名体验；收藏、投稿和评价需要 GitHub 登录。语音功能需要阿里云服务配置。

## 技术与结构

应用使用 Next.js 16、React 19、TypeScript、Tailwind CSS、shadcn/ui 和 React Three Fiber；推荐链路使用 LangChain 与 Qwen；数据由 Prisma 7、PostgreSQL、Supabase Auth/Storage 支撑，客户端使用 Zustand 与 TanStack Query。

- `src/app`：页面与 API，包括推荐、市场和个人中心。
- `src/server`：Agent、认证、仓储、检索、存储与 Webhook。
- `src/shared`：跨端类型与领域规则；`src/lib`：客户端查询及通用能力。
- `src/components`、`src/store`：共享组件与客户端状态。
- `prisma`、`public`：数据库 schema/迁移及静态资源。

## 核心链路

1. `/analyse` 收集任务与限制，Agent 结合工具目录、检索结果和用户上下文筛选候选；登录用户的推荐会话与评价会持久化。
2. `/market` 从数据库读取工具目录。新网址直接上架，同址投稿只生成待审核变更。运维人员用 `yarn review:tool` 查看申请，用 `yarn review:tool approve <申请ID>` 或 `yarn review:tool reject <申请ID>` 处理。批准只更新名称、描述、标签及索引。
3. Supabase Database Webhook 在活跃 `Tool` 新增或相关字段更新时同步向量与缺失的 favicon；失败返回 5xx 并记录工具 ID，可按 ID 人工重试。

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

将 Supabase `dorapocket.Tool` Database Webhook 指向 `/api/webhooks/supabase`，Bearer 密钥配置为 `SUPABASE_WEBHOOK_SECRET`。从旧部署升级时，可先将它设为原 `CRON_SECRET` 的值；验证 Tool 同步后，再移除旧的 `MarketSubmission` Webhook 和 `CRON_SECRET`。

同步失败时，在具备数据库、Qwen 和 Supabase 配置的运维环境运行：

```bash
yarn retry:tool-sync --tool-id <工具 ID>
```

命令在配置缺失、工具不存在或同步失败时返回非零退出码；没有自动重试队列。

## 后续方向

继续提升推荐质量、反馈语义和工具目录治理。具体事项与验收条件见 [Todo.md](Todo.md)。项目使用 MIT License。

## 个人口袋与目录升级

新版服务端依赖 `prisma/migrations-dorapocket/20261230000000_library` 的结构。仅生成客户端不会改变数据库，结构未部署时请保持原应用版本。目录数据整理和索引重建与结构变更分别执行。旧类别键可兼容读取。

使用 Node 24 进行只读预演。清单和报告含私人数据，放在仓库及公共目录以外。

```sh
node --env-file=.env --import tsx scripts/pocket-dry-run.ts --dry-run --manifest "<清单绝对路径>" --target "<DoraPocket 或 Supabase 用户 ID>"
```

脚本只支持版本 3 的最终清单。通过运行账号在只读事务内核对现有工具、账号收藏和受影响的关联数量，回滚后向标准输出打印 JSON。只使用清单中的来源快照，不连接来源项目。报告的 `issues` 表示自动比对发现的差异，无法验证清单省略的私人字段和完整链接。未提供写入模式。
