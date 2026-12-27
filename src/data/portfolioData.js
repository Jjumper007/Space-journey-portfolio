import {
  CAMERA_FAR_CLIP,
  ENTRY_PORTAL_ANCHOR,
  FREE_FLIGHT_ORBIT_RADIUS,
  PAINTED_SKY_DOME_RADIUS,
  SANCTUARY_FAN_LAYOUT,
  TOUR_FAN_STOP_ORDER,
  buildFanShotPresets,
} from '../paint/sanctuaryFanMath.js'

export { CAMERA_FAR_CLIP, FREE_FLIGHT_ORBIT_RADIUS, PAINTED_SKY_DOME_RADIUS }

export const PALETTE = {
  // Breathable deep slate-charcoal mist (never pitch-black #000, never washed-out milky haze)
  voidBg: '#0d1017',
  voidHorizon: '#1a202e',
  voidFog: '#11151f',
  basaltDark: '#1c202c',
  basaltMid: '#2c3242',
  stoneLight: '#3f465b',
  ceramicBone: '#eae6df',
  ceramicShadow: '#c7c1b8',
  smokedGlass: '#1e222d',
  hubCoral: '#ff5436',
  hubAmber: '#ffa06a',
  neonHot: '#fff4e6',
  inkPrimary: '#f5f2eb',
  inkMuted: 'rgba(245, 242, 235, 0.56)',
  inkHairline: 'rgba(245, 242, 235, 0.16)',
}

export const ENTRY_PORTAL = {
  id: ENTRY_PORTAL_ANCHOR.id,
  title: 'Entry Portal',
  subtitle: 'Active Dimensional Threshold',
  position: [...ENTRY_PORTAL_ANCHOR.position],
  ringRadius: ENTRY_PORTAL_ANCHOR.ringRadius,
  startPosition: [...ENTRY_PORTAL_ANCHOR.startPosition],
  introCameraPos: [...ENTRY_PORTAL_ANCHOR.introCameraPos],
  introCameraTarget: [...ENTRY_PORTAL_ANCHOR.introCameraTarget],
}

export const RECOMMENDED_NODE_ID = 'tech'

export const PROFILE = {
  name: 'Juan López Garda',
  role: 'Software Developer · Three.js & Data Science',
  university: 'Universitat Politècnica de València (UPV)',
  tagline: 'Cross the dimensional threshold into Origins, then follow the luminous thread or fly freely across every sanctuary.',
  github: 'https://github.com/Jjumper007',
}

// Curated 20-node real municipal directed graph for ValenHack (www.valencia.es & Sede Electrónica)
export const VALENHACK_GRAPH = {
  nodes: [
    { id: 'portal', label: 'Portal valencia.es', tier: 0, pos: [-9.2, 1.4, 2.2] },
    { id: 'sede', label: 'Sede Electrónica', tier: 0, pos: [-4.8, 2.3, -0.8] },
    { id: 'catalogo', label: 'Catálogo Trámites', tier: 0, pos: [-4.2, -0.4, 3.6] },
    { id: 'carpeta', label: 'Carpeta Ciudadana', tier: 1, pos: [-0.6, 3.4, -2.6] },
    { id: 'hacienda', label: 'Hacienda y Tributos', tier: 1, pos: [-0.2, 2.1, 1.8] },
    { id: 'padron', label: 'Padrón Municipal', tier: 1, pos: [0.4, 0.2, -1.4] },
    { id: 'movilidad', label: 'Movilidad y ORA', tier: 1, pos: [-0.8, -1.5, 3.2] },
    { id: 'urbanismo', label: 'Licencias y Obras', tier: 1, pos: [1.8, -1.9, -3.4] },
    { id: 'cultura', label: 'Cultura y Museos', tier: 1, pos: [-3.4, -2.1, -2.8] },
    { id: 'cita', label: 'Cita Previa Municipal', tier: 1, pos: [3.2, 2.9, -3.8] },
    { id: 'oficina-tributaria', label: 'Oficina Tributaria', tier: 2, pos: [4.0, 2.4, 2.4] },
    { id: 'autoliquidacion', label: 'Autoliquidación IBI / IVTM', tier: 2, pos: [7.6, 2.9, 1.2] },
    { id: 'pasarela-pago', label: 'Pago Online Tributos', tier: 2, pos: [11.0, 3.4, -0.2] },
    { id: 'cambio-domicilio', label: 'Cambio de Domicilio', tier: 2, pos: [4.6, 0.5, -0.8] },
    { id: 'alta-padron', label: 'Solicitud Empadronamiento', tier: 2, pos: [8.4, 0.9, -1.8] },
    { id: 'volante-padron', label: 'Volante / Certificado Padrón', tier: 2, pos: [5.2, 1.7, -3.4] },
    { id: 'descarga-firma', label: 'Descarga PDF Firmado', tier: 2, pos: [9.6, 2.1, -3.8] },
    { id: 'tarjeta-residente', label: 'Distintivo Residente ORA', tier: 2, pos: [3.8, -1.3, 3.6] },
    { id: 'ayudas-alquiler', label: 'Bono Vivienda Joven', tier: 2, pos: [6.4, -1.8, 0.8] },
    { id: 'declaracion-obra', label: 'Declaración Responsable', tier: 2, pos: [6.8, -2.2, -3.2] },
  ],
  edges: [
    ['portal', 'sede'],
    ['portal', 'catalogo'],
    ['portal', 'cultura'],
    ['sede', 'carpeta'],
    ['sede', 'hacienda'],
    ['sede', 'padron'],
    ['sede', 'cita'],
    ['catalogo', 'hacienda'],
    ['catalogo', 'padron'],
    ['catalogo', 'movilidad'],
    ['catalogo', 'urbanismo'],
    ['carpeta', 'volante-padron'],
    ['carpeta', 'oficina-tributaria'],
    ['carpeta', 'cita'],
    ['hacienda', 'oficina-tributaria'],
    ['oficina-tributaria', 'autoliquidacion'],
    ['autoliquidacion', 'pasarela-pago'],
    ['padron', 'cambio-domicilio'],
    ['cambio-domicilio', 'alta-padron'],
    ['padron', 'volante-padron'],
    ['volante-padron', 'descarga-firma'],
    ['cita', 'alta-padron'],
    ['movilidad', 'tarjeta-residente'],
    ['catalogo', 'ayudas-alquiler'],
    ['urbanismo', 'declaracion-obra'],
  ],
  routes: [
    {
      id: 'tributos',
      prompt: '«quiero pagar los tributos municipales»',
      summary: '5 verified hops · Hacienda → Pago Online',
      path: ['portal', 'sede', 'hacienda', 'oficina-tributaria', 'autoliquidacion', 'pasarela-pago'],
    },
    {
      id: 'mudanza',
      prompt: '«me he mudado de piso»',
      summary: '4 verified hops · Padrón → Cambio de Domicilio',
      path: ['portal', 'sede', 'padron', 'cambio-domicilio', 'alta-padron'],
    },
    {
      id: 'certificado',
      prompt: '«quiero el certificado de empadronamiento»',
      summary: '4 verified hops · Carpeta → PDF Firmado',
      path: ['portal', 'sede', 'carpeta', 'volante-padron', 'descarga-firma'],
    },
    {
      id: 'ora',
      prompt: '«solicitar tarjeta de residente aparcamiento»',
      summary: '3 verified hops · Catálogo → Residente ORA',
      path: ['portal', 'catalogo', 'movilidad', 'tarjeta-residente'],
    },
  ],
}

// Curated 20-node Dual-Layer Architecture for DataHelper (12 Knowledge Graph nodes + 8 Relational SQL nodes)
export const DATAHELPER_GRAPH = {
  nodes: [
    // Upper Layer: Knowledge Graph Communities (12 nodes)
    { id: 'kg-ingest', label: 'Multimodal Ingest', layer: 'kg', community: 'core', pos: [-7.8, 3.8, 1.4] },
    { id: 'kg-contracts', label: 'Master Agreements', layer: 'kg', community: 'legal', pos: [-4.4, 4.9, -1.6] },
    { id: 'kg-clauses', label: 'SLA & Penalty Clauses', layer: 'kg', community: 'legal', pos: [-1.2, 5.4, -2.8] },
    { id: 'kg-renewals', label: 'Renewal Timelines', layer: 'kg', community: 'legal', pos: [-2.4, 3.6, -0.4] },
    { id: 'kg-suppliers', label: 'Vendor Entities', layer: 'kg', community: 'ops', pos: [0.8, 4.6, 1.6] },
    { id: 'kg-shipments', label: 'Logistics Notes (PDF)', layer: 'kg', community: 'ops', pos: [3.8, 5.2, 2.2] },
    { id: 'kg-voice', label: 'Call Transcripts (WAV)', layer: 'kg', community: 'ops', pos: [2.4, 3.5, -1.2] },
    { id: 'kg-clients', label: 'Account Hierarchy', layer: 'kg', community: 'ops', pos: [5.6, 4.3, -0.4] },
    { id: 'kg-invoices', label: 'Invoice Graph (XML)', layer: 'kg', community: 'finance', pos: [4.8, 3.2, 2.8] },
    { id: 'kg-budgets', label: 'Q4 Cost Centers', layer: 'kg', community: 'finance', pos: [8.2, 4.7, 1.0] },
    { id: 'kg-risks', label: 'Compliance Summary', layer: 'kg', community: 'finance', pos: [7.4, 5.5, -2.0] },
    { id: 'kg-router', label: 'Hybrid Query Router', layer: 'kg', community: 'core', pos: [10.4, 3.9, -0.4] },

    // Lower Layer: Structured Relational SQL Plane (8 nodes)
    { id: 'sql-vendors', label: 'sql.dim_vendors', layer: 'sql', community: 'ops', pos: [-5.8, -2.2, 0.8] },
    { id: 'sql-contracts', label: 'sql.fact_contracts', layer: 'sql', community: 'legal', pos: [-2.4, -2.2, -1.6] },
    { id: 'sql-lineitems', label: 'sql.invoice_items', layer: 'sql', community: 'finance', pos: [1.2, -2.2, 2.2] },
    { id: 'sql-ledger', label: 'sql.general_ledger', layer: 'sql', community: 'finance', pos: [4.6, -2.2, 2.4] },
    { id: 'sql- shipments', label: 'sql.delivery_logs', layer: 'sql', community: 'ops', pos: [3.2, -2.2, -1.4] },
    { id: 'sql-kpi', label: 'sql.quarterly_totals', layer: 'sql', community: 'finance', pos: [7.8, -2.2, 0.8] },
    { id: 'sql-audit', label: 'sql.variance_checks', layer: 'sql', community: 'legal', pos: [6.8, -2.2, -2.2] },
    { id: 'sql-verified', label: 'Exact Numeric Answer', layer: 'sql', community: 'core', pos: [10.6, -2.2, -0.4] },
  ],
  kgEdges: [
    ['kg-ingest', 'kg-contracts'],
    ['kg-ingest', 'kg-suppliers'],
    ['kg-contracts', 'kg-clauses'],
    ['kg-contracts', 'kg-renewals'],
    ['kg-renewals', 'kg-suppliers'],
    ['kg-suppliers', 'kg-shipments'],
    ['kg-suppliers', 'kg-voice'],
    ['kg-shipments', 'kg-invoices'],
    ['kg-voice', 'kg-clients'],
    ['kg-clients', 'kg-budgets'],
    ['kg-clauses', 'kg-risks'],
    ['kg-clients', 'kg-risks'],
    ['kg-invoices', 'kg-budgets'],
    ['kg-budgets', 'kg-router'],
    ['kg-risks', 'kg-router'],
  ],
  sqlEdges: [
    ['sql-vendors', 'sql-contracts'],
    ['sql-vendors', 'sql-lineitems'],
    ['sql-contracts', 'sql-audit'],
    ['sql-lineitems', 'sql-ledger'],
    ['sql-ledger', 'sql-kpi'],
    ['sql- shipments', 'sql-ledger'],
    ['sql- shipments', 'sql-audit'],
    ['sql-kpi', 'sql-verified'],
    ['sql-audit', 'sql-verified'],
  ],
  bridgeEdges: [
    ['kg-contracts', 'sql-contracts'],
    ['kg-suppliers', 'sql-vendors'],
    ['kg-invoices', 'sql-lineitems'],
    ['kg-shipments', 'sql- shipments'],
    ['kg-budgets', 'sql-kpi'],
    ['kg-risks', 'sql-audit'],
    ['kg-router', 'sql-verified'],
  ],
  modes: [
    {
      id: 'hybrid',
      prompt: 'Hybrid Graph + SQL: Global vendor risk & exact Q4 spend',
      summary: 'Upper Graph clusters + Lower SQL totals active together',
      activeLayer: 'both',
      highlightPath: ['kg-ingest', 'kg-contracts', 'kg-suppliers', 'kg-invoices', 'sql-lineitems', 'sql-ledger', 'sql-kpi', 'sql-verified'],
    },
    {
      id: 'graph-community',
      prompt: 'Knowledge Graph: Cross-document SLA & audio themes',
      summary: 'Upper community reasoning across PDFs & WAV transcripts',
      activeLayer: 'kg',
      highlightPath: ['kg-ingest', 'kg-contracts', 'kg-clauses', 'kg-risks', 'kg-router'],
    },
    {
      id: 'exact-sql',
      prompt: 'Relational SQL: Zero-hallucination invoice aggregation',
      summary: 'Deterministic SQL execution over extracted tables',
      activeLayer: 'sql',
      highlightPath: ['sql-vendors', 'sql-lineitems', 'sql-ledger', 'sql-kpi', 'sql-verified'],
    },
    {
      id: 'multimodal-tether',
      prompt: 'Multimodal Tether: PDF shipments & WAV calls linked to SQL audits',
      summary: 'PDF & WAV graph entities tethered vertically to SQL delivery & variance checks',
      activeLayer: 'both',
      highlightPath: [
        'kg-ingest',
        'kg-shipments',
        'kg-voice',
        'kg-risks',
        'sql- shipments',
        'sql-audit',
        'sql-verified',
      ],
    },
  ],
}

function withFanSpatial(nodeDef) {
  const layout = SANCTUARY_FAN_LAYOUT[nodeDef.id]
  return {
    ...nodeDef,
    position: [...layout.position],
    arrivalPosition: [...layout.arrivalPosition],
    approachDir: [...layout.approachDir],
    dioramaYaw: layout.dioramaYaw,
    threadWaypoints: layout.threadWaypoints ? layout.threadWaypoints.map((p) => [...p]) : null,
    radius: layout.radius,
    interactRadius: layout.interactRadius,
  }
}

export const NODES = [
  withFanSpatial({
    id: 'origins',
    kind: 'sector',
    title: 'Origins',
    splitTop: 'Perseverance',
    splitBottom: 'over talent',
    subtitle: 'Any problem breaks into pieces',
    isRecommended: false,
    accentColor: '#ffb067',
    secondaryColor: '#ffe3b8',
    biomeMist: '#2a2420',
    paragraphs: [
      'It started at [age thirteen] with a [single line of code]. Small experimental scripts grew into ambitious systems, and every new idea pushed me to master the next layer.',
      'I rely on [perseverance] over talent across code, [Data Science], basketball, and [music production], where sculpting a frequency in a DAW and aligning an interface demand the exact same precision.',
    ],
    stats: [
      { label: 'First script', value: 'Age 13' },
      { label: 'Craft', value: 'Code & Music Production' },
      { label: 'Principle', value: 'Tenacity' },
    ],
  }),
  withFanSpatial({
    id: 'tech',
    kind: 'sector',
    title: 'Technical Journey',
    splitTop: 'Linear algebra',
    splitBottom: 'you fly through',
    subtitle: 'From first principles to immersive 3D',
    isRecommended: true,
    accentColor: '#3cc8b4',
    secondaryColor: '#a8f0e4',
    biomeMist: '#192a2d',
    paragraphs: [
      'I love the unforgiving logic of math and code. Hours of debugging are how an abstract idea becomes tactile. I began in [frontend], then expanded into [Python] and backend systems.',
      '[React] keeps interfaces modular and responsive while [Three.js] and custom [GLSL shaders] turn linear algebra into real-time spatial worlds.',
    ],
    stats: [
      { label: 'Frontend & 3D', value: 'React · Three.js' },
      { label: 'Shaders', value: 'Custom GLSL' },
      { label: 'Systems', value: 'Python · SQL' },
    ],
  }),
  withFanSpatial({
    id: 'python-ai',
    kind: 'sector',
    title: 'Python & AI',
    splitTop: 'From idea',
    splitBottom: 'to prototype',
    subtitle: 'Building a data-driven foundation at UPV',
    isRecommended: false,
    accentColor: '#5ab8e8',
    secondaryColor: '#f5e6d3',
    biomeMist: '#1b2734',
    hasCompanionDrone: true,
    paragraphs: [
      'Studying [Data Science] at [Universitat Politècnica de València (UPV)] grounds every software project I build in mathematical and statistical rigor.',
      'In [Python], I build practical [AI] and [RAG] systems that automate real workflows: verifiable engineering and clear retrieval, never opaque black boxes.',
    ],
    stats: [
      { label: 'Degree', value: 'Data Science @ UPV' },
      { label: 'Engineering', value: 'Practical AI & RAG' },
      { label: 'Guide', value: 'Interactive 3D Robot' },
    ],
  }),
  withFanSpatial({
    id: 'datahelper',
    kind: 'project',
    graphType: 'datahelper',
    title: 'DataHelper',
    splitTop: 'DataHelper',
    splitBottom: 'Graph RAG',
    subtitle: 'Knowledge Graph + Relational SQL',
    isRecommended: false,
    accentColor: '#ff884d',
    secondaryColor: '#ffead0',
    biomeMist: '#2a221f',
    paragraphs: [
      'Standard vector RAG fails on global summaries and exact arithmetic over messy files. DataHelper ingests [PDF, XML, XLS, and WAV] files and extracts typed entities across your workspace.',
      'Every source feeds a dual index: an upper [Knowledge Graph] for cross-document community reasoning tethered to a lower [Relational SQL] plane for exact, hallucination-free numbers.',
    ],
    stages: [
      {
        id: 'ingest',
        label: 'Multimodal Ingest',
        splitTop: 'DataHelper',
        splitBottom: 'messy files in',
        headline: 'Ask concrete questions across unstructured business files',
        body: 'Drop [PDF contracts], `XML` invoices, `XLS` ledgers, receipts, and `WAV` voice notes into one pipeline. Multi-LLM extraction turns raw documents into typed entities and clean schemas.',
      },
      {
        id: 'dual-index',
        label: 'Dual Graph + SQL',
        splitTop: 'Dual index',
        splitBottom: 'Graph + SQL',
        headline: 'Inspect how upper communities tether to lower SQL tables',
        body: 'Global qualitative questions light up the upper [Knowledge Graph] clusters, while quantitative totals route directly down vertical filaments into [Relational SQL] without LLM guesswork.',
      },
      {
        id: 'pipeline',
        label: 'Hybrid Retrieval',
        splitTop: 'Verifiable',
        splitBottom: 'answers out',
        headline: 'Hybrid Graph-RAG retrieval architecture in active development',
        body: 'A query router combines community summaries with deterministic SQL aggregations so every answer cites both narrative context and exact row-level figures.',
      },
    ],
    stats: [
      { label: 'Formats', value: 'PDF · XML · XLS · WAV' },
      { label: 'Architecture', value: '20-node Graph + SQL' },
      { label: 'Status', value: 'In Development' },
    ],
  }),
  withFanSpatial({
    id: 'valenhack',
    kind: 'project',
    graphType: 'valenhack',
    title: 'ValenHack',
    splitTop: 'ValenHack',
    splitBottom: 'shortest path',
    subtitle: 'Claude + Municipal Graph Navigator',
    isRecommended: false,
    accentColor: '#ff5e3a',
    secondaryColor: '#ffd6ba',
    biomeMist: '#2b2022',
    externalLink: {
      href: 'https://github.com/Jjumper007/ValenHack',
      label: 'Explore ValenHack on GitHub',
    },
    paragraphs: [
      'A hackathon Chrome extension guiding citizens across [València City Council] (`www.valencia.es` & `Sede Electrónica`). From [941 crawled pages] and 3,839 links, graph search computes verified shortest paths with zero hallucinated URLs.',
      'Type or speak via [Alt+G voice] in natural Spanish and an animated bat walks you button by button across the exact municipal procedure.',
    ],
    stages: [
      {
        id: 'challenge',
        label: 'Municipal Labyrinth',
        splitTop: 'ValenHack',
        splitBottom: '941 pages mapped',
        headline: 'Turning municipal bureaucracy into a verified directed graph',
        body: 'Citizens get lost across [941 municipal pages] and 3,839 internal links on `www.valencia.es` and `Sede Electrónica`. ValenHack crawls the entire portal once and structures every procedure as a deterministic graph.',
      },
      {
        id: 'routes',
        label: 'Shortest-Path Routes',
        splitTop: 'Verified',
        splitBottom: 'citizen routes',
        headline: 'Select a real citizen request to trace the shortest path',
        body: '[Claude] maps plain-language intent to the official target procedure while breadth-first search illuminates the exact hop-by-hop route across these [20 core municipal nodes].',
      },
      {
        id: 'voice-guide',
        label: 'Voice & Bat Guide',
        splitTop: 'Alt+G voice',
        splitBottom: 'zero hallucination',
        headline: 'Button-by-button browser guidance with zero invented links',
        body: 'Press [Alt+G] to speak your request directly inside Chrome. An animated bat guide highlights each real DOM button step by step until your certificate or payment is complete.',
      },
    ],
    stats: [
      { label: 'Full crawl', value: '941 pages · 3,839 links' },
      { label: 'Curated view', value: '20 core nodes' },
      { label: 'Guidance', value: 'Claude + BFS + Alt+G' },
    ],
  }),
  withFanSpatial({
    id: 'data-science',
    kind: 'sector',
    title: 'Data Science',
    splitTop: 'Wildfire',
    splitBottom: 'prediction',
    subtitle: 'Topographic wind & spread modeling',
    isRecommended: false,
    accentColor: '#2faf74',
    secondaryColor: '#ff8a4c',
    biomeMist: '#182924',
    paragraphs: [
      'My flagship pure [Data Science] project models wildfire spread by fusing environmental variables with 3D [topographic relief] and slope gradients.',
      'Validated on real terrain, the model reaches [70% accuracy on free-burning fire] prediction paired with [terrain-simulated wind] vectors at [80% effectiveness].',
    ],
    stats: [
      { label: 'Free-fire spread', value: '70% accuracy' },
      { label: 'Terrain wind', value: '80% effectiveness' },
      { label: 'Discipline', value: 'Python Data Science' },
    ],
  }),
]

// Ordered continuous tour stops along the inline threshold and forward -Z Sanctuary Fan
export const TOUR_STOP_ORDER = [...TOUR_FAN_STOP_ORDER]

export const ROBOT_QA = [
  {
    question: 'What is the Wildfire Prediction model?',
    answer:
      'Beep boop. It is Juan’s flagship pure Data Science model: combining meteorology with 3D topographic relief, it predicts free-burning fire spread with 70% accuracy and simulates terrain-deflected wind with 80% effectiveness.',
  },
  {
    question: 'What is ValenHack?',
    answer:
      'ValenHack is a Chrome extension Juan built at a hackathon. Speak or type what you need on València City Council portal and a shortest-path graph routes you across 941 pages with zero hallucinated links.',
  },
  {
    question: 'How does DataHelper avoid hallucinations?',
    answer:
      'DataHelper indexes messy PDFs, spreadsheets, and audio twice: a Knowledge Graph handles global relationships while a Relational SQL layer computes exact numbers deterministically.',
  },
  {
    question: 'What does Juan study and build with?',
    answer:
      'Juan studies Data Science at Universitat Politècnica de València (UPV), combining Python, SQL, and machine learning with React, Three.js, and custom GLSL shaders.',
  },
  {
    question: 'How did Juan start coding?',
    answer:
      'At age thirteen with a single line of code. Whether debugging shaders, training models, or mixing frequencies in a DAW, his rule is perseverance over talent.',
  },
]

// Deterministic camera shot presets (S01-S05) synchronized to the forward -Z Sanctuary Fan
export const SHOT_PRESETS = buildFanShotPresets()
