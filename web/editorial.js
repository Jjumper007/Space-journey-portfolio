// Stateless Vanilla Editorial Surface Projector for Painted Ignition.
// Zero React, zero external libraries; projects strictly from Blood's FramePlan
// and dispatches canonical FrameInput action codes back to Blood.

export const EDITORIAL_ACTIONS = Object.freeze({
  NONE: 0,
  TRIGGER_PULSE: 1,
  JUMP_STOP: 2,
  JUMP_TIMELINE_MILLI: 3,
  STEP_STOP: 4,
  DISMISS_INTRO: 5,
  TOGGLE_CLEAN_CANVAS: 6,
  TOGGLE_AUDIO: 7,
  SELECT_CASE_OR_MODE: 8,
  SELECT_ROBOT_QA: 9,
})

// Canonical PISB1 Sanctuary IDs (0..6) matching sanctuary_fan.blood
export const SANCTUARY_ID = Object.freeze({
  ORIGINS: 0,
  TECH: 1,
  PYTHON_AI: 2,
  AYA: 3,
  DATAHELPER: 4,
  VALENHACK: 5,
  DATA_SCIENCE: 6,
  NONE: 0xffffffff,
})

const SANCTUARY_SLUGS = Object.freeze([
  'origins',
  'tech',
  'python-ai',
  'aya',
  'datahelper',
  'valenhack',
  'data-science',
])

const SANCTUARY_ID_TO_TOUR_STOP = Object.freeze([1, 2, 3, 4, 7, 6, 5])
export const TOUR_STOP_TO_SANCTUARY_ID = Object.freeze([-1, 0, 1, 2, 3, 6, 5, 4])

// Exact One Thread 8-stop Chapter Rail (matching one_thread.blood timeline centers)
export const CHAPTER_RAIL_STOPS = Object.freeze([
  Object.freeze({ stopIdx: 0, id: 'entry-portal', sanctuaryId: -1, numberLabel: '00', title: 'Threshold', scrollProgress: 0.0 }),
  Object.freeze({ stopIdx: 1, id: 'origins', sanctuaryId: 0, numberLabel: '01', title: 'Origins', scrollProgress: 0.08516 }),
  Object.freeze({ stopIdx: 2, id: 'tech', sanctuaryId: 1, numberLabel: '02', title: 'Technical Journey', scrollProgress: 0.22668 }),
  Object.freeze({ stopIdx: 3, id: 'python-ai', sanctuaryId: 2, numberLabel: '03', title: 'Python & AI', scrollProgress: 0.36819 }),
  Object.freeze({ stopIdx: 4, id: 'aya', sanctuaryId: 3, numberLabel: '04', title: 'AYA', scrollProgress: 0.50971 }),
  Object.freeze({ stopIdx: 5, id: 'data-science', sanctuaryId: 6, numberLabel: '05', title: 'Data Science', scrollProgress: 0.65122 }),
  Object.freeze({ stopIdx: 6, id: 'valenhack', sanctuaryId: 5, numberLabel: '06', title: 'ValenHack', scrollProgress: 0.79274 }),
  Object.freeze({ stopIdx: 7, id: 'datahelper', sanctuaryId: 4, numberLabel: '07', title: 'DataHelper', scrollProgress: 0.93425 }),
])

// Exact segment end boundaries matching one_thread.blood (total weight = 15.97)
const TIMELINE_SEGMENT_ENDS = Object.freeze([
  1.15 / 15.97,
  2.41 / 15.97,
  3.41 / 15.97,
  4.67 / 15.97,
  5.67 / 15.97,
  6.93 / 15.97,
  7.93 / 15.97,
  9.19 / 15.97,
  10.19 / 15.97,
  11.45 / 15.97,
  12.45 / 15.97,
  13.71 / 15.97,
  14.71 / 15.97,
  1.0,
])

const STYLE_NAMES = Object.freeze(['impasto', 'swirl', 'palette-knife', 'watercolour', 'gold-leaf'])
const CROSSFADE_EXIT_MS = 420
const RAIL_FILL_EPSILON = 0.0004
const INTRO_WHEEL_MIN_DELTA = 4
const INTRO_WHEEL_TIMELINE_SCALE = 0.00018
const INTRO_TOUCH_SWIPE_DEADZONE = 18
const INTRO_TOUCH_TIMELINE_SCALE = 0.00024

const POINTER_PLANE_MAX_PX = Object.freeze({
  headline: 6,
  emblem: 10,
  prose: 3,
})

// ============================================================================
// Authentic Portfolio Content (Ported Verbatim from sanctuaryPageContent.js & portfolioData.js)
// ============================================================================

const ROBOT_QA = Object.freeze([
  Object.freeze({
    q: 'How did AYA earn human trust at Junction 2026?',
    a: 'Built in Finland for the Tieto Challenge at Junction 2026, AYA never asks you to believe a second LLM. It compiles Old vs. New C# on Roslyn, lets the old code act as the arbiter across 2,500+ rule-built inputs, drops 15 model false alarms, and ranks every touched unit across 6 tiers for a named human to sign.',
  }),
  Object.freeze({
    q: 'What is Centinela (Wildfire Prediction)?',
    a: 'Beep boop. Centinela is Juan’s physics-based wildfire propagation engine in Python and Numba. On a 30 m topographic grid, it combines Rothermel spread, WindNinja terrain wind, ember spotting, and 6 weather scenarios—reaching 77% ±3 h arrival accuracy across 158 free-burning first-24h wildfires and 86% on unobstructed free paths.',
  }),
  Object.freeze({
    q: 'What is ValenHack?',
    a: 'ValenHack is a hackathon Chrome extension (Manifest V3) and Python server for València City Council. Speak via Alt+G or type in natural Spanish: Claude selects from 911 indexed procedures, BFS finds the shortest verified path across 941 pages and 3,839 links with zero hallucinated URLs, and an animated bat guides you click by click.',
  }),
  Object.freeze({
    q: 'How does DataHelper avoid hallucinations?',
    a: 'DataHelper indexes messy PDFs, spreadsheets, and audio twice: a Knowledge Graph handles global relationships while a Relational SQL layer computes exact numbers deterministically.',
  }),
  Object.freeze({
    q: 'What does Juan study and build with?',
    a: 'Juan studies Data Science at Universitat Politècnica de València (UPV), combining Python, SQL, and machine learning with React, Three.js, and custom GLSL shaders.',
  }),
  Object.freeze({
    q: 'How did Juan start coding?',
    a: 'At age thirteen with a single line of code. Whether debugging shaders, training models, or mixing frequencies in a DAW, his rule is perseverance over talent.',
  }),
])

const AYA_CASES = Object.freeze([
  Object.freeze({
    id: 'ju26-issue-2297',
    prompt: '#2297 · Coverage Attribute (237 files)',
    readout: 'TIER 1 · 2,995 SWEEP INPUTS · 1,811 SELF-DIFFS FILTERED · 3 USER BUILDS FAIL (CS0579)',
    summary:
      'Passed all ~1,250 existing tests, yet AYA’s 2,995-input rule sweep separates 1,811 harmless self-diffs and catches 3 user projects breaking with duplicate ExcludeFromCodeCoverage (CS0579).',
  }),
  Object.freeze({
    id: 'ju26-issue-2283',
    prompt: '#2283 · Referenced Assembly Crash (4 files)',
    readout: 'TIERS 1 & 3 · 2,542 SWEEP · REFERENCED-TYPE ERRORS DROPPED · FILTER NEEDED BY 1 AGENT TEST',
    summary:
      'Silently drops diagnostics on defective referenced-assembly types (caught by a kept K*.cs regression test), while --mutate undoes parts of the diff to prove the new check is needed by only 1 agent-written test.',
  }),
  Object.freeze({
    id: 'ju26-issue-2234',
    prompt: '#2234 · Analyzer & Suppress Gen (4 files)',
    readout: 'TIERS 1 & 2 · 2,542 SWEEP (49 DIFFS) · LOST DIAGNOSTIC & REPEATED-KEY COMPILE BREAK · 4 UNNEEDED LINES',
    summary:
      '34-operator C# syntax alterations expose 49 behavioural divergences across 2,542 inputs: a lost analyzer diagnostic, generated code failing to compile on repeated keys, and 4 lines removable with every test still green.',
  }),
  Object.freeze({
    id: 'ju26-issue-2129',
    prompt: '#2129 · Cross-Assembly Formatters (28 files · New Feature)',
    readout: 'TIERS 3 & 4 · 0 REGRESSIONS (2,542 SWEEP) · 0/5 REQ ITEMS PROVEN · 65 LINES UNEXECUTED → HUMAN REVIEW',
    summary:
      'All 2,542 sweep inputs match, locking the Old-Code Arbiter dead-level (0°, zero false regressions). Because old code cannot arbitrate a brand-new feature, 0/5 unproven requirement items and 65 unexecuted lines route openly to a named human reviewer.',
  }),
])

const VALENHACK_ROUTES = Object.freeze([
  Object.freeze({
    id: 'tributos',
    prompt: '«quiero pagar los tributos municipales»',
    hopLabels: Object.freeze([
      'Portal valencia.es',
      'Sede Electrónica',
      'Hacienda y Tributos',
      'Oficina Tributaria',
      'Autoliquidación IBI / IVTM',
      'Pago Online Tributos',
    ]),
  }),
  Object.freeze({
    id: 'mudanza',
    prompt: '«me he mudado de piso»',
    hopLabels: Object.freeze([
      'Portal valencia.es',
      'Sede Electrónica',
      'Padrón Municipal',
      'Cambio de Domicilio',
      'Solicitud Empadronamiento',
    ]),
  }),
  Object.freeze({
    id: 'certificado',
    prompt: '«quiero el certificado de empadronamiento»',
    hopLabels: Object.freeze([
      'Portal valencia.es',
      'Sede Electrónica',
      'Carpeta Ciudadana',
      'Volante / Certificado Padrón',
      'Descarga PDF Firmado',
    ]),
  }),
  Object.freeze({
    id: 'ora',
    prompt: '«solicitar tarjeta de residente aparcamiento»',
    hopLabels: Object.freeze([
      'Portal valencia.es',
      'Catálogo Trámites',
      'Movilidad y ORA',
      'Distintivo Residente ORA',
    ]),
  }),
])

const DATAHELPER_MODES = Object.freeze([
  Object.freeze({
    id: 'hybrid',
    prompt: 'Hybrid Graph + SQL: Global vendor risk & exact Q4 spend',
    readout: 'KG + SQL · 8 nodes · kg-ingest · kg-contracts · kg-suppliers · kg-invoices · +4',
    summary: 'Upper Graph clusters + Lower SQL totals active together',
  }),
  Object.freeze({
    id: 'graph-community',
    prompt: 'Knowledge Graph: Cross-document SLA & audio themes',
    readout: 'KG · 5 nodes · kg-ingest · kg-contracts · kg-clauses · kg-risks · +1',
    summary: 'Upper community reasoning across PDFs & WAV transcripts',
  }),
  Object.freeze({
    id: 'exact-sql',
    prompt: 'Relational SQL: Zero-hallucination invoice aggregation',
    readout: 'SQL · 5 nodes · sql.dim_vendors · sql.invoice_items · sql.general_ledger · sql.quarterly_totals · +1',
    summary: 'Deterministic SQL execution over extracted tables',
  }),
  Object.freeze({
    id: 'multimodal-tether',
    prompt: 'Multimodal Tether: PDF shipments & WAV calls linked to SQL audits',
    readout: 'KG + SQL · 7 nodes · kg-ingest · kg-shipments · kg-voice · kg-risks · +3',
    summary: 'PDF & WAV graph entities tethered vertically to SQL delivery & variance checks',
  }),
])

const SANCTUARY_CONTENT = Object.freeze({
  origins: Object.freeze({
    title: 'Origins',
    kind: 'sector',
    acts: Object.freeze([
      Object.freeze({
        headline: 'Perseverance over talent',
        segments: [
          { text: 'Perseverance', tone: 'focal' },
          { type: 'emblem', sanctuaryId: 'origins' },
          { text: 'over', tone: 'quiet' },
          { text: 'talent', tone: 'focal' },
        ],
        subtitle: 'Any problem breaks into pieces',
      }),
      Object.freeze({
        lead: 'One line at thirteen',
        body: 'It started at age thirteen with a single line of code. Small experimental scripts grew into ambitious systems, and every new idea pushed me to master the next layer.',
      }),
      Object.freeze({
        lead: 'Craft across mediums',
        body: 'I rely on perseverance over talent across code, Data Science, basketball, and music production, where sculpting a frequency in a DAW and aligning an interface demand the exact same precision.',
        metricItems: ['13y start', 'Python', 'SQL', 'DAW Hz'],
      }),
    ]),
  }),
  tech: Object.freeze({
    title: 'Technical Journey',
    kind: 'sector',
    acts: Object.freeze([
      Object.freeze({
        headline: 'Linear algebra you fly through',
        segments: [
          { text: 'Linear algebra', tone: 'focal' },
          { type: 'emblem', sanctuaryId: 'tech' },
          { text: 'you', tone: 'quiet' },
          { text: 'fly through', tone: 'focal' },
        ],
        subtitle: 'From first principles to immersive 3D',
      }),
      Object.freeze({
        lead: 'Debugging into form',
        body: 'I love the unforgiving logic of math and code. Hours of debugging are how an abstract idea becomes tactile. I began in frontend, then expanded into Python and backend systems.',
      }),
      Object.freeze({
        lead: 'Modular code, spatial math',
        body: 'React keeps interfaces modular and responsive while Three.js and custom GLSL shaders turn linear algebra into real-time spatial worlds.',
        metricItems: ['React', 'Three.js', 'GLSL', 'Python', 'SQL'],
      }),
    ]),
  }),
  'python-ai': Object.freeze({
    title: 'Python & AI',
    kind: 'sector',
    acts: Object.freeze([
      Object.freeze({
        headline: 'From idea to prototype',
        segments: [
          { text: 'From', tone: 'quiet' },
          { text: 'idea', tone: 'focal' },
          { type: 'emblem', sanctuaryId: 'python-ai' },
          { text: 'to', tone: 'quiet' },
          { text: 'prototype', tone: 'focal' },
        ],
        subtitle: 'Building a data-driven foundation at UPV',
      }),
      Object.freeze({
        lead: 'Verifiable retrieval',
        body: 'Studying Data Science at Universitat Politècnica de València (UPV) grounds every software project I build in mathematical and statistical rigor. In Python, I build practical AI and RAG systems that automate real workflows: verifiable engineering and clear retrieval, never opaque black boxes.',
        metricItems: ['UPV Data Science', 'Python', 'RAG'],
      }),
      Object.freeze({
        kind: 'companion-dialogue',
        lead: 'Ask the Companion Robot',
      }),
    ]),
  }),
  'data-science': Object.freeze({
    title: 'Data Science',
    kind: 'sector',
    acts: Object.freeze([
      Object.freeze({
        headline: 'Wildfire spread prediction',
        segments: [
          { text: 'Wildfire', tone: 'focal' },
          { text: 'spread', tone: 'quiet' },
          { type: 'emblem', sanctuaryId: 'data-science' },
          { text: 'prediction', tone: 'focal' },
        ],
        subtitle: 'Centinela · Physics & terrain-wind modeling',
      }),
      Object.freeze({
        lead: 'Physics on 30 m relief',
        body: 'Centinela is a physics-based wildfire engine built in Python and Numba for Extremadura and the western Iberian Peninsula. On a 30 m topographic grid, it couples Rothermel spread, WindNinja terrain wind, Minimum Travel Time propagation, ember spotting, and Sentinel-2 across 6 weather scenarios.',
      }),
      Object.freeze({
        lead: 'Validated on 624 real fires',
        body: 'Benchmarked on 624 real wildfires (2016–2026) and scored without suppression bias on 158 fires with free-burning first-24h fronts (6 scenarios, ±3 h): v28 reaches 77% arrival accuracy overall, 86% on unobstructed free paths (117 fires), and 0.78 Dice extent overlap.',
        metricItems: ['77% free-fire', '86% free-path', '158 fires', '30 m', 'Python/Numba'],
      }),
    ]),
  }),
  aya: Object.freeze({
    title: 'AYA',
    kind: 'project',
    externalLink: 'https://github.com/Jjumper007/ValenTech-Junction',
    acts: Object.freeze([
      Object.freeze({
        headline: 'AYA at Junction 2026',
        segments: [
          { text: 'AYA', tone: 'focal' },
          { type: 'emblem', sanctuaryId: 'aya' },
          { text: 'at', tone: 'quiet' },
          { text: 'Junction 2026', tone: 'focal' },
        ],
        label: 'Junction 2026 · Tieto Challenge',
        subtitle: 'Old-Code Arbiter for AI-Written PRs',
        body: 'Built in Finland for the Tieto Challenge—how can humans trust AI-written code without trusting a second LLM? AYA compiles Old vs. New C# on Roslyn, sweeps 2,500+ rule-built syntax inputs, drops 15 model false alarms, and orders every touched unit across 6 fixed tiers.',
        metricItems: ['Junction 2026', '3/4 green PRs broken', '2,500+ rule sweep', '15 false alarms dropped'],
      }),
      Object.freeze({
        kind: 'aya-arbiter',
        lead: 'Old-code arbiter bench',
        body: 'Four AI-written PRs to MessagePack-CSharp all passed ~1,250 existing tests. Select a challenge branch to run Old vs. New arbitration across rule-built sweeps, --mutate reverts, and kept regressions.',
      }),
      Object.freeze({
        lead: 'Human sign-off, never auto-approve',
        body: 'Tested beside 4 independent reviewers at Junction: 51 reviewer tests entered AYA’s arbiter, turning 16 true regressions into permanent K*.cs checks and separating 8 pre-existing bugs. Every number locks to sha256 evidence.json—and a named human decides how far down the 6 tiers to read and signs.',
        metricItems: ['51 reviewer tests', '16 kept K*.cs', 'sha256 evidence.json', '0 auto-approvals'],
      }),
    ]),
  }),
  valenhack: Object.freeze({
    title: 'ValenHack',
    kind: 'project',
    externalLink: 'https://github.com/Jjumper007/ValenHack',
    acts: Object.freeze([
      Object.freeze({
        headline: 'ValenHack',
        segments: [
          { text: 'ValenHack', tone: 'focal' },
          { type: 'emblem', sanctuaryId: 'valenhack' },
          { text: 'civic graph', tone: 'quiet' },
        ],
        label: 'Municipal Labyrinth',
        subtitle: 'Claude + BFS Municipal Graph Navigator',
        body: 'A hackathon Manifest V3 Chrome extension and Python server mapping 941 crawled València City Council pages (911 catalog procedures) and 3,839 links across www.valencia.es and Sede Electrónica into a shortest-path graph with zero hallucinated URLs.',
        metricItems: ['941 pages', '3,839 links', '911 procedures', 'BFS', 'Alt+G'],
      }),
      Object.freeze({
        kind: 'valenhack-routes',
        lead: 'Shortest-path routes',
        body: 'Claude maps natural Spanish intent to official catalog procedures (with local n-gram fallback), while BFS traces the shortest verified click path from your current page—recalculating live if you stray. Select a citizen request below.',
      }),
      Object.freeze({
        lead: 'Voice & bat guide',
        body: 'Press Alt+G to speak via Chrome’s Web Speech API or type in the Shadow DOM panel. An animated bat flies to each link, highlights collapsed menus first, and prefetches the next page while guiding you click by click to the procedure.',
        metricItems: ['Alt+G', 'Web Speech', 'Shadow DOM', '0 hallucinated URLs'],
      }),
    ]),
  }),
  datahelper: Object.freeze({
    title: 'DataHelper',
    kind: 'project',
    externalLink: null,
    acts: Object.freeze([
      Object.freeze({
        headline: 'DataHelper',
        segments: [
          { text: 'DataHelper', tone: 'focal' },
          { type: 'emblem', sanctuaryId: 'datahelper' },
          { text: 'dual-plane RAG', tone: 'quiet' },
        ],
        label: 'Multimodal Ingest',
        subtitle: 'Knowledge Graph + Relational SQL',
        body: 'Standard vector RAG fails on global summaries and exact arithmetic over messy files. DataHelper ingests PDF, XML, XLS, and WAV into an upper Knowledge Graph tethered to a lower Relational SQL plane.',
        metricItems: ['PDF', 'XML', 'XLS', 'WAV', '12 KG + 8 SQL'],
      }),
      Object.freeze({
        kind: 'datahelper-modes',
        lead: 'Dual Graph + SQL',
        body: 'Hover or select a dual-index retrieval mode to illuminate upper Knowledge Graph communities, lower Relational SQL tables, and their vertical tethers.',
      }),
      Object.freeze({
        lead: 'Hybrid retrieval',
        body: 'Elevated PDF, XLS, and WAV extractions feed a hybrid Graph-RAG synthesis router combining community reasoning with deterministic SQL aggregations for verifiable row-level figures.',
        metricItems: ['PDF', 'XLS', 'WAV', 'Graph-RAG + SQL'],
      }),
    ]),
  }),
})

// ============================================================================
// Inline SVG Icons & Exact Sanctuary Emblems (Zero Icon Libraries)
// ============================================================================

const SVG_NS = 'http://www.w3.org/2000/svg'

const EMBLEM_INNER_MARKUP = Object.freeze({
  origins:
    '<path vector-effect="non-scaling-stroke" d="M6.5 18A11.5 11.5 0 0 1 28.4 13"/>' +
    '<path vector-effect="non-scaling-stroke" d="M29.5 18A11.5 11.5 0 0 1 7.6 23"/>' +
    '<path vector-effect="non-scaling-stroke" d="M4.5 18C8.2 18 9.4 11.5 13 11.5C16.6 11.5 19.4 24.5 23 24.5C26.6 24.5 27.8 18 31.5 18"/>' +
    '<circle vector-effect="non-scaling-stroke" cx="18" cy="18" r="2.2"/>',
  tech:
    '<polygon vector-effect="non-scaling-stroke" points="18,4.5 30,11.25 30,24.75 18,31.5 6,24.75 6,11.25"/>' +
    '<path vector-effect="non-scaling-stroke" d="M6 11.25L18 18L30 11.25"/>' +
    '<path vector-effect="non-scaling-stroke" d="M18 18V31.5"/>' +
    '<path vector-effect="non-scaling-stroke" d="M18 4.5V12.2" opacity="0.55"/>',
  'python-ai':
    '<circle vector-effect="non-scaling-stroke" cx="18" cy="7" r="2.25"/>' +
    '<circle vector-effect="non-scaling-stroke" cx="29" cy="17.5" r="2.25"/>' +
    '<circle vector-effect="non-scaling-stroke" cx="19.5" cy="29" r="2.25"/>' +
    '<circle vector-effect="non-scaling-stroke" cx="7" cy="19.5" r="2.25"/>' +
    '<circle vector-effect="non-scaling-stroke" cx="17.5" cy="18" r="1.75"/>' +
    '<path vector-effect="non-scaling-stroke" d="M19.6 8.6L27.3 15.9"/>' +
    '<path vector-effect="non-scaling-stroke" d="M27.4 19.3L21 27.2"/>' +
    '<path vector-effect="non-scaling-stroke" d="M17.5 27.8L8.9 20.9"/>' +
    '<path vector-effect="non-scaling-stroke" d="M8.6 17.8L16.3 8.7"/>' +
    '<path vector-effect="non-scaling-stroke" d="M17.9 9.3L17.6 16.2"/>' +
    '<path vector-effect="non-scaling-stroke" d="M19.3 17.9L26.7 17.6"/>' +
    '<path vector-effect="non-scaling-stroke" d="M15.8 18.4L9.2 19.3"/>',
  aya:
    '<path vector-effect="non-scaling-stroke" d="M18 6V25"/>' +
    '<polygon vector-effect="non-scaling-stroke" points="18,24.5 22.4,30.5 13.6,30.5"/>' +
    '<circle vector-effect="non-scaling-stroke" cx="18" cy="10.5" r="1.8"/>' +
    '<path vector-effect="non-scaling-stroke" d="M7.5 10.5H16.2"/>' +
    '<path vector-effect="non-scaling-stroke" d="M19.8 10.5H28.5"/>' +
    '<path vector-effect="non-scaling-stroke" d="M16.2 15.5H19.8"/>' +
    '<path vector-effect="non-scaling-stroke" d="M16.2 19.5H19.8"/>' +
    '<path vector-effect="non-scaling-stroke" d="M9.5 10.5L6.5 19.2"/>' +
    '<path vector-effect="non-scaling-stroke" d="M9.5 10.5L12.5 19.2"/>' +
    '<path vector-effect="non-scaling-stroke" d="M5.6 19.2A4.2 4.2 0 0 0 13.4 19.2Z"/>' +
    '<path vector-effect="non-scaling-stroke" d="M26.5 10.5L23.5 19.2"/>' +
    '<path vector-effect="non-scaling-stroke" d="M26.5 10.5L29.5 19.2"/>' +
    '<path vector-effect="non-scaling-stroke" d="M22.6 19.2A4.2 4.2 0 0 0 30.4 19.2Z"/>',
  datahelper:
    '<circle vector-effect="non-scaling-stroke" cx="18" cy="6.5" r="2"/>' +
    '<circle vector-effect="non-scaling-stroke" cx="10.5" cy="13" r="2"/>' +
    '<circle vector-effect="non-scaling-stroke" cx="25.5" cy="13" r="2"/>' +
    '<path vector-effect="non-scaling-stroke" d="M16.4 7.9L12 11.7"/>' +
    '<path vector-effect="non-scaling-stroke" d="M19.6 7.9L24 11.7"/>' +
    '<path vector-effect="non-scaling-stroke" d="M12.5 13H23.5"/>' +
    '<path vector-effect="non-scaling-stroke" d="M10.5 15V21.5"/>' +
    '<path vector-effect="non-scaling-stroke" d="M25.5 15V21.5"/>' +
    '<polygon vector-effect="non-scaling-stroke" points="18,18.5 30,24 18,29.5 6,24"/>' +
    '<path vector-effect="non-scaling-stroke" d="M12 21.25L24 26.75"/>' +
    '<path vector-effect="non-scaling-stroke" d="M24 21.25L12 26.75"/>',
  valenhack:
    '<polygon vector-effect="non-scaling-stroke" points="18,4.5 31.5,18 18,31.5 4.5,18"/>' +
    '<circle vector-effect="non-scaling-stroke" cx="10.5" cy="18" r="1.9"/>' +
    '<circle vector-effect="non-scaling-stroke" cx="18" cy="12" r="1.9"/>' +
    '<circle vector-effect="non-scaling-stroke" cx="25.5" cy="18" r="1.9"/>' +
    '<path vector-effect="non-scaling-stroke" d="M12.1 16.7L16.4 13.3"/>' +
    '<path vector-effect="non-scaling-stroke" d="M19.6 13.3L23.9 16.7"/>' +
    '<path vector-effect="non-scaling-stroke" d="M18 19.5V26" opacity="0.6"/>' +
    '<circle vector-effect="non-scaling-stroke" cx="18" cy="26" r="1.4"/>',
  'data-science':
    '<path vector-effect="non-scaling-stroke" d="M4.5 27.5C10.5 24 14 21.5 18.5 21.5C23 21.5 26.5 24.5 31.5 27.5"/>' +
    '<path vector-effect="non-scaling-stroke" d="M6.5 22.5C11.2 19 14.2 16 18.5 16C22.8 16 25.8 19 29.5 22.5"/>' +
    '<path vector-effect="non-scaling-stroke" d="M10 17C13.2 13.8 15.6 11.5 18.5 11.5C21.4 11.5 23.8 13.8 27 17"/>' +
    '<path vector-effect="non-scaling-stroke" d="M9 8.5H25.5"/>' +
    '<path vector-effect="non-scaling-stroke" d="M22.8 5.8L25.5 8.5L22.8 11.2"/>',
})

function createSvgIcon(kind, size = 14, strokeWidth = 1.65, className = '') {
  const wrap = document.createElement('span')
  wrap.className = `ui-icon ${className}`.trim()
  wrap.setAttribute('aria-hidden', 'true')
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('width', String(size))
  svg.setAttribute('height', String(size))
  svg.setAttribute('viewBox', '0 0 24 24')
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-width', String(strokeWidth))
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('stroke-linejoin', 'round')
  svg.setAttribute('aria-hidden', 'true')

  if (kind === 'sound-on') {
    svg.innerHTML =
      '<path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/>' +
      '<path d="M16 9a5 5 0 0 1 0 6"/>' +
      '<path d="M19.364 18.364a9 9 0 0 0 0-12.728"/>'
  } else if (kind === 'sound-off') {
    svg.innerHTML =
      '<path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/>' +
      '<line x1="22" x2="16" y1="9" y2="15"/>' +
      '<line x1="16" x2="22" y1="9" y2="15"/>'
  } else if (kind === 'chevron-right') {
    svg.innerHTML = '<path d="m9 18 6-6-6-6"/>'
  } else if (kind === 'arrow-right') {
    svg.innerHTML = '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>'
  } else if (kind === 'external') {
    svg.innerHTML = '<path d="M7 7h10v10"/><path d="M7 17 17 7"/>'
  }
  wrap.appendChild(svg)
  return wrap
}

function createEmblemSvg(sanctuarySlug) {
  const resolved = EMBLEM_INNER_MARKUP[sanctuarySlug] ? sanctuarySlug : 'origins'
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('viewBox', '0 0 36 36')
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-width', '1.5')
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('stroke-linejoin', 'round')
  svg.setAttribute('aria-hidden', 'true')
  svg.setAttribute('focusable', 'false')
  svg.setAttribute('data-emblem', resolved)
  svg.setAttribute('class', `sanctuary-emblem sanctuary-emblem--${resolved}`)
  svg.innerHTML = EMBLEM_INNER_MARKUP[resolved]
  return svg
}

// ============================================================================
// Pure Helpers (Editable Element Guard, Keyboard Tab Navigation, Active Stop)
// ============================================================================

const EDITABLE_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT'])

export function isEditableElement(el) {
  if (!el || typeof el !== 'object') return false
  const tag = typeof el.tagName === 'string' ? el.tagName.toUpperCase() : ''
  if (EDITABLE_TAGS.has(tag)) return true
  if (el.isContentEditable) return true
  if (typeof el.getAttribute === 'function') {
    const ce = el.getAttribute('contenteditable')
    if (ce !== null && ce !== undefined && String(ce).toLowerCase() !== 'false') {
      return true
    }
  }
  if (
    typeof el.closest === 'function' &&
    el.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]')
  ) {
    return true
  }
  return false
}

function getNextTabIndex(currentIndex, key, count) {
  if (!Number.isFinite(count) || count <= 0) return null
  const safe = Math.max(0, Math.min(count - 1, currentIndex | 0))
  if (key === 'ArrowDown' || key === 'ArrowRight') return (safe + 1) % count
  if (key === 'ArrowUp' || key === 'ArrowLeft') return (safe - 1 + count) % count
  if (key === 'Home') return 0
  if (key === 'End') return count - 1
  return null
}

function resolveActiveTourStop(activeSanctuaryIndex, timelineProgress) {
  if (activeSanctuaryIndex < 7) {
    return SANCTUARY_ID_TO_TOUR_STOP[activeSanctuaryIndex]
  }
  const t = Math.min(1, Math.max(0, Number.isFinite(timelineProgress) ? timelineProgress : 0))
  for (let seg = 0; seg < TIMELINE_SEGMENT_ENDS.length; seg++) {
    if (t < TIMELINE_SEGMENT_ENDS[seg] || seg === TIMELINE_SEGMENT_ENDS.length - 1) {
      if ((seg & 1) === 1) {
        return ((seg - 1) >> 1) + 1
      }
      return seg >> 1
    }
  }
  return 0
}

function formatPx(val, maxAbs) {
  if (!Number.isFinite(val)) return '0px'
  const c = Math.max(-maxAbs, Math.min(maxAbs, val))
  if (Math.abs(c) < 0.02) return '0px'
  return `${c.toFixed(2)}px`
}

function getIntroWheelDismissDelta(event) {
  if (!event || !Number.isFinite(event.deltaY)) return 0
  let dy = event.deltaY
  if (event.deltaMode === 1) dy *= 32
  else if (event.deltaMode === 2) dy *= 320
  if (Math.abs(dy) < INTRO_WHEEL_MIN_DELTA) return 0
  const mag = Math.min(220, Math.max(48, Math.abs(dy)))
  return Math.max(0.018, Math.min(0.045, mag * INTRO_WHEEL_TIMELINE_SCALE))
}

function getIntroTouchSwipeDismissDelta(startX, startY, clientX, clientY) {
  const dx = clientX - startX
  const dy = clientY - startY
  const absDy = Math.abs(dy)
  if (absDy > INTRO_TOUCH_SWIPE_DEADZONE && absDy > Math.abs(dx) * 1.15) {
    return Math.min(0.045, Math.max(0.018, absDy * INTRO_TOUCH_TIMELINE_SCALE))
  }
  return 0
}

// ============================================================================
// DOM Builders for Sanctuary Act Views
// ============================================================================

function buildSculpturalHeadline(segments, fallbackText, sanctuarySlug) {
  const h1 = document.createElement('h1')
  h1.className = 'sanctuary-headline'
  if (!Array.isArray(segments) || segments.length === 0) {
    h1.textContent = fallbackText
    return h1
  }
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i]
    if (i > 0) h1.appendChild(document.createTextNode(' '))
    if (seg.type === 'emblem') {
      const wrap = document.createElement('span')
      wrap.className = 'sanctuary-emblem-wrap'
      wrap.setAttribute('aria-hidden', 'true')
      wrap.appendChild(createEmblemSvg(seg.sanctuaryId || sanctuarySlug))
      h1.appendChild(wrap)
    } else {
      const span = document.createElement('span')
      span.className = seg.tone === 'quiet' ? 'sanctuary-headline-quiet' : 'sanctuary-headline-focal'
      span.textContent = seg.text
      h1.appendChild(span)
    }
  }
  return h1
}

function buildMetricsList(metricItems) {
  if (!Array.isArray(metricItems) || metricItems.length === 0) return null
  const ul = document.createElement('ul')
  ul.className = 'sanctuary-metrics'
  ul.setAttribute('aria-label', 'Key metrics')
  for (let i = 0; i < metricItems.length; i++) {
    const li = document.createElement('li')
    li.className = 'sanctuary-metric-token'
    if (i > 0) {
      const sep = document.createElement('span')
      sep.className = 'sanctuary-metric-sep'
      sep.setAttribute('aria-hidden', 'true')
      sep.textContent = '·'
      li.appendChild(sep)
    }
    const textSpan = document.createElement('span')
    textSpan.textContent = metricItems[i]
    li.appendChild(textSpan)
    ul.appendChild(li)
  }
  return ul
}

function buildExternalGitHubLink(href) {
  if (!href) return null
  const a = document.createElement('a')
  a.className = 'sanctuary-ext-link'
  a.href = href
  a.target = '_blank'
  a.rel = 'noopener noreferrer'
  a.dataset.sanctuaryInteractive = 'true'
  const label = document.createElement('span')
  label.textContent = 'GitHub'
  a.appendChild(label)
  a.appendChild(createSvgIcon('external', 13, 1.65, 'ui-icon--external'))
  const sr = document.createElement('span')
  sr.className = 'sr-only'
  sr.textContent = ' (opens in a new tab)'
  a.appendChild(sr)
  return a
}

function renderValenHops(readoutP, route) {
  readoutP.textContent = ''
  const hops = route.hopLabels
  const hopCount = Math.max(0, hops.length - 1)
  const countSpan = document.createElement('span')
  countSpan.textContent = `${hopCount} verified hops`
  readoutP.appendChild(countSpan)

  const dot = document.createElement('span')
  dot.className = 'meta-dot'
  dot.setAttribute('aria-hidden', 'true')
  dot.textContent = '·'
  readoutP.appendChild(dot)

  for (let i = 0; i < hops.length; i++) {
    if (i > 0) {
      readoutP.appendChild(createSvgIcon('arrow-right', 11, 1.65, 'sanctuary-readout-sep'))
    }
    const hopSpan = document.createElement('span')
    hopSpan.textContent = hops[i]
    readoutP.appendChild(hopSpan)
  }
}

// ============================================================================
// Stateless Editorial Surface Projector
// ============================================================================

export function createEditorialProjector({
  root,
  initialBypassIntro = false,
  isShotMode = false,
  onAction,
  onKeyAction,
  onWheelDismiss,
  onPrioritizeSanctuary,
  onAudioGesture,
}) {
  if (!root) {
    throw new Error('Missing #editorial-root container')
  }

  // Latest state mirrored from Blood's FramePlan (strictly read-only projection cache)
  let introDismissed = initialBypassIntro ? 1 : 0
  let introDismissProgress = initialBypassIntro ? 1.0 : 0.0
  let lastIntroVisualState = -1 // 0 = visible, 1 = exiting, 2 = hidden
  let lastCleanCanvas = -1
  let lastAudioEnabled = -1
  let lastActiveStop = -1
  let lastRailScale = -1
  let lastStyleName = ''
  let lastSanctuaryId = SANCTUARY_ID.NONE
  let lastAct = -1
  let lastZone = ''
  let lastSelectedIdx = -1
  let lastIntroPx = ''
  let lastIntroPy = ''
  const lastSanctuaryParallax = {
    '--headline-px': '',
    '--headline-py': '',
    '--emblem-px': '',
    '--emblem-py': '',
    '--prose-px': '',
    '--prose-py': '',
  }

  let activeFocalEl = null
  let activeInteractiveHandle = null
  let exitTimerId = null
  const touchSwipe = { active: false, startX: 0, startY: 0 }

  const reducedMotionMq = window.matchMedia('(prefers-reduced-motion: reduce)')
  const coarsePointerMq = window.matchMedia('(pointer: coarse)')

  // --------------------------------------------------------------------------
  // Build Surface 1: Intro Cover (#intro-overlay)
  // --------------------------------------------------------------------------
  const introOverlay = document.createElement('div')
  introOverlay.id = 'intro-overlay'
  introOverlay.className = 'intro-overlay'
  introOverlay.setAttribute('role', 'dialog')
  introOverlay.setAttribute('aria-modal', 'true')
  introOverlay.setAttribute('aria-labelledby', 'intro-title')
  if (isShotMode) {
    introOverlay.hidden = true
    document.documentElement.classList.add('is-scroll-locked')
    document.body.classList.add('is-scroll-locked')
  } else if (initialBypassIntro) {
    introOverlay.hidden = true
  } else {
    document.documentElement.classList.add('is-scroll-locked')
    document.body.classList.add('is-scroll-locked')
  }

  const introVeil = document.createElement('div')
  introVeil.className = 'intro-veil'
  introVeil.setAttribute('aria-hidden', 'true')

  const introFrame = document.createElement('div')
  introFrame.className = 'intro-frame'

  const introStage = document.createElement('main')
  introStage.className = 'intro-stage'

  const introHead = document.createElement('div')
  introHead.className = 'intro-head'

  const introEyebrow = document.createElement('p')
  introEyebrow.className = 'intro-eyebrow'
  introEyebrow.textContent = 'Software Developer · Three.js & Data Science'

  const introTitle = document.createElement('h1')
  introTitle.id = 'intro-title'
  introTitle.className = 'intro-name'
  introTitle.textContent = 'Juan López Garda'

  introHead.appendChild(introEyebrow)
  introHead.appendChild(introTitle)

  const introPortalWindow = document.createElement('div')
  introPortalWindow.className = 'intro-portal-window'
  introPortalWindow.setAttribute('aria-hidden', 'true')

  const introEntry = document.createElement('div')
  introEntry.className = 'intro-entry'

  const introActions = document.createElement('div')
  introActions.className = 'intro-actions'

  const enterSoundBtn = document.createElement('button')
  enterSoundBtn.id = 'intro-enter-sound'
  enterSoundBtn.type = 'button'
  enterSoundBtn.className = 'intro-cta intro-cta--sound'
  const soundInner = document.createElement('span')
  soundInner.className = 'intro-cta-inner'
  soundInner.appendChild(createSvgIcon('sound-on', 15, 1.65))
  const soundLabel = document.createElement('span')
  soundLabel.className = 'ui-label-trim'
  soundLabel.textContent = 'Enter with sound'
  soundInner.appendChild(soundLabel)
  enterSoundBtn.appendChild(soundInner)

  const enterMutedBtn = document.createElement('button')
  enterMutedBtn.id = 'intro-enter-muted'
  enterMutedBtn.type = 'button'
  enterMutedBtn.className = 'intro-cta intro-cta--muted'
  const mutedLabel = document.createElement('span')
  mutedLabel.className = 'ui-label-trim'
  mutedLabel.textContent = 'Enter muted'
  enterMutedBtn.appendChild(mutedLabel)

  introActions.appendChild(enterSoundBtn)
  introActions.appendChild(enterMutedBtn)
  introEntry.appendChild(introActions)

  introStage.appendChild(introHead)
  introStage.appendChild(introPortalWindow)
  introStage.appendChild(introEntry)
  introFrame.appendChild(introStage)
  introOverlay.appendChild(introVeil)
  introOverlay.appendChild(introFrame)

  function dispatchIntroDismiss(withSound, scrollDelta = 0) {
    if (introDismissed) return
    if (withSound && typeof onAudioGesture === 'function') {
      onAudioGesture(true)
    }
    if (scrollDelta > 0 && typeof onWheelDismiss === 'function') {
      onWheelDismiss(scrollDelta)
    }
    onAction(EDITORIAL_ACTIONS.DISMISS_INTRO, withSound ? 1 : 0)
  }

  enterSoundBtn.addEventListener('click', () => dispatchIntroDismiss(true, 0))
  enterMutedBtn.addEventListener('click', () => dispatchIntroDismiss(false, 0))

  // Intro wheel & vertical touch swipe dismissal (capture phase so locked body still fires)
  window.addEventListener(
    'wheel',
    (event) => {
      if (introDismissed) return
      const delta = getIntroWheelDismissDelta(event)
      if (delta <= 0) return
      event.preventDefault()
      event.stopPropagation()
      dispatchIntroDismiss(false, delta)
    },
    { passive: false, capture: true }
  )

  window.addEventListener(
    'touchstart',
    (event) => {
      if (introDismissed || event.touches.length !== 1) {
        touchSwipe.active = false
        return
      }
      const t = event.touches[0]
      touchSwipe.active = true
      touchSwipe.startX = t.clientX
      touchSwipe.startY = t.clientY
    },
    { passive: true }
  )

  window.addEventListener(
    'touchmove',
    (event) => {
      if (introDismissed || !touchSwipe.active || event.touches.length !== 1) return
      const t = event.touches[0]
      const delta = getIntroTouchSwipeDismissDelta(
        touchSwipe.startX,
        touchSwipe.startY,
        t.clientX,
        t.clientY
      )
      if (delta > 0) {
        touchSwipe.active = false
        event.preventDefault()
        event.stopPropagation()
        dispatchIntroDismiss(false, delta)
      }
    },
    { passive: false, capture: true }
  )

  const cancelTouchSwipe = () => {
    touchSwipe.active = false
  }
  window.addEventListener('touchend', cancelTouchSwipe, { passive: true })
  window.addEventListener('touchcancel', cancelTouchSwipe, { passive: true })

  // --------------------------------------------------------------------------
  // Build Editorial UI Wrapper (Clean Canvas Hides Everything Inside)
  // --------------------------------------------------------------------------
  const editorialUi = document.createElement('div')
  editorialUi.id = 'editorial-ui'
  editorialUi.className = 'editorial-ui'
  editorialUi.hidden = !initialBypassIntro

  // Surface 2: Edge Chapter Rail (#rail)
  const railNav = document.createElement('nav')
  railNav.id = 'rail'
  railNav.className = 'chapter-rail'
  railNav.setAttribute('aria-label', 'Portfolio chapters')

  const railTrack = document.createElement('div')
  railTrack.className = 'chapter-rail-track'
  railTrack.setAttribute('aria-hidden', 'true')
  const railFill = document.createElement('i')
  railFill.className = 'chapter-rail-fill'
  railFill.style.transform = 'scaleY(0)'
  railTrack.appendChild(railFill)

  const railList = document.createElement('ol')
  railList.className = 'chapter-rail-list'
  const railStopButtons = []

  for (let i = 0; i < CHAPTER_RAIL_STOPS.length; i++) {
    const stop = CHAPTER_RAIL_STOPS[i]
    const li = document.createElement('li')
    li.className = 'chapter-rail-item'
    li.style.top = `${(stop.scrollProgress * 100).toFixed(3)}%`

    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'chapter-rail-stop'
    btn.setAttribute('aria-label', `${stop.numberLabel} ${stop.title}`)
    btn.dataset.chapter = stop.id
    btn.dataset.stopIndex = String(stop.stopIdx)

    const label = document.createElement('span')
    label.className = 'chapter-rail-label'
    const numSpan = document.createElement('span')
    numSpan.className = 'chapter-rail-num'
    numSpan.textContent = stop.numberLabel
    const titleSpan = document.createElement('span')
    titleSpan.className = 'chapter-rail-title'
    titleSpan.textContent = stop.title
    label.appendChild(numSpan)
    label.appendChild(titleSpan)

    const dot = document.createElement('span')
    dot.className = 'chapter-rail-dot'
    dot.setAttribute('aria-hidden', 'true')

    btn.appendChild(label)
    btn.appendChild(dot)
    btn.addEventListener('click', () => {
      onAction(EDITORIAL_ACTIONS.JUMP_STOP, stop.stopIdx)
      if (stop.sanctuaryId >= 0 && typeof onPrioritizeSanctuary === 'function') {
        onPrioritizeSanctuary(stop.sanctuaryId)
      }
    })

    li.appendChild(btn)
    railList.appendChild(li)
    railStopButtons.push(btn)
  }

  railNav.appendChild(railTrack)
  railNav.appendChild(railList)

  // Surface 3: Frameless Three-Act Sanctuary Page (#sanctuary-page)
  const sanctuarySection = document.createElement('section')
  sanctuarySection.id = 'sanctuary-page'
  sanctuarySection.className = 'sanctuary-page'
  sanctuarySection.hidden = true

  const scrollCue = document.createElement('div')
  scrollCue.className = 'sanctuary-scroll-cue'
  scrollCue.setAttribute('aria-hidden', 'true')
  scrollCue.textContent = 'Scroll'
  sanctuarySection.appendChild(scrollCue)

  // Surface 4: Corner Audio Toggle Shell (#audio-toggle)
  // Kept as a sibling of #editorial-ui so it stays accessible in H Clean Canvas mode
  // while remaining hidden on Intro Cover and during deterministic ?shot= captures.
  const audioBtn = document.createElement('button')
  audioBtn.id = 'audio-toggle'
  audioBtn.type = 'button'
  audioBtn.className = 'audio-toggle'
  audioBtn.hidden = true
  audioBtn.setAttribute('aria-pressed', 'false')
  audioBtn.setAttribute('aria-label', 'Unmute sound')
  audioBtn.title = 'Unmute sound (M)'
  const audioIconOn = createSvgIcon('sound-on', 18, 1.35)
  const audioIconOff = createSvgIcon('sound-off', 18, 1.35)
  audioIconOn.style.display = 'none'
  audioBtn.appendChild(audioIconOn)
  audioBtn.appendChild(audioIconOff)
  audioBtn.addEventListener('click', () => {
    if (typeof onAudioGesture === 'function') {
      onAudioGesture(lastAudioEnabled !== 1)
    }
    onAction(EDITORIAL_ACTIONS.TOGGLE_AUDIO, 0)
  })

  editorialUi.appendChild(railNav)
  editorialUi.appendChild(sanctuarySection)

  root.appendChild(introOverlay)
  root.appendChild(editorialUi)
  root.appendChild(audioBtn)

  // --------------------------------------------------------------------------
  // Sanctuary Page Act View Mounting & In-Place Interactive Tab Updates
  // --------------------------------------------------------------------------
  function extractSelectedIndex(sanctuaryId, act, activeCaseOrMode) {
    if (act === 1) {
      if (sanctuaryId === SANCTUARY_ID.AYA) return activeCaseOrMode & 0x3
      if (sanctuaryId === SANCTUARY_ID.DATAHELPER) return (activeCaseOrMode >> 2) & 0x3
      if (sanctuaryId === SANCTUARY_ID.VALENHACK) return (activeCaseOrMode >> 4) & 0x3
    }
    if (act === 2 && sanctuaryId === SANCTUARY_ID.PYTHON_AI) {
      return Math.min(ROBOT_QA.length - 1, (activeCaseOrMode >> 8) & 0x7)
    }
    return 0
  }

  function buildInteractiveTablist({
    sanctuaryId,
    slug,
    items,
    selectedIdx,
    tablistLabel,
    tabIdPrefix,
    panelId,
    isRobotQa,
    hoverSelect,
    renderPanel,
  }) {
    const wrapper = document.createElement('div')
    wrapper.className = isRobotQa ? 'sanctuary-dialogue' : 'sanctuary-graph-controls'
    wrapper.dataset.sanctuaryInteractive = 'true'

    const tablist = document.createElement('div')
    tablist.className = isRobotQa
      ? 'sanctuary-prompt-list'
      : 'sanctuary-prompt-list sanctuary-prompt-list--graph'
    tablist.setAttribute('role', 'tablist')
    tablist.setAttribute('aria-orientation', 'vertical')
    tablist.setAttribute('aria-label', tablistLabel)

    let currentIdx = selectedIdx
    const tabButtons = []

    const selectIdx = (idx, forceSend) => {
      if (!forceSend && idx === currentIdx) return
      if (isRobotQa) {
        onAction(EDITORIAL_ACTIONS.SELECT_ROBOT_QA, idx)
      } else {
        onAction(EDITORIAL_ACTIONS.SELECT_CASE_OR_MODE, (sanctuaryId << 8) | (idx & 0xff))
      }
    }

    for (let i = 0; i < items.length; i++) {
      const item = items[i]
      const isSelected = i === selectedIdx
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.setAttribute('role', 'tab')
      btn.id = `${tabIdPrefix}-${i}`
      btn.setAttribute('aria-selected', isSelected ? 'true' : 'false')
      btn.setAttribute('aria-controls', panelId)
      btn.tabIndex = isSelected ? 0 : -1
      btn.dataset.sanctuaryInteractive = 'true'
      btn.dataset.optionIndex = String(i)
      btn.className = isSelected ? 'sanctuary-prompt-line is-selected' : 'sanctuary-prompt-line'

      const indicator = document.createElement('span')
      indicator.className = 'sanctuary-prompt-indicator'
      indicator.setAttribute('aria-hidden', 'true')
      indicator.appendChild(createSvgIcon('chevron-right', 13, 1.65, 'ui-icon--chevron'))

      const textSpan = document.createElement('span')
      textSpan.className = 'sanctuary-prompt-text'
      textSpan.textContent = isRobotQa ? item.q : item.prompt

      btn.appendChild(indicator)
      btn.appendChild(textSpan)

      btn.addEventListener('click', () => selectIdx(i, true))
      if (hoverSelect) {
        btn.addEventListener('mouseenter', () => selectIdx(i, false))
        btn.addEventListener('focus', () => selectIdx(i, false))
      }
      btn.addEventListener('keydown', (event) => {
        const nextIdx = getNextTabIndex(i, event.key, items.length)
        if (nextIdx !== null) {
          event.preventDefault()
          event.stopPropagation()
          selectIdx(nextIdx, true)
          tabButtons[nextIdx]?.focus()
        }
      })

      tablist.appendChild(btn)
      tabButtons.push(btn)
    }

    const panel = document.createElement('div')
    panel.id = panelId
    panel.className = isRobotQa ? 'sanctuary-dialogue-answer' : 'sanctuary-graph-readout'
    panel.setAttribute('role', 'tabpanel')
    panel.setAttribute('aria-labelledby', `${tabIdPrefix}-${selectedIdx}`)
    panel.setAttribute('aria-live', 'polite')

    renderPanel(panel, items[selectedIdx] || items[0])

    wrapper.appendChild(tablist)
    wrapper.appendChild(panel)

    return {
      element: wrapper,
      updateSelection(nextIdx) {
        const clamped = Math.max(0, Math.min(items.length - 1, nextIdx | 0))
        currentIdx = clamped
        for (let i = 0; i < tabButtons.length; i++) {
          const isSel = i === clamped
          const btn = tabButtons[i]
          btn.setAttribute('aria-selected', isSel ? 'true' : 'false')
          btn.tabIndex = isSel ? 0 : -1
          btn.classList.toggle('is-selected', isSel)
        }
        panel.setAttribute('aria-labelledby', `${tabIdPrefix}-${clamped}`)
        renderPanel(panel, items[clamped] || items[0])
      },
    }
  }

  function buildFocalElement(sanctuaryId, act, zone, selectedIdx) {
    const slug = SANCTUARY_SLUGS[sanctuaryId]
    const content = SANCTUARY_CONTENT[slug]
    if (!content) return { focalEl: null, interactiveHandle: null }

    const actData = content.acts[act] || content.acts[0]
    const focal = document.createElement('div')
    focal.className = 'sanctuary-focal'
    focal.dataset.zone = zone

    let interactiveHandle = null

    if (act === 0) {
      focal.appendChild(buildSculpturalHeadline(actData.segments, actData.headline, slug))

      const subline = document.createElement('p')
      subline.className = 'sanctuary-subline'
      const micro = document.createElement('span')
      micro.className = 'sanctuary-micro-label'
      micro.textContent = content.kind === 'project' ? actData.label : content.title
      const dot = document.createElement('span')
      dot.className = 'meta-dot'
      dot.setAttribute('aria-hidden', 'true')
      dot.textContent = '·'
      const sub = document.createElement('span')
      sub.className = 'sanctuary-subtitle'
      sub.textContent = actData.subtitle
      subline.appendChild(micro)
      subline.appendChild(dot)
      subline.appendChild(sub)
      focal.appendChild(subline)

      if (actData.body) {
        const prose = document.createElement('p')
        prose.className = 'sanctuary-prose'
        prose.textContent = actData.body
        focal.appendChild(prose)
      }
      const metrics = buildMetricsList(actData.metricItems)
      if (metrics) focal.appendChild(metrics)
      if (content.externalLink) {
        focal.appendChild(buildExternalGitHubLink(content.externalLink))
      }
    } else if (act === 1 && content.kind === 'project') {
      const h2 = document.createElement('h2')
      h2.className = 'sanctuary-act-lead'
      h2.textContent = actData.lead
      focal.appendChild(h2)

      const prose = document.createElement('p')
      prose.className = 'sanctuary-prose sanctuary-prose--compact'
      prose.textContent = actData.body
      focal.appendChild(prose)

      if (sanctuaryId === SANCTUARY_ID.AYA) {
        interactiveHandle = buildInteractiveTablist({
          sanctuaryId,
          slug,
          items: AYA_CASES,
          selectedIdx,
          tablistLabel: 'AYA Junction 2026 challenge PRs',
          tabIdPrefix: 'aya-graph-tab',
          panelId: 'aya-graph-readout',
          isRobotQa: false,
          hoverSelect: true,
          renderPanel(panel, item) {
            panel.textContent = ''
            const hops = document.createElement('p')
            hops.className = 'sanctuary-readout-hops'
            hops.textContent = item.readout
            const sum = document.createElement('p')
            sum.className = 'sanctuary-readout-summary'
            sum.textContent = item.summary
            panel.appendChild(hops)
            panel.appendChild(sum)
          },
        })
      } else if (sanctuaryId === SANCTUARY_ID.VALENHACK) {
        interactiveHandle = buildInteractiveTablist({
          sanctuaryId,
          slug,
          items: VALENHACK_ROUTES,
          selectedIdx,
          tablistLabel: 'ValenHack citizen routes',
          tabIdPrefix: 'valenhack-graph-tab',
          panelId: 'valenhack-graph-readout',
          isRobotQa: false,
          hoverSelect: true,
          renderPanel(panel, item) {
            panel.textContent = ''
            const hops = document.createElement('p')
            hops.className = 'sanctuary-readout-hops'
            renderValenHops(hops, item)
            panel.appendChild(hops)
          },
        })
      } else {
        interactiveHandle = buildInteractiveTablist({
          sanctuaryId,
          slug,
          items: DATAHELPER_MODES,
          selectedIdx,
          tablistLabel: 'DataHelper retrieval modes',
          tabIdPrefix: 'datahelper-graph-tab',
          panelId: 'datahelper-graph-readout',
          isRobotQa: false,
          hoverSelect: true,
          renderPanel(panel, item) {
            panel.textContent = ''
            const hops = document.createElement('p')
            hops.className = 'sanctuary-readout-hops'
            hops.textContent = item.readout
            const sum = document.createElement('p')
            sum.className = 'sanctuary-readout-summary'
            sum.textContent = item.summary
            panel.appendChild(hops)
            panel.appendChild(sum)
          },
        })
      }
      focal.appendChild(interactiveHandle.element)
    } else if (act === 2 && sanctuaryId === SANCTUARY_ID.PYTHON_AI) {
      const h2 = document.createElement('h2')
      h2.className = 'sanctuary-act-lead'
      h2.textContent = actData.lead
      focal.appendChild(h2)

      interactiveHandle = buildInteractiveTablist({
        sanctuaryId,
        slug,
        items: ROBOT_QA,
        selectedIdx,
        tablistLabel: 'Companion Robot prompts',
        tabIdPrefix: 'robot-tab',
        panelId: 'robot-answer-panel',
        isRobotQa: true,
        hoverSelect: false,
        renderPanel(panel, item) {
          panel.textContent = ''
          const p = document.createElement('p')
          p.className = 'sanctuary-prose sanctuary-prose--answer'
          p.textContent = item.a
          panel.appendChild(p)
        },
      })
      focal.appendChild(interactiveHandle.element)
    } else {
      if (actData.lead) {
        const h2 = document.createElement('h2')
        h2.className = 'sanctuary-act-lead'
        h2.textContent = actData.lead
        focal.appendChild(h2)
      }
      if (actData.body) {
        const prose = document.createElement('p')
        prose.className = 'sanctuary-prose'
        prose.textContent = actData.body
        focal.appendChild(prose)
      }
      const metrics = buildMetricsList(actData.metricItems)
      if (metrics) focal.appendChild(metrics)
    }

    return { focalEl: focal, interactiveHandle }
  }

  function clearExitingFocals() {
    if (exitTimerId !== null) {
      window.clearTimeout(exitTimerId)
      exitTimerId = null
    }
    const exiting = sanctuarySection.querySelectorAll('.sanctuary-focal.is-exiting')
    for (let i = 0; i < exiting.length; i++) {
      exiting[i].remove()
    }
  }

  function mountSanctuaryAct(sanctuaryId, act, zone, selectedIdx) {
    const slug = SANCTUARY_SLUGS[sanctuaryId]
    const content = SANCTUARY_CONTENT[slug]
    if (!content) return

    clearExitingFocals()

    if (activeFocalEl) {
      if (reducedMotionMq.matches) {
        activeFocalEl.remove()
      } else {
        const outgoing = activeFocalEl
        outgoing.classList.add('is-exiting')
        outgoing.setAttribute('aria-hidden', 'true')
        exitTimerId = window.setTimeout(() => {
          outgoing.remove()
          exitTimerId = null
        }, CROSSFADE_EXIT_MS)
      }
      activeFocalEl = null
      activeInteractiveHandle = null
    }

    const { focalEl, interactiveHandle } = buildFocalElement(sanctuaryId, act, zone, selectedIdx)
    if (focalEl) {
      sanctuarySection.insertBefore(focalEl, scrollCue)
      activeFocalEl = focalEl
      activeInteractiveHandle = interactiveHandle
    }

    sanctuarySection.setAttribute('aria-label', `${content.title} Sanctuary Page`)
    sanctuarySection.dataset.sanctuary = slug
    sanctuarySection.dataset.kind = content.kind
    sanctuarySection.dataset.act = String(act)
    sanctuarySection.dataset.zone = zone
    scrollCue.hidden = sanctuaryId === SANCTUARY_ID.DATAHELPER && act === 2
  }

  function unmountSanctuaryPage() {
    clearExitingFocals()
    if (activeFocalEl) {
      activeFocalEl.remove()
      activeFocalEl = null
      activeInteractiveHandle = null
    }
    sanctuarySection.hidden = true
    delete sanctuarySection.dataset.sanctuary
    delete sanctuarySection.dataset.act
    delete sanctuarySection.dataset.zone
  }

  // --------------------------------------------------------------------------
  // FramePlan Projection (Strictly Diffed — Zero Per-Frame DOM Thrash)
  // --------------------------------------------------------------------------
  function update(frameState) {
    introDismissed = frameState.introDismissed ? 1 : 0
    introDismissProgress = frameState.introDismissProgress

    // Deterministic ?shot= captures lock scroll and hide all 2D editorial chrome
    if (isShotMode) {
      if (!introOverlay.hidden) introOverlay.hidden = true
      if (!editorialUi.hidden) editorialUi.hidden = true
      if (!audioBtn.hidden) audioBtn.hidden = true
      document.documentElement.classList.add('is-scroll-locked')
      document.body.classList.add('is-scroll-locked')
      return
    }

    const parallaxDisabled =
      reducedMotionMq.matches ||
      coarsePointerMq.matches ||
      (frameState.guardFlags & 3) !== 0 ||
      frameState.pointerInfluence <= 0.0005

    // 1. Project Intro Cover visual state
    const nextIntroState = !introDismissed ? 0 : introDismissProgress < 0.999 ? 1 : 2
    if (nextIntroState !== lastIntroVisualState) {
      lastIntroVisualState = nextIntroState
      if (nextIntroState === 0) {
        introOverlay.hidden = false
        introOverlay.classList.remove('is-exiting')
        introOverlay.setAttribute('aria-modal', 'true')
        introOverlay.removeAttribute('aria-hidden')
        enterSoundBtn.tabIndex = 0
        enterMutedBtn.tabIndex = 0
        document.documentElement.classList.add('is-scroll-locked')
        document.body.classList.add('is-scroll-locked')
        editorialUi.hidden = true
        audioBtn.hidden = true
      } else if (nextIntroState === 1) {
        introOverlay.hidden = false
        introOverlay.classList.add('is-exiting')
        introOverlay.removeAttribute('aria-modal')
        introOverlay.setAttribute('aria-hidden', 'true')
        enterSoundBtn.tabIndex = -1
        enterMutedBtn.tabIndex = -1
        document.documentElement.classList.remove('is-scroll-locked')
        document.body.classList.remove('is-scroll-locked')
        editorialUi.hidden = false
        audioBtn.hidden = false
      } else {
        introOverlay.hidden = true
        introOverlay.classList.remove('is-exiting')
        document.documentElement.classList.remove('is-scroll-locked')
        document.body.classList.remove('is-scroll-locked')
        editorialUi.hidden = false
        audioBtn.hidden = false
      }
    }

    // Intro Cover pointer parallax (--intro-px, --intro-py)
    if (nextIntroState === 0) {
      const inf = parallaxDisabled ? 0 : frameState.pointerInfluence
      const px = formatPx(-frameState.pointerNdcX * inf * POINTER_PLANE_MAX_PX.headline, POINTER_PLANE_MAX_PX.headline)
      const py = formatPx(frameState.pointerNdcY * inf * POINTER_PLANE_MAX_PX.headline, POINTER_PLANE_MAX_PX.headline)
      if (px !== lastIntroPx) {
        introTitle.style.setProperty('--intro-px', px)
        lastIntroPx = px
      }
      if (py !== lastIntroPy) {
        introTitle.style.setProperty('--intro-py', py)
        lastIntroPy = py
      }
      return
    }

    // 2. Project Clean Canvas Mode (H)
    const cleanCanvas = frameState.cleanCanvasActive ? 1 : 0
    if (cleanCanvas !== lastCleanCanvas) {
      lastCleanCanvas = cleanCanvas
      editorialUi.classList.toggle('is-clean-canvas', cleanCanvas === 1)
      if (cleanCanvas === 1) {
        editorialUi.setAttribute('aria-hidden', 'true')
        if ('inert' in editorialUi) editorialUi.inert = true
      } else {
        editorialUi.removeAttribute('aria-hidden')
        if ('inert' in editorialUi) editorialUi.inert = false
      }
    }

    // 3. Project Corner Audio Toggle (#audio-toggle)
    const audioEnabled = frameState.audioEnabled ? 1 : 0
    if (audioEnabled !== lastAudioEnabled) {
      lastAudioEnabled = audioEnabled
      const isOn = audioEnabled === 1
      audioBtn.setAttribute('aria-pressed', isOn ? 'true' : 'false')
      audioBtn.setAttribute('aria-label', isOn ? 'Mute sound' : 'Unmute sound')
      audioBtn.title = isOn ? 'Mute sound (M)' : 'Unmute sound (M)'
      audioIconOn.style.display = isOn ? '' : 'none'
      audioIconOff.style.display = isOn ? 'none' : ''
    }

    // 4. Project Edge Chapter Rail (#rail) — diffed stop & quantized fill
    const activeStop = resolveActiveTourStop(
      frameState.activeSanctuaryIndex,
      frameState.timelineProgress
    )
    if (activeStop !== lastActiveStop) {
      if (lastActiveStop >= 0 && railStopButtons[lastActiveStop]) {
        railStopButtons[lastActiveStop].classList.remove('is-active')
        railStopButtons[lastActiveStop].removeAttribute('aria-current')
      }
      if (railStopButtons[activeStop]) {
        railStopButtons[activeStop].classList.add('is-active')
        railStopButtons[activeStop].setAttribute('aria-current', 'location')
      }
      lastActiveStop = activeStop
    }

    const railScale = Math.min(1, Math.max(0, Number.isFinite(frameState.timelineProgress) ? frameState.timelineProgress : 0))
    if (Math.abs(railScale - lastRailScale) > RAIL_FILL_EPSILON) {
      railFill.style.transform = `scaleY(${railScale.toFixed(4)})`
      lastRailScale = railScale
    }

    // 5. Project Three-Act Sanctuary Page (#sanctuary-page)
    const styleName = STYLE_NAMES[frameState.activeStyleId] || 'impasto'
    if (styleName !== lastStyleName) {
      sanctuarySection.dataset.paintStyle = styleName
      lastStyleName = styleName
    }

    const sid = frameState.activeSanctuaryIndex
    const act = Math.max(0, Math.min(2, frameState.activeAct | 0))
    const zone = frameState.textZoneRight ? 'right' : 'left'

    if (sid >= 7) {
      if (lastSanctuaryId !== SANCTUARY_ID.NONE) {
        lastSanctuaryId = SANCTUARY_ID.NONE
        lastAct = -1
        lastZone = ''
        lastSelectedIdx = -1
        unmountSanctuaryPage()
      }
      return
    }

    const selectedIdx = extractSelectedIndex(sid, act, frameState.activeCaseOrMode)
    if (sanctuarySection.hidden) {
      sanctuarySection.hidden = false
    }

    if (sid !== lastSanctuaryId || act !== lastAct || zone !== lastZone) {
      lastSanctuaryId = sid
      lastAct = act
      lastZone = zone
      lastSelectedIdx = selectedIdx
      mountSanctuaryAct(sid, act, zone, selectedIdx)
    } else if (selectedIdx !== lastSelectedIdx) {
      lastSelectedIdx = selectedIdx
      if (activeInteractiveHandle) {
        activeInteractiveHandle.updateSelection(selectedIdx)
      }
    }

    // 3-plane Sanctuary Page pointer parallax (headline 6px, emblem 10px, prose 3px)
    const inf = parallaxDisabled ? 0 : frameState.pointerInfluence
    const nx = frameState.pointerNdcX
    const ny = frameState.pointerNdcY
    const nextParallax = {
      '--headline-px': formatPx(-nx * inf * POINTER_PLANE_MAX_PX.headline, POINTER_PLANE_MAX_PX.headline),
      '--headline-py': formatPx(ny * inf * POINTER_PLANE_MAX_PX.headline, POINTER_PLANE_MAX_PX.headline),
      '--emblem-px': formatPx(-nx * inf * POINTER_PLANE_MAX_PX.emblem, POINTER_PLANE_MAX_PX.emblem),
      '--emblem-py': formatPx(ny * inf * POINTER_PLANE_MAX_PX.emblem, POINTER_PLANE_MAX_PX.emblem),
      '--prose-px': formatPx(-nx * inf * POINTER_PLANE_MAX_PX.prose, POINTER_PLANE_MAX_PX.prose),
      '--prose-py': formatPx(ny * inf * POINTER_PLANE_MAX_PX.prose, POINTER_PLANE_MAX_PX.prose),
    }
    for (const key in nextParallax) {
      if (lastSanctuaryParallax[key] !== nextParallax[key]) {
        sanctuarySection.style.setProperty(key, nextParallax[key])
        lastSanctuaryParallax[key] = nextParallax[key]
      }
    }
  }

  // --------------------------------------------------------------------------
  // Unified Keyboard Shortcut Router (Intro + Post-Start + Editable Guard)
  // --------------------------------------------------------------------------
  function handleKeyDown(event) {
    if (!event || event.metaKey || event.ctrlKey || event.altKey) return false
    if (isEditableElement(event.target) || isEditableElement(document.activeElement)) {
      return false
    }

    const code = typeof event.code === 'string' ? event.code : ''
    const key = typeof event.key === 'string' ? event.key : ''

    // Paint Style shortcuts (P / 1-5) work on both Intro Cover and post-start
    if (!event.repeat) {
      if (code === 'KeyP' || (!code && key.toLowerCase() === 'p')) {
        event.preventDefault()
        onKeyAction(1) // KEY_ACTION_NEXT_STYLE
        return true
      }
      if (!event.shiftKey) {
        let digitIdx = -1
        if (code.startsWith('Digit')) {
          digitIdx = Number(code.slice(5)) - 1
        } else if (!code && /^[1-5]$/.test(key)) {
          digitIdx = Number(key) - 1
        }
        if (digitIdx >= 0 && digitIdx < 5) {
          event.preventDefault()
          onKeyAction(2 + digitIdx) // KEY_ACTION_STYLE_1..5
          return true
        }
      }
    }

    // Intro Cover active: Enter dismisses into flight with sound
    if (!introDismissed) {
      if (key === 'Enter' && !event.shiftKey) {
        const active = document.activeElement
        if (active && typeof active.closest === 'function' && active.closest('a, button')) {
          return false
        }
        event.preventDefault()
        dispatchIntroDismiss(true, 0)
        return true
      }
      return false
    }

    if (event.repeat) return false

    // H: Clean Canvas toggle
    if (code === 'KeyH' || (!code && key.toLowerCase() === 'h')) {
      event.preventDefault()
      onAction(EDITORIAL_ACTIONS.TOGGLE_CLEAN_CANVAS, 0)
      return true
    }

    // M: Audio toggle (works both normally and during H Clean Canvas mode)
    if (code === 'KeyM' || (!code && key.toLowerCase() === 'm')) {
      event.preventDefault()
      if (typeof onAudioGesture === 'function') {
        onAudioGesture(lastAudioEnabled !== 1)
      }
      onAction(EDITORIAL_ACTIONS.TOGGLE_AUDIO, 0)
      return true
    }

    // [ / ]: Step previous / next Chapter Rail stop
    if (!event.shiftKey && (code === 'BracketLeft' || (!code && key === '['))) {
      event.preventDefault()
      const curStop = lastActiveStop >= 0 ? lastActiveStop : 0
      const targetStop = Math.max(0, curStop - 1)
      onAction(EDITORIAL_ACTIONS.STEP_STOP, 0)
      const sid = TOUR_STOP_TO_SANCTUARY_ID[targetStop]
      if (sid >= 0 && typeof onPrioritizeSanctuary === 'function') {
        onPrioritizeSanctuary(sid)
      }
      return true
    }

    if (!event.shiftKey && (code === 'BracketRight' || (!code && key === ']'))) {
      event.preventDefault()
      const curStop = lastActiveStop >= 0 ? lastActiveStop : 0
      const targetStop = Math.min(CHAPTER_RAIL_STOPS.length - 1, curStop + 1)
      onAction(EDITORIAL_ACTIONS.STEP_STOP, 1)
      const sid = TOUR_STOP_TO_SANCTUARY_ID[targetStop]
      if (sid >= 0 && typeof onPrioritizeSanctuary === 'function') {
        onPrioritizeSanctuary(sid)
      }
      return true
    }

    // Space: Harmonic Pulse (only when focus is not on an interactive button/link/tab)
    if (code === 'Space') {
      const active = document.activeElement
      if (active && typeof active.closest === 'function' && active.closest('button, a, [role="tab"]')) {
        return false
      }
      event.preventDefault()
      onAction(EDITORIAL_ACTIONS.TRIGGER_PULSE, 0)
      return true
    }

    return false
  }

  return {
    update,
    handleKeyDown,
    getIntroDismissed: () => introDismissed === 1,
  }
}
