'use client'
import { useState } from 'react'
import type { MarketToolCardItem } from '@/shared/market/market-scope'
import {
  submissionSchema,
  type SubmissionDraft as Draft,
  type SubmissionInput,
} from '@/shared/market/submission'

export const EMPTY_MARKET_DRAFT: Draft = {
  name: '',
  url: '',
  description: '',
  tags: '',
  category: 'other',
  resourceType: 'website',
}

export function useMarketPageModel(
  tools: MarketToolCardItem[],
  submitMarketTool: (input: SubmissionInput) => Promise<unknown>,
) {
  const [submitOpen, setSubmitOpen] = useState(false)
  const [submissionError, setSubmissionError] = useState<string | null>(null)
  const [draft, setDraft] = useState<Draft>(EMPTY_MARKET_DRAFT)
  const [reviewToolId, setReviewToolId] = useState<string | null>(null)
  const reviewTool = tools.find((t) => t.id === reviewToolId) ?? null
  const submitDraft = async () => {
    const parsed = submissionSchema.safeParse({
      ...draft,
      tags: draft.tags
        .split(/[,，]/)
        .map((tag) => tag.trim())
        .filter(Boolean),
    })
    if (!parsed.success) {
      setSubmissionError('请核对公开网址、名称和描述，标签最多 8 个。')
      return
    }
    setSubmissionError(null)
    try {
      await submitMarketTool(parsed.data)
    } catch {
      setSubmissionError('提交失败，已保留内容。请检查登录状态和网络后重试。')
      return
    }
    setDraft(EMPTY_MARKET_DRAFT)
    setSubmitOpen(false)
  }

  return {
    submitOpen,
    setSubmitOpen,
    draft,
    setDraft,
    reviewTool,
    reviewOpen: reviewTool != null,
    openReviewTool: setReviewToolId,
    closeReviewTool: () => setReviewToolId(null),
    submitDraft,
    submissionError,
  }
}
