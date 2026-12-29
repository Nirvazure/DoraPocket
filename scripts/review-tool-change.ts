import 'dotenv/config'
import { prisma } from '../src/server/db/prisma'
import { reviewMarketChange } from '../src/server/repositories/market-submission-repo'

const [action, id, ...extra] = process.argv.slice(2)
try {
  if (!action) {
    const requests = await prisma.marketSubmission.findMany({
      where: { status: 'review', toolId: { not: null } },
      orderBy: { submittedAt: 'asc' },
      select: { id: true, toolId: true, url: true, name: true, description: true, tags: true },
    })
    console.log(JSON.stringify(requests, null, 2))
  } else if ((action === 'approve' || action === 'reject') && id && !extra.length) {
    await reviewMarketChange(id, action)
    console.log('已处理', id)
  } else {
    throw new Error('Usage: yarn review:tool [approve|reject <submission-id>]')
  }
} finally {
  await prisma.$disconnect()
}
