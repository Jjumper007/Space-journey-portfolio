import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { transform } from 'esbuild'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')

function readText(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8')
}

test('PaintedSkyAndPortal eliminates 1-frame !focusedNodeId boolean pops with smooth exponential opacity damping', () => {
  const skySrc = readText('src/paint/PaintedSkyAndPortal.jsx')

  // Must NOT use 1-frame boolean visibility pops gated on !focusedNodeId
  assert.equal(
    /const\s+portalVisible\s*=\s*!focusedNodeId\b/.test(skySrc),
    false,
    'PaintedEntryPortal must smoothly damp opacity rather than popping visible off via !focusedNodeId'
  )
  assert.equal(
    /const\s+show\s*=\s*!focusedNodeId\b/.test(skySrc),
    false,
    'PaintedOneThread must smoothly damp opacity rather than popping visible off via !focusedNodeId'
  )

  // Must maintain focusOpacityRef / projectDimRef damped per frame with deterministic cameraOverride snap
  assert.match(skySrc, /function\s+dampOpacity\s*\(/)
  assert.match(skySrc, /focusOpacityRef/)
  assert.match(skySrc, /projectDimRef/)
  assert.match(skySrc, /portalStateRef\?\.cameraOverride/)
  assert.match(skySrc, /combinedFade\s*>\s*0\.004/)
  assert.match(skySrc, /effectiveVis\s*>\s*0\.004/)

  // CoreLaserCross must also smoothly attenuate its portal pointLight instead of popping
  const coreSrc = readText('src/scene/CoreLaserCross.jsx')
  assert.match(coreSrc, /focusFadeRef/)
  assert.match(coreSrc, /portalLightRef\.current\.intensity\s*=[\s\S]*?focusFadeRef\.current/)
})

test('PaintedGlider damps sanctuaryFocusBlend and attenuates trails/motes while berthed without affecting cameraOverride shots', () => {
  const gliderSrc = readText('src/paint/actors/PaintedGlider.jsx')

  assert.match(gliderSrc, /worldRef\.sanctuaryFocusBlend/)
  assert.match(gliderSrc, /berthAtten/)
  assert.match(gliderSrc, /isOverride\s*\?\s*1\.0/)
  assert.match(gliderSrc, /trailsMat[\s\S]{0,180}berthAtten/)
  assert.match(gliderSrc, /motesMat[\s\S]{0,180}berthAtten/)
})

test('FlightController drives native DOM scroll damping and unified story spline without synthetic wheel/touch hijacking', () => {
  const flightSrc = readText('src/scene/FlightController.jsx')

  // Imports native scroll damping, flight curve, story timeline, and Glider berth choreography
  assert.match(flightSrc, /dampScrollProgress/)
  assert.match(flightSrc, /PORTFOLIO_STORY\.sampleAtNormalized/)
  assert.match(flightSrc, /MAIN_FLIGHT_CURVE\.frameAt/)
  assert.match(flightSrc, /MAIN_FLIGHT_CURVE\.chase/)
  assert.match(flightSrc, /computeGliderBerthPose/)
  assert.match(flightSrc, /syncTimelineState/)
  assert.match(flightSrc, /worldRef\.timelineProgress/)
  assert.match(flightSrc, /worldRef\.timelineTarget/)
  assert.match(flightSrc, /worldRef\.lineHeadL/)
  assert.match(flightSrc, /worldRef\.lineHeadU/)

  // Zero synthetic wheel, touchmove, or keydown interception (native browser scroll owns vertical navigation)
  assert.equal(
    /STAGE_WHEEL_COOLDOWN_MS/.test(flightSrc),
    false,
    'Legacy discrete project-only wheel cooldown must remain removed'
  )
  assert.equal(
    /addEventListener\s*\(\s*['"]wheel['"]/.test(flightSrc),
    false,
    'FlightController must not attach synthetic wheel listeners'
  )
  assert.equal(
    /addEventListener\s*\(\s*['"]touchmove['"]/.test(flightSrc),
    false,
    'FlightController must not attach synthetic touchmove listeners'
  )
  assert.equal(
    /preventDefault\s*\(/.test(flightSrc),
    false,
    'FlightController must never call preventDefault() on native scroll or keyboard events'
  )
})

test('FlightController blends hybrid Glider rider-to-berth Quadratic Bezier motion, hybrid camera chase, passive pointer guards, and cameraOverride bypass', () => {
  const flightSrc = readText('src/scene/FlightController.jsx')

  // Hybrid Glider motion: Quadratic Bezier berth <-> rider curve with -2.6u dive + smooth flyBlend/sanctuaryFocusBlend
  assert.match(flightSrc, /worldRef\.flyFactor\s*=\s*flyBlend/)
  assert.match(flightSrc, /worldRef\.sanctuaryFocusBlend\s*=\s*1\s*-\s*flyBlend/)
  assert.match(flightSrc, /bezierCtrl\.lerpVectors\(\s*berthPose\.position\s*,\s*scratch\.riderPos\s*,\s*0\.42\s*\)/)
  assert.match(flightSrc, /bezierCtrl\.y\s*-=\s*2\.6/)
  assert.match(flightSrc, /worldRef\.shipQuaternion\.slerpQuaternions\(\s*berthPose\.quaternion\s*,\s*scratch\.riderQuat\s*,\s*flyBlend\s*\)/)

  // Hybrid Camera Composition: Sanctuary choreography <-> flight chase lerp
  assert.match(flightSrc, /scratch\.camPos\.lerpVectors\(\s*storyState\.pos\s*,\s*scratch\.chase\.pos\s*,\s*flyBlend\s*\)/)
  assert.match(flightSrc, /scratch\.camLook\.lerpVectors\(\s*storyState\.look\s*,\s*scratch\.chase\.look\s*,\s*flyBlend\s*\)/)

  // Passive pointer reactivity + accessibility media guards
  assert.match(flightSrc, /prefers-reduced-motion:\s*reduce/)
  assert.match(flightSrc, /pointer:\s*coarse/)
  assert.match(flightSrc, /addEventListener\(\s*'pointermove'\s*,\s*onPointerMove\s*,\s*\{\s*passive:\s*true\s*\}\s*\)/)

  // Deterministic SHOT_PRESETS / cameraOverride bypass remains strictly preserved
  assert.match(
    flightSrc,
    /if\s*\(\s*worldRef\.cameraOverride\s*\)\s*\{[\s\S]{0,420}return\s*\}/,
    'FlightController must return early when worldRef.cameraOverride is active'
  )
})

test('Direct Sanctuary & Companion Robot 3D clicks guard against >6px drags and navigate via scrollToChapter', () => {
  const sectorSrc = readText('src/scene/SectorNodes.jsx')
  const robotSrc = readText('src/paint/actors/PaintedCompanionRobot.jsx')

  // Drag-release onClick guard prevents >6px pointer drags from triggering unintended navigation
  assert.match(sectorSrc, /if\s*\(\s*\(e\?\.delta\s*\?\?\s*0\)\s*>\s*6\s*\)\s*return/)
  assert.match(robotSrc, /if\s*\(\s*\(e\?\.delta\s*\?\?\s*0\)\s*>\s*6\s*\)\s*return/)

  // 3D clicks delegate to native smooth scrollToChapter so DOM scroll & 3D scene stay synchronized
  assert.match(sectorSrc, /gameActions\.scrollToChapter\(\s*node\.id\s*,\s*0\s*\)/)
  assert.match(robotSrc, /gameActions\.scrollToChapter\(\s*'python-ai'\s*,\s*targetAct\s*\)/)
})

test('FlightController never intercepts keyboard controls, trims dead compass updates, and UiIcons retains only active icons', () => {
  const flightSrc = readText('src/scene/FlightController.jsx')
  const iconsSrc = readText('src/ui/UiIcons.jsx')

  // Keyboard navigation belongs to browser defaults + hoisted globalShortcuts, never FlightController
  assert.equal(
    /addEventListener\s*\(\s*['"]keydown['"]/.test(flightSrc),
    false,
    'FlightController must not attach keydown listeners that hijack Space/Enter/Arrow keys'
  )

  // Dead HUD compass bearing calculation removed
  assert.equal(/updateCompassBearing/.test(flightSrc), false, 'Dead updateCompassBearing must be removed')

  // Unused HUD icons trimmed from UiIcons.jsx
  for (const unused of [
    'IconArrowLeft',
    'IconRouteStep',
    'IconPlus',
    'IconMinus',
    'IconRipple',
    'IconView',
    'IconCompass',
    'IconLayers',
  ]) {
    assert.equal(iconsSrc.includes(unused), false, `Unused HUD icon ${unused} should be removed from UiIcons.jsx`)
  }
})

test('All Ticket 02 Worker B JSX files compile cleanly with esbuild', async () => {
  const jsxFiles = [
    'src/scene/FlightController.jsx',
    'src/paint/actors/PaintedGlider.jsx',
    'src/paint/PaintedSkyAndPortal.jsx',
    'src/scene/CoreLaserCross.jsx',
    'src/scene/SectorNodes.jsx',
    'src/paint/actors/PaintedCompanionRobot.jsx',
  ]

  for (const relPath of jsxFiles) {
    const src = readText(relPath)
    const result = await transform(src, { loader: 'jsx', format: 'esm' })
    assert.ok(result.code && result.code.length > 0, `${relPath} must transform cleanly`)
  }
})

test('Live integration: breakaway records freeFlightDismissedNodeId, camera/berth poses stay behind frustum, and SHOT_PRESETS stay deterministic', async () => {
  const { gameActions, getGameState, worldRef } = await import('../src/state/gameState.js')
  const { computeGliderBerthPose, computeSanctuaryActCameraPose } = await import(
    '../src/paint/sanctuaryCameraChoreography.js'
  )
  const { getSanctuaryActTimelineCenter } = await import('../src/state/scrollTimelineMath.js')
  const THREE = await import('three')

  // Focus ValenHack Act 2 (index 1) and verify projectStage + sanctuaryAct sync + behind-camera Glider berth
  gameActions.startExperience(false)
  gameActions.focusNode('valenhack', 1)
  assert.equal(getGameState().focusedNodeId, 'valenhack')
  assert.equal(getGameState().sanctuaryAct, 1)
  assert.equal(getGameState().projectStage, 1)

  const camPose = computeSanctuaryActCameraPose('valenhack', 1, 2.5)
  const berth = computeGliderBerthPose(camPose.position, camPose.target, camPose.textZone, 2.5)
  const camFwd = new THREE.Vector3().subVectors(camPose.target, camPose.position).normalize()
  const camToBerth = new THREE.Vector3().subVectors(berth.position, camPose.position)
  assert.ok(
    camToBerth.dot(camFwd) < -8,
    `Glider berth must stay strictly behind focus camera near plane, got dot=${camToBerth.dot(camFwd)}`
  )

  // Instant breakaway clears focusedNodeId & records dismissed sanctuary to prevent immediate dwell re-entry
  gameActions.focusNode(null, 0, { reason: 'breakaway' })
  assert.equal(getGameState().focusedNodeId, null)
  assert.equal(getGameState().sanctuaryAct, 0)
  assert.equal(worldRef.freeFlightDismissedNodeId, 'valenhack')

  // Continuous timeline scroll forward & reverse cleanly traverses acts
  worldRef.navMode = 'thread'
  const act3T = getSanctuaryActTimelineCenter('origins', 2)
  worldRef.timelineTarget = act3T
  worldRef.timelineProgress = act3T
  const res = gameActions.syncTimelineState(act3T)
  assert.equal(res.sanctuaryId, 'origins')
  assert.equal(res.sanctuaryAct, 2)
  assert.equal(getGameState().focusedNodeId, 'origins')

  // Deterministic SHOT_PRESETS bypass remains intact
  assert.equal(gameActions.applyShotPreset('S04'), true)
  assert.ok(worldRef.cameraOverride, 'S04 must set cameraOverride')
  assert.equal(getGameState().focusedNodeId, 'valenhack')
  assert.equal(getGameState().sanctuaryAct, 1)
  assert.equal(getGameState().projectStage, 1)
  assert.equal(worldRef.sanctuaryFocusBlend, 1)

  // Clean up override state for subsequent tests
  gameActions.applyShotPreset(null)
  gameActions.focusNode(null)
})
