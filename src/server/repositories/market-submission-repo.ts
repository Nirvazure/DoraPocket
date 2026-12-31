import 'server-only'

import { prisma } from '@/server/db/prisma'
import { updateToolIndex, invalidateRecommendationCatalog } from '@/server/repositories/tool-repo'
import type { MarketSubmission } from '@/shared/market/market-types'

function toMarketSubmission(item: {
  id: string
  toolId: string | null
  name: string
  url: string
  description: string
  tags: string[]
  submittedAt: Date
  status: string
  duplicateSimilarity: number | null
}): MarketSubmission {
  return {
    id: item.id,
    toolId: item.toolId,
    name: item.name,
    url: item.url,
    description: item.description,
    tags: item.tags,
    submittedAt: item.submittedAt.getTime(),
    status: item.status as MarketSubmission['status'],
    duplicateSimilarity: item.duplicateSimilarity,
  }
}

export async function listMarketSubmissions(userId: string): Promise<MarketSubmission[]> {
  const list = await prisma.marketSubmission.findMany({
    where: { userId },
    orderBy: { submittedAt: 'desc' },
  })
  return list.map(toMarketSubmission)
}

// Operator only. Never expose this decision through the public submission route.
export async function reviewMarketChange(id: string, decision: 'approve' | 'reject') {
  const updatedId = await prisma.$transaction(async (tx) => {
    const request = await tx.marketSubmission.findUnique({ where: { id } })
    if (!request?.toolId || request.status !== 'review') throw new Error('没有可审核的变更')
    const result = await tx.marketSubmission.updateMany({
      where: { id, status: 'review' },
      data: { status: decision === 'approve' ? 'listed' : 'rejected' },
    })
    if (!result.count) throw new Error('该变更已处理')
    if (decision === 'reject') return
    const { name, description, tags } = request
    const tool = await tx.tool.update({
      where: { id: request.toolId },
      data: { name, description, tags },
    })
    await updateToolIndex(tx, tool)
    return tool.id
  })
  if (updatedId) invalidateRecommendationCatalog()
  return updatedId
}
