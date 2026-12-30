import { NextRequest, NextResponse } from 'next/server'
import { verifySession } from '@/server/auth/dal'
import { markToolUsed } from '@/server/repositories/pocket-repo'

import { findToolById } from '@/server/repositories/tool-repo'

type PocketUsedRouteContext = {
  params: Promise<{ toolId: string }>
}

export async function POST(_request: NextRequest, context: PocketUsedRouteContext) {
  const session = await verifySession()
  if (!session?.user) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
  const { toolId } = await context.params
  if (!(await findToolById(toolId))) {
    return NextResponse.json({ message: 'Tool not found' }, { status: 404 })
  }
  return NextResponse.json(await markToolUsed(session.user.id, toolId))
}
