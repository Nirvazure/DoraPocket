'use client'

import { useCallback, useEffect, useRef } from 'react'
import {
  resolveAnalysisFlowAfterError,
  type AnalysisFlow,
} from '@/app/analyse/_domain/analysis-stage-content'

import { selectAnalysisFlow, useStore } from '@/store'

const REVEAL_DURATION_MS = 250

const WORKING_FLOW: AnalysisFlow = { phase: 'analyzing', beat: 'working' }
const REVEAL_FLOW: AnalysisFlow = { phase: 'analyzing', beat: 'reveal' }
const REVEALED_FLOW: AnalysisFlow = { phase: 'revealed', beat: 'working' }

type SetAnalysisFlow = (flow: AnalysisFlow) => void

export function useAnalysisFlowReveal(setAnalysisFlow: SetAnalysisFlow) {
  const revealTimerRef = useRef<number | null>(null)

  const clearRevealTimers = useCallback(() => {
    if (revealTimerRef.current) {
      window.clearTimeout(revealTimerRef.current)
      revealTimerRef.current = null
    }
  }, [])

  const enterRevealedBeat = useCallback(() => {
    setAnalysisFlow(REVEALED_FLOW)
  }, [setAnalysisFlow])

  const enterRevealBeat = useCallback(() => {
    if (revealTimerRef.current) {
      window.clearTimeout(revealTimerRef.current)
      revealTimerRef.current = null
    }
    setAnalysisFlow(REVEAL_FLOW)
    revealTimerRef.current = window.setTimeout(() => {
      revealTimerRef.current = null
      enterRevealedBeat()
    }, REVEAL_DURATION_MS)
  }, [enterRevealedBeat, setAnalysisFlow])

  const requestRevealRecommendation = useCallback(() => {
    const current = selectAnalysisFlow(useStore.getState())
    if (current.phase === 'revealed' || current.beat === 'reveal') return
    enterRevealBeat()
  }, [enterRevealBeat])

  const prepareNewAgentTurn = useCallback(() => {
    clearRevealTimers()
    setAnalysisFlow(WORKING_FLOW)
  }, [clearRevealTimers, setAnalysisFlow])

  const resetAnalysisFlowAfterError = useCallback(() => {
    clearRevealTimers()
    const nextFlow = resolveAnalysisFlowAfterError()
    setAnalysisFlow(nextFlow)
  }, [clearRevealTimers, setAnalysisFlow])

  useEffect(() => {
    return () => clearRevealTimers()
  }, [clearRevealTimers])

  return {
    clearRevealTimers,
    requestRevealRecommendation,
    prepareNewAgentTurn,
    resetAnalysisFlowAfterError,
    workingFlow: WORKING_FLOW,
  }
}
