import { NextRequest, NextResponse } from 'next/server'
import { verifySession } from '@/server/auth/dal'
import { listPocketItems, saveToolToPocket } from '@/server/repositories/pocket-repo'

import { z } from 'zod'
import { findToolById } from '@/server/repositories/tool-repo'

const input = z.object({
  toolId: z.string().min(1).max(256),
  sourceQuestion: z.string().optional(),
})

export async function GET() {
  const session = await verifySession()
  if (!session?.user) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
  return NextResponse.json(await listPocketItems(session.user.id))
}

export async function POST(request: NextRequest) {
  const session = await verifySession()
  if (!session?.user) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
  const parsed = input.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return NextResponse.json({ message: 'Invalid input' }, { status: 400 })
  const body = parsed.data
  if (!(await findToolById(body.toolId))) {
    return NextResponse.json({ message: 'Tool not found' }, { status: 404 })
  }
  return NextResponse.json(await saveToolToPocket(session.user.id, body))
}
