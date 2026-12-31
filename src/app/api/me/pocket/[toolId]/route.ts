import { NextRequest, NextResponse } from 'next/server'
import { verifySession } from '@/server/auth/dal'
import { removeToolFromPocket } from '@/server/repositories/pocket-repo'

type PocketRouteContext = {
  params: Promise<{ toolId: string }>
}

export async function DELETE(_request: NextRequest, context: PocketRouteContext) {
  const session = await verifySession()
  if (!session?.user) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 })
  const { toolId } = await context.params
  const items = await removeToolFromPocket(session.user.id, toolId)
  if (!items)
    return NextResponse.json({ message: '请先取消公开，再从口袋中删除该工具。' }, { status: 409 })
  return NextResponse.json(items)
}
