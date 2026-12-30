import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { MarketPageClient } from './market-page-client'
import { parseSection } from '@/shared/market/market-scope'

export const metadata: Metadata = {
  title: '道具库 | DoraPocket',
  description: '我们一起来充实哆啦A梦的口袋吧',
}

type MarketRoutePageProps = {
  searchParams: Promise<{ section?: string }>
}

export default async function MarketRoutePage({ searchParams }: MarketRoutePageProps) {
  const params = await searchParams
  if (params.section === 'pocket') redirect('/profile')
  const initialSection = parseSection(params.section)
  return <MarketPageClient initialSection={initialSection} />
}
