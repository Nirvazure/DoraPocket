import { z } from 'zod'
import { streamPocketGraph } from '@/server/agent/graph'
import { verifyRecommendationUser } from '@/server/auth/recommendation-session'
import { getUserSettings } from '@/server/repositories/user-settings-repo'
import { loadRecommendationMarket } from '@/server/market/context'
import { createRecommendationSession } from '@/server/repositories/recommendation-session-repo'
import type { ExplanationMode } from '@/shared/user/user-settings'
import {
  normalizeRecommendationMode,
  type RecommendationMode,
} from '@/shared/discovery/recommendation-mode'
import type { AgentUiPayload } from '@/shared/market/market-types'
import type { ClarificationDoneStatus } from '@/shared/discovery/clarification-session-types'
import {
  normalizeRecommendationPreferences,
  type RecommendationPreferences,
} from '@/shared/discovery/recommendation-preferences'

const chatRequestSchema = z.object({
  message: z.string().trim().min(1),
  sessionTurn: z.union([z.literal(1), z.literal(2), z.literal(3)]).default(1),
  anchorPrompt: z.string().optional(),
  priorMessages: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string() }))
    .default([]),
  skipClarify: z.boolean().optional(),
  explanationMode: z.unknown().optional(),
  recommendationMode: z.unknown().optional(),
  minMatchScore: z.unknown().optional(),
  recommendationLimit: z.unknown().optional(),
})

function normalizeExplanationMode(value: unknown): ExplanationMode {
  return value === 'brief' ? 'brief' : 'standard'
}

function jsonLine(payload: unknown): Uint8Array {
  return new TextEncoder().encode(`${JSON.stringify(payload)}\n`)
}

export async function POST(request: Request) {
  try {
    const started = performance.now()
    const elapsed = () => Math.round(performance.now() - started)
    const parsed = chatRequestSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return Response.json({ error: '请检查分析内容后重试。' }, { status: 400 })
    const body = parsed.data
    const { message } = body
    const recommendationMode: RecommendationMode = normalizeRecommendationMode(
      body.recommendationMode,
    )
    const recommendationPreferences: RecommendationPreferences = normalizeRecommendationPreferences(
      {
        minMatchScore: body.minMatchScore,
        recommendationLimit: body.recommendationLimit,
      },
    )

    const authStart = elapsed()
    const session = await verifyRecommendationUser(request)
    const mobile = request.headers.has('authorization')
    if (mobile && !session) return Response.json({ error: '请重新登录' }, { status: 401 })
    const explanationMode =
      mobile && session && body.explanationMode === undefined
        ? (await getUserSettings(session.user.id)).explanationMode
        : normalizeExplanationMode(body.explanationMode)
    const authMs = elapsed() - authStart

    const clarificationInput = {
      sessionTurn: body.sessionTurn,
      anchorPrompt: body.anchorPrompt?.trim() || message,
      priorMessages: body.priorMessages,
      skipClarify: body.skipClarify === true,
    }

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const timings: Record<string, number> = { authMs }
        let stage = 'init'
        let stageStart = elapsed()
        try {
          let finalText = ''
          let selectedToolId: string | null = null
          let finalUiPayload: AgentUiPayload | null = null
          let clarificationStatus: ClarificationDoneStatus | undefined

          for await (const event of streamPocketGraph(
            message,
            async () => {
              const start = elapsed()
              const market = await loadRecommendationMarket(session?.user.id)
              timings.marketMs = elapsed() - start
              return market
            },
            explanationMode,
            clarificationInput,
            recommendationMode,
            recommendationPreferences,
          )) {
            if (request.signal.aborted) return
            if (event.type === 'progress' || event.type === 'meta') {
              const now = elapsed()
              timings[stage + 'Ms'] = now - stageStart
              stageStart = now
              stage = event.type === 'progress' ? event.stage : 'explanation'
            }
            if (event.type === 'meta') {
              timings.metaMs = elapsed()
              selectedToolId = event.selected_tool?.toolId ?? null
              finalUiPayload = event.ui_payload ?? null
            }
            if (event.type === 'done') {
              finalText = event.text
              clarificationStatus = event.clarificationStatus
              selectedToolId = event.selected_tool?.toolId ?? selectedToolId
              finalUiPayload = event.ui_payload ?? finalUiPayload
            }
            controller.enqueue(jsonLine(event))
          }

          const shouldPersistSession =
            clarificationStatus === 'ready' || clarificationStatus === 'exhausted'
          if (session?.user && finalText && finalUiPayload && shouldPersistSession) {
            const userText = body.anchorPrompt?.trim() || message
            const recommendationSession = await createRecommendationSession(session.user.id, {
              userText,
              finalText,
              selectedToolId,
              uiPayload: finalUiPayload,
              clarifyTurnCount: Math.max(0, clarificationInput.sessionTurn - 1),
              confidenceLevel: finalUiPayload.confidenceLevel ?? 'normal',
            })
            controller.enqueue(
              jsonLine({
                type: 'recommendation_session',
                recommendationSessionId: recommendationSession.id,
                selectedToolId,
              }),
            )
          }
        } catch (error) {
          if (request.signal.aborted || controller.desiredSize === null) return
          console.error(
            '[chat] stream failed',
            stage,
            error instanceof Error ? error.name : 'UnknownError',
          )
          timings[stage + 'Ms'] = elapsed() - stageStart
          controller.enqueue(
            jsonLine({
              type: 'error',
              error:
                stage === 'ranking'
                  ? '本次无法完成工具适配评估，请稍后重试。'
                  : stage === 'recalling'
                    ? '本次无法读取工具库，请稍后重试。'
                    : '分析暂时不可用，请稍后重试。',
            }),
          )
        } finally {
          console.info('[chat] timing', { ...timings, totalMs: elapsed(), lastStage: stage })
          if (controller.desiredSize !== null) controller.close()
        }
      },
    })

    return new Response(stream, {
      status: 200,
      headers: {
        'Content-Type': 'application/x-ndjson; charset=utf-8',
        'Cache-Control': 'no-store, no-transform',
        'Server-Timing': 'auth;dur=' + authMs,
        'X-Accel-Buffering': 'no',
      },
    })
  } catch (error) {
    console.error('[chat] request failed', error instanceof Error ? error.name : 'UnknownError')
    return Response.json({ error: '分析暂时不可用，请稍后重试。' }, { status: 500 })
  }
}
