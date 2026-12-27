import React from 'react'
import { getSanctuaryDioramaYaw } from '../paint/sanctuaryFanMath.js'
import { PythonAiSanctuary } from '../paint/worlds/PythonAiSanctuary.jsx'
import { DataScienceSanctuary } from '../paint/worlds/DataScienceSanctuary.jsx'

export function DisciplineSanctuariesSlot({ node }) {
  if (!node) return null
  if (node.id === 'python-ai') {
    return <PythonAiSanctuary node={node} dioramaYaw={getSanctuaryDioramaYaw('python-ai')} />
  }
  if (node.id === 'data-science') {
    return <DataScienceSanctuary node={node} dioramaYaw={getSanctuaryDioramaYaw('data-science')} />
  }
  return null
}

export default DisciplineSanctuariesSlot
