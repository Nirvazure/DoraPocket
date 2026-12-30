import 'server-only'
import type { SubmissionInput } from '@/shared/market/submission'

import { prisma } from '@/server/db/prisma'
import { createImportedToolId, updateToolIndex } from '@/server/repositories/tool-repo'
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

export async function createMarketSubmission(userId: string, input: SubmissionInput) {
  const url = input.url.trim()
  const id = createImportedToolId(url)
  const fields = {
    name: input.name.trim(),
    url,
    description: input.description.trim(),
    tags: [...new Set(input.tags.map((tag) => tag.trim()).filter(Boolean))].slice(0, 8),
  }
  await prisma.$transaction(async (tx) => {
    // Imported records can predate deterministic IDs and omit a root slash.
    const urls = [url]
    if (new URL(url).origin + '/' === url) urls.push(url.slice(0, -1))
    const existing = await tx.tool.findFirst({
      where: { OR: [{ id }, { url: { in: urls } }] },
      select: { id: true },
    })
    const tool = {
      ...fields,
      id,
      category: input.category ?? 'other',
      resourceType: input.resourceType ?? 'other',
      createdByUserId: userId,
    }
    // ON CONFLICT protects against two first submissions for the same URL.
    const inserted =
      !existing && (await tx.tool.createMany({ data: [tool], skipDuplicates: true })).count === 1
    if (inserted) await updateToolIndex(tx, tool)
    await tx.marketSubmission.create({
      data: {
        ...fields,
        userId,
        toolId: existing?.id ?? id,
        status: inserted ? 'listed' : 'review',
      },
    })
  })
  return listMarketSubmissions(userId)
}

// Operator only. Never expose this decision through the public submission route.
export async function reviewMarketChange(id: string, decision: 'approve' | 'reject') {
  return prisma.$transaction(async (tx) => {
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
  })
}
