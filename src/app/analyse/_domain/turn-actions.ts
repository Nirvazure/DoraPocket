import type { AgentCandidate } from '@/shared/market/market-types'

export function candidateUrl(
  toolId: string,
  candidates: readonly Pick<AgentCandidate, 'candidateType' | 'toolId' | 'url'>[],
) {
  return candidates.find((c) => c.candidateType === 'tool' && c.toolId === toolId)?.url
}

type Action = 'opened' | 'saved'
export function createTurnActions(
  send: (input: { recommendationSessionId: string; toolId: string; action: Action }) => void,
) {
  // The session stores one opened ID and one saved ID. Only the latest of each is relevant.
  const pending = new Map<Action, string>()
  let session: string | null | undefined
  return {
    record(toolId: string, action: Action) {
      if (session === undefined) pending.set(action, toolId)
      else if (session) send({ recommendationSessionId: session, toolId, action })
    },
    resolve(id: string | null) {
      if (session !== undefined) return
      session = id
      if (id)
        for (const [action, toolId] of pending)
          send({ recommendationSessionId: id, toolId, action })
      pending.clear()
    },
  }
}
export type TurnActions = ReturnType<typeof createTurnActions>
