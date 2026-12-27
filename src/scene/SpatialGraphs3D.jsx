import React from 'react'
import { PaintedSpatialGraphs3D } from '../paint/worlds/PaintedSpatialGraphs3D.jsx'

/**
 * Ticket 06: Pure Stroke Cloud painterly replacement for ValenHack and DataHelper
 * 3-stage interactive 20-node 3D project landscapes.
 * Eliminates legacy 64,000/72,000-point stardust buffers, smoked-glass PBR spheres,
 * and frosted crystal slabs while preserving full interactivity and crisp MRT `pass`
 * (`gAux.b = -1.0`) 20-node gallery billboard typography.
 */
export function SpatialGraphs3D() {
  return <PaintedSpatialGraphs3D />
}

export default SpatialGraphs3D
