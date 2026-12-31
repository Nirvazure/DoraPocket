import { Prisma } from '@/generated/prisma/client'
import { prisma } from '@/server/db/prisma'
import { mobileJson, mobileSnapshot, pocketChanges } from '@/server/auth/mobile'
import { verifyMobileUser } from '@/server/auth/mobile-user'
import { listLibrary } from '@/server/repositories/library-repo'
import { defaultFilters } from '@/shared/user/library-view'
import { publicSiteIcon } from '@/server/market/site-icon'

export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  const parsed =
    body?.version === 2 ? mobileSnapshot.safeParse(body) : pocketChanges.safeParse(body)
  if (!parsed.success) return mobileJson({ error: 'Invalid changes' }, 400)
  try {
    const session = await verifyMobileUser(request)
    if (!session) return mobileJson({ error: 'Unauthorized' }, 401)
    const { user, subject } = session
    const userId = user.id
    const { add, remove } = parsed.data
    const snapshot = 'version' in parsed.data
    const result = await prisma.$transaction(
      async (tx) => {
        const active = add.length
          ? await tx.tool.findMany({
              where: { status: 'active', id: { in: add } },
              select: { id: true },
            })
          : []
        if (active.length) {
          const inserted = await tx.pocketItem.createManyAndReturn({
            data: active.map((t) => ({ userId, toolId: t.id })),
            select: { toolId: true },
            skipDuplicates: true,
          })
          const ids = inserted.flatMap(({ toolId }) => (toolId ? [toolId] : []))
          if (ids.length) {
            await tx.toolActivity.createMany({
              data: ids.map((toolId) => ({ userId, toolId })),
              skipDuplicates: true,
            })
            await tx.toolActivity.updateMany({
              where: { userId, toolId: { in: ids } },
              data: { saves: { increment: 1 } },
            })
          }
        }
        if (remove.length) {
          // Old clients have no edit version. Only remove plain, untouched bookmarks.
          await tx.pocketItem.deleteMany({
            where: {
              userId,
              OR: remove.map((row) =>
                typeof row === 'string'
                  ? {
                      toolId: row,
                      folderId: null,
                      personalNote: '',
                      personalRating: null,
                      usageStatus: 'want',
                      customName: null,
                      customDescription: null,
                      customIcon: null,
                      originalUrl: null,
                      originalLogo: { equals: Prisma.DbNull },
                      useCount: 0,
                      sourceQuestion: null,
                      pinned: false,
                      archived: false,
                      purchased: false,
                    }
                  : { toolId: row.id, id: row.itemId, updatedAt: new Date(row.updatedAt) },
              ),
              tool: {
                OR: [
                  { createdByUserId: null },
                  { createdByUserId: { not: userId } },
                  { status: { not: 'active' } },
                ],
              },
            },
          })
        }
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
                resourceType: true,
                placement: true,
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
          ...(snapshot
            ? { library: await listLibrary(userId, { ...defaultFilters, page: 1 }, tx) }
            : {}),
          tools: items.flatMap(({ tool }) =>
            tool
              ? [
                  {
                    ...tool,
                    iconUrl: snapshot ? publicSiteIcon(tool.url, tool.iconUrl) : tool.iconUrl,
                  },
                ]
              : [],
          ),
          unavailable: add.filter((id) => !active.some((t) => t.id === id)),
        }
      },
      { isolationLevel: 'RepeatableRead', timeout: 15000 },
    )
    const { nickname, avatarSrc, email, bio, company, website } = user
    return mobileJson({
      ...result,
      profile: { subject, nickname, avatarSrc, email, bio, company, website },
    })
  } catch {
    return mobileJson({ error: 'Pocket sync unavailable' }, 503)
  }
}
