import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as esbuild from 'esbuild'

import {
  AYA_ARBITER,
  NODES,
  ROBOT_QA,
  TOUR_STOP_ORDER,
} from '../src/data/portfolioData.js'
import {
  PROJECT_SANCTUARY_ACTS,
  PROJECT_SANCTUARY_IDS,
  formatAyaCaseReadout,
  getProjectSanctuaryAct,
} from '../src/data/sanctuaryPageContent.js'
import {
  RECOMMENDED_SANCTUARY_STYLES,
  SANCTUARY_PALETTES,
  SANCTUARY_PALETTE_IDS,
  computeSanctuaryWeights,
  getPaintStyleState,
  interpolateSanctuaryPalette,
  paintStyleActions,
  resolveSanctuaryStyleId,
} from '../src/paint/paintStyleStore.js'
import { BAKED_SANCTUARY_IDS } from '../src/paint/sanctuaryBinaryLoader.js'
import {
  CUSHION_TARGET_LUMA_MAX,
  CUSHION_TARGET_LUMA_MIN,
  buildSanctuaryCushionData,
} from '../src/paint/sanctuaryCushionBuilder.js'
import { SANCTUARY_FAN_LAYOUT, SANCTUARY_FAN_ORDER } from '../src/paint/sanctuaryFanMath.js'
import {
  DEFAULT_AYA_ARBITER_PIVOTS,
  createAyaArbiterKineticState,
  resolveAya3DPickCaseId,
  resolveAyaArbiterTarget,
  stepAyaArbiterKinematics,
} from '../src/paint/worlds/ayaArbiterKinematics.js'
import { gameActions, getGameState, worldRef } from '../src/state/gameState.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')

function readText(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8')
}

function parseHexRgb(hex) {
  const clean = hex.replace('#', '')
  const n = parseInt(clean, 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

async function loadLiveSanctuaryPage() {
  const sharedSingletons = new Set([
    path.join(ROOT, 'src/state/gameState.js'),
    path.join(ROOT, 'src/paint/paintStyleStore.js'),
    path.join(ROOT, 'src/data/portfolioData.js'),
    path.join(ROOT, 'src/data/sanctuaryPageContent.js'),
    path.join(ROOT, 'src/paint/sanctuaryCameraChoreography.js'),
  ])

  const result = await esbuild.build({
    entryPoints: [path.join(ROOT, 'src/ui/SanctuaryPage.jsx')],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    jsx: 'automatic',
    packages: 'external',
    plugins: [
      {
        name: 'share-live-singletons',
        setup(build) {
          build.onResolve({ filter: /^\./ }, (args) => {
            const resolved = path.resolve(args.resolveDir, args.path)
            if (sharedSingletons.has(resolved)) {
              return { path: pathToFileURL(resolved).href, external: true }
            }
            return null
          })
          build.onResolve({ filter: /^[^./]/ }, (args) => {
            if (args.path.startsWith('file:')) return null
            return { path: import.meta.resolve(args.path), external: true }
          })
        },
      },
    ],
  })

  const code = result.outputFiles[0].text
  const dataUrl = `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`
  const mod = await import(dataUrl)
  return mod.SanctuaryPage
}

test('AYA sits at index 2 of SANCTUARY_FAN_ORDER with DataHelper swapped to the final One Thread stop', () => {
  assert.deepEqual(Array.from(SANCTUARY_FAN_ORDER), [
    'tech',
    'python-ai',
    'aya',
    'data-science',
    'valenhack',
    'datahelper',
  ])
  assert.deepEqual(TOUR_STOP_ORDER, [
    'entry-portal',
    'origins',
    'tech',
    'python-ai',
    'aya',
    'data-science',
    'valenhack',
    'datahelper',
  ])
  assert.deepEqual(
    NODES.map((n) => n.id),
    ['origins', 'tech', 'python-ai', 'aya', 'data-science', 'valenhack', 'datahelper']
  )

  const ayaNode = NODES.find((n) => n.id === 'aya')
  assert.ok(ayaNode, 'NODES must include aya')
  assert.equal(ayaNode.kind, 'project')
  assert.equal(ayaNode.accentColor, '#4ce0b3')
  assert.equal(ayaNode.secondaryColor, '#ffd28a')
  assert.equal(
    ayaNode.externalLink?.href,
    'https://github.com/Jjumper007/ValenTech-Junction'
  )
  assert.ok(
    ayaNode.graphType !== 'valenhack' && ayaNode.graphType !== 'datahelper',
    'AYA must never declare a 20-node graphType'
  )
})

test('AYA Cold Nordic Sanctuary Palette, Gold Leaf Auto Best Paint Style, silhouette cushion, and graph-free guards hold', () => {
  assert.ok(SANCTUARY_PALETTE_IDS.includes('aya'))
  const pal = SANCTUARY_PALETTES.aya
  assert.ok(pal, 'SANCTUARY_PALETTES must define aya')
  assert.equal(pal.accent, '#4ce0b3')
  assert.equal(pal.secondary, '#ffd28a')
  assert.equal(pal.fogColor, '#151929')

  // Strictly cold Nordic atmosphere: blue channel exceeds red channel across sky, fog, ground, canvasGround, and sun
  for (const key of ['fogColor', 'skyColor', 'groundColor', 'canvasGround', 'sunColor']) {
    const [r, , b] = parseHexRgb(pal[key])
    assert.ok(b > r, `AYA ${key} (${pal[key]}) must be cold Nordic (blue > red)`)
  }

  // Auto Best style resolves to Gold Leaf; BAKED_SANCTUARY_IDS includes aya now that aya.bin is baked
  paintStyleActions.setPaintStyle('impasto')
  paintStyleActions.setPerSanctuaryStyle(true)
  assert.equal(getPaintStyleState().perSanctuaryStyle, true)
  assert.equal(RECOMMENDED_SANCTUARY_STYLES.aya, 'gold-leaf')
  assert.equal(resolveSanctuaryStyleId('aya'), 'gold-leaf')
  assert.equal(BAKED_SANCTUARY_IDS.includes('aya'), true, 'BAKED_SANCTUARY_IDS must include aya once aya.bin is baked')

  // Proximity & focus weights smoothly select AYA atmosphere
  const ayaPos = SANCTUARY_FAN_LAYOUT.aya.position
  const weightsAtAya = computeSanctuaryWeights(ayaPos, NODES, null)
  assert.ok(weightsAtAya.aya > (weightsAtAya['python-ai'] || 0))
  assert.ok(weightsAtAya.aya > (weightsAtAya['data-science'] || 0))
  const atmo = interpolateSanctuaryPalette(computeSanctuaryWeights([0, 0, -56], NODES, 'aya'))
  assert.ok(atmo.fogColor[2] > atmo.fogColor[0], 'Interpolated AYA fogColor linear RGB must stay cold blue-indigo')

  // Calm low-luminance [0.08, 0.16] cold Nordic silhouette cushion
  const cushion = buildSanctuaryCushionData('aya')
  assert.ok(cushion.luminanceRange.min >= CUSHION_TARGET_LUMA_MIN - 0.015)
  assert.ok(cushion.luminanceRange.max <= CUSHION_TARGET_LUMA_MAX + 0.02)

  // Static graph-free & project dimming guards
  const graphsSrc = readText('src/paint/worlds/PaintedSpatialGraphs3D.jsx')
  assert.equal(/['"]aya['"]/.test(graphsSrc), false, 'PaintedSpatialGraphs3D.jsx must never mount a 20-node graph for aya')

  const skySrc = readText('src/paint/PaintedSkyAndPortal.jsx')
  const asteroidSrc = readText('src/scene/AsteroidField.jsx')
  assert.match(skySrc, /focusedNodeId\s*===\s*'aya'/, 'PaintedSkyAndPortal.jsx dockedInProject must include aya')
  assert.match(asteroidSrc, /focusedNodeId\s*===\s*'aya'/, 'AsteroidField.jsx dockedInProject must include aya')
})

test('AYA_ARBITER models all 4 real Junction 2026 PRs (#2297, #2283, #2234, #2129) and drives SSR readouts + 60fps worldRef mirror', async () => {
  assert.ok(PROJECT_SANCTUARY_IDS.includes('aya'))
  assert.ok(AYA_ARBITER && Array.isArray(AYA_ARBITER.cases))
  assert.equal(AYA_ARBITER.cases.length, 4)

  const expectedCases = [
    {
      id: 'ju26-issue-2297',
      tiltDeg: -14,
      activeTiers: [1],
      equilibrium: false,
      sweepInputs: 2995,
      selfDiffsFiltered: 1811,
      readout:
        'TIER 1 · 2,995 SWEEP INPUTS · 1,811 SELF-DIFFS FILTERED · 3 USER BUILDS FAIL (CS0579)',
    },
    {
      id: 'ju26-issue-2283',
      tiltDeg: -10,
      activeTiers: [1, 3],
      equilibrium: false,
      sweepInputs: 2542,
      readout:
        'TIERS 1 & 3 · 2,542 SWEEP · REFERENCED-TYPE ERRORS DROPPED · FILTER NEEDED BY 1 AGENT TEST',
    },
    {
      id: 'ju26-issue-2234',
      tiltDeg: -12,
      activeTiers: [1, 2],
      equilibrium: false,
      sweepInputs: 2542,
      sweepDiffs: 49,
      readout:
        'TIERS 1 & 2 · 2,542 SWEEP (49 DIFFS) · LOST DIAGNOSTIC & REPEATED-KEY COMPILE BREAK · 4 UNNEEDED LINES',
    },
    {
      id: 'ju26-issue-2129',
      tiltDeg: 0,
      activeTiers: [3, 4],
      equilibrium: true,
      sweepInputs: 2542,
      readout:
        'TIERS 3 & 4 · 0 REGRESSIONS (2,542 SWEEP) · 0/5 REQ ITEMS PROVEN · 65 LINES UNEXECUTED → HUMAN REVIEW',
    },
  ]

  for (let i = 0; i < expectedCases.length; i++) {
    const exp = expectedCases[i]
    const actual = AYA_ARBITER.cases[i]
    assert.equal(actual.id, exp.id)
    assert.equal(actual.tiltDeg, exp.tiltDeg)
    assert.deepEqual(Array.from(actual.activeTiers), exp.activeTiers)
    assert.equal(actual.equilibrium, exp.equilibrium)
    assert.equal(actual.sweepInputs, exp.sweepInputs)
    if (exp.selfDiffsFiltered !== undefined) {
      assert.equal(actual.selfDiffsFiltered, exp.selfDiffsFiltered)
    }
    if (exp.sweepDiffs !== undefined) {
      assert.equal(actual.sweepDiffs, exp.sweepDiffs)
    }
    assert.equal(formatAyaCaseReadout(actual), exp.readout)
    assert.equal(formatAyaCaseReadout(actual.id), exp.readout)
    assert.ok(typeof actual.summary === 'string' && actual.summary.length > 24)
  }

  // Verify Act 1, Act 2, Act 3 foreground Junction 2026 · Tieto Challenge and independent audit facts
  assert.equal(PROJECT_SANCTUARY_ACTS.aya.length, 3)
  const act0 = getProjectSanctuaryAct('aya', 0)
  const act1 = getProjectSanctuaryAct('aya', 1)
  const act2 = getProjectSanctuaryAct('aya', 2)
  assert.equal(act0.label, 'Junction 2026 · Tieto Challenge')
  assert.equal(act0.subtitle, 'Old-Code Arbiter for AI-Written PRs')
  assert.match(act0.body, /Roslyn|C#/)
  assert.match(act0.metrics, /Junction 2026/)
  assert.equal(act1.kind, 'aya-arbiter')
  assert.match(act2.body, /4 independent reviewers/)
  assert.match(act2.body, /51/)
  assert.match(act2.body, /16/)
  assert.match(act2.body, /K\*\.cs/)
  assert.match(act2.body, /sha256/)
  assert.match(act2.metrics, /0 auto-approvals/)

  // Behavioral SSR + gameActions.selectAyaCase + worldRef.selectedAyaCaseId mirror
  const SanctuaryPage = await loadLiveSanctuaryPage()
  try {
    assert.equal(getGameState().selectedAyaCaseId, 'ju26-issue-2297')
    assert.equal(worldRef.selectedAyaCaseId, 'ju26-issue-2297')

    gameActions.focusNode('aya', 1)
    for (let idx = 0; idx < expectedCases.length; idx++) {
      const exp = expectedCases[idx]
      gameActions.selectAyaCase(exp.id)
      assert.equal(getGameState().selectedAyaCaseId, exp.id)
      assert.equal(worldRef.selectedAyaCaseId, exp.id)

      const html = renderToStaticMarkup(React.createElement(SanctuaryPage))
      assert.match(html, new RegExp(`id="aya-graph-tab-${idx}"[^>]*aria-selected="true"`))
      assert.equal(
        html.replace(/&amp;/g, '&').includes(exp.readout),
        true,
        `SSR tabpanel must render deterministic readout for ${exp.id}`
      )
    }

    // Invalid case id is ignored safely
    gameActions.selectAyaCase('non-existent-pr')
    assert.equal(getGameState().selectedAyaCaseId, 'ju26-issue-2129')
    assert.equal(worldRef.selectedAyaCaseId, 'ju26-issue-2129')
  } finally {
    gameActions.selectAyaCase('ju26-issue-2297')
    gameActions.focusNode(null)
  }
})

test('Companion Robot includes curated AYA Junction 2026 Q&A and selectRobotQuestion clamps dynamically to ROBOT_QA.length - 1', async () => {
  const ayaQaIdx = ROBOT_QA.findIndex((item) => /AYA/i.test(item.question) && /Junction 2026/i.test(item.question))
  assert.ok(ayaQaIdx >= 0, 'ROBOT_QA must include a question about AYA at Junction 2026')
  assert.match(ROBOT_QA[ayaQaIdx].answer, /Tieto|Finland|Junction 2026/i)
  assert.match(ROBOT_QA[ayaQaIdx].answer, /old code|arbiter|Roslyn/i)

  const SanctuaryPage = await loadLiveSanctuaryPage()
  try {
    gameActions.focusNode('python-ai', 2)
    gameActions.selectRobotQuestion(ayaQaIdx)
    assert.equal(getGameState().robotQuestionIdx, ayaQaIdx)
    assert.equal(worldRef.robotQuestionIdx, ayaQaIdx)

    const html = renderToStaticMarkup(React.createElement(SanctuaryPage))
    assert.match(html, new RegExp(`id="robot-tab-${ayaQaIdx}"[^>]*aria-selected="true"`))
    assert.equal(html.includes(ROBOT_QA[ayaQaIdx].answer), true)

    // Upper clamp uses ROBOT_QA.length - 1
    gameActions.selectRobotQuestion(99)
    assert.equal(getGameState().robotQuestionIdx, ROBOT_QA.length - 1)
  } finally {
    gameActions.selectRobotQuestion(0)
    gameActions.focusNode(null)
  }
})

test('ayaArbiterKinematics maps all 4 Junction 2026 PRs, enforces exact rigid-body yoke suspension, damped settling, immediate snap, and 3D pick routing', () => {
  const DEG2RAD = Math.PI / 180
  const pivots = DEFAULT_AYA_ARBITER_PIVOTS
  const expected = [
    {
      id: 'ju26-issue-2297',
      tiltDeg: -14,
      equilibrium: false,
      activeTiers: [1],
      minAlarm: 0.85,
      lightColor: '#ff6e48',
    },
    {
      id: 'ju26-issue-2283',
      tiltDeg: -10,
      equilibrium: false,
      activeTiers: [1, 3],
      minAlarm: 0.72,
    },
    {
      id: 'ju26-issue-2234',
      tiltDeg: -12,
      equilibrium: false,
      activeTiers: [1, 2],
      minAlarm: 0.8,
    },
    {
      id: 'ju26-issue-2129',
      tiltDeg: 0,
      equilibrium: true,
      activeTiers: [3, 4],
      minAlarm: 0,
      lightColor: '#4ce0b3',
    },
  ]

  for (const exp of expected) {
    const target = resolveAyaArbiterTarget(exp.id)
    assert.equal(target.id, exp.id)
    assert.equal(target.tiltDeg, exp.tiltDeg)
    assert.ok(Math.abs(target.tiltRad - exp.tiltDeg * DEG2RAD) < 1e-9)
    assert.equal(target.equilibrium, exp.equilibrium)
    assert.deepEqual(Array.from(target.activeTiers), exp.activeTiers)
    if (exp.lightColor) {
      assert.equal(target.lightColor, exp.lightColor)
    }

    // Active tiers blaze >= 0.90; dormant tiers remain subtly legible around 0.08
    for (let tIdx = 0; tIdx < 6; tIdx++) {
      const tierNum = tIdx + 1
      if (exp.activeTiers.includes(tierNum)) {
        assert.ok(
          target.tierTargets[tIdx] >= 0.9,
          `${exp.id} active Tier ${tierNum} target must blaze >= 0.90`
        )
      } else {
        assert.ok(
          target.tierTargets[tIdx] >= 0.05 && target.tierTargets[tIdx] <= 0.14,
          `${exp.id} dormant Tier ${tierNum} target must stay subtle (${target.tierTargets[tIdx]})`
        )
      }
    }

    // Immediate deterministic snap (cameraOverride / shot preset mode): zero velocity & zero time drift
    const snapA = createAyaArbiterKineticState('ju26-issue-2297')
    const snapB = createAyaArbiterKineticState('ju26-issue-2129')
    stepAyaArbiterKinematics(snapA, {
      caseId: exp.id,
      actIndex: 1,
      delta: 1 / 60,
      time: 0.4,
      pivots,
      immediate: true,
    })
    stepAyaArbiterKinematics(snapB, {
      caseId: exp.id,
      actIndex: 1,
      delta: 1 / 60,
      time: 14.9,
      pivots,
      immediate: true,
    })

    assert.equal(snapA.tiltVel, 0)
    assert.ok(Math.abs(snapA.beamRotationZ - target.tiltRad) < 1e-9)
    assert.ok(Math.abs(snapA.beamRotationZ - snapB.beamRotationZ) < 1e-9)
    assert.deepEqual(snapA.oldPanRotation, [0, 0, 0])
    assert.deepEqual(snapA.newPanRotation, [0, 0, 0])

    // Exact rigid-body yoke linkage: pan top stays locked to beam tip at distance === panDrop
    const [bx, by, bz] = pivots.beamPivot
    const cosT = Math.cos(snapA.beamRotationZ)
    const sinT = Math.sin(snapA.beamRotationZ)
    assert.ok(Math.abs(snapA.oldPanPosition[0] - (bx - pivots.armHalfSpan * cosT)) < 1e-6)
    assert.ok(Math.abs(snapA.oldPanPosition[1] - (by - pivots.armHalfSpan * sinT - pivots.panDrop)) < 1e-6)
    assert.ok(Math.abs(snapA.oldPanPosition[2] - bz) < 1e-6)
    assert.ok(Math.abs(snapA.newPanPosition[0] - (bx + pivots.armHalfSpan * cosT)) < 1e-6)
    assert.ok(Math.abs(snapA.newPanPosition[1] - (by + pivots.armHalfSpan * sinT - pivots.panDrop)) < 1e-6)
    assert.ok(Math.abs(snapA.newPanPosition[2] - bz) < 1e-6)

    if (exp.tiltDeg < 0) {
      assert.ok(
        snapA.newPanPosition[1] < snapA.oldPanPosition[1] - 0.5,
        `${exp.id} negative tilt (${exp.tiltDeg}°) must drop new_pan below old_pan`
      )
      assert.ok(snapA.alarmBlend >= exp.minAlarm, `${exp.id} must raise regression alarmBlend`)
      assert.ok(
        snapA.lightPosition[0] > bx + 1.5,
        `${exp.id} regression alarm light must shift toward dropped new_pan`
      )
    } else {
      assert.ok(
        Math.abs(snapA.newPanPosition[1] - snapA.oldPanPosition[1]) < 1e-6,
        '#2129 equilibrium must hold new_pan and old_pan dead-level'
      )
      assert.equal(snapA.alarmBlend, 0)
      assert.ok(
        Math.abs(snapA.lightPosition[0] - bx) < 0.25,
        '#2129 equilibrium light must stay centered over fulcrum'
      )
    }
  }

  // Fallback for unknown caseId defaults safely to #2297
  assert.equal(resolveAyaArbiterTarget('unknown-case').id, 'ju26-issue-2297')

  // Damped 60fps convergence across PR transitions & heightened Act 3 signoffGlow
  const live = createAyaArbiterKineticState('ju26-issue-2297')
  for (let i = 0; i < 240; i++) {
    stepAyaArbiterKinematics(live, {
      caseId: 'ju26-issue-2129',
      actIndex: 1,
      delta: 1 / 60,
      time: i / 60,
      pivots,
      immediate: false,
    })
  }
  assert.ok(Math.abs(live.tiltRad) < 0.01, `Damped beam must converge to 0° on #2129 (got ${live.tiltRad})`)
  assert.ok(live.alarmBlend < 0.02, 'Alarm blend must damp to ~0 in #2129 equilibrium')
  assert.ok(live.tierOpacities[2] > 0.8 && live.tierOpacities[3] > 0.8, 'Tiers 3 & 4 must glow on #2129')
  assert.ok(live.tierOpacities[0] < 0.16, 'Tier 1 must recede on #2129')

  for (let i = 0; i < 240; i++) {
    stepAyaArbiterKinematics(live, {
      caseId: 'ju26-issue-2297',
      actIndex: 2,
      delta: 1 / 60,
      time: 4 + i / 60,
      pivots,
      immediate: false,
    })
  }
  assert.ok(
    Math.abs(live.tiltRad - -14 * DEG2RAD) < 0.015,
    `Damped beam must converge to -14° on #2297 (got ${(live.tiltRad / DEG2RAD).toFixed(2)}°)`
  )
  assert.ok(live.signoffGlow > 0.9, 'Act 3 must heighten signoffGlow for the Human Sign-Off Stone')

  // 3D raycast pick mapping across pans & Tier 1-4 Monoliths
  assert.equal(resolveAya3DPickCaseId('tier_1', 'ju26-issue-2129'), 'ju26-issue-2297')
  assert.equal(resolveAya3DPickCaseId('tier_1', 'ju26-issue-2297'), 'ju26-issue-2283')
  assert.equal(resolveAya3DPickCaseId('tier_1', 'ju26-issue-2283'), 'ju26-issue-2234')
  assert.equal(resolveAya3DPickCaseId('tier_1', 'ju26-issue-2234'), 'ju26-issue-2297')
  assert.equal(resolveAya3DPickCaseId('tier_2', 'ju26-issue-2297'), 'ju26-issue-2234')
  assert.equal(resolveAya3DPickCaseId('tier_3', 'ju26-issue-2297'), 'ju26-issue-2283')
  assert.equal(resolveAya3DPickCaseId('tier_4', 'ju26-issue-2297'), 'ju26-issue-2129')
  assert.equal(resolveAya3DPickCaseId('new_pan', 'ju26-issue-2297'), 'ju26-issue-2283')
  assert.equal(resolveAya3DPickCaseId('new_pan', 'ju26-issue-2129'), 'ju26-issue-2297')
  assert.equal(resolveAya3DPickCaseId('old_pan', 'ju26-issue-2297'), 'ju26-issue-2129')
  assert.equal(resolveAya3DPickCaseId('old_pan', 'ju26-issue-2129'), 'ju26-issue-2297')

  // Static 60fps loop & zero-re-render wiring guard on AyaSanctuaryBase
  const projSrc = readText('src/paint/worlds/PaintedProjectSanctuaries.jsx')
  assert.match(projSrc, /stepAyaArbiterKinematics/, 'AyaSanctuaryBase must step deterministic arbiter kinematics')
  assert.match(projSrc, /resolveAya3DPickCaseId/, 'AyaSanctuaryBase must wire 3D raycast picking')
  assert.match(projSrc, /\(e\?\.delta\s*\?\?\s*0\)\s*>\s*6/, 'AyaSanctuaryBase 3D clicks must guard against >6px drags')
  assert.match(projSrc, /gameActions\.scrollToChapter\(\s*'aya'\s*,\s*1\s*\)/, 'AyaSanctuaryBase 3D clicks must navigate via scrollToChapter')
  assert.equal(/useGameState\s*\(/.test(projSrc), false, 'AyaSanctuaryBase must not subscribe to useGameState() in 60fps loop')
})
