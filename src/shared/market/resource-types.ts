export const RESOURCE_TYPE_LABELS = {
  website: '网站应用',
  software: '客户端软件',
  github: 'GitHub 项目',
  skill: 'AI Skill',
  mcp: 'MCP 服务',
  library: '开发库',
  documentation: '文档教程',
  marketplace: '资源市场',
  inspiration: '灵感网站',
  other: '其他资源',
}

export type ResourceType = keyof typeof RESOURCE_TYPE_LABELS

export function isResourceType(input: unknown): input is ResourceType {
  return (
    typeof input === 'string' && Object.prototype.hasOwnProperty.call(RESOURCE_TYPE_LABELS, input)
  )
}

export function normalizeResourceType(input: string): ResourceType {
  return isResourceType(input) ? input : 'other'
}
