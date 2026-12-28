import React, { useEffect, useMemo, useRef, useState } from 'react'
import { NODES, TOUR_STOP_ORDER } from '../data/portfolioData.js'
import { clampSanctuaryAct } from '../data/sanctuaryPageContent.js'
import { useGameState, worldRef } from '../state/gameState.js'
import { POINTER_PLANE_MAX_PX } from '../state/pointerReactivity.js'
import { usePaintStyle } from '../paint/paintStyleStore.js'
import { getSanctuaryActTextZone } from '../paint/sanctuaryCameraChoreography.js'
import { DisciplineSanctuaryActs } from './DisciplineSanctuaryActs.jsx'
import { ProjectSanctuaryActs } from './ProjectSanctuaryActs.jsx'

const CROSSFADE_EXIT_MS = 420

const ZERO_PARALLAX_VARS = Object.freeze({
  '--headline-px': '0px',
  '--headline-py': '0px',
  '--emblem-px': '0px',
  '--emblem-py': '0px',
  '--prose-px': '0px',
  '--prose-py': '0px',
})

const PARALLAX_VAR_KEYS = Object.freeze(Object.keys(ZERO_PARALLAX_VARS))

function formatPxOffset(value, maxAbs) {
  if (!Number.isFinite(value)) return '0px'
  const clamped = Math.max(-maxAbs, Math.min(maxAbs, value))
  if (Math.abs(clamped) < 0.005) return '0px'
  return `${clamped.toFixed(2)}px`
}

export function computeSanctuaryParallaxVars(
  pointer,
  { prefersReducedMotion = false, isCoarsePointer = false } = {}
) {
  if (!pointer || pointer.suppressed || prefersReducedMotion || isCoarsePointer) {
    return ZERO_PARALLAX_VARS
  }
  return {
    '--headline-px': formatPxOffset(pointer.headlineX, POINTER_PLANE_MAX_PX.headline),
    '--headline-py': formatPxOffset(pointer.headlineY, POINTER_PLANE_MAX_PX.headline),
    '--emblem-px': formatPxOffset(pointer.emblemX, POINTER_PLANE_MAX_PX.emblem),
    '--emblem-py': formatPxOffset(pointer.emblemY, POINTER_PLANE_MAX_PX.emblem),
    '--prose-px': formatPxOffset(pointer.proseX, POINTER_PLANE_MAX_PX.prose),
    '--prose-py': formatPxOffset(pointer.proseY, POINTER_PLANE_MAX_PX.prose),
  }
}

function renderActView(actView) {
  if (!actView?.node) return null
  if (actView.node.kind === 'project') {
    return (
      <ProjectSanctuaryActs
        node={actView.node}
        actIndex={actView.actIndex}
        selectedRouteId={actView.selectedRouteId}
        selectedDataModeId={actView.selectedDataModeId}
        selectedAyaCaseId={actView.selectedAyaCaseId}
      />
    )
  }
  return (
    <DisciplineSanctuaryActs
      node={actView.node}
      actIndex={actView.actIndex}
      robotQuestionIdx={actView.robotQuestionIdx}
    />
  )
}

export function SanctuaryPage() {
  const {
    focusedNodeId,
    sanctuaryAct,
    projectStage,
    selectedRouteId,
    selectedDataModeId,
    selectedAyaCaseId,
    robotQuestionIdx,
  } = useGameState()
  const { styleId } = usePaintStyle()

  const node = useMemo(
    () => NODES.find((item) => item.id === focusedNodeId) || null,
    [focusedNodeId]
  )

  const rawAct = node
    ? node.kind === 'project'
      ? typeof sanctuaryAct === 'number'
        ? sanctuaryAct
        : projectStage
      : sanctuaryAct
    : 0
  const actIndex = clampSanctuaryAct(rawAct)
  const textZone = node ? getSanctuaryActTextZone(node.id, actIndex) : 'left'

  const sectionRef = useRef(null)
  const prevViewRef = useRef(null)
  const [exitingView, setExitingView] = useState(null)

  useEffect(() => {
    if (!node) {
      prevViewRef.current = null
      setExitingView(null)
      return undefined
    }

    const nextView = {
      node,
      actIndex,
      textZone,
      selectedRouteId,
      selectedDataModeId,
      selectedAyaCaseId,
      robotQuestionIdx,
    }

    const prev = prevViewRef.current
    let timerId = null

    if (prev && (prev.node.id !== node.id || prev.actIndex !== actIndex)) {
      setExitingView(prev)
      timerId = window.setTimeout(() => {
        setExitingView(null)
      }, CROSSFADE_EXIT_MS)
    }

    prevViewRef.current = nextView
    return () => {
      if (timerId !== null) {
        window.clearTimeout(timerId)
      }
    }
  }, [node, actIndex, textZone])

  useEffect(() => {
    if (prevViewRef.current && node && prevViewRef.current.node.id === node.id) {
      prevViewRef.current = {
        ...prevViewRef.current,
        selectedRouteId,
        selectedDataModeId,
        selectedAyaCaseId,
        robotQuestionIdx,
      }
    }
  }, [node, selectedRouteId, selectedDataModeId, selectedAyaCaseId, robotQuestionIdx])

  useEffect(() => {
    if (!node || typeof window === 'undefined') return undefined

    const reduceQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)') || null
    const coarseQuery = window.matchMedia?.('(pointer: coarse)') || null
    const lastWritten = {}
    let rafId = 0

    const applyVars = () => {
      const el = sectionRef.current
      if (!el) return
      const vars = computeSanctuaryParallaxVars(worldRef.pointer, {
        prefersReducedMotion: Boolean(reduceQuery?.matches),
        isCoarsePointer: Boolean(coarseQuery?.matches),
      })
      for (let i = 0; i < PARALLAX_VAR_KEYS.length; i++) {
        const key = PARALLAX_VAR_KEYS[i]
        const nextVal = vars[key]
        if (lastWritten[key] !== nextVal) {
          el.style.setProperty(key, nextVal)
          lastWritten[key] = nextVal
        }
      }
    }

    const tick = () => {
      applyVars()
      rafId = window.requestAnimationFrame(tick)
    }

    applyVars()
    rafId = window.requestAnimationFrame(tick)

    return () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId)
      }
      const el = sectionRef.current
      if (el) {
        for (let i = 0; i < PARALLAX_VAR_KEYS.length; i++) {
          el.style.setProperty(PARALLAX_VAR_KEYS[i], '0px')
        }
      }
    }
  }, [node])

  if (!node) return null

  const finalTourSanctuaryId = TOUR_STOP_ORDER[TOUR_STOP_ORDER.length - 1]
  const showScrollCue = !(node.id === finalTourSanctuaryId && actIndex === 2)
  const activeView = {
    node,
    actIndex,
    textZone,
    selectedRouteId,
    selectedDataModeId,
    selectedAyaCaseId,
    robotQuestionIdx,
  }

  return (
    <section
      ref={sectionRef}
      className="sanctuary-page"
      aria-label={`${node.title} Sanctuary Page`}
      data-sanctuary={node.id}
      data-kind={node.kind}
      data-act={actIndex}
      data-zone={textZone}
      data-paint-style={styleId}
    >
      {exitingView && (
        <div
          key={`exiting-${exitingView.node.id}-act-${exitingView.actIndex}`}
          className="sanctuary-focal is-exiting"
          data-zone={exitingView.textZone}
          aria-hidden="true"
        >
          {renderActView(exitingView)}
        </div>
      )}

      <div
        key={`${node.id}-act-${actIndex}`}
        className="sanctuary-focal"
        data-zone={textZone}
      >
        {renderActView(activeView)}
      </div>

      {showScrollCue && (
        <div className="sanctuary-scroll-cue" aria-hidden="true">
          Scroll
        </div>
      )}
    </section>
  )
}
