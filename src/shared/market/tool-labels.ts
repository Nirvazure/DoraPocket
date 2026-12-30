import type { ToolPricingModel } from '@/shared/market/tool-registry'

export const TOOL_CATEGORY_LABELS = {
  ai: 'AI 助手',
  development: '开发编程',
  design: '设计创意',
  image: '图像处理',
  media: '音视频与 3D',
  office: '文档办公',
  writing: '写作翻译',
  research: '搜索研究',
  productivity: '效率自动化',
  system: '系统网络',
  learning: '学习教育',
  lifestyle: '生活娱乐',
  other: '其他工具',
}
export type ToolCategory = keyof typeof TOOL_CATEGORY_LABELS

export function isToolCategory(input: unknown): input is ToolCategory {
  return (
    typeof input === 'string' && Object.prototype.hasOwnProperty.call(TOOL_CATEGORY_LABELS, input)
  )
}

export const TOOL_CATEGORY_ORDER = Object.keys(TOOL_CATEGORY_LABELS).filter(isToolCategory)
export const LEGACY_CATEGORIES = new Map<string, ToolCategory>([
  ['developer', 'development'],
  ['search', 'research'],
  ['ai_assistant', 'ai'],
])

export function normalizeToolCategory(input: string): ToolCategory {
  return isToolCategory(input) ? input : (LEGACY_CATEGORIES.get(input) ?? 'other')
}

export function normalizePreferredCategories(input: string[]) {
  return [
    ...new Set(
      input.filter((c) => isToolCategory(c) || LEGACY_CATEGORIES.has(c)).map(normalizeToolCategory),
    ),
  ]
}

export const TOOL_PREFERENCE_LABELS: Record<ToolCategory | ToolPricingModel, string> = {
  ...TOOL_CATEGORY_LABELS,
  free: '免费优先',
  freemium: '可先试用',
  paid: '接受付费',
  subscription: '长期订阅',
  unknown: '价格待确认',
}
