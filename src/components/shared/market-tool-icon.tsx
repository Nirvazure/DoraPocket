'use client'
import { useState } from 'react'
import Image from 'next/image'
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
  Image as Picture,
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
  image: Picture,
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
  official: Globe,
  news: BookOpen,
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
  iconUrl,
  originalLogo,
  resourceType,
  className,
}: {
  iconUrl?: string | null
  originalLogo?: string | null
  icon?: string | null
  resourceType?: string
  className?: string
}) {
  const [failed, setFailed] = useState<string[]>([])
  const src = [originalLogo, iconUrl].find((url) => url && !failed.includes(url))
  if (src)
    return (
      <Image
        key={src}
        src={src}
        width={64}
        height={64}
        unoptimized
        alt=""
        referrerPolicy="no-referrer"
        className={cn('object-contain', className)}
        onError={() => setFailed((old) => [...old, src])}
      />
    )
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
  card: 'size-9',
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
      iconUrl={tool.iconUrl}
      resourceType={tool.resourceType}
      className={cn('shrink-0', sizes[size], tone === 'on-dark' && 'text-white')}
    />
  )
}
