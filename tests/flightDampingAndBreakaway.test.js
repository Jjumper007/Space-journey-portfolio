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

test('FlightController wires continuous wheel + vertical touch-swipe into unified timeline without legacy project-only wheel hijack', () => {
  const flightSrc = readText('src/scene/FlightController.jsx')

  // Imports frozen choreography & timeline contracts
  assert.match(flightSrc, /computeSanctuaryActCameraPose/)
  assert.match(flightSrc, /computeGliderBerthPose/)
  assert.match(flightSrc, /syncTimelineState/)
  assert.match(flightSrc, /worldRef\.timelineProgress/)
  assert.match(flightSrc, /worldRef\.timelineTarget/)

  // Legacy discrete project-only wheel branch removed in favor of continuous nudgeThreadScroll
  assert.equal(
    /STAGE_WHEEL_COOLDOWN_MS/.test(flightSrc),
    false,
    'Legacy discrete project-only wheel cooldown should be replaced by continuous unified timeline scroll'
  )
  assert.match(flightSrc, /WHEEL_TIMELINE_SCALE/)

  // Vertical touch-swipe listeners & damped release inertia
  assert.match(flightSrc, /touchstart/)
  assert.match(flightSrc, /touchmove/)
  assert.match(flightSrc, /touchend/)
  assert.match(flightSrc, /TOUCH_TIMELINE_SCALE/)
  assert.match(flightSrc, /isVerticalSwipe/)
  assert.match(flightSrc, /velocityTimeline/)
})

test('FlightController enforces non-hijacking free flight, ~0.6s calm post-release dwell, instant movement/drag breakaway, and Escape calm hover', () => {
  const flightSrc = readText('src/scene/FlightController.jsx')

  // ~0.6s calm post-release dwell inside arrival envelope
  assert.match(flightSrc, /FREE_FLIGHT_DWELL_SECONDS\s*=\s*0\.6/)
  assert.match(flightSrc, /worldRef\.freeFlightDwellTime/)
  assert.match(flightSrc, /worldRef\.freeFlightDismissedNodeId/)
  assert.match(flightSrc, /hasActiveFreeFlightInput/)

  // Instant breakaway from any Sanctuary Page act via movement keys, >6px pointer drag, or Escape
  assert.match(flightSrc, /if\s*\(\s*e\.metaKey\s*\|\|\s*e\.ctrlKey\s*\|\|\s*e\.altKey\s*\)\s*return/)
  assert.match(flightSrc, /POINTER_BREAKAWAY_DEADZONE\s*=\s*6/)
  assert.match(flightSrc, /breakawayFromSanctuary/)
  assert.match(flightSrc, /reason:\s*'breakaway'/)
  assert.match(flightSrc, /data-sanctuary-interactive="true"/)
  assert.match(flightSrc, /PageDown/)
  assert.match(flightSrc, /PageUp/)
  assert.match(flightSrc, /calmHover:\s*true/)

  // Pointer down must NOT blanket-block when focusedNodeId is set (so dragging > 6px can break away)
  assert.equal(
    /onPointerDown[\s\S]{0,220}if\s*\(\s*!state\.started\s*\|\|\s*state\.focusedNodeId/.test(flightSrc),
    false,
    'onPointerDown must allow canvas drag initiation while focused so >6px drag breaks away into free flight'
  )

  // Deterministic SHOT_PRESETS / cameraOverride bypass remains strictly preserved
  assert.match(
    flightSrc,
    /if\s*\(\s*worldRef\.cameraOverride\s*\)\s*\{[\s\S]{0,420}return\s*\}/,
    'FlightController must return early when worldRef.cameraOverride is active'
  )
})

test('Direct Sanctuary & Companion Robot clicks guard against >6px drag releases and open Act 1 cleanly', () => {
  const sectorSrc = readText('src/scene/SectorNodes.jsx')
  const robotSrc = readText('src/paint/actors/PaintedCompanionRobot.jsx')
  const flightSrc = readText('src/scene/FlightController.jsx')

  // Drag-release onClick guard prevents >6px breakaway/free-flight drags from re-focusing Act 1
  assert.match(sectorSrc, /if\s*\(\s*\(e\?\.delta\s*\?\?\s*0\)\s*>\s*6\s*\|\|\s*worldRef\.lastPointerDragMoved\s*\)\s*return/)
  assert.match(robotSrc, /if\s*\(\s*\(e\?\.delta\s*\?\?\s*0\)\s*>\s*6\s*\|\|\s*worldRef\.lastPointerDragMoved\s*\)\s*return/)
  assert.match(flightSrc, /worldRef\.lastPointerDragMoved\s*=\s*true/)
  assert.match(flightSrc, /requestAnimationFrame\s*\(\s*\(\)\s*=>\s*\{[\s\S]{0,120}worldRef\.lastPointerDragMoved\s*=\s*false/)

  assert.match(sectorSrc, /worldRef\.freeFlightDismissedNodeId\s*=\s*null/)
  assert.match(sectorSrc, /gameActions\.focusNode\(\s*node\.id\s*,\s*0\s*\)/)
  assert.match(robotSrc, /worldRef\.freeFlightDismissedNodeId\s*=\s*null/)
  assert.match(robotSrc, /gameActions\.focusNode\(\s*'python-ai'\s*,\s*0\s*\)/)
})

test('FlightController yields Space and Enter to focused interactive UI controls, trims dead compass updates, and UiIcons retains only active icons', () => {
  const flightSrc = readText('src/scene/FlightController.jsx')
  const iconsSrc = readText('src/ui/UiIcons.jsx')

  // Focused button/tab/link Space & Enter guard (no preventDefault on Space, no ripple/dock hijack)
  assert.match(flightSrc, /code\s*===\s*'Space'\s*\|\|\s*\(state\.focusedNodeId\s*&&\s*VERTICAL_ARROW_CODES\.has\(code\)\)/)
  assert.match(flightSrc, /if\s*\(\s*code\s*===\s*'Space'\s*\)\s*\{\s*if\s*\(\s*activeIsSanctuaryControl\s*\)\s*return/)
  assert.match(flightSrc, /if\s*\(\s*code\s*===\s*'Enter'\s*&&\s*activeIsSanctuaryControl\s*\)\s*return/)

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
