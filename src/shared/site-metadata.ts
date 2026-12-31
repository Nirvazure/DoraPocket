import { z } from 'zod'

export const siteIconSchema = z
  .string()
  .max(32023)
  .regex(/^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/)

export const siteMetadataSchema = z.strictObject({
  title: z.string().max(120),
  description: z.string().max(2000),
  icons: z.array(siteIconSchema).max(3),
})

export type SiteMetadata = z.infer<typeof siteMetadataSchema>

// Only the website is shared. Never auto-publish local addresses or signed links.
export function requiresPrivateSave(value: string): boolean {
  const url = URL.parse(value)
  if (!url) return false
  const host = url.hostname.replace(/\.$/, '')
  if (
    url.username ||
    url.password ||
    url.port ||
    !host.includes('.') ||
    host.includes(':') ||
    /(?:^|\.)(?:localhost|local|internal|lan|home|arpa|corp|intranet|private|onion|test|invalid)$/.test(
      host,
    ) ||
    /^\d+(?:\.\d+){3}$/.test(host)
  )
    return true
  // Include SPA fragments and encoded redirect parameters.
  let path = url.pathname + url.search + url.hash
  try {
    for (let depth = 0; depth < 2 && path.includes('%'); depth++) path = decodeURIComponent(path)
  } catch {
    return true
  }
  const sensitiveKey =
    /(?:token|password|signature|secret|credential|session|apikey|accesskey|authkey|invitecode|authorizationcode|authcode|resetcode|passcode|magiclink)|^(?:key|code|auth|authorization|sig|pwd|pass|otp|ticket|jwt|invite|sid)$/
  return [...path.matchAll(/[?&#;/]([^?&#;=/]+)(?==|\/)/g)].some(([, key]) =>
    sensitiveKey.test(key.toLowerCase().replace(/[-_.+\s]/g, '')),
  )
}
