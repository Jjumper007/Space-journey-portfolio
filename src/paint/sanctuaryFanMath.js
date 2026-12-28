// Pure deterministic spatial math for the forward -Z Sanctuary Fan topology,
// unobstructed Celestial Body sightlines, front-facing diorama orientations,
// non-crossing One Thread branches, guided tour spline, and HUD minimap framing.

export const ENTRY_PORTAL_ANCHOR = Object.freeze({
  id: 'entry-portal',
  position: Object.freeze([0, 0, 0]),
  ringRadius: 13.6,
  startPosition: Object.freeze([0, 1.4, 36]),
  introCameraPos: Object.freeze([0, 2.2, 46]),
  introCameraTarget: Object.freeze([0, 0.4, 0]),
})

export const ORIGINS_ANCHOR = Object.freeze({
  id: 'origins',
  position: Object.freeze([0, 0, -56]),
  arrivalPosition: Object.freeze([0, 1.2, -20.5]),
  radius: 6.4,
  boundingRadius: 12.0,
  islandRadius: 15.2,
  interactRadius: 40,
  dioramaOffsetY: -4.4,
})

// Continuous panoramic -Z fan order sweeping monotonically right (+X) -> center (-Z) -> left (-X)
// with Technical Journey ('tech') as the Recommended first downstream branch and AYA + Data Science
// placed right after the introductory chapters.
export const SANCTUARY_FAN_ORDER = Object.freeze([
  'tech',
  'python-ai',
  'aya',
  'data-science',
  'valenhack',
  'datahelper',
])

export const TOUR_FAN_STOP_ORDER = Object.freeze([
  'entry-portal',
  'origins',
  ...SANCTUARY_FAN_ORDER,
])

export const PAINTED_SKY_DOME_RADIUS = 720
export const FREE_FLIGHT_ORBIT_RADIUS = 450
export const CAMERA_FAR_CLIP = 1600

// Deep non-occluded Celestial Bodies framing the sky behind the expanded 6-stop Sanctuary Fan
export const CELESTIAL_BODIES = Object.freeze({
  originsRingedWorld: Object.freeze({
    id: 'origins-ringed-world',
    worldPosition: Object.freeze([-64, 152, -488]),
    // Local offset inside OriginsDiorama (<group position={[0, -4.4, 0]}> under Origins [0, 0, -56])
    localToOriginsRoot: Object.freeze([
      -64 - ORIGINS_ANCHOR.position[0],
      152 - (ORIGINS_ANCHOR.position[1] + ORIGINS_ANCHOR.dioramaOffsetY),
      -488 - ORIGINS_ANCHOR.position[2],
    ]),
    radius: 62,
    ringInnerRadius: 78,
    ringOuterRadius: 132,
    ringRotation: Object.freeze([1.28, -0.22, 0.38]),
  }),
  bandedGiant: Object.freeze({
    id: 'banded-giant',
    worldPosition: Object.freeze([338, 164, -488]),
    radius: 58,
    coronaSize: 212,
  }),
})

// Raw Sanctuary specs in the expanded forward -Z 6-stop Sanctuary Fan (~±52.6° arc, >= 117u pairwise clearance, zero Sanctuaries on +Z)
const RAW_SANCTUARY_SPECS = Object.freeze([
  {
    id: 'origins',
    position: ORIGINS_ANCHOR.position,
    radius: ORIGINS_ANCHOR.radius,
    boundingRadius: ORIGINS_ANCHOR.boundingRadius,
    interactRadius: ORIGINS_ANCHOR.interactRadius,
    arrivalPosition: ORIGINS_ANCHOR.arrivalPosition,
    approachOrigin: ENTRY_PORTAL_ANCHOR.position,
    lateralBowRad: 0,
    isDownstream: false,
  },
  {
    id: 'tech',
    position: Object.freeze([245, -14, -243]),
    radius: 7.0,
    boundingRadius: 12.0,
    interactRadius: 36,
    approachOrigin: ORIGINS_ANCHOR.position,
    lateralBowRad: 0.05,
    isDownstream: true,
  },
  {
    id: 'python-ai',
    position: Object.freeze([163, 20, -320]),
    radius: 6.6,
    boundingRadius: 11.5,
    interactRadius: 36,
    approachOrigin: ORIGINS_ANCHOR.position,
    lateralBowRad: 0.032,
    isDownstream: true,
  },
  {
    id: 'aya',
    position: Object.freeze([57, -16, -363]),
    radius: 8.2,
    boundingRadius: 12.5,
    interactRadius: 40,
    approachOrigin: ORIGINS_ANCHOR.position,
    lateralBowRad: 0.012,
    isDownstream: true,
  },
  {
    id: 'data-science',
    position: Object.freeze([-57, 16, -363]),
    radius: 7.4,
    boundingRadius: 12.5,
    interactRadius: 38,
    approachOrigin: ORIGINS_ANCHOR.position,
    lateralBowRad: -0.012,
    isDownstream: true,
  },
  {
    id: 'valenhack',
    position: Object.freeze([-163, -15, -320]),
    radius: 8.5,
    boundingRadius: 12.5,
    interactRadius: 42,
    approachOrigin: ORIGINS_ANCHOR.position,
    lateralBowRad: -0.032,
    isDownstream: true,
  },
  {
    id: 'datahelper',
    position: Object.freeze([-245, 18, -243]),
    radius: 8.5,
    boundingRadius: 12.5,
    interactRadius: 42,
    approachOrigin: ORIGINS_ANCHOR.position,
    lateralBowRad: -0.05,
    isDownstream: true,
  },
])

export function vecSub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
}

export function vecAdd(a, b) {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}

export function vecScale(v, s) {
  return [v[0] * s, v[1] * s, v[2] * s]
}

export function vecDot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

export function vecLength(v) {
  return Math.hypot(v[0], v[1], v[2])
}

export function vecDistance(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
}

export function vecNormalize(v) {
  const len = vecLength(v)
  if (len < 1e-8) return [0, 0, 1]
  return [v[0] / len, v[1] / len, v[2] / len]
}

/**
 * Computes the horizontal unit vector pointing FROM a Sanctuary's center TOWARD its
 * natural approach origin (Entry Portal for Origins; Origins for all downstream Sanctuaries).
 * This defines both the diorama front face (+Z in local space) and natural approach standoff.
 */
export function computeApproachDirection(position, approachOrigin = ORIGINS_ANCHOR.position) {
  const dx = approachOrigin[0] - position[0]
  const dz = approachOrigin[2] - position[2]
  const horiz = Math.hypot(dx, dz)
  if (horiz < 1e-6) return [0, 0, 1]
  return [dx / horiz, 0, dz / horiz]
}

/**
 * Computes the Y-axis rotation (radians) so a diorama whose local front face is +Z
 * points directly along computeApproachDirection(position, approachOrigin).
 */
export function computeDioramaYaw(position, approachOrigin = ORIGINS_ANCHOR.position) {
  const [ax, , az] = computeApproachDirection(position, approachOrigin)
  return Math.atan2(ax, az)
}

/**
 * Transforms a local offset [lx, ly, lz] in a Sanctuary's front-facing coordinate frame
 * (where +Z points toward Origins/visitor, +X is viewer-left / diorama-right, +Y is up)
 * into world coordinates.
 */
export function computeLocalToWorldPoint(center, yawRad, localOffset) {
  const c = Math.cos(yawRad)
  const s = Math.sin(yawRad)
  const [lx, ly, lz] = localOffset
  return [
    center[0] + lx * c + lz * s,
    center[1] + ly,
    center[2] - lx * s + lz * c,
  ]
}

/**
 * Computes the natural front-facing arrival standoff point for a Sanctuary.
 * Replaces the legacy radial `center.negate().normalize()` assumption.
 */
export function computeSanctuaryArrivalPosition(
  nodeOrSpec,
  standoffMargin = 17.5,
  yOffset = 2.2
) {
  if (nodeOrSpec && Array.isArray(nodeOrSpec.arrivalPosition)) {
    return [...nodeOrSpec.arrivalPosition]
  }
  const id = nodeOrSpec?.id
  if (id === 'origins') {
    return [...ORIGINS_ANCHOR.arrivalPosition]
  }
  const pos = nodeOrSpec.position
  const approachOrigin =
    nodeOrSpec.approachOrigin ||
    (id === 'origins' ? ENTRY_PORTAL_ANCHOR.position : ORIGINS_ANCHOR.position)
  const dir = computeApproachDirection(pos, approachOrigin)
  const standoffDist = (nodeOrSpec.radius || 7) + standoffMargin
  return [
    pos[0] + dir[0] * standoffDist,
    pos[1] + yOffset,
    pos[2] + dir[2] * standoffDist,
  ]
}

/**
 * Computes azimuth (0 = straight -Z, + = right/+X, - = left/-X) and elevation from an observer.
 */
export function computeHorizontalBearings(observer, target) {
  const dx = target[0] - observer[0]
  const dy = target[1] - observer[1]
  const dz = target[2] - observer[2]
  const horizontalDist = Math.hypot(dx, dz)
  const distance = Math.hypot(dx, dy, dz)
  const azimuthRad = Math.atan2(dx, -dz)
  const elevationRad = Math.atan2(dy, Math.max(horizontalDist, 1e-6))
  return {
    azimuthRad,
    azimuthDeg: (azimuthRad * 180) / Math.PI,
    elevationRad,
    elevationDeg: (elevationRad * 180) / Math.PI,
    horizontalDist,
    distance,
  }
}

/**
 * Builds non-crossing, non-overshooting One Thread waypoints from Origins [0, 0, -56]
 * directly to a downstream Sanctuary's exact center.
 */
export function buildOneThreadWaypoints(endPos, lateralBowRad = 0) {
  const start = ORIGINS_ANCHOR.position
  const dx = endPos[0] - start[0]
  const dy = endPos[1] - start[1]
  const dz = endPos[2] - start[2]
  const horizR = Math.hypot(dx, dz)
  const baseAz = Math.atan2(dx, -dz)

  const makePoint = (frac, bowWeight, yLift) => {
    const r = horizR * frac
    const az = baseAz + lateralBowRad * bowWeight
    return [
      Number((start[0] + Math.sin(az) * r).toFixed(3)),
      Number((start[1] + dy * frac + yLift).toFixed(3)),
      Number((start[2] - Math.cos(az) * r).toFixed(3)),
    ]
  }

  return [
    [...start],
    makePoint(0.34, 0.72, -1.2),
    makePoint(0.68, 0.55, -0.6),
    [...endPos],
  ]
}

// Assemble frozen Sanctuary Fan layout dictionary keyed by sanctuary ID
export const SANCTUARY_FAN_LAYOUT = Object.freeze(
  Object.fromEntries(
    RAW_SANCTUARY_SPECS.map((spec) => {
      const approachDir = computeApproachDirection(spec.position, spec.approachOrigin)
      const dioramaYaw = computeDioramaYaw(spec.position, spec.approachOrigin)
      const arrivalPosition = computeSanctuaryArrivalPosition(spec)
      const bearingsFromOrigins = spec.isDownstream
        ? computeHorizontalBearings(ORIGINS_ANCHOR.position, spec.position)
        : computeHorizontalBearings(ENTRY_PORTAL_ANCHOR.position, spec.position)
      const threadWaypoints = spec.isDownstream
        ? buildOneThreadWaypoints(spec.position, spec.lateralBowRad)
        : null

      return [
        spec.id,
        Object.freeze({
          id: spec.id,
          position: Object.freeze([...spec.position]),
          radius: spec.radius,
          boundingRadius: spec.boundingRadius,
          interactRadius: spec.interactRadius,
          isDownstream: spec.isDownstream,
          approachOrigin: Object.freeze([...spec.approachOrigin]),
          approachDir: Object.freeze(approachDir),
          dioramaYaw,
          arrivalPosition: Object.freeze(arrivalPosition),
          azimuthRad: bearingsFromOrigins.azimuthRad,
          azimuthDeg: bearingsFromOrigins.azimuthDeg,
          elevationRad: bearingsFromOrigins.elevationRad,
          elevationDeg: bearingsFromOrigins.elevationDeg,
          distanceFromOrigins: bearingsFromOrigins.distance,
          threadWaypoints: threadWaypoints
            ? Object.freeze(threadWaypoints.map((p) => Object.freeze(p)))
            : null,
        }),
      ]
    })
  )
)

/**
 * Helper to look up approach standoff direction for any node object (with fallback to Origins).
 */
export function getSanctuaryApproachDir(node) {
  if (!node) return [0, 0, 1]
  const spec = SANCTUARY_FAN_LAYOUT[node.id]
  if (spec) return [...spec.approachDir]
  const origin = node.id === 'origins' ? ENTRY_PORTAL_ANCHOR.position : ORIGINS_ANCHOR.position
  return computeApproachDirection(node.position, origin)
}

/**
 * Helper to look up diorama front-facing yaw for any node id.
 */
export function getSanctuaryDioramaYaw(nodeId) {
  return SANCTUARY_FAN_LAYOUT[nodeId]?.dioramaYaw ?? 0
}

/**
 * Builds the continuous guided tour spline control points:
 * Entry Portal start -> inline through [0, 0, 0] -> Origins arrival -> graceful sweep
 * monotonically across the 5 downstream Sanctuaries in the -Z Sanctuary Fan.
 */
export function buildTourSplineControlPoints() {
  const stopArrivals = [
    [...ENTRY_PORTAL_ANCHOR.startPosition],
    ...TOUR_FAN_STOP_ORDER.slice(1).map((id) => [...SANCTUARY_FAN_LAYOUT[id].arrivalPosition]),
  ]

  const controlPoints = []

  for (let i = 0; i < stopArrivals.length; i++) {
    controlPoints.push(stopArrivals[i])
    if (i >= stopArrivals.length - 1) break

    if (i === 0) {
      // Segment 0 -> 1: strictly inline along X = 0 through the exact Entry Portal center [0, 0, 0]
      controlPoints.push([0, 0.9, 14])
      controlPoints.push([0, 0.4, 0])
      controlPoints.push([0, 0.9, -10])
    } else if (i === 1) {
      // Segment 1 -> 2: graceful right-flank departure around Origins (clearing Origins island R = 15.2)
      // heading smoothly toward Technical Journey's expanded front-facing arrival standoff.
      controlPoints.push([38, 0.6, -54])
      controlPoints.push([126, -5.2, -138])
    } else {
      // Segments 2 -> 3 -> 4 -> 5 -> 6: smooth panoramic inner-arc sweep across the -Z Sanctuary Fan
      const a = stopArrivals[i]
      const b = stopArrivals[i + 1]
      const orig = ORIGINS_ANCHOR.position
      const midX = (a[0] + b[0]) * 0.5
      const midY = (a[1] + b[1]) * 0.5 + 1.8
      const midZ = (a[2] + b[2]) * 0.5

      // Gently pull the midpoint slightly toward Origins' inner fan arc so the path hugs
      // the front-facing panoramic curve and stays well clear of sanctuary cores.
      const toMidX = midX - orig[0]
      const toMidZ = midZ - orig[2]
      const rMid = Math.hypot(toMidX, toMidZ)
      const pull = rMid > 1e-3 ? 0.94 : 1.0
      controlPoints.push([
        Number((orig[0] + toMidX * pull).toFixed(3)),
        Number(midY.toFixed(3)),
        Number((orig[2] + toMidZ * pull).toFixed(3)),
      ])
    }
  }

  return { stopArrivals, controlPoints }
}

/**
 * Builds the single continuous main flight waypoint sequence across Entry Corridor,
 * Entry Portal, Origins, and the entire 6-stop Sanctuary Fan, plus a 24u outgoing
 * tangent tail past the final Sanctuary so curve tangents never degenerate.
 */
export function buildMainFlightWaypoints() {
  const round3 = (n) => Number(n.toFixed(3))
  const orig = ORIGINS_ANCHOR.position

  const waypoints = [
    // Entry Corridor & Entry Portal strictly inline along X = 0
    [...ENTRY_PORTAL_ANCHOR.startPosition], // 0: entry-portal / hub
    [0, 0.9, 14.0], // 1
    [0, 0.4, 0.0], // 2: Entry Portal center
    [0, 0.9, -10.5], // 3
    [...SANCTUARY_FAN_LAYOUT.origins.arrivalPosition], // 4: origins arrival berth

    // Origins -> Technical Journey right-flank sweep (>= 28u clear of Origins [0, 0, -56])
    [24.0, 1.8, -32.0], // 5
    [52.0, 0.5, -66.0], // 6
    [136.0, -6.8, -148.0], // 7
    [...SANCTUARY_FAN_LAYOUT.tech.arrivalPosition], // 8: tech
  ]

  const stopWaypointIndices = {
    'entry-portal': 0,
    hub: 0,
    origins: 4,
    tech: 8,
  }

  // Downstream Sanctuary Fan inner-arc legs (tech -> python-ai -> aya -> data-science -> valenhack -> datahelper)
  for (let i = 0; i < SANCTUARY_FAN_ORDER.length - 1; i++) {
    const idA = SANCTUARY_FAN_ORDER[i]
    const idB = SANCTUARY_FAN_ORDER[i + 1]
    const a = SANCTUARY_FAN_LAYOUT[idA].arrivalPosition
    const b = SANCTUARY_FAN_LAYOUT[idB].arrivalPosition

    const midX = (a[0] + b[0]) * 0.5
    const midY = (a[1] + b[1]) * 0.5 + 3.2
    const midZ = (a[2] + b[2]) * 0.5
    const toMidX = midX - orig[0]
    const toMidZ = midZ - orig[2]
    const pull = 0.9

    waypoints.push([
      round3(orig[0] + toMidX * pull),
      round3(midY),
      round3(orig[2] + toMidZ * pull),
    ])

    waypoints.push([...b])
    stopWaypointIndices[idB] = waypoints.length - 1
  }

  // 24u outgoing tangent tail past the final Sanctuary (datahelper)
  const lastId = SANCTUARY_FAN_ORDER[SANCTUARY_FAN_ORDER.length - 1]
  const lastSpec = SANCTUARY_FAN_LAYOUT[lastId]
  const lastPt = waypoints[waypoints.length - 1]
  const prevPt = waypoints[waypoints.length - 2]
  let tailDir = vecNormalize(vecSub(lastPt, prevPt))
  const towardOrigDot = vecDot(tailDir, lastSpec.approachDir)
  if (towardOrigDot < 0.08) {
    tailDir = vecNormalize(
      vecAdd(tailDir, vecScale(lastSpec.approachDir, 0.08 - towardOrigDot))
    )
  }
  const tailPt = vecAdd(lastPt, vecScale(tailDir, 24.0)).map(round3)
  waypoints.push(tailPt)

  return {
    waypoints,
    stopWaypointIndices,
  }
}

/**
 * Angle (radians) between rays (observer -> pointA) and (observer -> pointB).
 */
export function computeAngularSeparationRad(observer, pointA, pointB) {
  const va = vecNormalize(vecSub(pointA, observer))
  const vb = vecNormalize(vecSub(pointB, observer))
  const dot = Math.max(-1, Math.min(1, vecDot(va, vb)))
  return Math.acos(dot)
}

/**
 * Tests whether an occluder sphere (closer to observer than target) intersects the
 * angular sightline cone of a distant Celestial Body sphere.
 */
export function doesSphereIntersectSightlineCone(
  observer,
  targetCenter,
  targetRadius,
  occluderCenter,
  occluderRadius
) {
  const dTarget = vecDistance(observer, targetCenter)
  const dOcc = vecDistance(observer, occluderCenter)
  if (dOcc <= 1e-4 || dTarget <= 1e-4) return false
  // Only objects strictly in front of (or overlapping depth with) the target can occlude it
  if (dOcc - occluderRadius > dTarget + targetRadius) return false

  const targetHalfAngle = Math.asin(Math.min(1, targetRadius / dTarget))
  const occHalfAngle = Math.asin(Math.min(1, occluderRadius / dOcc))
  const sep = computeAngularSeparationRad(observer, targetCenter, occluderCenter)
  return sep < targetHalfAngle + occHalfAngle
}

/**
 * Tests whether any sample along a 3D line segment (e.g., a One Thread branch segment)
 * enters the sightline cone of a distant Celestial Body.
 */
export function doesSegmentIntersectSightlineCone(
  observer,
  targetCenter,
  targetRadius,
  segStart,
  segEnd,
  tubeRadius = 0.6,
  samples = 24,
  minObserverClearance = 4.0
) {
  for (let i = 0; i <= samples; i++) {
    const t = i / samples
    const p = [
      segStart[0] + (segEnd[0] - segStart[0]) * t,
      segStart[1] + (segEnd[1] - segStart[1]) * t,
      segStart[2] + (segEnd[2] - segStart[2]) * t,
    ]
    if (vecDistance(observer, p) < minObserverClearance) continue
    if (doesSphereIntersectSightlineCone(observer, targetCenter, targetRadius, p, tubeRadius)) {
      return true
    }
  }
  return false
}

/**
 * Proper 2D segment-segment intersection test on the XZ plane (returns true if segments
 * cross or touch at an interior point).
 */
export function segmentsIntersect2DXZ(a1, a2, b1, b2, eps = 1e-6) {
  const cross = (o, p, q) => (p[0] - o[0]) * (q[2] - o[2]) - (p[2] - o[2]) * (q[0] - o[0])
  const d1 = cross(a1, a2, b1)
  const d2 = cross(a1, a2, b2)
  const d3 = cross(b1, b2, a1)
  const d4 = cross(b1, b2, a2)

  if (((d1 > eps && d2 < -eps) || (d1 < -eps && d2 > eps)) &&
      ((d3 > eps && d4 < -eps) || (d3 < -eps && d4 > eps))) {
    return true
  }

  const onSeg = (p, q, r) =>
    Math.min(p[0], r[0]) - eps <= q[0] &&
    q[0] <= Math.max(p[0], r[0]) + eps &&
    Math.min(p[2], r[2]) - eps <= q[2] &&
    q[2] <= Math.max(p[2], r[2]) + eps

  if (Math.abs(d1) <= eps && onSeg(a1, b1, a2)) return true
  if (Math.abs(d2) <= eps && onSeg(a1, b2, a2)) return true
  if (Math.abs(d3) <= eps && onSeg(b1, a1, b2)) return true
  if (Math.abs(d4) <= eps && onSeg(b1, a2, b2)) return true
  return false
}

/**
 * Deterministic top-down XZ projection for the HUD constellation minimap.
 * Maps the expanded forward -Z Sanctuary Fan (x in [-224, 224], z in [-344, 52]) cleanly inside
 * [pad, mapW - pad] x [pad, mapH - pad] with Entry Portal near bottom-center, Origins
 * above it, and all five downstream Sanctuaries fanning cleanly across the upper arc.
 */
export function projectFanToMinimap(x, z, mapW = 168, mapH = 128, pad = 14) {
  const minX = -280
  const maxX = 280
  const minZ = -392
  const maxZ = 52

  const u = (x - minX) / (maxX - minX)
  const v = (z - minZ) / (maxZ - minZ)

  return {
    x: pad + u * (mapW - pad * 2),
    y: pad + v * (mapH - pad * 2),
  }
}

/**
 * Builds an SVG cubic Bezier path for a downstream Sanctuary's One Thread branch on the minimap,
 * derived directly from its canonical 4-point threadWaypoints.
 */
export function buildMinimapBranchPath(sanctuaryId, mapW = 168, mapH = 128) {
  const spec = SANCTUARY_FAN_LAYOUT[sanctuaryId]
  if (!spec || !spec.threadWaypoints || spec.threadWaypoints.length < 2) return null
  const pts = spec.threadWaypoints.map((wp) => projectFanToMinimap(wp[0], wp[2], mapW, mapH))
  if (pts.length >= 4) {
    return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)} C ${pts[1].x.toFixed(1)} ${pts[1].y.toFixed(1)}, ${pts[2].x.toFixed(1)} ${pts[2].y.toFixed(1)}, ${pts[3].x.toFixed(1)} ${pts[3].y.toFixed(1)}`
  }
  const end = pts[pts.length - 1]
  return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)} L ${end.x.toFixed(1)} ${end.y.toFixed(1)}`
}

/**
 * Returns true when the camera is on the +Z Entry Corridor side and the Entry Portal
 * aperture is still sealed (zero leakage of inner-universe Sanctuaries).
 */
export function isSealedBehindEntryPortal(cameraZ, apertureRadius) {
  return cameraZ > 0.25 && apertureRadius <= 0.08
}

/**
 * Builds deterministic camera shot presets (S01-S05) locked to the Sanctuary Fan layout
 * and each Sanctuary's front-facing diorama yaw.
 */
export function buildFanShotPresets() {
  const tech = SANCTUARY_FAN_LAYOUT.tech
  const ds = SANCTUARY_FAN_LAYOUT['data-science']
  const vh = SANCTUARY_FAN_LAYOUT.valenhack

  const round3 = (v) => v.map((n) => Number(n.toFixed(2)))

  // S01: Sculptural Sanctuary (Technical Journey hero Refractive Arch + reeds + Glider lower-left)
  const s01Cam = computeLocalToWorldPoint(tech.position, tech.dioramaYaw, [-2.2, 4.4, 24.4])
  const s01Target = computeLocalToWorldPoint(tech.position, tech.dioramaYaw, [0.2, 2.2, 0.0])
  const s01Ship = computeLocalToWorldPoint(tech.position, tech.dioramaYaw, [-2.9, 1.65, 12.8])
  const s01ShipLook = computeLocalToWorldPoint(tech.position, tech.dioramaYaw, [0.4, 2.5, 0.0])

  // S03: Data Science Wildfire Topographic Forest + Glider banked lower-right
  const s03Cam = computeLocalToWorldPoint(ds.position, ds.dioramaYaw, [1.8, 7.6, 26.8])
  const s03Target = computeLocalToWorldPoint(ds.position, ds.dioramaYaw, [-0.2, 1.9, 0.0])
  const s03Ship = computeLocalToWorldPoint(ds.position, ds.dioramaYaw, [3.2, 3.35, 13.6])
  const s03ShipLook = computeLocalToWorldPoint(ds.position, ds.dioramaYaw, [-0.5, 2.1, -0.8])

  // S04: Docked 3-Stage Interactive ~20-Node Project View (ValenHack Stage 2 interactive route map)
  const s04Cam = computeLocalToWorldPoint(vh.position, vh.dioramaYaw, [-1.5, 2.4, 30.8])
  const s04Target = computeLocalToWorldPoint(vh.position, vh.dioramaYaw, [2.8, -0.2, 0.0])
  const s04Ship = computeLocalToWorldPoint(vh.position, vh.dioramaYaw, [-9.0, -2.0, 42.0])
  const s04ShipLook = computeLocalToWorldPoint(vh.position, vh.dioramaYaw, [0.0, 0.0, 0.0])

  return {
    S01: {
      id: 'S01',
      cameraPos: round3(s01Cam),
      cameraTarget: round3(s01Target),
      shipPos: round3(s01Ship),
      shipLookAt: round3(s01ShipLook),
      fov: 42,
      cameraMode: 'third',
      focusedNodeId: null,
      projectStage: 0,
      selectedRouteId: 'tributos',
      awakened: { origins: 1.0, tech: 1.0 },
      pulseActive: false,
      motionIntensity: 0.24,
      navigationPhase: 'open-exploration',
      openExplorationUnlocked: true,
      portalAperture: 1,
      portalCrossingProgress: 1,
    },
    S02: {
      id: 'S02',
      cameraPos: [0, 0.35, 34.8],
      cameraTarget: [0, 0, 0],
      shipPos: [8, -14.0, 26],
      shipLookAt: [0, 0, 0],
      fov: 43,
      cameraMode: 'first',
      focusedNodeId: null,
      projectStage: 0,
      selectedRouteId: 'tributos',
      awakened: { origins: 0.85, tech: 0.72, 'data-science': 0.65 },
      pulseActive: false,
      motionIntensity: 0.30,
      navigationPhase: 'entry-corridor',
      openExplorationUnlocked: false,
      portalAperture: 0,
      portalCrossingProgress: 0,
    },
    S03: {
      id: 'S03',
      cameraPos: round3(s03Cam),
      cameraTarget: round3(s03Target),
      shipPos: round3(s03Ship),
      shipLookAt: round3(s03ShipLook),
      fov: 43,
      cameraMode: 'third',
      focusedNodeId: null,
      projectStage: 0,
      selectedRouteId: 'tributos',
      awakened: { origins: 1.0, tech: 1.0, 'python-ai': 1.0, 'data-science': 0.96 },
      pulseActive: false,
      pulseRadius: 0,
      motionIntensity: 0.24,
      navigationPhase: 'open-exploration',
      openExplorationUnlocked: true,
      portalAperture: 1,
      portalCrossingProgress: 1,
    },
    S04: {
      id: 'S04',
      cameraPos: round3(s04Cam),
      cameraTarget: round3(s04Target),
      shipPos: round3(s04Ship),
      shipLookAt: round3(s04ShipLook),
      fov: 44,
      cameraMode: 'first',
      focusedNodeId: 'valenhack',
      projectStage: 1,
      selectedRouteId: 'tributos',
      awakened: { valenhack: 1.0, origins: 1.0, tech: 1.0, 'data-science': 1.0 },
      pulseActive: false,
      motionIntensity: 0.20,
      navigationPhase: 'open-exploration',
      openExplorationUnlocked: true,
      portalAperture: 1,
      portalCrossingProgress: 1,
    },
    // S05: Panoramic Sanctuary Fan vista from Origins arrival framing all 6 expanded downstream Sanctuaries & both Celestial Bodies
    S05: {
      id: 'S05',
      cameraPos: [0, 9.5, -16.0],
      cameraTarget: [0, 6.0, -305.0],
      shipPos: [0, 1.2, -30.0],
      shipLookAt: [0, 2.0, -280.0],
      fov: 65,
      cameraMode: 'third',
      focusedNodeId: null,
      projectStage: 0,
      selectedRouteId: 'tributos',
      awakened: {
        origins: 1.0,
        tech: 0.9,
        'python-ai': 0.85,
        aya: 0.85,
        'data-science': 0.85,
        valenhack: 0.8,
        datahelper: 0.8,
      },
      pulseActive: false,
      motionIntensity: 0.18,
      navigationPhase: 'open-exploration',
      openExplorationUnlocked: true,
      portalAperture: 1,
      portalCrossingProgress: 1,
    },
  }
}
