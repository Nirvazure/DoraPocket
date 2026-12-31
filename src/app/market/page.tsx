import { APP_BRAND_TITLE, PAGE_COPY } from '@/shared/copy/ui-copy'
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { MarketPageClient } from './market-page-client'
import { parseSection } from '@/shared/market/market-scope'

export const metadata: Metadata = {
  title: PAGE_COPY.market.title + ' | ' + APP_BRAND_TITLE,
  description: PAGE_COPY.market.subtitle,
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
