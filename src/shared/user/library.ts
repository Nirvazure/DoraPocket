import { z } from 'zod'
import { isResourceType, type ResourceType } from '@/shared/market/resource-types'
import { isToolCategory, type ToolCategory } from '@/shared/market/tool-labels'

const id = z
  .string()
  .min(1)
  .max(256)
  .regex(/^[^\0]+$/)
const name = (limit: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(limit)
    .regex(/^[^\0\r\n]+$/)
const text = z
  .string()
  .trim()
  .max(2000)
  .regex(/^[^\0]*$/)
export const libraryUrl = z
  .string()
  .trim()
  .max(4096)
  .regex(/^https?:\/\/[^/\\\s]/i)
  .refine((value) => {
    const url = URL.parse(value)
    return (
      !!url && !url.username && !url.password && !/[\s\\\0]/.test(value) && url.href.length <= 4096
    )
  })

const fields = z.strictObject({
  name: name(120),
  description: text,
  url: libraryUrl,
  category: z.string().refine(isToolCategory),
  resourceType: z.string().refine(isResourceType),
  icon: z
    .string()
    .regex(/^[a-z][a-z0-9-]{0,63}$/)
    .nullable()
    .optional(),
  folderId: id.nullable().optional(),
  usageStatus: z.enum(['want', 'using']).optional(),
  personalRating: z.int().min(1).max(5).nullable().optional(),
  personalNote: text.optional(),
  pinned: z.boolean().optional(),
  purchased: z.boolean().optional(),
  archived: z.boolean().optional(),
})

const folderName = name(60)
export const libraryCommandSchema = z.discriminatedUnion('action', [
  fields.extend({ action: z.literal('create') }),
  z.strictObject({
    action: z.literal('update'),
    id,
    updatedAt: z.int().min(0).max(8640000000000000),
    patch: fields.partial().refine((value) => Object.keys(value).length > 0),
  }),
  z.strictObject({ action: z.literal('delete'), id }),
  z.strictObject({ action: z.literal('open'), id }),
  z.strictObject({ action: z.literal('createFolder'), name: folderName }),
  z.strictObject({ action: z.literal('renameFolder'), id, name: folderName }),
  z.strictObject({ action: z.literal('deleteFolder'), id }),
])

export type LibraryCommand = z.infer<typeof libraryCommandSchema>
export type LibraryItem = Required<z.infer<typeof fields>> & {
  id: string
  toolId: string | null
  customIcon?: string | null
  iconUrl?: string | null
  originalLogo?: string | null
  available: boolean
  category: ToolCategory
  resourceType: ResourceType
  tags: string[]
  savedAt: number
  updatedAt: number
  lastUsedAt: number | null
  useCount: number
}
export type LibraryData = {
  userId: string
  folders: { id: string; name: string }[]
  items: LibraryItem[]
}
