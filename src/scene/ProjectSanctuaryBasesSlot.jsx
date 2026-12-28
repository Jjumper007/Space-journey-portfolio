import React from 'react'
import {
  AyaSanctuaryBase,
  DataHelperSanctuaryBase,
  ValenHackSanctuaryBase,
} from '../paint/worlds/PaintedProjectSanctuaries.jsx'

/**
 * Painted Stroke Cloud sanctuary bases & distant Sanctuary Fan horizon landmarks
 * for flagship project Sanctuaries (AYA, ValenHack & DataHelper).
 * Mounted inside SectorShell (<group position={node.position}>) so local dioramaYaw
 * aligns cleanly toward Origins without double-offsetting or double-rotating.
 */
export function ProjectSanctuaryBasesSlot({ node }) {
  if (!node) return null
  if (node.id === 'aya') {
    return <AyaSanctuaryBase node={node} />
  }
  if (node.id === 'valenhack') {
    return <ValenHackSanctuaryBase node={node} />
  }
  if (node.id === 'datahelper') {
    return <DataHelperSanctuaryBase node={node} />
  }
  return null
}

export default ProjectSanctuaryBasesSlot
