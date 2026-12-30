import { readFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import pg from 'pg'
import { z } from 'zod'
import { isToolCategory } from '../src/shared/market/tool-labels'
import { isResourceType } from '../src/shared/market/resource-types'

const link = z.url({ protocol: /^https?$/ }).refine((v) => {
  const u = new URL(v)
  return !u.username && !u.password
})
const source = z.object({
  id: z.string().min(1),
  app: z.enum(['DoraPocket', 'YQYHub']),
  url: link,
  name: z.string(),
  category: z.string().optional(),
  folder: z.string().nullable().optional(),
  omitted: z.boolean().optional(),
})
const recordSchema = z.object({ id: z.string().regex(/^R\d+$/), sources: z.array(source).min(1) })
const itemSchema = recordSchema.extend({
  name: z.string().trim().min(1),
  url: link,
  category: z.string().refine(isToolCategory),
  resourceType: z.string().refine(isResourceType),
  tags: z.array(z.string().min(1)).min(1),
  icon: z.string().min(1),
  description: z.string().min(1),
  visibility: z.enum(['public', 'private']),
  placement: z.enum(['standard', 'inspiration_only']).optional(),
  action: z.enum([
    'link_existing',
    'link_update_url',
    'revise_existing',
    'merge_duplicate',
    'import_private',
    'add_public_and_save',
    'unlist_and_copy_private',
  ]),
  retainId: z.string().optional(),
})
const manifestSchema = z.object({
  schemaVersion: z.literal(3),
  mode: z.literal('final_plan_only'),
  items: z.array(itemSchema),
  excluded: z.array(recordSchema.extend({ decision: z.enum(['retire_public', 'skip_import']) })),
  duplicateReview: z.object({
    merges: z.array(z.object({ resource: z.string(), keep: z.string(), retire: z.string() })),
  }),
})
type Plan = z.infer<typeof manifestSchema>
type Existing = {
  id: string
  url: string
  name: string
  category: string
  status: string
  description: string
  tags: string[]
  saved: boolean
}
function distinct(values: string[]) {
  if (new Set(values).size !== values.length) throw Error('duplicate')
}
export function validatePlan(input: unknown) {
  const plan = manifestSchema.parse(input)
  const records = [...plan.items, ...plan.excluded]
  distinct(records.map((t) => t.id))
  distinct(records.flatMap((t) => t.sources.map((s) => s.app + '/' + s.id)))
  distinct(plan.items.map((t) => new URL(t.url).href))
  const merges = plan.duplicateReview.merges
  distinct(merges.map((m) => m.resource))
  if (merges.length !== plan.items.filter((t) => t.action === 'merge_duplicate').length)
    throw Error('merge')
  for (const t of plan.items) {
    const dp = t.sources.filter((s) => s.app === 'DoraPocket'),
      hub = t.sources.length - dp.length
    const privateAction = ['import_private', 'unlist_and_copy_private'].includes(t.action)
    if (
      privateAction !== (t.visibility === 'private') ||
      (privateAction && t.placement === 'inspiration_only')
    )
      throw Error('visibility')
    const expected = {
      import_private: [0, 1],
      unlist_and_copy_private: [1, 0],
      add_public_and_save: [0, 1],
      merge_duplicate: [2, 0],
      link_existing: [1, 1],
      link_update_url: [1, 1],
      revise_existing: [1, 0],
    }[t.action]
    if (dp.length !== expected[0] || hub !== expected[1]) throw Error('source')
    if (t.action === 'merge_duplicate') {
      const m = merges.find((m) => m.resource === t.id)
      if (
        !m ||
        m.keep !== t.retainId ||
        m.keep === m.retire ||
        !dp.some((s) => s.id === m.keep) ||
        !dp.some((s) => s.id === m.retire)
      )
        throw Error('merge')
    }
  }
  for (const e of plan.excluded)
    if (
      e.sources.length !== 1 ||
      (e.decision === 'retire_public') !== (e.sources[0].app === 'DoraPocket')
    )
      throw Error('exclude')
  return plan
}

export function preview(plan: Plan, tools: Existing[]) {
  const byId = new Map(tools.map((t) => [t.id, t]))
  const issues: string[] = []
  const records = [...plan.items, ...plan.excluded]
  const known = new Set<string>()
  for (const r of records)
    for (const s of r.sources) {
      if (s.app !== 'DoraPocket') continue
      known.add(s.id)
      const t = byId.get(s.id)
      if (!t || t.status !== 'active') {
        issues.push(r.id + ' 工具已下架或不存在')
        continue
      }
      const url = s.omitted ? t.url.split(/[?#]/)[0] : t.url
      if (url !== s.url || s.name !== t.name || s.category !== t.category)
        issues.push(r.id + ' 市场名称、类别或链接发生变化')
    }
  const additional = tools.filter((t) => t.status === 'active' && !known.has(t.id)).map((t) => t.id)
  if (additional.length) issues.push('市场存在清单外在架工具，保留不动')
  const items = plan.items.map((r) => {
    const hub = r.sources.find((s) => s.app === 'YQYHub')
    const before = byId.get(r.retainId ?? r.sources.find((s) => s.app === 'DoraPocket')?.id ?? '')
    const existing = tools.filter(
      (t) =>
        !r.sources.some((s) => s.app === 'DoraPocket' && s.id === t.id) &&
        URL.canParse(t.url) &&
        new URL(t.url).href === new URL(r.url).href,
    )
    if (existing.length) issues.push(r.id + ' 链接与其他工具重合')
    const personal = Boolean(hub) || r.action === 'unlist_and_copy_private'
    const disposition = !personal
      ? 'unchanged'
      : before?.saved
        ? 'preserve_and_merge'
        : existing.length
          ? 'check_conflict'
          : 'new'
    const changed = before
      ? (['name', 'url', 'category', 'description', 'tags'] as const).filter(
          (k) => JSON.stringify(before[k]) !== JSON.stringify(r[k]),
        )
      : []
    return {
      id: r.id,
      name: r.name,
      visibility: r.visibility,
      action: r.action,
      personal: disposition,
      folder: hub?.folder,
      compareOriginalLink: r.sources.some((s) => s.omitted),
      changed,
      conflictingIds: existing.map((t) => t.id),
    }
  })
  const count = (key: 'personal' | 'action' | 'visibility') =>
    items.reduce<Record<string, number>>((acc, t) => {
      acc[t[key]] = (acc[t[key]] ?? 0) + 1
      return acc
    }, {})
  return {
    issues,
    additional,
    activeNow: tools.filter((t) => t.status === 'active').length,
    existingFavorites: tools.filter((t) => t.saved).length,
    visibility: count('visibility'),
    actions: count('action'),
    personal: count('personal'),
    folders: [...new Set(items.map((t) => t.folder).filter(Boolean))],
    excluded: plan.excluded.map((t) => ({ id: t.id, decision: t.decision })),
    items,
  }
}

async function main() {
  const { values } = parseArgs({
    options: {
      manifest: { type: 'string' },
      target: { type: 'string' },
      'dry-run': { type: 'boolean' },
    },
  })
  if (!values.manifest || !values.target || !values['dry-run']) throw Error('arguments')
  const raw = await readFile(values.manifest, 'utf8')
  const plan = validatePlan(JSON.parse(raw))
  const url = new URL(process.env.DATABASE_URL ?? '')
  url.searchParams.delete('schema')
  const db = new pg.Client({ connectionString: url.href, connectionTimeoutMillis: 15000 })
  try {
    await db.connect()
    await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY')
    await db.query("SET LOCAL statement_timeout = '20s'")
    const { rows: users } = await db.query<{ id: string; kind: string }>(
      `SELECT id,CASE WHEN id=$1 THEN 'DoraPocket' ELSE 'Supabase' END AS kind FROM dorapocket."User" WHERE id=$1 OR "supabaseUserId"=$1`,
      [values.target],
    )
    if (users.length !== 1) throw Error('account')
    const { rows: tools } = await db.query<Existing>(
      `SELECT t.id,t.name,t.url,t.category,t.status,t.description,t.tags,
 EXISTS(SELECT 1 FROM dorapocket."PocketItem" p WHERE p."toolId"=t.id AND p."userId"=$1) AS saved FROM dorapocket."Tool" t ORDER BY id`,
      [users[0].id],
    )
    const report = preview(plan, tools)
    const impactIds = [
      ...plan.duplicateReview.merges.flatMap((m) => [m.retire, m.keep]),
      ...[
        ...plan.items.filter((r) => r.action === 'unlist_and_copy_private'),
        ...plan.excluded,
      ].flatMap((t) => t.sources.filter((s) => s.app === 'DoraPocket').map((s) => s.id)),
    ]
    const { rows: impact } = await db.query(
      `SELECT t.id,t.name,
 (SELECT count(*)::int FROM dorapocket."PocketItem" WHERE "toolId"=t.id) AS favorites,
 (SELECT count(*)::int FROM dorapocket."ToolActivity" WHERE "toolId"=t.id) AS activities,
 (SELECT count(*)::int FROM dorapocket."MarketFeedback" WHERE "toolId"=t.id) AS reviews,
 (SELECT count(*)::int FROM dorapocket."ChatHistoryEntry" WHERE "selectedToolId"=t.id) AS chats,
 (SELECT count(*)::int FROM dorapocket."RecommendationEvaluation" WHERE "selectedToolId"=t.id) AS evaluations,
 (SELECT count(*)::int FROM dorapocket."RecommendationSession" WHERE t.id IN ("selectedToolId","openedToolId","savedToolId")) AS sessions,
 (SELECT count(*)::int FROM dorapocket."RecommendationSession" WHERE strpos(candidates::text,to_json(t.id)::text)>0) AS candidate_hits
 FROM dorapocket."Tool" t WHERE t.id=ANY($1::text[]) ORDER BY t.id`,
      [impactIds],
    )
    await db.query('ROLLBACK')
    console.log(
      JSON.stringify(
        {
          mode: 'dry-run',
          readOnly: true,
          at: new Date().toISOString(),
          manifestSHA256: createHash('sha256').update(raw).digest('hex'),
          accountMatchedBy: users[0].kind,
          targetSuffix: values.target.slice(-4),
          source:
            'YQYHub 仅使用审核快照，未读取实时源库。未比对个人评分、状态、图标、完整参数和时间。DoraPocket 按迁移前公共数据结构模拟，不包含尚未部署的私人表。',
          ...report,
          impact,
        },
        null,
        2,
      ),
    )
  } finally {
    await db.end()
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e: unknown) => {
    const reason = e instanceof Error ? e.message : ''
    const code = e instanceof Error && 'code' in e ? String(e.code) : ''
    console.error(
      '只读预演失败',
      reason === 'account'
        ? '账号未唯一匹配'
        : reason === 'arguments'
          ? '请传入 --dry-run --manifest 文件 --target 用户ID'
          : /^[A-Z0-9_]+$/.test(code)
            ? code
            : '请检查清单与连接配置',
    )
    process.exitCode = 1
  })
}
