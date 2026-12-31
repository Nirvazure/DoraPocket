import {
  BookOpen,
  Boxes,
  Building2,
  Folders,
  GitBranch,
  Globe,
  LayoutGrid,
  Lightbulb,
  MonitorDown,
  Newspaper,
  Sparkles,
  type LucideIcon,
} from 'lucide-react'
import type { MarketSectionKey } from '@/shared/market/market-scope'

export const CATEGORY_ICON_MAP: Record<MarketSectionKey, LucideIcon> = {
  all: LayoutGrid,
  software: MonitorDown,
  website: Globe,
  news: Newspaper,
  official: Building2,
  documentation: BookOpen,
  marketplace: Folders,
  github: GitBranch,
  skill: Sparkles,
  inspiration: Lightbulb,
  other: Boxes,
}
