import { AYA_ARBITER, DATAHELPER_GRAPH, ROBOT_QA, VALENHACK_GRAPH } from './portfolioData.js'

export const DISCIPLINE_SANCTUARY_IDS = Object.freeze([
  'origins',
  'tech',
  'python-ai',
  'data-science',
])

export const PROJECT_SANCTUARY_IDS = Object.freeze(['aya', 'valenhack', 'datahelper'])

export function parseSanctuaryMetricItems(metrics) {
  if (typeof metrics !== 'string' || !metrics.trim()) return Object.freeze([])
  return Object.freeze(
    metrics
      .split('·')
      .map((item) => item.trim())
      .filter(Boolean)
  )
}

function freezeSegments(segments) {
  return Object.freeze(segments.map((seg) => Object.freeze(seg)))
}

export const DISCIPLINE_SANCTUARY_ACTS = Object.freeze({
  origins: Object.freeze([
    Object.freeze({
      act: 0,
      headline: 'Perseverance over talent',
      headlineSegments: freezeSegments([
        { text: 'Perseverance', tone: 'focal' },
        { type: 'emblem', sanctuaryId: 'origins' },
        { text: 'over', tone: 'quiet' },
        { text: 'talent', tone: 'focal' },
      ]),
      subtitle: 'Any problem breaks into pieces',
    }),
    Object.freeze({
      act: 1,
      lead: 'One line at thirteen',
      body: 'It started at age thirteen with a single line of code. Small experimental scripts grew into ambitious systems, and every new idea pushed me to master the next layer.',
    }),
    Object.freeze({
      act: 2,
      lead: 'Craft across mediums',
      body: 'I rely on perseverance over talent across code, Data Science, basketball, and music production, where sculpting a frequency in a DAW and aligning an interface demand the exact same precision.',
      metrics: '13y start · Python · SQL · DAW Hz',
      metricItems: parseSanctuaryMetricItems('13y start · Python · SQL · DAW Hz'),
    }),
  ]),
  tech: Object.freeze([
    Object.freeze({
      act: 0,
      headline: 'Linear algebra you fly through',
      headlineSegments: freezeSegments([
        { text: 'Linear algebra', tone: 'focal' },
        { type: 'emblem', sanctuaryId: 'tech' },
        { text: 'you', tone: 'quiet' },
        { text: 'fly through', tone: 'focal' },
      ]),
      subtitle: 'From first principles to immersive 3D',
    }),
    Object.freeze({
      act: 1,
      lead: 'Debugging into form',
      body: 'I love the unforgiving logic of math and code. Hours of debugging are how an abstract idea becomes tactile. I began in frontend, then expanded into Python and backend systems.',
    }),
    Object.freeze({
      act: 2,
      lead: 'Modular code, spatial math',
      body: 'React keeps interfaces modular and responsive while Three.js and custom GLSL shaders turn linear algebra into real-time spatial worlds.',
      metrics: 'React · Three.js · GLSL · Python · SQL',
      metricItems: parseSanctuaryMetricItems('React · Three.js · GLSL · Python · SQL'),
    }),
  ]),
  'python-ai': Object.freeze([
    Object.freeze({
      act: 0,
      headline: 'From idea to prototype',
      headlineSegments: freezeSegments([
        { text: 'From', tone: 'quiet' },
        { text: 'idea', tone: 'focal' },
        { type: 'emblem', sanctuaryId: 'python-ai' },
        { text: 'to', tone: 'quiet' },
        { text: 'prototype', tone: 'focal' },
      ]),
      subtitle: 'Building a data-driven foundation at UPV',
    }),
    Object.freeze({
      act: 1,
      lead: 'Verifiable retrieval',
      body: 'Studying Data Science at Universitat Politècnica de València (UPV) grounds every software project I build in mathematical and statistical rigor. In Python, I build practical AI and RAG systems that automate real workflows: verifiable engineering and clear retrieval, never opaque black boxes.',
      metrics: 'UPV Data Science · Python · RAG',
      metricItems: parseSanctuaryMetricItems('UPV Data Science · Python · RAG'),
    }),
    Object.freeze({
      act: 2,
      kind: 'companion-dialogue',
      lead: 'Ask the Companion Robot',
      promptLabel: 'Companion Robot prompts',
    }),
  ]),
  'data-science': Object.freeze([
    Object.freeze({
      act: 0,
      headline: 'Wildfire spread prediction',
      headlineSegments: freezeSegments([
        { text: 'Wildfire', tone: 'focal' },
        { text: 'spread', tone: 'quiet' },
        { type: 'emblem', sanctuaryId: 'data-science' },
        { text: 'prediction', tone: 'focal' },
      ]),
      subtitle: 'Centinela · Physics & terrain-wind modeling',
    }),
    Object.freeze({
      act: 1,
      lead: 'Physics on 30 m relief',
      body: 'Centinela is a physics-based wildfire engine built in Python and Numba for Extremadura and the western Iberian Peninsula. On a 30 m topographic grid, it couples Rothermel spread, WindNinja terrain wind, Minimum Travel Time propagation, ember spotting, and Sentinel-2 across 6 weather scenarios.',
    }),
    Object.freeze({
      act: 2,
      lead: 'Validated on 624 real fires',
      body: 'Benchmarked on 624 real wildfires (2016–2026) and scored without suppression bias on 158 fires with free-burning first-24h fronts (6 scenarios, ±3 h): v28 reaches 77% arrival accuracy overall, 86% on unobstructed free paths (117 fires), and 0.78 Dice extent overlap.',
      metrics: '77% free-fire · 86% free-path · 158 fires · 30 m · Python/Numba',
      metricItems: parseSanctuaryMetricItems(
        '77% free-fire · 86% free-path · 158 fires · 30 m · Python/Numba'
      ),
    }),
  ]),
})

export const COMPANION_ROBOT_PROMPTS = Object.freeze(
  ROBOT_QA.map((item) =>
    Object.freeze({
      q: item.question,
      a: item.answer,
      question: item.question,
      answer: item.answer,
    })
  )
)

export const PROJECT_SANCTUARY_ACTS = Object.freeze({
  aya: Object.freeze([
    Object.freeze({
      act: 0,
      headline: 'AYA at Junction 2026',
      headlineSegments: freezeSegments([
        { text: 'AYA', tone: 'focal' },
        { type: 'emblem', sanctuaryId: 'aya' },
        { text: 'at', tone: 'quiet' },
        { text: 'Junction 2026', tone: 'focal' },
      ]),
      label: 'Junction 2026 · Tieto Challenge',
      subtitle: 'Old-Code Arbiter for AI-Written PRs',
      body: 'Built in Finland for the Tieto Challenge—how can humans trust AI-written code without trusting a second LLM? AYA compiles Old vs. New C# on Roslyn, sweeps 2,500+ rule-built syntax inputs, drops 15 model false alarms, and orders every touched unit across 6 fixed tiers.',
      metrics: 'Junction 2026 · 3/4 green PRs broken · 2,500+ rule sweep · 15 false alarms dropped',
      metricItems: parseSanctuaryMetricItems(
        'Junction 2026 · 3/4 green PRs broken · 2,500+ rule sweep · 15 false alarms dropped'
      ),
    }),
    Object.freeze({
      act: 1,
      kind: 'aya-arbiter',
      lead: 'Old-code arbiter bench',
      label: 'Old-Code Arbiter Bench',
      body: 'Four AI-written PRs to MessagePack-CSharp all passed ~1,250 existing tests. Select a challenge branch to run Old vs. New arbitration across rule-built sweeps, --mutate reverts, and kept regressions.',
    }),
    Object.freeze({
      act: 2,
      lead: 'Human sign-off, never auto-approve',
      label: 'Independent Audit & Human Sign-Off',
      body: 'Tested beside 4 independent reviewers at Junction: 51 reviewer tests entered AYA’s arbiter, turning 16 true regressions into permanent K*.cs checks and separating 8 pre-existing bugs. Every number locks to sha256 evidence.json—and a named human decides how far down the 6 tiers to read and signs.',
      metrics: '51 reviewer tests · 16 kept K*.cs · sha256 evidence.json · 0 auto-approvals',
      metricItems: parseSanctuaryMetricItems(
        '51 reviewer tests · 16 kept K*.cs · sha256 evidence.json · 0 auto-approvals'
      ),
    }),
  ]),
  valenhack: Object.freeze([
    Object.freeze({
      act: 0,
      headline: 'ValenHack',
      headlineSegments: freezeSegments([
        { text: 'ValenHack', tone: 'focal' },
        { type: 'emblem', sanctuaryId: 'valenhack' },
        { text: 'civic graph', tone: 'quiet' },
      ]),
      label: 'Municipal Labyrinth',
      subtitle: 'Claude + BFS Municipal Graph Navigator',
      body: 'A hackathon Manifest V3 Chrome extension and Python server mapping 941 crawled València City Council pages (911 catalog procedures) and 3,839 links across www.valencia.es and Sede Electrónica into a shortest-path graph with zero hallucinated URLs.',
      metrics: '941 pages · 3,839 links · 911 procedures · BFS · Alt+G',
      metricItems: parseSanctuaryMetricItems(
        '941 pages · 3,839 links · 911 procedures · BFS · Alt+G'
      ),
    }),
    Object.freeze({
      act: 1,
      kind: 'valenhack-routes',
      lead: 'Shortest-path routes',
      label: 'Shortest-Path Routes',
      body: 'Claude maps natural Spanish intent to official catalog procedures (with local n-gram fallback), while BFS traces the shortest verified click path from your current page—recalculating live if you stray. Select a citizen request below.',
    }),
    Object.freeze({
      act: 2,
      lead: 'Voice & bat guide',
      label: 'Voice & Bat Guide',
      body: 'Press Alt+G to speak via Chrome’s Web Speech API or type in the Shadow DOM panel. An animated bat flies to each link, highlights collapsed menus first, and prefetches the next page while guiding you click by click to the procedure.',
      metrics: 'Alt+G · Web Speech · Shadow DOM · 0 hallucinated URLs',
      metricItems: parseSanctuaryMetricItems(
        'Alt+G · Web Speech · Shadow DOM · 0 hallucinated URLs'
      ),
    }),
  ]),
  datahelper: Object.freeze([
    Object.freeze({
      act: 0,
      headline: 'DataHelper',
      headlineSegments: freezeSegments([
        { text: 'DataHelper', tone: 'focal' },
        { type: 'emblem', sanctuaryId: 'datahelper' },
        { text: 'dual-plane RAG', tone: 'quiet' },
      ]),
      label: 'Multimodal Ingest',
      subtitle: 'Knowledge Graph + Relational SQL',
      body: 'Standard vector RAG fails on global summaries and exact arithmetic over messy files. DataHelper ingests PDF, XML, XLS, and WAV into an upper Knowledge Graph tethered to a lower Relational SQL plane.',
      metrics: 'PDF · XML · XLS · WAV · 12 KG + 8 SQL',
      metricItems: parseSanctuaryMetricItems('PDF · XML · XLS · WAV · 12 KG + 8 SQL'),
    }),
    Object.freeze({
      act: 1,
      kind: 'datahelper-modes',
      lead: 'Dual Graph + SQL',
      label: 'Dual Graph + SQL',
      body: 'Hover or select a dual-index retrieval mode to illuminate upper Knowledge Graph communities, lower Relational SQL tables, and their vertical tethers.',
    }),
    Object.freeze({
      act: 2,
      lead: 'Hybrid retrieval',
      label: 'Hybrid Retrieval',
      body: 'Elevated PDF, XLS, and WAV extractions feed a hybrid Graph-RAG synthesis router combining community reasoning with deterministic SQL aggregations for verifiable row-level figures.',
      metrics: 'PDF · XLS · WAV · Graph-RAG + SQL',
      metricItems: parseSanctuaryMetricItems('PDF · XLS · WAV · Graph-RAG + SQL'),
    }),
  ]),
})

const VALEN_NODE_LABEL_MAP = Object.freeze(
  Object.fromEntries(VALENHACK_GRAPH.nodes.map((item) => [item.id, item.label]))
)

const DATAHELPER_NODE_TOKEN_MAP = Object.freeze(
  Object.fromEntries(
    DATAHELPER_GRAPH.nodes.map((item) => [
      item.id,
      item.label.startsWith('sql.') ? item.label : item.id.replace(/\s+/g, ''),
    ])
  )
)

const DATAHELPER_LAYER_LABELS = Object.freeze({
  both: 'KG + SQL',
  kg: 'KG',
  sql: 'SQL',
})

export function clampSanctuaryAct(actIndex = 0) {
  if (!Number.isFinite(actIndex)) return 0
  return Math.max(0, Math.min(2, Math.round(actIndex)))
}

export function getDisciplineSanctuaryAct(sanctuaryId, actIndex = 0) {
  const acts = DISCIPLINE_SANCTUARY_ACTS[sanctuaryId]
  if (!acts) return null
  return acts[clampSanctuaryAct(actIndex)] || acts[0]
}

export function getProjectSanctuaryAct(sanctuaryId, actIndex = 0) {
  const acts = PROJECT_SANCTUARY_ACTS[sanctuaryId]
  if (!acts) return null
  return acts[clampSanctuaryAct(actIndex)] || acts[0]
}

export function getValenRouteHopLabels(route) {
  const resolved =
    typeof route === 'string'
      ? VALENHACK_GRAPH.routes.find((item) => item.id === route) || VALENHACK_GRAPH.routes[0]
      : route
  if (!resolved || !Array.isArray(resolved.path)) return []
  return resolved.path.map((hopId) => VALEN_NODE_LABEL_MAP[hopId] || hopId)
}

export function getDataHelperModeTokens(mode) {
  const resolved =
    typeof mode === 'string'
      ? DATAHELPER_GRAPH.modes.find((item) => item.id === mode) || DATAHELPER_GRAPH.modes[0]
      : mode
  if (!resolved || !Array.isArray(resolved.highlightPath)) return []
  return resolved.highlightPath.map((nodeId) => DATAHELPER_NODE_TOKEN_MAP[nodeId] || nodeId)
}

export function formatAyaCaseReadout(ayaCase) {
  const resolved =
    typeof ayaCase === 'string'
      ? AYA_ARBITER.cases.find((item) => item.id === ayaCase) || AYA_ARBITER.cases[0]
      : ayaCase
  if (!resolved) return ''
  return resolved.readout || ''
}

export function formatDataHelperModeReadout(mode) {
  const resolved =
    typeof mode === 'string'
      ? DATAHELPER_GRAPH.modes.find((item) => item.id === mode) || DATAHELPER_GRAPH.modes[0]
      : mode
  if (!resolved) return ''
  const layerLabel = DATAHELPER_LAYER_LABELS[resolved.activeLayer] || 'KG + SQL'
  const tokens = getDataHelperModeTokens(resolved)
  const preview = tokens.slice(0, 4).join(' · ')
  const suffix = tokens.length > 4 ? ` · +${tokens.length - 4}` : ''
  return `${layerLabel} · ${tokens.length} nodes${preview ? ` · ${preview}${suffix}` : ''}`
}

export function getNextGraphControlIndex(currentIndex, key, count) {
  if (!Number.isFinite(count) || count <= 0) return null
  const safeCurrent = Math.max(0, Math.min(count - 1, Math.round(currentIndex || 0)))
  if (key === 'ArrowDown') return (safeCurrent + 1) % count
  if (key === 'ArrowUp') return (safeCurrent - 1 + count) % count
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  return null
}

export function getNextRobotPromptIndex(
  currentIndex,
  key,
  count = COMPANION_ROBOT_PROMPTS.length
) {
  return getNextGraphControlIndex(currentIndex, key, count)
}
