import { NextRequest, NextResponse } from 'next/server'
import { verifyRecommendationUser } from '@/server/auth/recommendation-session'
import { saveRecommendationEvaluation } from '@/server/repositories/recommendation-evaluation-repo'
import { recommendationEvaluationInputSchema } from '@/shared/discovery/recommendation-evaluation'

export async function POST(request: NextRequest) {
  const session = await verifyRecommendationUser(request)
  if (!session?.user) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })

  const parsed = recommendationEvaluationInputSchema.safeParse(
    await request.json().catch(() => null),
  )
  if (!parsed.success) {
    return NextResponse.json({ message: 'Invalid recommendation evaluation' }, { status: 400 })
  }

  const evaluation = await saveRecommendationEvaluation(session.user.id, parsed.data)
  if (!evaluation) return NextResponse.json({ message: '推荐记录不存在' }, { status: 404 })
  return NextResponse.json({ evaluation })
}
