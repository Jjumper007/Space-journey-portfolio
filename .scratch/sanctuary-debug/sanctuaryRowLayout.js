import { NODES } from '../../src/data/portfolioData.js'

// Keep row well inside -Z space so Entry Corridor (+Z) portal/atmosphere rules never interfere
export const ROW_Z = -320
export const ROW_Y = 0
export const DEFAULT_ROW_SPACING = 82

export const SANCTUARY_ROW_ORDER = Object.freeze([
  'origins',
  'tech',
  'python-ai',
  'aya',
  'data-science',
  'valenhack',
  'datahelper',
])

// Ideal front-facing inspection offsets per Sanctuary (relative to its row anchor)
const INSPECT_FRAMING = Object.freeze({
  origins: {
    cameraOffset: [0, 6.8, 48],
    targetOffset: [0, 1.8, 0],
  },
  tech: {
    cameraOffset: [-2.4, 6.2, 34],
    targetOffset: [0.4, 2.4, 0],
  },
  'python-ai': {
    cameraOffset: [0, 4.8, 27],
    targetOffset: [0, 1.5, 0],
  },
  aya: {
    cameraOffset: [-2.8, 6.4, 34],
    targetOffset: [0, 2.2, 0.2],
  },
  'data-science': {
    cameraOffset: [3.2, 11.2, 46],
    targetOffset: [0, 3.6, 0],
  },
  valenhack: {
    cameraOffset: [3.8, 5.2, 40],
    targetOffset: [5.4, 2.0, -5.0],
  },
  datahelper: {
    cameraOffset: [2.2, 5.2, 40],
    targetOffset: [4.2, 1.8, -2.5],
  },
})

export function buildSanctuaryRow(spacing = DEFAULT_ROW_SPACING) {
  const nodeById = Object.fromEntries(NODES.map((n) => [n.id, n]))
  const ids = SANCTUARY_ROW_ORDER.filter((id) => Boolean(nodeById[id]))
  const count = ids.length
  const mid = (count - 1) * 0.5

  return ids.map((id, index) => {
    const base = nodeById[id]
    const x = Number(((index - mid) * spacing).toFixed(2))
    const position = [x, ROW_Y, ROW_Z]
    const framing = INSPECT_FRAMING[id] || {
      cameraOffset: [0, 6, 30],
      targetOffset: [0, 1, 0],
    }

    return {
      ...base,
      rowIndex: index,
      position,
      dioramaYaw: 0,
      inspectCameraPos: [
        position[0] + framing.cameraOffset[0],
        position[1] + framing.cameraOffset[1],
        position[2] + framing.cameraOffset[2],
      ],
      inspectTarget: [
        position[0] + framing.targetOffset[0],
        position[1] + framing.targetOffset[1],
        position[2] + framing.targetOffset[2],
      ],
    }
  })
}

export function getOverviewCameraFraming(spacing = DEFAULT_ROW_SPACING, count = SANCTUARY_ROW_ORDER.length) {
  const totalSpan = Math.max(120, (count - 1) * spacing + 64)
  const distZ = Math.min(460, Math.max(180, totalSpan * 0.78))
  const elevY = Math.max(48, totalSpan * 0.17)
  return {
    cameraPos: [0, elevY, ROW_Z + distZ],
    target: [0, 0, ROW_Z],
  }
}
