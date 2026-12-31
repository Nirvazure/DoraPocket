import 'server-only'

import { mapDbToolToToolItem } from '@/server/market/tool-catalog'
import type { MarketContext } from '@/shared/market/market-types'
import { createEmptyMarketContext } from '@/shared/market/market-defaults'
import { listMarketFeedback } from '@/server/repositories/market-feedback-repo'
import { listPocketItems } from '@/server/repositories/pocket-repo'
import { getPreferenceProfileOverride } from '@/server/repositories/preference-repo'
import { getToolActivityMap } from '@/server/repositories/tool-activity-repo'
import { listActiveTools, readRecommendationCatalog } from '@/server/repositories/tool-repo'
import { listRecommendationEvaluations } from '@/server/repositories/recommendation-evaluation-repo'
import {
  applyPreferenceOverride,
  inferUserPreferenceProfile,
} from '@/server/market/preference-profile'

export async function buildMarketContextForUser(
  userId: string,
  mode: 'applied' | 'inferred' = 'applied',
  catalog = listActiveTools(),
): Promise<MarketContext> {
  const [pocketInventory, feedback, activityMap, override, tools, recommendationEvaluations] =
    await Promise.all([
      listPocketItems(userId),
      listMarketFeedback(userId),
      getToolActivityMap(userId),
      getPreferenceProfileOverride(userId),
      catalog,
      listRecommendationEvaluations(userId),
    ])

  const eligible = new Set(tools.map((tool) => tool.id))
  const inferred = inferUserPreferenceProfile({
    pocketInventory,
    feedback,
    activityMap,
    tools,
    recommendationEvaluations,
  })

  return {
    savedItems: pocketInventory
      .filter((item) => eligible.has(item.toolId))
      .map((item) => ({
        toolId: item.toolId,
        sourceQuestion: item.sourceQuestion,
      })),
    feedback: feedback.filter((item) => eligible.has(item.toolId)),
    preferenceProfile: mode === 'applied' ? applyPreferenceOverride(inferred, override) : inferred,
  }
}

export function buildEmptyMarketContext() {
  return createEmptyMarketContext()
}

// One request-scoped catalog snapshot for preference inference and ranking.
export async function loadRecommendationMarket(userId?: string) {
  const catalog = readRecommendationCatalog()
  const [tools, marketContext] = await Promise.all([
    catalog,
    userId ? buildMarketContextForUser(userId, 'applied', catalog) : createEmptyMarketContext(),
  ])
  return { tools: tools.map((tool) => mapDbToolToToolItem(tool)), marketContext }
}
