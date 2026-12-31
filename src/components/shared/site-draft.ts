import { guessResourceType, type CollectionCategory } from '@/shared/market/resource-types'
import { libraryUrl } from '@/shared/user/library'
import type { SiteMetadata } from '@/shared/site-metadata'

export type SiteDraft = {
  url: string
  name: string
  description: string
  resourceType?: CollectionCategory
  iconDataUrl?: string
}

export function previewUrl(input: string) {
  const valid = libraryUrl.safeParse(input)
  if (!valid.success) return ''
  const url = new URL(valid.data)
  // The saved address stays intact. Preview requests don't need private query tokens.
  url.hash = ''
  url.search = ''
  return url.href
}

export function fillSiteDraft(
  draft: SiteDraft,
  manual: ReadonlySet<keyof SiteDraft>,
  metadata?: SiteMetadata,
): SiteDraft {
  const host = URL.parse(previewUrl(draft.url))?.hostname ?? ''
  const name = manual.has('name') ? draft.name : (metadata?.title || host).slice(0, 120)
  return {
    ...draft,
    name,
    description: manual.has('description') ? draft.description : (metadata?.description ?? ''),
    resourceType: manual.has('resourceType')
      ? draft.resourceType
      : guessResourceType(draft.url, metadata?.title || name),
    iconDataUrl: manual.has('iconDataUrl') ? draft.iconDataUrl : metadata?.icons[0],
  }
}
