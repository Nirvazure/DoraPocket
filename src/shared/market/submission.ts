import { z } from 'zod'
import { isToolCategory } from './tool-labels'
import { isResourceType } from './resource-types'

export const submissionSchema = z.strictObject({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().min(1).max(2000),
  tags: z
    .array(z.string().trim().max(60))
    .max(8)
    .default([])
    .transform((tags) => tags.filter(Boolean)),
  url: z
    .string()
    .trim()
    .max(4096)
    .transform((raw, ctx) => {
      const u = URL.parse(raw)
      if (
        !u ||
        !['https:', 'http:'].includes(u.protocol) ||
        u.username ||
        u.password ||
        u.href.length > 4096
      ) {
        ctx.addIssue({ code: 'custom', message: '请填写有效的公开网址' })
        return z.NEVER
      }
      u.hash = ''
      return u.href
    }),
  category: z.string().refine(isToolCategory).optional(),
  resourceType: z.string().refine(isResourceType).optional(),
})
export type SubmissionInput = z.output<typeof submissionSchema>
export type SubmissionDraft = Omit<SubmissionInput, 'tags'> & { tags: string }
