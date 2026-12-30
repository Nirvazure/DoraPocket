import type { MarketReviewAggregate } from './market-types'
import type { ToolItem } from './tool-registry'
import type { PocketInventoryItem } from '@/shared/user/pocket-types'

export type MarketToolCardItem = ToolItem & { reviewAggregate: MarketReviewAggregate | null }
export const BROWSE = { all: '全部工具' }
export const PURPOSES = {
  ai: 'AI 与智能体',
  development: '开发工具',
  frameworks: '框架与组件',
  design: '设计与素材',
  image: '图像处理',
  media: '音视频与 3D',
  productivity: '办公与效率',
  research: '搜索与研究',
  learning: '学习与教程',
  system: '系统与网络',
  lifestyle: '生活与娱乐',
  other: '其他工具',
}
export const ZONES = {
  github: 'GitHub 项目',
  skill: 'AI Skills',
  marketplace: '资源市场',
  inspiration: '灵感网站',
}
export const SECTIONS = { ...BROWSE, ...PURPOSES, ...ZONES }
export type MarketSectionKey = keyof typeof SECTIONS
function sectionKey(key: string): key is MarketSectionKey {
  return Object.hasOwn(SECTIONS, key)
}
export function sectionKeys(group: Partial<typeof SECTIONS>) {
  return Object.keys(group).filter(sectionKey)
}
export function parseSection(key: string | null | undefined): MarketSectionKey {
  return key && sectionKey(key) ? key : 'all'
}
export function isZone(key: MarketSectionKey): key is keyof typeof ZONES {
  return Object.hasOwn(ZONES, key)
}
export function buildActivePocketToolIds(inventory: PocketInventoryItem[]) {
  return new Set(inventory.filter((i) => !i.archived).map((i) => i.toolId))
}

// Navigation groups are a view of the existing taxonomy, independent of model preferences.
export function displayCategory(tool: ToolItem): keyof typeof PURPOSES | null {
  if (tool.resourceType === 'inspiration' || tool.placement === 'inspiration_only') return null
  if (tool.category === 'development') {
    if (tool.resourceType === 'library') return 'frameworks'
    if (
      tool.resourceType === 'skill' ||
      tool.resourceType === 'mcp' ||
      tool.tags.some((t) =>
        /^(AI 编程|AI Agent|AI 智能体|智能体|MCP|Agent 技能|AI Skills?)$/i.test(t),
      )
    )
      return 'ai'
  }
  if (tool.category === 'writing' || tool.category === 'office') return 'productivity'
  return tool.category
}
export function matchesSection(tool: ToolItem, key: MarketSectionKey) {
  if (tool.status !== 'active') return false
  if (key === 'inspiration')
    return tool.resourceType === 'inspiration' || tool.placement === 'inspiration_only'
  if (tool.placement === 'inspiration_only') return false
  if (isZone(key)) return tool.resourceType === key
  return key === 'all' || displayCategory(tool) === key
}
export function sectionCounts(tools: ToolItem[], inspirationCount?: number) {
  const counts: Partial<Record<MarketSectionKey, number>> = {
    inspiration: inspirationCount,
  }
  for (const key of [...sectionKeys(PURPOSES), 'all' as const, ...sectionKeys(ZONES)]) {
    if (key !== 'inspiration') counts[key] = tools.filter((t) => matchesSection(t, key)).length
  }
  return counts
}
