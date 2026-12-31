import 'server-only'

import { Parser } from 'htmlparser2'
import type { SiteMetadata } from '@/shared/site-metadata'
import { fetchPublic, validateTarget } from './public-fetch'
import { convertSiteIcon } from './icon'

function clean(value: string, max: number) {
  return value.replaceAll('\0', '').replace(/\s+/g, ' ').trim().slice(0, max)
}

export function parseHead(html: string, page: URL) {
  let title = ''
  let inTitle = false
  let base = page
  const meta = new Map<string, string>()
  const links: { href: string; score: number }[] = []
  const parser = new Parser({
    onopentag(tag, attrs) {
      if (tag === 'body') parser.pause()
      if (tag === 'title') inTitle = true
      if (tag === 'base' && attrs.href && base === page) base = URL.parse(attrs.href, page) ?? page
      if (tag === 'meta' && attrs.content)
        meta.set((attrs.property || attrs.name || '').toLowerCase(), attrs.content.trim())
      if (tag !== 'link' || !attrs.href || links.length >= 32) return
      const rel = attrs.rel?.toLowerCase().split(/\s+/) ?? []
      const apple = rel.includes('apple-touch-icon') || rel.includes('apple-touch-icon-precomposed')
      if (!apple && !rel.includes('icon')) return
      const size = Number.parseInt(attrs.sizes, 10) || 0
      links.push({ href: attrs.href, score: apple ? 1024 : Math.min(size, 512) })
    },
    ontext(text) {
      if (inTitle) title += text
    },
    onclosetag(tag) {
      if (tag === 'title') inTitle = false
      if (tag === 'head') parser.pause()
    },
  })
  parser.end(html)
  const icons = new Set<string>()
  for (const { href } of links.sort((a, b) => b.score - a.score)) {
    const url = URL.parse(href, base)
    if (!url) continue
    try {
      validateTarget(url)
    } catch {
      continue // Untrusted or inline icon links are not fetched.
    }
    url.hash = ''
    icons.add(url.href)
    if (icons.size === 2) break
  }
  icons.add(new URL('/favicon.ico', page).href)
  return {
    title: clean(
      meta.get('og:title') || title.trim() || meta.get('og:site_name') || page.hostname,
      120,
    ),
    description: clean(meta.get('og:description') || meta.get('description') || '', 2000),
    icons: [...icons],
  }
}

function decodePage(bytes: Buffer, contentType: string) {
  const charset = /charset\s*=\s*["']?([\w-]+)/i.exec(
    contentType + ' ' + bytes.toString('latin1', 0, 1024),
  )?.[1]
  try {
    return new TextDecoder(charset).decode(bytes)
  } catch {
    return bytes.toString('utf8')
  }
}

export async function readSiteMetadata(
  raw: string,
  signal: AbortSignal,
  fetchResource = fetchPublic,
): Promise<SiteMetadata> {
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(2750)])
  const target = new URL(raw)
  target.search = ''
  target.hash = ''
  const page = await fetchResource(target, 'html', deadline)
  const head = parseHead(decodePage(page.bytes, page.contentType), page.url)
  const iconSignal = AbortSignal.any([deadline, AbortSignal.timeout(1200)])
  const results = await Promise.allSettled(
    head.icons.map(async (href) => {
      const { bytes } = await fetchResource(new URL(href), 'icon', iconSignal)
      iconSignal.throwIfAborted()
      return convertSiteIcon(bytes)
    }),
  )
  // Image availability is independent of whether we can fill in the title.
  const icons = results.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []))
  return { ...head, icons: [...new Set(icons)] }
}
