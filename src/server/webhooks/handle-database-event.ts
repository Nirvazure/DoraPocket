import 'server-only'

import { invalidateRecommendationCatalog } from '@/server/repositories/tool-repo'
import { syncToolEmbedding } from '@/server/retrieval/tool-embedding'

type DatabaseWebhookPayload = {
  type: 'INSERT' | 'UPDATE' | 'DELETE'
  table: string
  schema: string
  record: Record<string, unknown> | null
  old_record: Record<string, unknown> | null
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

function parseToolRecord(record: Record<string, unknown> | null) {
  if (!record || typeof record.id !== 'string') return null
  return {
    id: record.id,
    status: asString(record.status) ?? 'inactive',
    resourceType: asString(record.resourceType) ?? undefined,
    name: asString(record.name) ?? undefined,
    description: asString(record.description) ?? undefined,
    category: asString(record.category) ?? undefined,
    tags: Array.isArray(record.tags) ? (record.tags as string[]) : undefined,
  }
}

export type DatabaseWebhookResult = {
  handled: boolean
  action?: string
  outcome?: string
}

export async function handleDatabaseWebhookEvent(
  payload: DatabaseWebhookPayload,
  deps: { syncEmbedding: typeof syncToolEmbedding } = { syncEmbedding: syncToolEmbedding },
): Promise<DatabaseWebhookResult> {
  if (payload.schema !== 'dorapocket') return { handled: false }

  if (payload.table === 'Tool' && (payload.type === 'INSERT' || payload.type === 'UPDATE')) {
    const record = parseToolRecord(payload.record)
    if (!record) return { handled: false }
    invalidateRecommendationCatalog()
    const oldRecord = parseToolRecord(payload.old_record)
    const changed =
      payload.type === 'INSERT' ||
      oldRecord?.status !== 'active' ||
      (['name', 'description', 'resourceType', 'category', 'tags'] as const).some(
        (field) => JSON.stringify(record[field]) !== JSON.stringify(oldRecord[field]),
      )
    if (record.status !== 'active' || !changed) {
      return { handled: true, action: 'tool-sync', outcome: 'skipped' }
    }

    const result = await deps.syncEmbedding(record.id)
    return {
      handled: true,
      action: 'tool-sync',
      outcome: result ? 'synced' : 'noop',
    }
  }

  return { handled: false }
}
