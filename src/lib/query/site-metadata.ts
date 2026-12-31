'use client'

import { useEffect, useId, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { siteMetadataSchema } from '@/shared/site-metadata'

export function useSiteMetadata(url: string) {
  const formId = useId()
  const [settledUrl, setSettledUrl] = useState('')
  useEffect(() => {
    const timer = window.setTimeout(() => setSettledUrl(url), 300)
    return () => window.clearTimeout(timer)
  }, [url])

  return useQuery({
    queryKey: ['site-metadata', formId, url],
    enabled: !!url && url === settledUrl,
    gcTime: 0,
    staleTime: Infinity,
    retry: false,
    queryFn: async ({ signal }) => {
      const response = await fetch('/api/site-metadata', {
        method: 'POST',
        body: JSON.stringify({ url }),
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        signal: AbortSignal.any([signal, AbortSignal.timeout(3500)]),
      })
      if (!response.ok) throw new Error('网站识别失败')
      return siteMetadataSchema.parse(await response.json())
    },
  })
}
