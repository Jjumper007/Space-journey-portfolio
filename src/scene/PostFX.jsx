import React from 'react'
import { NODES } from '../data/portfolioData.js'
import { useGameState, worldRef } from '../state/gameState.js'
import { PaintedCanvasComposer } from '../paint/PaintedCanvasComposer.jsx'

// Ticket 03: Custom WebGL2 Dual-Target MRT + Camera-Tracking Canvas Weave + Impasto Relief Pipeline
export function PostFX() {
  const { focusedNodeId } = useGameState()
  return (
    <PaintedCanvasComposer
      sanctuaryAnchors={NODES}
      focusedSanctuaryId={focusedNodeId}
      portalStateRef={worldRef}
    />
  )
}
