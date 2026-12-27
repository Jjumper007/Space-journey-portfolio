import { DATAHELPER_GRAPH, ROBOT_QA, VALENHACK_GRAPH } from './portfolioData.js'

export const DISCIPLINE_SANCTUARY_IDS = Object.freeze([
  'origins',
  'tech',
  'python-ai',
  'data-science',
])

export const PROJECT_SANCTUARY_IDS = Object.freeze(['valenhack', 'datahelper'])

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
      subtitle: 'Topographic wind & spread modeling',
    }),
    Object.freeze({
      act: 1,
      lead: 'Relief and slope gradients',
      body: 'My flagship pure Data Science project models wildfire spread by fusing environmental variables with 3D topographic relief and slope gradients.',
    }),
    Object.freeze({
      act: 2,
      lead: 'Validated on real terrain',
      body: 'Validated on real terrain, the model reaches 70% accuracy on free-burning fire prediction paired with terrain-simulated wind vectors at 80% effectiveness.',
      metrics: '70% fire accuracy · 80% terrain-wind · Python',
      metricItems: parseSanctuaryMetricItems('70% fire accuracy · 80% terrain-wind · Python'),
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
      subtitle: 'Claude + Municipal Graph Navigator',
      body: 'A hackathon Chrome extension turning 941 crawled València City Council pages and 3,839 links across www.valencia.es and Sede Electrónica into a deterministic shortest-path graph with zero hallucinated URLs.',
      metrics: '941 pages · 3,839 links · 20 nodes · BFS · Alt+G',
      metricItems: parseSanctuaryMetricItems('941 pages · 3,839 links · 20 nodes · BFS · Alt+G'),
    }),
    Object.freeze({
      act: 1,
      kind: 'valenhack-routes',
      lead: 'Shortest-path routes',
      label: 'Shortest-Path Routes',
      body: 'Hover or select a real citizen request to illuminate its verified breadth-first shortest path across the 20 municipal nodes.',
    }),
    Object.freeze({
      act: 2,
      lead: 'Voice & bat guide',
      label: 'Voice & Bat Guide',
      body: 'Press Alt+G in Chrome to speak your request in natural Spanish. An animated bat guide walks button by button across the exact DOM procedure with zero invented links.',
      metrics: 'Alt+G · Chrome DOM · 0 hallucinated URLs',
      metricItems: parseSanctuaryMetricItems('Alt+G · Chrome DOM · 0 hallucinated URLs'),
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
