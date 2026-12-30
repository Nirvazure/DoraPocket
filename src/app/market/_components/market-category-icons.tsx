import type { LucideIcon } from 'lucide-react'
import {
  Bot,
  Server,
  Workflow,
  Gamepad2,
  Clapperboard,
  Briefcase,
  Code2,
  FolderHeart,
  GraduationCap,
  Image as ImageIcon,
  Palette,
  PenSquare,
  Search,
  Sparkles,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import type { ToolCategory } from '@/shared/market/tool-registry'

export type MarketCategoryKey = 'discover_home' | 'pocket' | ToolCategory

const CATEGORY_ICON_MAP: Record<MarketCategoryKey, LucideIcon> = {
  discover_home: Sparkles,
  pocket: FolderHeart,
  ai: Bot,
  research: Search,
  development: Code2,
  design: Palette,
  productivity: Workflow,
  office: Briefcase,
  system: Server,
  lifestyle: Gamepad2,
  media: Clapperboard,
  image: ImageIcon,
  learning: GraduationCap,
  writing: PenSquare,
  other: Briefcase,
}

type MarketCategoryIconProps = {
  category: MarketCategoryKey
  className?: string
}

export function MarketCategoryIcon({ category, className }: MarketCategoryIconProps) {
  const Icon = CATEGORY_ICON_MAP[category]
  return <Icon className={cn('h-4 w-4', className)} />
}
