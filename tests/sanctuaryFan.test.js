import test from 'node:test'
import assert from 'node:assert/strict'
import {
  ENTRY_PORTAL,
  NODES,
  RECOMMENDED_NODE_ID,
  SHOT_PRESETS,
  TOUR_STOP_ORDER,
} from '../src/data/portfolioData.js'
import {
  CAMERA_FAR_CLIP,
  CELESTIAL_BODIES,
  ENTRY_PORTAL_ANCHOR,
  FREE_FLIGHT_ORBIT_RADIUS,
  ORIGINS_ANCHOR,
  PAINTED_SKY_DOME_RADIUS,
  SANCTUARY_FAN_LAYOUT,
  SANCTUARY_FAN_ORDER,
  TOUR_FAN_STOP_ORDER,
  buildFanShotPresets,
  buildMinimapBranchPath,
  buildTourSplineControlPoints,
  computeAngularSeparationRad,
  computeApproachDirection,
  computeDioramaYaw,
  computeHorizontalBearings,
  computeLocalToWorldPoint,
  computeSanctuaryArrivalPosition,
  doesSegmentIntersectSightlineCone,
  doesSphereIntersectSightlineCone,
  isSealedBehindEntryPortal,
  projectFanToMinimap,
  segmentsIntersect2DXZ,
  vecDistance,
  vecDot,
  vecNormalize,
  vecSub,
} from '../src/paint/sanctuaryFanMath.js'

const ALL_SANCTUARIES = Object.values(SANCTUARY_FAN_LAYOUT)
const DOWNSTREAM_SANCTUARIES = SANCTUARY_FAN_ORDER.map((id) => SANCTUARY_FAN_LAYOUT[id])

test('Entry Portal and Origins preserve canonical threshold and root coordinates', () => {
  assert.deepEqual(ENTRY_PORTAL_ANCHOR.position, [0, 0, 0])
  assert.deepEqual(ENTRY_PORTAL_ANCHOR.startPosition, [0, 1.4, 36])
  assert.deepEqual(ENTRY_PORTAL_ANCHOR.introCameraPos, [0, 2.2, 46])
  assert.deepEqual(ORIGINS_ANCHOR.position, [0, 0, -56])
  assert.deepEqual(SANCTUARY_FAN_LAYOUT.origins.position, [0, 0, -56])
  assert.deepEqual(SANCTUARY_FAN_LAYOUT.origins.arrivalPosition, [0, 1.2, -20.5])
})

test('All six downstream Sanctuaries lie strictly in the expanded forward -Z fan (z < -170) with zero Sanctuaries on +Z', () => {
  assert.deepEqual(Array.from(SANCTUARY_FAN_ORDER), [
    'tech',
    'python-ai',
    'aya',
    'data-science',
    'valenhack',
    'datahelper',
  ])
  assert.equal(SANCTUARY_FAN_ORDER.length, 6)
  assert.equal(SANCTUARY_FAN_ORDER[0], 'tech')

  for (const s of ALL_SANCTUARIES) {
    assert.ok(s.position[2] < 0, `${s.id} must be on -Z, got z=${s.position[2]}`)
  }

  for (const s of DOWNSTREAM_SANCTUARIES) {
    assert.ok(
      s.position[2] < -170,
      `Expanded downstream sanctuary ${s.id} must satisfy z < -170, got z=${s.position[2]}`
    )
    assert.ok(
      s.distanceFromOrigins >= 290 && s.distanceFromOrigins <= 325,
      `${s.id} expanded distance from Origins (${s.distanceFromOrigins.toFixed(1)}) should sit cleanly on the 6-stop expanded horizon`
    )
  }
})

test('Downstream Sanctuaries sweep monotonically across ~±50°–54.5° with >= 110u pairwise clearance and zero mutual silhouette occlusion', () => {
  const observerOrigins = ORIGINS_ANCHOR.position
  const observerArrival = ORIGINS_ANCHOR.arrivalPosition

  // Outer panoramic arc spans ~±50°–54.5° from Origins
  const outerRight = SANCTUARY_FAN_LAYOUT.tech
  const outerLeft = SANCTUARY_FAN_LAYOUT.datahelper
  assert.ok(
    outerRight.azimuthDeg >= 50 && outerRight.azimuthDeg <= 54.5,
    `Technical Journey azimuth (${outerRight.azimuthDeg.toFixed(1)}°) must sit in [50°, 54.5°]`
  )
  assert.ok(
    outerLeft.azimuthDeg <= -50 && outerLeft.azimuthDeg >= -54.5,
    `DataHelper azimuth (${outerLeft.azimuthDeg.toFixed(1)}°) must sit in [-54.5°, -50°]`
  )

  // Strict monotonic azimuth sweep across the 6-stop fan (+X -> 0 -> -X)
  for (let i = 0; i < DOWNSTREAM_SANCTUARIES.length - 1; i++) {
    const curr = DOWNSTREAM_SANCTUARIES[i]
    const next = DOWNSTREAM_SANCTUARIES[i + 1]
    assert.ok(
      curr.azimuthDeg > next.azimuthDeg + 20,
      `Azimuth separation between ${curr.id} (${curr.azimuthDeg.toFixed(1)}°) and ${next.id} (${next.azimuthDeg.toFixed(1)}°) must exceed 20°`
    )
  }

  // All 6 silhouettes fit cleanly inside wide 16:9 panoramic arrival view (~±48°)
  for (const s of DOWNSTREAM_SANCTUARIES) {
    const b = computeHorizontalBearings(observerArrival, s.position)
    assert.ok(
      Math.abs(b.azimuthDeg) <= 48.0,
      `${s.id} arrival azimuth ${b.azimuthDeg.toFixed(1)}° should frame inside wide 16:9 panoramic view`
    )
  }

  // Pairwise 3D clearance (>= 110u) & non-occluding silhouette cones from Origins and Origins arrival
  for (let i = 0; i < DOWNSTREAM_SANCTUARIES.length; i++) {
    for (let j = i + 1; j < DOWNSTREAM_SANCTUARIES.length; j++) {
      const a = DOWNSTREAM_SANCTUARIES[i]
      const b = DOWNSTREAM_SANCTUARIES[j]
      const dist = vecDistance(a.position, b.position)
      assert.ok(
        dist >= 110,
        `${a.id} and ${b.id} must be separated by >= 110u for wide visual breathing room, got ${dist.toFixed(1)}u`
      )

      for (const obs of [observerOrigins, observerArrival]) {
        const sep = computeAngularSeparationRad(obs, a.position, b.position)
        const angA = Math.asin(a.boundingRadius / vecDistance(obs, a.position))
        const angB = Math.asin(b.boundingRadius / vecDistance(obs, b.position))
        assert.ok(
          sep > angA + angB,
          `${a.id} and ${b.id} silhouettes overlap from [${obs.join(', ')}]`
        )
      }
    }
  }
})

test('Celestial Bodies, Painted Sky Dome, free-flight bounds, and camera far clip scale beyond the expanded Sanctuary Fan with zero occlusion', () => {
  const { originsRingedWorld, bandedGiant } = CELESTIAL_BODIES
  const deepestSanctuaryZ = Math.min(...DOWNSTREAM_SANCTUARIES.map((s) => s.position[2]))
  const farthestSanctuaryFromOrigins = Math.max(...DOWNSTREAM_SANCTUARIES.map((s) => s.distanceFromOrigins))

  assert.ok(
    PAINTED_SKY_DOME_RADIUS >= 680 && PAINTED_SKY_DOME_RADIUS <= 760,
    `PAINTED_SKY_DOME_RADIUS (${PAINTED_SKY_DOME_RADIUS}) must scale cleanly to 680–760u`
  )
  assert.ok(
    FREE_FLIGHT_ORBIT_RADIUS > farthestSanctuaryFromOrigins + 120,
    `FREE_FLIGHT_ORBIT_RADIUS (${FREE_FLIGHT_ORBIT_RADIUS}) must give >120u headroom beyond farthest sanctuary (${farthestSanctuaryFromOrigins.toFixed(1)})`
  )
  assert.ok(
    CAMERA_FAR_CLIP >= PAINTED_SKY_DOME_RADIUS + FREE_FLIGHT_ORBIT_RADIUS + Math.abs(ORIGINS_ANCHOR.position[2]) + 200,
    `CAMERA_FAR_CLIP (${CAMERA_FAR_CLIP}) must prevent sky dome clipping from the outer free-flight envelope`
  )

  // Both celestial bodies sit far behind the deepest Sanctuary and strictly inside the Painted Sky Dome
  for (const body of [originsRingedWorld, bandedGiant]) {
    assert.ok(
      body.worldPosition[2] < deepestSanctuaryZ - 100,
      `${body.id} z=${body.worldPosition[2]} must sit deep behind deepest sanctuary z=${deepestSanctuaryZ}`
    )
    assert.ok(body.worldPosition[1] >= 90, `${body.id} should sit high above the expanded fan horizon`)
    const distFromOrigin = vecDistance([0, 0, 0], body.worldPosition)
    const outerExtent = body.ringOuterRadius || body.radius
    assert.ok(
      distFromOrigin + outerExtent < PAINTED_SKY_DOME_RADIUS - 20,
      `${body.id} must remain strictly inside the ${PAINTED_SKY_DOME_RADIUS}u sky dome (outer edge ${(distFromOrigin + outerExtent).toFixed(1)})`
    )
  }

  // Opposite horizontal flanks (ringed world left-center -X, banded giant right +X)
  assert.ok(originsRingedWorld.worldPosition[0] < 0)
  assert.ok(bandedGiant.worldPosition[0] > 0)

  // Local-to-Origins consistency check
  assert.deepEqual(
    [
      originsRingedWorld.localToOriginsRoot[0] + ORIGINS_ANCHOR.position[0],
      originsRingedWorld.localToOriginsRoot[1] + ORIGINS_ANCHOR.position[1] + ORIGINS_ANCHOR.dioramaOffsetY,
      originsRingedWorld.localToOriginsRoot[2] + ORIGINS_ANCHOR.position[2],
    ],
    originsRingedWorld.worldPosition
  )

  const observers = [
    { name: 'Origins', pos: ORIGINS_ANCHOR.position },
    { name: 'Entry Portal', pos: ENTRY_PORTAL_ANCHOR.position },
  ]

  for (const body of [originsRingedWorld, bandedGiant]) {
    for (const obs of observers) {
      // No Sanctuary bounding radius may intersect this Celestial Body's sightline cone
      for (const s of ALL_SANCTUARIES) {
        if (obs.name === 'Origins' && s.id === 'origins') continue
        // Use core radius for Origins from Entry Portal, full boundingRadius for all downstream Sanctuaries
        const occRadius = s.id === 'origins' ? s.radius : s.boundingRadius
        const blocked = doesSphereIntersectSightlineCone(
          obs.pos,
          body.worldPosition,
          body.radius,
          s.position,
          occRadius
        )
        assert.equal(
          blocked,
          false,
          `Sanctuary ${s.id} occludes ${body.id} from ${obs.name}`
        )
      }

      // No One Thread branch segment may intersect this Celestial Body's sightline cone
      for (const s of DOWNSTREAM_SANCTUARIES) {
        const wps = s.threadWaypoints
        for (let k = 0; k < wps.length - 1; k++) {
          const blocked = doesSegmentIntersectSightlineCone(
            obs.pos,
            body.worldPosition,
            body.radius,
            wps[k],
            wps[k + 1],
            0.75,
            32,
            5.0
          )
          assert.equal(
            blocked,
            false,
            `One Thread segment ${s.id}[${k}->${k + 1}] intersects ${body.id} sightline cone from ${obs.name}`
          )
        }
      }
    }
  }
})

test('Front-facing diorama yaw and arrival standoff vectors approach naturally from Origins (not radial from world origin)', () => {
  // Origins faces Entry Portal (+Z)
  assert.equal(SANCTUARY_FAN_LAYOUT.origins.dioramaYaw, 0)
  assert.deepEqual(SANCTUARY_FAN_LAYOUT.origins.approachDir, [0, 0, 1])

  for (const s of DOWNSTREAM_SANCTUARIES) {
    // Rotating local front vector (0, 0, 1) by dioramaYaw must align exactly with Origins - position (XZ)
    const frontWorld = computeLocalToWorldPoint(s.position, s.dioramaYaw, [0, 0, 1])
    const frontDir = vecNormalize(vecSub(frontWorld, s.position))
    const expectedDir = computeApproachDirection(s.position, ORIGINS_ANCHOR.position)
    const alignment = vecDot(frontDir, expectedDir)
    assert.ok(
      alignment > 0.9999,
      `${s.id} diorama front face must align with Origins approach dir (dot=${alignment})`
    )

    // Arrival standoff must sit strictly between the sanctuary and Origins (closer to Origins than the center)
    const arrival = computeSanctuaryArrivalPosition(s)
    assert.deepEqual(arrival, s.arrivalPosition)
    assert.ok(
      vecDistance(arrival, ORIGINS_ANCHOR.position) < vecDistance(s.position, ORIGINS_ANCHOR.position),
      `${s.id} arrival standoff must sit on the Origins-facing front side`
    )
    assert.ok(
      Math.abs(arrival[2] - s.position[2]) > 0 && arrival[2] > s.position[2],
      `${s.id} arrival standoff must be in front (+Z toward Origins) of the sanctuary`
    )
  }
})

test('One Thread branches start at Origins, end cleanly at exact Sanctuary centers without overshooting, and never cross each other', () => {
  for (const s of DOWNSTREAM_SANCTUARIES) {
    const wps = s.threadWaypoints
    assert.ok(Array.isArray(wps) && wps.length >= 4, `${s.id} must define smooth threadWaypoints`)
    assert.deepEqual(wps[0], ORIGINS_ANCHOR.position, `${s.id} branch must start at Origins`)
    assert.deepEqual(wps[wps.length - 1], s.position, `${s.id} branch must terminate exactly at sanctuary center`)

    // Strictly monotonic radial progression from Origins (zero overshoot or backtracking)
    let prevR = -1
    const totalR = vecDistance(ORIGINS_ANCHOR.position, s.position)
    for (const wp of wps) {
      assert.ok(wp[2] <= ORIGINS_ANCHOR.position[2] + 1e-6, `${s.id} waypoint must stay in -Z hemisphere`)
      const r = vecDistance(ORIGINS_ANCHOR.position, wp)
      assert.ok(r > prevR, `${s.id} branch radial distance must strictly increase`)
      assert.ok(r <= totalR + 1e-3, `${s.id} branch must never overshoot sanctuary center`)
      prevR = r
    }
  }

  // Pairwise 2D XZ intersection test across all segments beyond shared Origins root (k >= 1 and trimmed first seg)
  for (let i = 0; i < DOWNSTREAM_SANCTUARIES.length; i++) {
    for (let j = i + 1; j < DOWNSTREAM_SANCTUARIES.length; j++) {
      const a = DOWNSTREAM_SANCTUARIES[i]
      const b = DOWNSTREAM_SANCTUARIES[j]
      for (let sa = 0; sa < a.threadWaypoints.length - 1; sa++) {
        for (let sb = 0; sb < b.threadWaypoints.length - 1; sb++) {
          // Skip shared root vertex [0,0,-56] by advancing start 5% along segment 0
          const a0 =
            sa === 0
              ? [
                  a.threadWaypoints[0][0] + (a.threadWaypoints[1][0] - a.threadWaypoints[0][0]) * 0.05,
                  0,
                  a.threadWaypoints[0][2] + (a.threadWaypoints[1][2] - a.threadWaypoints[0][2]) * 0.05,
                ]
              : a.threadWaypoints[sa]
          const a1 = a.threadWaypoints[sa + 1]
          const b0 =
            sb === 0
              ? [
                  b.threadWaypoints[0][0] + (b.threadWaypoints[1][0] - b.threadWaypoints[0][0]) * 0.05,
                  0,
                  b.threadWaypoints[0][2] + (b.threadWaypoints[1][2] - b.threadWaypoints[0][2]) * 0.05,
                ]
              : b.threadWaypoints[sb]
          const b1 = b.threadWaypoints[sb + 1]

          assert.equal(
            segmentsIntersect2DXZ(a0, a1, b0, b1),
            false,
            `One Thread branches ${a.id}[${sa}] and ${b.id}[${sb}] must not intersect`
          )
        }
      }
    }
  }
})

test('Guided tour spline passes inline through Entry Portal [0,0,0] and sweeps the Sanctuary Fan without self-intersections or core collisions', () => {
  const { stopArrivals, controlPoints } = buildTourSplineControlPoints()
  assert.equal(stopArrivals.length, TOUR_FAN_STOP_ORDER.length)
  assert.deepEqual(stopArrivals[0], ENTRY_PORTAL_ANCHOR.startPosition)
  assert.deepEqual(stopArrivals[1], ORIGINS_ANCHOR.arrivalPosition)

  // Entry Corridor segment remains strictly centered at X = 0 through Entry Portal
  assert.equal(controlPoints[0][0], 0)
  assert.equal(controlPoints[1][0], 0)
  assert.deepEqual(controlPoints[2], [0, 0.4, 0])
  assert.equal(controlPoints[3][0], 0)
  assert.equal(controlPoints[4][0], 0)

  // Every control point after crossing Entry Portal stays strictly in -Z
  for (let i = 3; i < controlPoints.length; i++) {
    assert.ok(controlPoints[i][2] < 0, `Post-portal tour control point #${i} must be in -Z`)
  }

  // Zero self-intersections among non-adjacent control polyline segments in XZ
  for (let i = 0; i < controlPoints.length - 1; i++) {
    for (let j = i + 2; j < controlPoints.length - 1; j++) {
      assert.equal(
        segmentsIntersect2DXZ(
          controlPoints[i],
          controlPoints[i + 1],
          controlPoints[j],
          controlPoints[j + 1]
        ),
        false,
        `Tour spline segments ${i} and ${j} self-intersect`
      )
    }
  }

  // Every control point stays outside every Sanctuary's core radius
  for (const pt of controlPoints) {
    for (const s of ALL_SANCTUARIES) {
      const dist = vecDistance(pt, s.position)
      assert.ok(
        dist > s.radius + 10,
        `Tour control point [${pt.join(', ')}] collides too closely with ${s.id} (dist=${dist.toFixed(1)})`
      )
    }
  }
})

test('HUD minimap projection, branch paths, portal aperture gate, and deterministic shot presets are valid', () => {
  const W = 168
  const H = 128

  const portalPt = projectFanToMinimap(0, 0, W, H)
  const originsPt = projectFanToMinimap(0, -56, W, H)
  assert.ok(originsPt.y < portalPt.y, 'Origins must project above Entry Portal on minimap')

  for (const s of ALL_SANCTUARIES) {
    const pt = projectFanToMinimap(s.position[0], s.position[2], W, H)
    assert.ok(pt.x >= 10 && pt.x <= W - 10, `${s.id} minimap x=${pt.x} out of bounds`)
    assert.ok(pt.y >= 10 && pt.y <= H - 10, `${s.id} minimap y=${pt.y} out of bounds`)
    if (s.isDownstream) {
      assert.ok(pt.y < originsPt.y, `${s.id} must project above Origins in the forward fan`)
      const pathD = buildMinimapBranchPath(s.id, W, H)
      assert.ok(typeof pathD === 'string' && pathD.startsWith('M '), `${s.id} minimap branch path missing`)
    }
  }

  // Portal aperture seal invariant
  assert.equal(isSealedBehindEntryPortal(34.8, 0), true)
  assert.equal(isSealedBehindEntryPortal(5.0, 0.05), true)
  assert.equal(isSealedBehindEntryPortal(-20.5, 0), false)
  assert.equal(isSealedBehindEntryPortal(10.0, 6.0), false)

  // Deterministic shot presets (S01-S05)
  const presets = buildFanShotPresets()
  for (const id of ['S01', 'S02', 'S03', 'S04', 'S05']) {
    assert.ok(presets[id], `Missing shot preset ${id}`)
    assert.equal(presets[id].cameraPos.length, 3)
    assert.equal(presets[id].cameraTarget.length, 3)
  }
  assert.deepEqual(presets.S02.cameraPos, [0, 0.35, 34.8])
  assert.equal(presets.S02.portalAperture, 0)
  assert.ok(presets.S01.cameraPos[2] < -160, 'S01 camera must frame Technical Journey in expanded -Z fan')
  assert.ok(presets.S03.cameraPos[2] < -160, 'S03 camera must frame Data Science in expanded -Z fan')
  assert.ok(presets.S04.cameraPos[2] < -200, 'S04 camera must frame ValenHack in expanded -Z fan')
  assert.ok(presets.S05.cameraTarget[2] < -220, 'S05 panoramic vista target must scale to the expanded fan')
  assert.ok(presets.S05.awakened.aya > 0, 'S05 panoramic vista must awaken AYA alongside the other fan sanctuaries')
})

test('portfolioData.js NODES, TOUR_STOP_ORDER, ENTRY_PORTAL, and SHOT_PRESETS stay synchronized with Sanctuary Fan math', () => {
  assert.deepEqual(ENTRY_PORTAL.position, [0, 0, 0])
  assert.deepEqual(ENTRY_PORTAL.startPosition, [0, 1.4, 36])
  assert.equal(RECOMMENDED_NODE_ID, 'tech')
  assert.deepEqual(TOUR_STOP_ORDER, [...TOUR_FAN_STOP_ORDER])
  assert.equal(NODES.length, 7)

  for (const node of NODES) {
    const spec = SANCTUARY_FAN_LAYOUT[node.id]
    assert.ok(spec, `Unknown node id ${node.id}`)
    assert.deepEqual(node.position, [...spec.position])
    assert.deepEqual(node.arrivalPosition, [...spec.arrivalPosition])
    assert.equal(node.dioramaYaw, spec.dioramaYaw)
    if (node.id !== 'origins') {
      assert.ok(node.position[2] < -170, `portfolioData node ${node.id} must have z < -170`)
      assert.ok(Array.isArray(node.threadWaypoints) && node.threadWaypoints.length >= 4)
      assert.deepEqual(node.threadWaypoints[0], ORIGINS_ANCHOR.position)
      assert.deepEqual(node.threadWaypoints[node.threadWaypoints.length - 1], node.position)
    }
  }

  for (const id of ['S01', 'S02', 'S03', 'S04', 'S05']) {
    assert.ok(SHOT_PRESETS[id], `portfolioData SHOT_PRESETS missing ${id}`)
  }
})
