import { NextResponse } from 'next/server'
import { verifySession } from '@/server/auth/dal'
import { createMarketSubmission } from '@/server/repositories/market-submission-repo'

import { submissionSchema } from '@/shared/market/submission'
export async function POST(request: Request) {
  const session = await verifySession()
  if (!session?.user) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
  const result = submissionSchema.safeParse(await request.json().catch(() => null))
  if (!result.success)
    return NextResponse.json(
      { message: '请检查名称、公开网址、描述、标签和分类。' },
      { status: 400 },
    )
  return NextResponse.json(await createMarketSubmission(session.user.id, result.data))
}
