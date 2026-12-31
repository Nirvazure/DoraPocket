import assert from 'node:assert/strict'
import { mock, test } from 'node:test'
import { defaultFilters } from '@/shared/user/library-view'

const findMany = mock.fn(
  async (args: {
    where: { userId: string }
    skip?: number
    take?: number
    select: Record<string, unknown>
  }) => {
    assert.equal(args.where.userId, 'owner')
    return []
  },
)
const lookup = mock.fn(async (): Promise<{ id: string } | null> => null)
const createItem = mock.fn(async ({ data }: { data: Record<string, unknown> }) => data)
const url = 'https://example.com'
const fromPrivate = {
  privateTool: {
    id: 'mine',
    userId: 'owner',
    name: 'my title',
    description: 'my description',
    url,
    icon: null,
  },
  tool: null,
  updatedAt: new Date(1),
  originalLogo: null,
}
const tool = {
  createdByUserId: 'owner',
  url,
  id: 'legacy-id',
  status: 'active',
  updatedAt: new Date(2),
}
const linked = { ...fromPrivate, privateTool: null, tool }
const getRow = mock.fn(async (): Promise<unknown> => fromPrivate)
const existing = mock.fn(async (): Promise<unknown> => null)
const createTool = mock.fn(async (args: { data: Record<string, unknown>[] }) => {
  assert.ok(args.data.length)
  return { count: 1 }
})
const updateTool = mock.fn(async (args: { data: Record<string, unknown> }) => {
  assert.ok(args.data)
  return { count: 1 }
})
const switchSource = mock.fn(async (args: { data: Record<string, unknown> }) => args.data)
const index = mock.fn(async () => 1)
const tx = {
  tool: { findFirst: existing, createMany: createTool, updateMany: updateTool },
  $executeRawUnsafe: index,
  marketSubmission: { create: async () => ({}) },
  privateTool: { delete: async () => undefined, create: async () => ({ id: 'private' }) },
  pocketFolder: { findMany: async () => [] },
  pocketItem: {
    findFirst: lookup,
    findUnique: getRow,
    update: switchSource,
    create: createItem,
    findMany,
    groupBy: async () => [{ folderId: null, _count: 25 }],
  },
}
mock.module('@/server/db/prisma', {
  namedExports: { prisma: { ...tx, $transaction: (work: (db: typeof tx) => unknown) => work(tx) } },
})
const { applyLibraryCommand, listLibrary, listLibraryIcons } = await import('./library-repo')

test('default pagination clamps to the last page, counts all records and omits image JSON', async () => {
  const result = await listLibrary('owner', { ...defaultFilters, page: 4 })
  assert.equal(result.page, 3)
  assert.equal(result.total, 25)
  assert.equal(result.counts.none, 25)
  const options = findMany.mock.calls[0].arguments[0]
  assert.equal(options.skip, 24)
  assert.equal(options.take, 12)
  assert.equal(options.select.originalLogo, undefined)
})
test('only the requested account and visible IDs are used for icon reads', async () => {
  await listLibraryIcons('owner', ['a', 'b'])
  const args = findMany.mock.calls.at(-1)!.arguments[0]
  assert.deepEqual(args.where, { userId: 'owner', id: { in: ['a', 'b'] } })
  assert.deepEqual(args.select, { id: true, originalLogo: true })
})

test('private icon stays in its owner collection and an existing saved tool is never duplicated', async () => {
  const input = {
    action: 'create',
    name: 'Demo',
    url: 'https://example.com',
    category: 'other',
    description: '',
    resourceType: 'website',
    iconDataUrl: 'data:image/webp;base64,QUJD',
  } as const
  lookup.mock.mockImplementationOnce(async () => ({ id: 'public' }))
  await assert.rejects(applyLibraryCommand('owner', input), /已收藏/)
  assert.equal(createItem.mock.callCount(), 0)
  await applyLibraryCommand('owner', input)
  const data = createItem.mock.calls[0].arguments[0].data
  assert.equal(data.userId, 'owner')
  assert.equal(data.privateToolId, 'private')
  assert.deepEqual(data.originalLogo, { webp: 'QUJD' })
})

const publish = {
  action: 'publish',
  id: 'collection',
  updatedAt: 1,
  url,
  name: 'public',
  description: 'visible',
  category: 'other',
  resourceType: 'website',
  tags: ['one'],
} as const
const request = { ...publish, tags: ['one'] }
test('an existing public URL only creates a collection, without a second public or private tool', async () => {
  existing.mock.mockImplementationOnce(async () => tool)
  await applyLibraryCommand('owner', {
    action: 'create',
    url,
    name: 'alias',
    description: '',
    category: 'other',
    resourceType: 'website',
  })
  assert.equal(createItem.mock.calls.at(-1)?.arguments[0].data.toolId, tool.id)
  assert.equal(createTool.mock.callCount(), 0)
  assert.equal(index.mock.callCount(), 0)
})
test('publication switches the original collection in place and only publishes approved fields', async () => {
  const result = await applyLibraryCommand('owner', request)
  assert.ok(result && 'publishedId' in result && result.publishedId)
  const data = createTool.mock.calls[0].arguments[0].data[0]
  assert.deepEqual(data, {
    id: result.publishedId,
    createdByUserId: 'owner',
    name: 'public',
    url,
    description: 'visible',
    resourceType: 'website',
    category: 'other',
    icon: null,
    tags: ['one'],
  })
  const patch = switchSource.mock.calls[0].arguments[0].data
  assert.equal(patch.privateToolId, null)
  assert.equal(patch.toolId, result.publishedId)
  assert.equal(patch.customName, 'my title')
  assert.equal(index.mock.callCount(), 1)
})
test('publication rejects stale versions, changed URLs, duplicate URLs, and a concurrent duplicate', async () => {
  const before = index.mock.callCount()
  await assert.rejects(applyLibraryCommand('owner', { ...request, updatedAt: 999 }), /变化/)
  await assert.rejects(
    applyLibraryCommand('owner', { ...request, url: 'https://other.com' }),
    /变化/,
  )
  existing.mock.mockImplementationOnce(async () => tool)
  await assert.rejects(applyLibraryCommand('owner', request), /重复公开/)
  createTool.mock.mockImplementationOnce(async () => ({ count: 0 }))
  await assert.rejects(applyLibraryCommand('owner', request), /重复公开/)
  assert.equal(index.mock.callCount(), before)
})
test('only the owner can unpublish and re-publish the same tool, preserving history and index', async () => {
  const before = index.mock.callCount()
  const unpublish = { action: 'unpublish', id: 'collection', updatedAt: 1, toolVersion: 2 } as const
  getRow.mock.mockImplementationOnce(async () => linked)
  await assert.rejects(applyLibraryCommand('someone', unpublish), /添加者/)
  getRow.mock.mockImplementationOnce(async () => linked)
  await assert.rejects(applyLibraryCommand('owner', { ...unpublish, toolVersion: 3 }), /变化/)
  getRow.mock.mockImplementationOnce(async () => linked)
  await assert.rejects(
    applyLibraryCommand('owner', { action: 'delete', id: 'collection' }),
    /取消公开/,
  )
  getRow.mock.mockImplementationOnce(async () => linked)
  assert.deepEqual(await applyLibraryCommand('owner', unpublish), {
    visibilityChanged: true,
    publishedId: null,
  })
  assert.deepEqual(updateTool.mock.calls[0].arguments[0].data, { status: 'inactive' })
  assert.equal(index.mock.callCount(), before)
  getRow.mock.mockImplementationOnce(async () => ({
    ...linked,
    tool: { ...tool, status: 'inactive' },
  }))
  const result = await applyLibraryCommand('owner', { ...request, toolVersion: 2 })
  assert.ok(result && 'publishedId' in result && result.publishedId === tool.id)
  assert.equal(index.mock.callCount(), before + 1)
  getRow.mock.mockImplementationOnce(async () => linked)
  await applyLibraryCommand('owner', { ...request, action: 'editPublic', toolVersion: 2 })
  assert.equal(index.mock.callCount(), before + 2)
})

const favorite = {
  action: 'create',
  url,
  name: 'Demo',
  description: '',
  category: 'other',
  resourceType: 'website',
  personalNote: 'only me',
  personalRating: 4,
  privateOnly: false,
} as const
test('收藏新工具在同一事务绑定口袋与公开工具，仅公开工具字段并建立索引', async () => {
  const before = index.mock.callCount()
  const result = await applyLibraryCommand('owner', favorite)
  assert.ok(result && 'publishedId' in result && result.publishedId)
  assert.deepEqual(createTool.mock.calls.at(-1)?.arguments[0].data[0], {
    id: result.publishedId,
    createdByUserId: 'owner',
    url,
    name: 'Demo',
    description: '',
    category: 'other',
    resourceType: 'website',
    tags: [],
    icon: null,
  })
  const pocket = createItem.mock.calls.at(-1)?.arguments[0].data
  assert.equal(pocket?.toolId, result.publishedId)
  assert.equal(pocket?.personalNote, 'only me')
  assert.equal(pocket?.personalRating, 4)
  assert.equal(index.mock.callCount(), before + 1)
})
test('旧表单、私有开关和敏感链接不发布，不生成向量，也不把已有私有网址升级为公开', async () => {
  const before = index.mock.callCount()
  const writes = createTool.mock.callCount()
  for (const input of [
    { ...favorite, privateOnly: undefined },
    { ...favorite, privateOnly: true },
    { ...favorite, url: 'https://example.com/?token=secret' },
    { ...favorite, url: 'http://192.168.1.1/' },
  ]) {
    await applyLibraryCommand('owner', input)
    assert.equal(createItem.mock.calls.at(-1)?.arguments[0].data.privateToolId, 'private')
  }
  lookup.mock.mockImplementationOnce(async () => ({ id: 'previous' }))
  await assert.rejects(applyLibraryCommand('owner', favorite), /已收藏/)
  await assert.rejects(
    applyLibraryCommand('owner', { ...request, url: 'http://192.168.1.1/' }),
    /仅自己/,
  )
  assert.equal(index.mock.callCount(), before)
  assert.equal(createTool.mock.callCount(), writes)
})
test('其他人已公开或抢先公开时只添加个人收藏，不覆盖公开资料和向量', async () => {
  const before = index.mock.callCount()
  const shared = { ...tool, createdByUserId: 'other' }
  existing.mock.mockImplementationOnce(async () => shared)
  await applyLibraryCommand('owner', favorite)
  assert.equal(createItem.mock.calls.at(-1)?.arguments[0].data.toolId, tool.id)
  existing.mock.mockImplementationOnce(async () => null)
  existing.mock.mockImplementationOnce(async () => shared)
  createTool.mock.mockImplementationOnce(async () => ({ count: 0 }))
  await applyLibraryCommand('owner', favorite)
  assert.equal(createItem.mock.calls.at(-1)?.arguments[0].data.toolId, tool.id)
  assert.equal(index.mock.callCount(), before)
})

test('灵感专区不能通过口袋编辑绕过抽屉分类保护', async () => {
  getRow.mock.mockImplementationOnce(async () => ({
    ...linked,
    tool: { ...tool, placement: 'inspiration_only' },
  }))
  const before = updateTool.mock.callCount()
  await assert.rejects(
    applyLibraryCommand('owner', { ...request, action: 'editPublic', toolVersion: 2 }),
    /灵感专区/,
  )
  assert.equal(updateTool.mock.callCount(), before)
})

test('移动快照不截断到网页首屏，过期删除不触碰数据库', async () => {
  await listLibrary(
    'owner',
    { ...defaultFilters, page: 1 },
    tx as unknown as NonNullable<Parameters<typeof listLibrary>[2]>,
  )
  assert.equal(findMany.mock.calls.at(-1)?.arguments[0].take, undefined)
  await assert.rejects(
    applyLibraryCommand('owner', { action: 'delete', id: 'a', updatedAt: 0 }),
    /收藏已发生变化/,
  )
})
