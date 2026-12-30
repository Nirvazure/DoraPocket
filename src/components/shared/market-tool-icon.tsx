import {
  Blocks,
  Bookmark,
  BookOpen,
  Bot,
  Clapperboard,
  CodeXml,
  Files,
  Gamepad2,
  GitBranch,
  Globe,
  GraduationCap,
  Image,
  Monitor,
  Palette,
  PenLine,
  PenTool,
  Plug,
  Search,
  Server,
  Sparkles,
  Store,
  Workflow,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import type { ToolItem } from '@/shared/market/tool-registry'

const glyphs: Record<string, LucideIcon> = {
  blocks: Blocks,
  bookmark: Bookmark,
  'book-open': BookOpen,
  bot: Bot,
  clapperboard: Clapperboard,
  'code-xml': CodeXml,
  files: Files,
  'gamepad-2': Gamepad2,
  'git-branch': GitBranch,
  globe: Globe,
  'graduation-cap': GraduationCap,
  image: Image,
  monitor: Monitor,
  palette: Palette,
  'pen-line': PenLine,
  'pen-tool': PenTool,
  plug: Plug,
  search: Search,
  server: Server,
  sparkles: Sparkles,
  store: Store,
  workflow: Workflow,
}
const fallback: Record<string, LucideIcon> = {
  website: Globe,
  software: Monitor,
  github: GitBranch,
  skill: Sparkles,
  mcp: Plug,
  library: Blocks,
  documentation: BookOpen,
  marketplace: Store,
  inspiration: Palette,
}

export function ResourceIcon({
  icon,
  resourceType,
  className,
}: {
  icon?: string | null
  resourceType?: string
  className?: string
}) {
  const Glyph =
    icon && Object.hasOwn(glyphs, icon)
      ? glyphs[icon]
      : resourceType && Object.hasOwn(fallback, resourceType)
        ? fallback[resourceType]
        : Bookmark
  return <Glyph aria-hidden strokeWidth={1.65} className={className} />
}

const sizes = {
  sm: 'size-6',
  md: 'size-7',
  lg: 'size-10',
  card: 'size-8',
  hero: 'size-12 sm:size-16',
  watermark: 'size-48 sm:size-56',
}
export function MarketToolIcon({
  tool,
  size = 'md',
  tone = 'default',
}: {
  tool: ToolItem
  size?: keyof typeof sizes
  tone?: 'default' | 'on-dark' | 'watermark'
}) {
  return (
    <ResourceIcon
      icon={tool.icon}
      resourceType={tool.resourceType}
      className={cn('shrink-0', sizes[size], tone === 'on-dark' && 'text-white')}
    />
  )
}
