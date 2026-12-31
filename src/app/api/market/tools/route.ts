import { NextResponse } from 'next/server'
import { getCurrentUserOrNull } from '@/server/auth/dal'
import { listActiveToolItems } from '@/server/market/tool-catalog'
import { searchActiveTools } from '@/server/market/tool-search'
import type { ToolItem } from '@/shared/market/tool-registry'
import {
  normalizeMarketSearchQuery,
  resolveCategoryKeysMatchingQuery,
  resolveResourceTypesMatchingQuery,
} from '@/shared/market/market-search-query'

export const dynamic = 'force-dynamic'

function filterToolsByQueryFallback(tools: ToolItem[], query: string) {
  const normalized = query.trim().toLowerCase()
  const categories = resolveCategoryKeysMatchingQuery(query)
  const types = resolveResourceTypesMatchingQuery(query)
  return tools.filter(
    (tool) =>
      categories.includes(tool.category) ||
      types.includes(tool.resourceType ?? 'other') ||
      [tool.name, tool.description, ...tool.tags].some((field) =>
        field.toLowerCase().includes(normalized),
      ),
  )
}

export async function GET(request: Request) {
  try {
    const viewer = await getCurrentUserOrNull()
    const viewerUserId = viewer?.id ?? null
    const { searchParams } = new URL(request.url)
    const placement = searchParams.get('placement')
    const scope = placement === 'all' || placement === 'inspiration' ? placement : 'standard'
    const rawQuery = searchParams.get('q') ?? ''
    const query = normalizeMarketSearchQuery(rawQuery)

    const headers = { 'Cache-Control': 'no-store' }

    if (!query) {
      return NextResponse.json(await listActiveToolItems(viewerUserId, scope), { headers })
    }

    try {
      return NextResponse.json(await searchActiveTools(query, viewerUserId, scope), { headers })
    } catch (error) {
      console.error('[market/tools] FTS search failed, falling back to full list', error)
      const all = await listActiveToolItems(viewerUserId, scope)
      return NextResponse.json(filterToolsByQueryFallback(all, query), { headers })
    }
  } catch (error) {
    console.error('[market/tools] Failed to list active tools', error)
    return NextResponse.json({ message: 'Failed to list market tools' }, { status: 500 })
  }
}
