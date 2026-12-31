import { RESOURCE_TYPE_LABELS, COLLECTION_CATEGORIES, isResourceType } from './resource-types'
import {
  LEGACY_CATEGORIES,
  TOOL_CATEGORY_LABELS,
  TOOL_CATEGORY_ORDER,
} from '@/shared/market/tool-labels'
import type { ToolCategory } from '@/shared/market/tool-registry'

const MIN_QUERY_LENGTH = 2

export function normalizeMarketSearchQuery(raw: string): string | null {
  const query = raw.trim()
  if (query.length < MIN_QUERY_LENGTH && !/\p{Script=Han}/u.test(query)) return null
  return query
}

const oldLabels: Partial<Record<ToolCategory, string>> = {
  development: '开发工具',
  research: '资料搜索',
  design: '设计素材',
  media: '媒体处理',
  productivity: '效率办公',
  learning: '学习研究',
}

export function resolveCategoryKeysMatchingQuery(raw: string): string[] {
  const term = raw.trim().toLowerCase()
  if (!term) return []
  const matches = TOOL_CATEGORY_ORDER.filter((category) =>
    [category, TOOL_CATEGORY_LABELS[category], oldLabels[category]].some((label) =>
      label?.toLowerCase().includes(term),
    ),
  )
  const aliases = [...LEGACY_CATEGORIES].filter(([, canonical]) => matches.includes(canonical))
  return [...matches, ...aliases.map(([key]) => key)]
}

export function resolveResourceTypesMatchingQuery(raw: string) {
  const term = raw.trim().toLowerCase()
  if (!term) return []
  return Object.keys(RESOURCE_TYPE_LABELS)
    .filter(isResourceType)
    .filter(
      (type) =>
        type.includes(term) ||
        RESOURCE_TYPE_LABELS[type].toLowerCase().includes(term) ||
        COLLECTION_CATEGORIES[
          type === 'mcp' ? 'skill' : type === 'library' ? 'documentation' : type
        ]
          .toLowerCase()
          .includes(term),
    )
}

export function toIlikePattern(query: string): string {
  return `%${query.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_')}%`
}
