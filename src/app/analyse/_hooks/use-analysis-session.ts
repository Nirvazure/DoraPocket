'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { playAudioStream, playDoraPocketSfx, stopAudioPlayback } from '@/lib/client/audio'
import { askQwen, type ChatToolPayload } from '@/lib/client/llm'
import { buildTTSAudioUrl } from '@/lib/client/tts'
import type { UserSettings } from '@/shared/user/user-settings'
import type { AgentUiPayload } from '@/shared/market/market-types'
import type { RandomDoorAnalysisPayload } from '@/shared/market/random-door'
import { SYSTEM_NOTICE_COPY } from '@/shared/copy/ui-copy'
import type { ClarificationSession } from '@/shared/discovery/clarification-session-types'
import { IDLE_ANALYSIS_FLOW } from '@/app/analyse/_domain/analysis-stage-content'
import { appendClarificationTurn } from '@/shared/discovery/clarification-session'
import {
  DEFAULT_RECOMMENDATION_MODE,
  type RecommendationMode,
} from '@/shared/discovery/recommendation-mode'
import {
  DEFAULT_RECOMMENDATION_PREFERENCES,
  normalizeRecommendationPreferences,
  type RecommendationPreferences,
} from '@/shared/discovery/recommendation-preferences'
import {
  resolveAgentTurnRequest,
  resolveVoicePlaybackText,
  type AgentTurnReply,
  type RunTurnOptions,
} from '@/app/analyse/_domain/analysis-session'
import { createTurnActions, type TurnActions } from '@/app/analyse/_domain/turn-actions'
import { useSaveRecommendationSessionActionMutation } from '@/lib/query/recommendation-evaluation'
import { useStore } from '@/store'

type UseAnalysisSessionOptions = {
  userSettings?: UserSettings
  onPrepareAgentTurn?: () => void
  onRevealRecommendation: () => void
  onAnalysisError?: () => void
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

export function useAnalysisSession({
  userSettings,
  onPrepareAgentTurn,
  onRevealRecommendation,
  onAnalysisError,
}: UseAnalysisSessionOptions) {
  const [failedTurn, setFailedTurn] = useState<{
    text: string
    options?: RunTurnOptions
    priorClarification: ClarificationSession | null
  } | null>(null)
  const { mutate: sendAction } = useSaveRecommendationSessionActionMutation()
  const [turnActions, setTurnActions] = useState<TurnActions | null>(null)
  const latestUserPromptRef = useRef('')
  const responseBufferRef = useRef('')
  const clarifyQuickRepliesRef = useRef<string[]>([])
  const recommendationModeRef = useRef<RecommendationMode>(DEFAULT_RECOMMENDATION_MODE)
  const recommendationPreferencesRef = useRef<RecommendationPreferences>(
    DEFAULT_RECOMMENDATION_PREFERENCES,
  )

  const setAppState = useStore((state) => state.setAppState)
  const setTranscript = useStore((state) => state.setTranscript)
  const setBotResponse = useStore((state) => state.setBotResponse)
  const setLastSpeechError = useStore((state) => state.setLastSpeechError)
  const setSystemNotice = useStore((state) => state.setSystemNotice)
  const beginAgentTurn = useStore((state) => state.beginAgentTurn)
  const isAgentTurnActive = useStore((state) => state.isAgentTurnActive)
  const setClarificationSession = useStore((state) => state.setClarificationSession)
  const setCurrentPrompt = useStore((state) => state.setCurrentPrompt)
  const setAnalysisFlow = useStore((state) => state.setAnalysisFlow)
  const setSelectedToolPayload = useStore((state) => state.setSelectedToolPayload)
  const setAgentUiPayload = useStore((state) => state.setAgentUiPayload)
  const setRecommendationSessionId = useStore((state) => state.setRecommendationSessionId)
  const resetAgentResponse = useStore((state) => state.resetAgentResponse)

  const selectedToolPayload = useStore((state) => state.selectedToolPayload)
  const agentUiPayload = useStore((state) => state.agentUiPayload)
  const recommendationSessionId = useStore((state) => state.recommendationSessionId)
  const currentPrompt = useStore((state) => state.currentPrompt)
  const clarificationSession = useStore((state) => state.clarificationSession)

  const voicePlaybackMode = userSettings?.voicePlaybackMode ?? 'key-result'
  const voicePlaybackEnabled =
    userSettings?.voicePlaybackEnabled !== false && voicePlaybackMode !== 'off'
  const soundEffectsEnabled = userSettings?.soundEffectsEnabled !== false
  const explanationMode = userSettings?.explanationMode ?? 'standard'

  const finishSpeakingTurn = useCallback(() => {
    setAppState('idle')
    setTranscript('')
  }, [setAppState, setTranscript])

  const applyFinalReplyState = useCallback(
    (reply: AgentTurnReply) => {
      setSelectedToolPayload(reply.selectedTool)
      setAgentUiPayload(reply.uiPayload)
      setRecommendationSessionId(reply.recommendationSessionId ?? null)
    },
    [setAgentUiPayload, setRecommendationSessionId, setSelectedToolPayload],
  )

  const clearResponseState = useCallback(() => {
    setLastSpeechError('')
    resetAgentResponse()
  }, [resetAgentResponse, setLastSpeechError])

  const releaseStaleTurn = useCallback(
    (turnId: number) => {
      if (isAgentTurnActive(turnId)) return
      const { agentTurnId, appState } = useStore.getState()
      if (agentTurnId > turnId) return
      if (appState === 'thinking' || appState === 'speaking') {
        setAppState('idle')
      }
    },
    [isAgentTurnActive, setAppState],
  )

  const finishReplyPlayback = useCallback(
    async (reply: AgentTurnReply, turnId: number, isActive: () => boolean) => {
      setBotResponse(reply.text)
      if (soundEffectsEnabled && reply.text.trim()) {
        void playDoraPocketSfx()
      }

      if (!voicePlaybackEnabled) {
        onRevealRecommendation()
        finishSpeakingTurn()
        return
      }

      const speechText = resolveVoicePlaybackText(reply, voicePlaybackMode)
      if (!speechText) {
        onRevealRecommendation()
        finishSpeakingTurn()
        return
      }

      const audioUrl = await buildTTSAudioUrl(speechText)
      if (!isActive()) {
        releaseStaleTurn(turnId)
        return
      }

      if (audioUrl) {
        setAppState('speaking')
        playAudioStream(audioUrl, () => {
          if (!isActive()) {
            releaseStaleTurn(turnId)
            return
          }
          onRevealRecommendation()
          finishSpeakingTurn()
        })
        return
      }

      onRevealRecommendation()
      finishSpeakingTurn()
    },
    [
      finishSpeakingTurn,
      onRevealRecommendation,
      releaseStaleTurn,
      setAppState,
      setBotResponse,
      soundEffectsEnabled,
      voicePlaybackEnabled,
      voicePlaybackMode,
    ],
  )

  const handleReplyError = useCallback(
    (error: unknown, turnId: number) => {
      if (!isAgentTurnActive(turnId)) return
      stopAudioPlayback()
      resetAgentResponse()
      setClarificationSession(null)
      setAppState('idle')
      onAnalysisError?.()
      const message =
        error instanceof DOMException && error.name === 'TimeoutError'
          ? '分析请求超时，请重试。'
          : error instanceof Error
            ? error.message
            : SYSTEM_NOTICE_COPY.analysisFailed
      setLastSpeechError(message)
      setSystemNotice({ level: 'critical', message, autoDismissMs: 2800 })
    },
    [
      isAgentTurnActive,
      onAnalysisError,
      resetAgentResponse,
      setAppState,
      setLastSpeechError,
      setClarificationSession,
      setSystemNotice,
    ],
  )

  const runAgentTurn = useCallback(
    async (text: string, options?: RunTurnOptions) => {
      const priorClarification = useStore.getState().clarificationSession
      const request = resolveAgentTurnRequest({ text, options, priorClarification })
      if (!request) return
      const { safeText, skipClarify, isContinuation, session, requestMessage } = request
      const recommendationMode = isContinuation
        ? recommendationModeRef.current
        : (options?.recommendationMode ?? DEFAULT_RECOMMENDATION_MODE)
      const recommendationPreferences = isContinuation
        ? recommendationPreferencesRef.current
        : normalizeRecommendationPreferences(options?.recommendationPreferences)
      if (!isContinuation) recommendationModeRef.current = recommendationMode
      if (!isContinuation) recommendationPreferencesRef.current = recommendationPreferences
      setFailedTurn(null)
      onPrepareAgentTurn?.()
      const { turnId, signal } = beginAgentTurn()
      const isActive = () => isAgentTurnActive(turnId)
      const actions = createTurnActions(sendAction)
      setTurnActions(null)

      let clarifying = false
      let revealed = false
      const started = performance.now()
      const handleReplyMeta = ({
        selectedTool,
        uiPayload,
      }: {
        selectedTool: ChatToolPayload
        uiPayload: AgentUiPayload | null
      }) => {
        if (!isActive()) return
        setSelectedToolPayload(selectedTool)
        setAgentUiPayload(uiPayload)
        if (!clarifying && (selectedTool?.toolId || uiPayload)) {
          setTurnActions(actions)
          revealed = true
          onRevealRecommendation()
          performance.clearMeasures('DoraPocket: 提交至推荐数据')
          performance.measure('DoraPocket: 提交至推荐数据', { start: started })
        }
      }

      const handleReplyDelta = (chunk: string) => {
        if (!isActive()) return
        responseBufferRef.current += chunk
        setBotResponse(responseBufferRef.current)
      }

      const handleReplySuccess = async (reply: AgentTurnReply) => {
        if (!isActive()) {
          releaseStaleTurn(turnId)
          return
        }
        applyFinalReplyState(reply)

        if (!revealed && (reply.selectedTool?.toolId || reply.uiPayload)) onRevealRecommendation()
        await finishReplyPlayback(reply, turnId, isActive)
      }

      try {
        stopAudioPlayback()
        responseBufferRef.current = ''
        clarifyQuickRepliesRef.current = []
        setRecommendationSessionId(null)
        setLastSpeechError('')
        setBotResponse('')
        setAppState('thinking')

        if (!isContinuation) {
          latestUserPromptRef.current = session.anchorPrompt
          setCurrentPrompt(options?.displayPrompt?.trim() || session.anchorPrompt)
        }
        setClarificationSession({ ...session, status: 'thinking' })

        const reply = await askQwen(requestMessage, {
          signal,
          sessionTurn: session.turn,
          anchorPrompt: session.anchorPrompt,
          priorMessages: session.messages,
          skipClarify,
          explanationMode,
          recommendationMode,
          recommendationPreferences,
          onProgress: (progress) => {
            if (!isActive() || revealed || progress === 'ready') return
            setAnalysisFlow({
              phase: 'analyzing',
              beat: progress === 'ranking' || progress === 'recalling' ? 'cover' : 'working',
              progress,
            })
          },
          onClarify: (payload) => {
            if (!isActive()) return
            clarifying = true
            clarifyQuickRepliesRef.current = payload.quickReplies
          },
          onMeta: handleReplyMeta,
          onDelta: handleReplyDelta,
          onRecommendationSession: ({ recommendationSessionId }) => {
            if (!isActive()) return
            actions.resolve(recommendationSessionId)
            setRecommendationSessionId(recommendationSessionId)
          },
        })

        if (!isActive()) {
          releaseStaleTurn(turnId)
          return
        }

        if (reply.clarificationStatus === 'clarifying') {
          const updated: ClarificationSession = {
            ...appendClarificationTurn(session, {
              user: safeText || session.anchorPrompt,
              assistant: reply.text,
            }),
            status: 'clarifying',
            quickReplies: clarifyQuickRepliesRef.current,
          }
          setClarificationSession(updated)
          setAppState('idle')
          setBotResponse(reply.text)
          return
        }

        if (isContinuation && reply.uiPayload?.taskFrame.goal) {
          latestUserPromptRef.current = reply.uiPayload.taskFrame.goal
        }
        setClarificationSession(null)
        await handleReplySuccess(reply)
      } catch (error) {
        if (isAbortError(error)) {
          releaseStaleTurn(turnId)
          return
        }
        if (revealed && isActive()) {
          setBotResponse('')
          setClarificationSession(null)
          setAppState('idle')
          setSystemNotice({
            level: 'critical',
            message: '推荐已显示，后续说明或会话保存未完成。',
            autoDismissMs: 4000,
          })
          return
        }
        if (isActive()) setFailedTurn({ text, options, priorClarification })
        handleReplyError(error, turnId)
      } finally {
        actions.resolve(null)
      }
    },
    [
      sendAction,
      applyFinalReplyState,
      beginAgentTurn,
      explanationMode,
      finishReplyPlayback,
      handleReplyError,
      isAgentTurnActive,
      onPrepareAgentTurn,
      onRevealRecommendation,
      setAnalysisFlow,
      setSystemNotice,
      setAgentUiPayload,
      setAppState,
      setBotResponse,
      setCurrentPrompt,
      setLastSpeechError,
      setRecommendationSessionId,
      setSelectedToolPayload,
      setClarificationSession,
      releaseStaleTurn,
    ],
  )

  const retryAnalysis = useCallback(() => {
    if (!failedTurn || useStore.getState().appState !== 'idle') return
    setClarificationSession(failedTurn.priorClarification)
    void runAgentTurn(failedTurn.text, failedTurn.options)
  }, [failedTurn, runAgentTurn, setClarificationSession])

  const toggleDialogueExpanded = useCallback(() => {
    setClarificationSession((session) =>
      session ? { ...session, dialogueExpanded: !session.dialogueExpanded } : null,
    )
  }, [setClarificationSession])

  const revealNow = useCallback(() => {
    stopAudioPlayback()
    onRevealRecommendation()
    finishSpeakingTurn()
  }, [finishSpeakingTurn, onRevealRecommendation])

  const cancelActiveAgentTurn = useStore((state) => state.cancelActiveAgentTurn)

  const applyRandomDoorRecommendation = useCallback(
    ({ selectedToolPayload, uiPayload }: RandomDoorAnalysisPayload) => {
      stopAudioPlayback()
      cancelActiveAgentTurn()
      setTurnActions(null)
      setFailedTurn(null)
      setLastSpeechError('')
      setBotResponse('')
      setTranscript('')
      setClarificationSession(null)
      setRecommendationSessionId(null)
      setCurrentPrompt('任意门随机推荐')
      setSelectedToolPayload(selectedToolPayload)
      setAgentUiPayload(uiPayload)
      setAnalysisFlow({ phase: 'revealed', beat: 'working' })
      setAppState('idle')
      latestUserPromptRef.current = '任意门随机推荐'
      responseBufferRef.current = ''
      clarifyQuickRepliesRef.current = []
      recommendationModeRef.current = DEFAULT_RECOMMENDATION_MODE
      recommendationPreferencesRef.current = DEFAULT_RECOMMENDATION_PREFERENCES
    },
    [
      cancelActiveAgentTurn,
      setAgentUiPayload,
      setAnalysisFlow,
      setAppState,
      setBotResponse,
      setClarificationSession,
      setCurrentPrompt,
      setLastSpeechError,
      setRecommendationSessionId,
      setSelectedToolPayload,
      setTranscript,
    ],
  )

  const resetAnalysisSession = useCallback(() => {
    stopAudioPlayback()
    cancelActiveAgentTurn()
    setTurnActions(null)
    setFailedTurn(null)
    setLastSpeechError('')
    setBotResponse('')
    setTranscript('')
    setCurrentPrompt(null)
    setClarificationSession(null)
    setRecommendationSessionId(null)
    resetAgentResponse()
    setAnalysisFlow(IDLE_ANALYSIS_FLOW)
    setAppState('idle')
    latestUserPromptRef.current = ''
    responseBufferRef.current = ''
    clarifyQuickRepliesRef.current = []
    recommendationModeRef.current = DEFAULT_RECOMMENDATION_MODE
    recommendationPreferencesRef.current = DEFAULT_RECOMMENDATION_PREFERENCES
  }, [
    cancelActiveAgentTurn,
    resetAgentResponse,
    setAnalysisFlow,
    setAppState,
    setBotResponse,
    setCurrentPrompt,
    setLastSpeechError,
    setRecommendationSessionId,
    setClarificationSession,
    setTranscript,
  ])

  useEffect(() => {
    return () => {
      stopAudioPlayback()
    }
  }, [])

  return {
    turnActions,
    selectedToolPayload,
    agentUiPayload,
    recommendationSessionId,
    currentPrompt,
    clarificationSession,
    latestUserPromptRef,
    clearResponseState,
    resetAnalysisForNewTask: resetAnalysisSession,
    resetRecommendationForReview: resetAnalysisSession,
    applyRandomDoorRecommendation,
    runAgentTurn,
    retryAnalysis: failedTurn ? retryAnalysis : undefined,
    revealNow,
    toggleDialogueExpanded,
  }
}
