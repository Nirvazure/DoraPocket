import { NextResponse } from 'next/server'
import { verifySession } from '@/server/auth/dal'
import { verifyMobileUser } from '@/server/auth/mobile-user'
import {
  getMarketReviewAggregates,
  listMarketFeedback,
  saveMarketFeedback,
} from '@/server/repositories/market-feedback-repo'
import { z } from 'zod'
import { findToolById } from '@/server/repositories/tool-repo'
import {
  POSITIVE_MARKET_REVIEW_TAGS,
  NEGATIVE_MARKET_REVIEW_TAGS,
} from '@/shared/market/market-review-tags'

const input = z.object({
  toolId: z.string().min(1).max(256),
  vote: z.enum(['up', 'down']),
  starRating: z.literal([1, 2, 3, 4, 5]),
  selectedTags: z.array(z.enum([...POSITIVE_MARKET_REVIEW_TAGS, ...NEGATIVE_MARKET_REVIEW_TAGS])),
})

function feedbackSession(request: Request) {
  return request.headers.has('authorization') ? verifyMobileUser(request) : verifySession()
}

export async function GET(request: Request) {
  const session = await feedbackSession(request)
  if (!session?.user) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
  return NextResponse.json({
    feedback: await listMarketFeedback(session.user.id),
    aggregates: await getMarketReviewAggregates(session.user.id),
  })
}

export async function POST(request: Request) {
  const session = await feedbackSession(request)
  if (!session?.user) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
  const parsed = input.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ message: 'Invalid input' }, { status: 400 })
  const body = parsed.data
  if (!(await findToolById(body.toolId))) {
    return NextResponse.json({ message: 'Tool not found' }, { status: 404 })
  }
  const feedback = await saveMarketFeedback(session.user.id, body)
  return NextResponse.json({
    feedback,
    aggregates: await getMarketReviewAggregates(session.user.id),
  })
}
