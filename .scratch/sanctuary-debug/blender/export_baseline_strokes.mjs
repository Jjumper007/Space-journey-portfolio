import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { BRUSH_NAMES } from '../../../src/paint/brushAtlas.js'
import { unpackStrokeFlags } from '../../../src/paint/strokeCloud.js'
import { buildOriginsStrokeGeometries } from '../../../src/paint/worlds/originsStrokes.js'
import { buildTechJourneyStrokeGeometries } from '../../../src/paint/worlds/techJourneyStrokes.js'
import { buildPythonAiStrokeClouds } from '../../../src/paint/worlds/pythonAiStrokes.js'
import { buildCompanionRobotStrokeClouds } from '../../../src/paint/actors/companionRobotStrokes.js'
import {
  buildProjectSanctuaryBaseStrokes,
  buildDataHelperGraphModel,
  buildDataHelperGraphStrokes,
  buildValenHackGraphModel,
  buildValenHackGraphStrokes,
} from '../../../src/paint/worlds/projectGraphsStrokes.js'
import { buildDataScienceStrokeClouds } from '../../../src/paint/worlds/dataScienceStrokes.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const outDir = path.join(__dirname, 'baseline')
fs.mkdirSync(outDir, { recursive: true })

const r4 = (v) => Math.round(Number(v || 0) * 10000) / 10000

function extractGeometryStrokes(geo) {
  if (!geo || !geo.attributes || !geo.attributes.aPosPart) return []
  const posPart = geo.attributes.aPosPart.array
  const dirLen = geo.attributes.aDirLen.array
  const normWid = geo.attributes.aNormWid.array
  const colEmit = geo.attributes.aColEmit.array
  const style = geo.attributes.aStyle.array
  const reveal = geo.attributes.aReveal.array
  const shape = geo.attributes.aShape.array
  const count = geo.instanceCount ?? posPart.length / 4

  const strokes = new Array(count)
  for (let i = 0; i < count; i++) {
    const o = i * 4
    const brushIdx = Math.max(0, Math.min(15, Math.round(style[o + 1])))
    const flagsBits = Math.round(style[o + 3])
    strokes[i] = {
      pos: [r4(posPart[o]), r4(posPart[o + 1]), r4(posPart[o + 2])],
      partId: Math.round(posPart[o + 3]),
      dir: [r4(dirLen[o]), r4(dirLen[o + 1]), r4(dirLen[o + 2])],
      len: r4(dirLen[o + 3]),
      normal: [r4(normWid[o]), r4(normWid[o + 1]), r4(normWid[o + 2])],
      wid: r4(normWid[o + 3]),
      colorRgb: [r4(colEmit[o]), r4(colEmit[o + 1]), r4(colEmit[o + 2])],
      emit: r4(colEmit[o + 3]),
      seed: r4(style[o]),
      brush: BRUSH_NAMES[brushIdx] || 'flat',
      brushIdx,
      pressure: r4(style[o + 2]),
      flags: flagsBits,
      decodedFlags: unpackStrokeFlags(flagsBits),
      delay: r4(reveal[o]),
      grow: r4(reveal[o + 1]),
      ao: r4(reveal[o + 2]),
      layerPass: Math.round(reveal[o + 3]),
      bend: r4(shape[o]),
      lift: r4(shape[o + 1]),
      sway: r4(shape[o + 2]),
      aux: r4(shape[o + 3]),
    }
  }
  return strokes
}

function saveBaseline(id, payload) {
  const fp = path.join(outDir, `${id}.json`)
  let total = 0
  for (const arr of Object.values(payload.layers)) {
    total += arr.length
  }
  payload.totalStrokes = total
  fs.writeFileSync(fp, JSON.stringify(payload))
  console.log(`Exported ${id}: ${total} strokes across [${Object.keys(payload.layers).join(', ')}] -> ${fp}`)
}

// 1. Origins
{
  const g = buildOriginsStrokeGeometries(41093)
  const layers = {
    solid: extractGeometryStrokes(g.solidGeo),
    water: extractGeometryStrokes(g.waterGeo),
    glow: extractGeometryStrokes(g.glowGeo),
    orbit: extractGeometryStrokes(g.orbitGeo),
  }
  g.fragmentGeos.forEach((fg, idx) => {
    layers[`fragment_${idx}`] = extractGeometryStrokes(fg)
  })
  saveBaseline('origins', { id: 'origins', groupOffset: [0, 0, 0], layers })
}

// 2. Tech Journey
{
  const g = buildTechJourneyStrokeGeometries(8831)
  saveBaseline('tech', {
    id: 'tech',
    groupOffset: [0, -4.2, 0],
    layers: {
      solid: extractGeometryStrokes(g.solidGeo),
      wash: extractGeometryStrokes(g.washGeo),
      glow: extractGeometryStrokes(g.glowGeo),
    },
  })
}

// 3. Python & AI + Companion Robot
{
  const py = buildPythonAiStrokeClouds({ seed: 6301, portalClip: false })
  const rb = buildCompanionRobotStrokeClouds({ seed: 7301, portalClip: false })
  saveBaseline('python-ai', {
    id: 'python-ai',
    groupOffset: [0, -3.55, 0],
    robotScale: 1.48,
    layers: {
      terrace_solid: extractGeometryStrokes(py.solidGeo),
      pool_water: extractGeometryStrokes(py.waterGeo),
      pool_glint: extractGeometryStrokes(py.glintGeo),
      robot_head_solid: extractGeometryStrokes(rb.headSolidGeo),
      robot_head_glow: extractGeometryStrokes(rb.headGlowGeo),
      robot_torso_solid: extractGeometryStrokes(rb.torsoSolidGeo),
      robot_torso_glow: extractGeometryStrokes(rb.torsoGlowGeo),
      robot_left_arm: extractGeometryStrokes(rb.leftArmGeo),
      robot_right_arm: extractGeometryStrokes(rb.rightArmGeo),
    },
  })
}

// 4. DataHelper
{
  const base = buildProjectSanctuaryBaseStrokes('datahelper', { seed: 7907, portalClip: false })
  const gm = buildDataHelperGraphModel('hybrid')
  const gs = buildDataHelperGraphStrokes(gm, { portalClip: false })
  saveBaseline('datahelper', {
    id: 'datahelper',
    groupOffset: [0, 0, 0],
    graphOffset: [3.4, 0.35, -1.6],
    layers: {
      base_opaque: extractGeometryStrokes(base.opaqueGeo),
      base_additive: extractGeometryStrokes(base.additiveGeo),
      graph_sql_deck_opaque: extractGeometryStrokes(gs.sqlDeckOpaqueGeo),
      graph_sql_deck_grid: extractGeometryStrokes(gs.sqlDeckGridGeo),
      graph_nodes_opaque: extractGeometryStrokes(gs.nodesOpaqueGeo),
      graph_nodes_additive: extractGeometryStrokes(gs.nodesAdditiveGeo),
      graph_kg_edges: extractGeometryStrokes(gs.kgEdgesGeo),
      graph_sql_edges: extractGeometryStrokes(gs.sqlEdgesGeo),
      graph_bridges_active: extractGeometryStrokes(gs.bridgesActiveGeo),
    },
  })
}

// 5. ValenHack
{
  const base = buildProjectSanctuaryBaseStrokes('valenhack', { seed: 7701, portalClip: false })
  const gm = buildValenHackGraphModel('tributos')
  const gs = buildValenHackGraphStrokes(gm, { portalClip: false })
  saveBaseline('valenhack', {
    id: 'valenhack',
    groupOffset: [0, 0, 0],
    graphOffset: [6.2, 2.1, -6.5],
    layers: {
      base_opaque: extractGeometryStrokes(base.opaqueGeo),
      base_additive: extractGeometryStrokes(base.additiveGeo),
      graph_nodes_opaque: extractGeometryStrokes(gs.nodesOpaqueGeo),
      graph_nodes_additive: extractGeometryStrokes(gs.nodesAdditiveGeo),
      graph_route_core: extractGeometryStrokes(gs.routeCoreGeo),
      graph_route_halo: extractGeometryStrokes(gs.routeHaloGeo),
      graph_bg_edges: extractGeometryStrokes(gs.bgEdgesGeo),
      graph_bat_guide: extractGeometryStrokes(gs.batGeo),
    },
  })
}

// 6. Data Science
{
  const ds = buildDataScienceStrokeClouds({ seed: 9101, portalClip: false })
  saveBaseline('data-science', {
    id: 'data-science',
    groupOffset: [0, -2.4, 0],
    layers: {
      terrain: extractGeometryStrokes(ds.terrainGeo),
      foliage: extractGeometryStrokes(ds.foliageGeo),
      wind: extractGeometryStrokes(ds.windGeo),
      packets: extractGeometryStrokes(ds.packetGeo),
    },
  })
}
