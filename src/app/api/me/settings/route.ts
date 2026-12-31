import { NextResponse } from 'next/server'
import { z } from 'zod'
import { verifyRecommendationUser } from '@/server/auth/recommendation-session'
import { verifyMobileUser } from '@/server/auth/mobile-user'
import { getUserSettings, saveExplanationMode } from '@/server/repositories/user-settings-repo'

export async function GET(request?: Request) {
  const session = await verifyRecommendationUser(request)
  if (!session?.user) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
  return NextResponse.json(await getUserSettings(session.user.id), {
    headers: { 'Cache-Control': 'private, no-store' },
  })
}

const change = z.strictObject({ explanationMode: z.enum(['brief', 'standard']) })
export async function PATCH(request: Request) {
  const session = await verifyMobileUser(request)
  if (!session) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
  const parsed = change.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ message: '请检查解释方式' }, { status: 400 })
  return NextResponse.json(await saveExplanationMode(session.user.id, parsed.data.explanationMode))
}
