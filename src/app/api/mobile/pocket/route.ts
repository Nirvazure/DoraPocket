import { createClient } from '@supabase/supabase-js'
import { getSupabaseUrl, getSupabasePublishableKey } from '@/lib/supabase/config'
import { prisma } from '@/server/db/prisma'
import { ensureAppUserFromSupabaseUser } from '@/server/auth/user-sync'
import { bearer, mobileJson, pocketChanges } from '@/server/auth/mobile'

export async function POST(request: Request) {
  const token = bearer(request)
  if (!token) return mobileJson({ error: 'Unauthorized' }, 401)
  const parsed = pocketChanges.safeParse(await request.json().catch(() => null))
  if (!parsed.success) return mobileJson({ error: 'Invalid changes' }, 400)
  try {
    const supabase = createClient(getSupabaseUrl(), getSupabasePublishableKey(), {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    })
    const { data, error } = await supabase.auth.getUser(token)
    if (error || !data.user)
      return mobileJson(
        { error: 'Authentication failed' },
        error && (!error.status || error.status >= 500 || error.status === 429) ? 503 : 401,
      )
    const user = await ensureAppUserFromSupabaseUser(data.user)
    const userId = user.id
    const { add, remove } = parsed.data
    const result = await prisma.$transaction(async (tx) => {
      const active = add.length
        ? await tx.tool.findMany({
            where: { status: 'active', id: { in: add } },
            select: { id: true },
          })
        : []
      if (active.length)
        await tx.pocketItem.createMany({
          data: active.map((t) => ({ userId, toolId: t.id })),
          skipDuplicates: true,
        })
      if (remove.length)
        await tx.pocketItem.deleteMany({
          where: {
            userId,
            toolId: { in: remove },
            tool: {
              OR: [
                { createdByUserId: null },
                { createdByUserId: { not: userId } },
                { status: { not: 'active' } },
              ],
            },
          },
        })
      const items = await tx.pocketItem.findMany({
        where: { userId, tool: { status: 'active' } },
        orderBy: [{ lastUsedAt: 'desc' }, { savedAt: 'desc' }],
        select: {
          tool: {
            select: {
              id: true,
              name: true,
              url: true,
              category: true,
              description: true,
              tags: true,
              iconUrl: true,
              pricingModel: true,
              requiresAuth: true,
              platform: true,
              status: true,
            },
          },
        },
      })
      return {
        tools: items.map((i) => i.tool),
        unavailable: add.filter((id) => !active.some((t) => t.id === id)),
      }
    })
    const { nickname, avatarSrc, email, bio, company, website } = user
    return mobileJson({
      ...result,
      profile: { subject: data.user.id, nickname, avatarSrc, email, bio, company, website },
    })
  } catch {
    return mobileJson({ error: 'Pocket sync unavailable' }, 503)
  }
}
