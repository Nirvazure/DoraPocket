import type { MarketReviewAggregate } from './market-types'
import { COLLECTION_CATEGORIES, collectionCategory } from './resource-types'
import type { ToolItem } from './tool-registry'
import type { PocketInventoryItem } from '@/shared/user/pocket-types'

export type MarketToolCardItem = ToolItem & { reviewAggregate: MarketReviewAggregate | null }
export type CatalogScope = 'standard' | 'inspiration' | 'all'
export const SECTIONS = { all: '全部工具', ...COLLECTION_CATEGORIES }
export type MarketSectionKey = keyof typeof SECTIONS

function sectionKey(key: string): key is MarketSectionKey {
  return Object.hasOwn(SECTIONS, key)
}

export const sectionKeys = Object.keys(SECTIONS).filter(sectionKey)

export function parseSection(
  key: string | null | undefined,
  type?: string | null,
): MarketSectionKey {
  const value = type && (!key || key === 'all' || !sectionKey(key)) ? type : key
  if (value && sectionKey(value)) return value
  // Older purpose filters without a direct equivalent open the complete drawer.
  switch (value) {
    case 'ai':
    case 'mcp':
      return 'skill'
    case 'frameworks':
      return 'github'
    case 'library':
    case 'learning':
      return 'documentation'
    default:
      return 'all'
  }
}

export function buildActivePocketToolIds(inventory: PocketInventoryItem[]) {
  return new Set(inventory.map((i) => i.toolId))
}

export function matchesSection(tool: ToolItem, key: MarketSectionKey) {
  return tool.status === 'active' && (key === 'all' || collectionCategory(tool) === key)
}

export function sectionCounts(tools: ToolItem[]) {
  const counts = Object.fromEntries(sectionKeys.map((key) => [key, 0])) as Record<
    MarketSectionKey,
    number
  >
  for (const tool of tools) {
    if (tool.status !== 'active') continue
    counts.all++
    counts[collectionCategory(tool)]++
  }
  return counts
}

export function categoryForSearch(query: string) {
  const term = query.trim().toLowerCase()
  return sectionKeys.find((key) => key !== 'all' && SECTIONS[key].toLowerCase() === term)
}

export function filterMarketTools(
  tools: ToolItem[],
  section: MarketSectionKey,
  query: string,
  ranked: ToolItem[],
) {
  const term = query.trim().toLowerCase()
  if (!term) return tools.filter((tool) => matchesSection(tool, section))
  const category = categoryForSearch(term)
  if (category)
    return tools.filter(
      (tool) => matchesSection(tool, section) && collectionCategory(tool) === category,
    )
  // Preserve search ranking and include local category and tag matches.
  const hits = new Map<string, ToolItem>()
  for (const tool of ranked) if (matchesSection(tool, section)) hits.set(tool.id, tool)
  for (const tool of tools) {
    if (hits.has(tool.id) || !matchesSection(tool, section)) continue
    if (
      [SECTIONS[collectionCategory(tool)], ...tool.tags].some((label) =>
        label.toLowerCase().includes(term),
      )
    )
      hits.set(tool.id, tool)
  }
  return [...hits.values()]
}
