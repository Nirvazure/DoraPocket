import { createHash } from 'node:crypto'

import { TOOL_CATEGORY_LABELS, normalizeToolCategory } from './tool-labels'
import { RESOURCE_TYPE_LABELS, normalizeResourceType } from './resource-types'

export const TOOL_INDEX_TEMPLATE_VERSION = 'tool-index-v2'
export type EmbeddingConfig = { model: string; dimensions: number }
export type ToolIndexFields = {
  name: string
  description: string
  category: string
  resourceType?: string
  tags: string[]
}

export const EMBEDDING_CONFIG = Object.freeze({ model: 'text-embedding-v3', dimensions: 1024 })

export function buildToolIndex(tool: ToolIndexFields, config: EmbeddingConfig = EMBEDDING_CONFIG) {
  const category = normalizeToolCategory(tool.category.trim())
  const type = normalizeResourceType(tool.resourceType ?? 'other')
  const content = [
    `Name: ${tool.name.trim()}`,
    `Description: ${tool.description.trim()}`,
    `Category: ${category} ${TOOL_CATEGORY_LABELS[category]}`,
    `Type: ${type} ${RESOURCE_TYPE_LABELS[type]}`,
    `Tags: ${tool.tags
      .map((tag) => tag.trim())
      .filter(Boolean)
      .join(', ')}`,
  ].join('\n')
  const contentHash = createHash('sha256')
    .update(JSON.stringify([TOOL_INDEX_TEMPLATE_VERSION, config.model, config.dimensions, content]))
    .digest('hex')
  return { content, contentHash }
}
