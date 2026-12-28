// Pure deterministic 1D continuous scroll / touch-swipe timeline math across
// Entry Corridor -> Entry Portal -> Origins (Acts 1..3) -> One Thread -> Sanctuary Fan (Acts 1..3 each).
// Strictly monotonic in forward and reverse with zero DOM or Three.js dependencies.

import { TOUR_FAN_STOP_ORDER as ONE_THREAD_ANCHOR_ORDER } from '../paint/sanctuaryFanMath.js'
import { NODES } from '../data/portfolioData.js'

export const SCROLL_SPACER_VH = 2200

export const ENTRY_CORRIDOR_WEIGHT = 1.15
export const TRAVEL_WEIGHT = 1.0
export const SANCTUARY_ACT_WEIGHT = 0.42
export const SANCTUARY_ACTS_COUNT = 3
export const SANCTUARY_SPAN_WEIGHT = SANCTUARY_ACT_WEIGHT * SANCTUARY_ACTS_COUNT

function clamp01(value) {
  if (!Number.isFinite(value)) return 0
  return value < 0 ? 0 : value > 1 ? 1 : value
}

function buildTimelineSegments() {
  const anchorCount = ONE_THREAD_ANCHOR_ORDER.length
  const totalThreadLegs = Math.max(1, anchorCount - 1)
  const raw = []

  for (let k = 0; k < totalThreadLegs; k++) {
    const fromAnchorId = ONE_THREAD_ANCHOR_ORDER[k]
    const toAnchorId = ONE_THREAD_ANCHOR_ORDER[k + 1]
    const threadStart = k / totalThreadLegs
    const threadEnd = (k + 1) / totalThreadLegs

    // 1. Travel segment (Entry Corridor for k=0, One Thread leg for k>=1)
    raw.push({
      mode: 'travel',
      segmentId: k === 0 ? 'entry-corridor' : `${fromAnchorId}->${toAnchorId}`,
      fromAnchorId,
      toAnchorId,
      sanctuaryId: null,
      threadStart,
      threadEnd,
      weight: k === 0 ? ENTRY_CORRIDOR_WEIGHT : TRAVEL_WEIGHT,
    })

    // 2. Three-act Sanctuary Page segment anchored at toAnchorId
    raw.push({
      mode: 'sanctuary',
      segmentId: toAnchorId,
      fromAnchorId: toAnchorId,
      toAnchorId,
      sanctuaryId: toAnchorId,
      threadStart: threadEnd,
      threadEnd,
      weight: SANCTUARY_SPAN_WEIGHT,
    })
  }

  const totalWeight = raw.reduce((sum, seg) => sum + seg.weight, 0)
  let accum = 0

  return Object.freeze(
    raw.map((seg, idx) => {
      const start = idx === 0 ? 0 : accum / totalWeight
      accum += seg.weight
      const end = idx === raw.length - 1 ? 1 : accum / totalWeight
      return Object.freeze({
        segmentIndex: idx,
        mode: seg.mode,
        segmentId: seg.segmentId,
        fromAnchorId: seg.fromAnchorId,
        toAnchorId: seg.toAnchorId,
        sanctuaryId: seg.sanctuaryId,
        threadStart: seg.threadStart,
        threadEnd: seg.threadEnd,
        start,
        end,
      })
    })
  )
}

export const TIMELINE_SEGMENTS = buildTimelineSegments()

const SANCTUARY_BOUNDS_MAP = Object.freeze(
  Object.fromEntries(
    TIMELINE_SEGMENTS.filter((seg) => seg.mode === 'sanctuary').map((seg) => [
      seg.sanctuaryId,
      Object.freeze({
        start: seg.start,
        end: seg.end,
        actSpan: (seg.end - seg.start) / SANCTUARY_ACTS_COUNT,
      }),
    ])
  )
)

export const TIMELINE_ORIGINS_END = SANCTUARY_BOUNDS_MAP.origins?.end ?? 0.18

/**
 * Evaluates a normalized timeline progress t in [0, 1] into travel or 3-act Sanctuary state.
 */
export function evaluateScrollTimeline(t) {
  const ct = clamp01(t)

  let seg = TIMELINE_SEGMENTS[TIMELINE_SEGMENTS.length - 1]
  for (let i = 0; i < TIMELINE_SEGMENTS.length; i++) {
    const candidate = TIMELINE_SEGMENTS[i]
    if (ct < candidate.end || i === TIMELINE_SEGMENTS.length - 1) {
      seg = candidate
      break
    }
  }

  const span = Math.max(1e-9, seg.end - seg.start)
  const u = clamp01((ct - seg.start) / span)

  if (seg.mode === 'travel') {
    const threadProgress = seg.threadStart + (seg.threadEnd - seg.threadStart) * u
    return {
      t: ct,
      mode: 'travel',
      segmentIndex: seg.segmentIndex,
      segmentId: seg.segmentId,
      fromAnchorId: seg.fromAnchorId,
      toAnchorId: seg.toAnchorId,
      threadProgress,
      sanctuaryId: null,
      sanctuaryAct: 0,
      actLocalProgress: 0,
    }
  }

  const sanctuaryAct = Math.min(
    SANCTUARY_ACTS_COUNT - 1,
    Math.max(0, Math.floor(u * SANCTUARY_ACTS_COUNT))
  )

  return {
    t: ct,
    mode: 'sanctuary',
    segmentIndex: seg.segmentIndex,
    segmentId: seg.segmentId,
    fromAnchorId: seg.sanctuaryId,
    toAnchorId: seg.sanctuaryId,
    threadProgress: seg.threadStart,
    sanctuaryId: seg.sanctuaryId,
    sanctuaryAct,
    actLocalProgress: u,
  }
}

/**
 * Returns { start, end, actSpan } in normalized timeline coordinates [0, 1] for a Sanctuary, or null.
 */
export function getSanctuaryTimelineBounds(sanctuaryId) {
  const resolved = sanctuaryId === 'hub' ? 'entry-portal' : sanctuaryId
  return SANCTUARY_BOUNDS_MAP[resolved] || null
}

/**
 * Returns the normalized timeline center coordinate t in [0, 1] for a Sanctuary's act (0 | 1 | 2).
 */
export function getSanctuaryActTimelineCenter(sanctuaryId, actIndex = 0) {
  const resolved = sanctuaryId === 'hub' ? 'entry-portal' : sanctuaryId
  if (resolved === 'entry-portal') return 0
  const bounds = SANCTUARY_BOUNDS_MAP[resolved]
  if (!bounds) return 0
  const clampedAct = Math.max(0, Math.min(SANCTUARY_ACTS_COUNT - 1, Math.round(actIndex || 0)))
  return bounds.start + (clampedAct + 0.5) * bounds.actSpan
}

/**
 * Projects a raw One Thread curve progress threadT in [0, 1] onto its corresponding travel timeline t in [0, 1].
 */
export function threadProgressToTimeline(threadT) {
  const s = clamp01(threadT)
  if (s <= 0) return 0

  const travelSegments = TIMELINE_SEGMENTS.filter((seg) => seg.mode === 'travel')
  let seg = travelSegments[travelSegments.length - 1]
  for (let i = 0; i < travelSegments.length; i++) {
    const candidate = travelSegments[i]
    if (s <= candidate.threadEnd + 1e-9 || i === travelSegments.length - 1) {
      seg = candidate
      break
    }
  }

  const span = Math.max(1e-9, seg.threadEnd - seg.threadStart)
  const u = clamp01((s - seg.threadStart) / span)
  return seg.start + (seg.end - seg.start) * u
}

const NODE_TITLE_BY_ID = Object.fromEntries(NODES.map((node) => [node.id, node.title]))

export const CHAPTER_RAIL_STOPS = Object.freeze(
  ONE_THREAD_ANCHOR_ORDER.map((id, index) => {
    const numberLabel = String(index).padStart(2, '0')
    if (index === 0) {
      return Object.freeze({
        id: 'entry-portal',
        index: 0,
        numberLabel: '00',
        title: 'Threshold',
        scrollProgress: 0,
      })
    }
    return Object.freeze({
      id,
      index,
      numberLabel,
      title: NODE_TITLE_BY_ID[id] || id,
      scrollProgress: getSanctuaryActTimelineCenter(id, 0),
    })
  })
)

/**
 * Resolves the active chapter rail ID for any normalized scroll progress t in [0, 1].
 */
export function resolveActiveChapterId(t) {
  const ct = clamp01(t)
  const sample = evaluateScrollTimeline(ct)
  if (sample.mode === 'sanctuary') {
    return sample.sanctuaryId
  }
  if (sample.segmentId === 'entry-corridor') {
    return ct >= TIMELINE_SEGMENTS[0].end * 0.78 ? 'origins' : 'entry-portal'
  }
  const seg = TIMELINE_SEGMENTS[sample.segmentIndex]
  const mid = 0.5 * (seg.start + seg.end)
  return ct < mid ? sample.fromAnchorId : sample.toAnchorId
}
