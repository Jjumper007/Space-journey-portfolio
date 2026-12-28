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

// Curated Old-Code Arbiter bench across the 4 real AI-written PRs to junction26-messagepack-csharp
// evaluated by AYA at Junction 2026 (Finland · Tieto Challenge). All 4 PRs passed ~1,250 existing tests.
export const AYA_ARBITER = Object.freeze({
  challenge: 'Junction 2026 · Tieto Challenge',
  targetRepo: 'te-industry-tech-office/junction26-messagepack-csharp',
  existingTestsCount: 1250,
  discardedFalseAlarms: 15,
  reviewerTestsTotal: 51,
  reviewerKeptRegressions: 16,
  reviewerPreExistingDefects: 8,
  tiersCount: 6,
  cases: Object.freeze([
    Object.freeze({
      id: 'ju26-issue-2297',
      branch: 'ju26-issue-2297',
      title: 'Coverage Attribute',
      scope: '237 files',
      prompt: '#2297 · Coverage Attribute (237 files)',
      tiltDeg: -14,
      activeTiers: Object.freeze([1]),
      equilibrium: false,
      sweepInputs: 2995,
      selfDiffsFiltered: 1811,
      readout:
        'TIER 1 · 2,995 SWEEP INPUTS · 1,811 SELF-DIFFS FILTERED · 3 USER BUILDS FAIL (CS0579)',
      summary:
        'Passed all ~1,250 existing tests, yet AYA’s 2,995-input rule sweep separates 1,811 harmless self-diffs and catches 3 user projects breaking with duplicate ExcludeFromCodeCoverage (CS0579).',
    }),
    Object.freeze({
      id: 'ju26-issue-2283',
      branch: 'ju26-issue-2283',
      title: 'Referenced Assembly Crash',
      scope: '4 files',
      prompt: '#2283 · Referenced Assembly Crash (4 files)',
      tiltDeg: -10,
      activeTiers: Object.freeze([1, 3]),
      equilibrium: false,
      sweepInputs: 2542,
      readout:
        'TIERS 1 & 3 · 2,542 SWEEP · REFERENCED-TYPE ERRORS DROPPED · FILTER NEEDED BY 1 AGENT TEST',
      summary:
        'Silently drops diagnostics on defective referenced-assembly types (caught by a kept K*.cs regression test), while --mutate undoes parts of the diff to prove the new check is needed by only 1 agent-written test.',
    }),
    Object.freeze({
      id: 'ju26-issue-2234',
      branch: 'ju26-issue-2234',
      title: 'Analyzer & Suppress Gen',
      scope: '4 files',
      prompt: '#2234 · Analyzer & Suppress Gen (4 files)',
      tiltDeg: -12,
      activeTiers: Object.freeze([1, 2]),
      equilibrium: false,
      sweepInputs: 2542,
      sweepDiffs: 49,
      readout:
        'TIERS 1 & 2 · 2,542 SWEEP (49 DIFFS) · LOST DIAGNOSTIC & REPEATED-KEY COMPILE BREAK · 4 UNNEEDED LINES',
      summary:
        '34-operator C# syntax alterations expose 49 behavioural divergences across 2,542 inputs: a lost analyzer diagnostic, generated code failing to compile on repeated keys, and 4 lines removable with every test still green.',
    }),
    Object.freeze({
      id: 'ju26-issue-2129',
      branch: 'ju26-issue-2129',
      title: 'Cross-Assembly Formatters',
      scope: '28 files · New Feature',
      prompt: '#2129 · Cross-Assembly Formatters (28 files · New Feature)',
      tiltDeg: 0,
      activeTiers: Object.freeze([3, 4]),
      equilibrium: true,
      sweepInputs: 2542,
      readout:
        'TIERS 3 & 4 · 0 REGRESSIONS (2,542 SWEEP) · 0/5 REQ ITEMS PROVEN · 65 LINES UNEXECUTED → HUMAN REVIEW',
      summary:
        'All 2,542 sweep inputs match, locking the Old-Code Arbiter dead-level (0°, zero false regressions). Because old code cannot arbitrate a brand-new feature, 0/5 unproven requirement items and 65 unexecuted lines route openly to a named human reviewer.',
    }),
  ]),
})

export const AYA_CHALLENGE_PRS = AYA_ARBITER.cases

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
    id: 'aya',
    kind: 'project',
    graphType: null,
    title: 'AYA',
    splitTop: 'AYA',
    splitBottom: 'Junction 2026',
    subtitle: 'Old-Code Arbiter for AI-Written PRs',
    isRecommended: false,
    accentColor: '#4ce0b3',
    secondaryColor: '#ffd28a',
    biomeMist: '#151929',
    externalLink: {
      href: 'https://github.com/Jjumper007/ValenTech-Junction',
      label: 'Explore AYA on GitHub',
    },
    paragraphs: [
      'Built at [Junction 2026] in Finland for the [Tieto Challenge]: how can humans trust AI-written code without trusting a second LLM? [AYA] compiles Old vs. New C# on [Roslyn] and lets the old code act as the arbiter.',
      'Across 4 green agent PRs (~1,250 passing tests), AYA sweeps [2,500+ rule-built inputs], drops [15 model false alarms], keeps proven [K*.cs] regression checks, and orders every touched unit across [6 fixed tiers] for a named human owner.',
    ],
    stages: [
      {
        id: 'thesis',
        label: 'Junction 2026 · Tieto Challenge',
        splitTop: 'AYA',
        splitBottom: 'Junction 2026',
        headline: 'Trust is earned by the measurement, not by the model that proposes it',
        body: 'Built at [Junction 2026] (Finland) for the [Tieto Challenge], AYA compiles Old vs. New C# on [Roslyn], sweeps 2,500+ rule-built syntax inputs, discards 15 model false alarms, and ranks every touched unit across 6 fixed tiers.',
      },
      {
        id: 'arbiter-bench',
        label: 'Old-Code Arbiter Bench',
        splitTop: 'Old vs. New',
        splitBottom: 'arbiter bench',
        headline: 'Step through 4 real AI-written PRs that passed ~1,250 existing tests',
        body: 'Select any of the 4 [junction26-messagepack-csharp] branches to inspect how Old-vs-New rule sweeps, `--mutate` reverts, and kept regressions expose hidden breaks—or lock level at `0°` on a new feature.',
      },
      {
        id: 'human-signoff',
        label: 'Independent Audit & Human Sign-Off',
        splitTop: 'Human sign-off',
        splitBottom: '0 auto-approvals',
        headline: 'Audited beside 4 independent reviewers and locked by sha256 evidence',
        body: '51 independent reviewer tests entered AYA’s arbiter, turning [16 true regressions] into permanent `K*.cs` checks and separating 8 pre-existing defects. Every number locks to `sha256` `evidence.json`, ending with a named human sign-off.',
      },
    ],
    stats: [
      { label: 'Hackathon', value: 'Junction 2026 · Tieto' },
      { label: 'Rule sweep', value: '2,500+ C# / Roslyn inputs' },
      { label: 'Governance', value: '6 tiers · 0 auto-approvals' },
    ],
  }),
  withFanSpatial({
    id: 'data-science',
    kind: 'sector',
    title: 'Data Science',
    splitTop: 'Wildfire',
    splitBottom: 'prediction',
    subtitle: 'Centinela · Physics & terrain-wind modeling',
    isRecommended: false,
    accentColor: '#2faf74',
    secondaryColor: '#ff8a4c',
    biomeMist: '#182924',
    paragraphs: [
      'My flagship [Data Science] project, [Centinela], is a physics-based wildfire engine built in [Python and Numba] on a 30 m [topographic grid], coupling Rothermel spread, [WindNinja] terrain wind, Minimum Travel Time propagation, ember spotting, and Sentinel-2 across 6 weather scenarios.',
      'Benchmarked on [624 real wildfires] across Extremadura, western Spain, and Portugal, v28 reaches [77% arrival accuracy] (±3 h) on all free-burning first-24h fronts (158 fires, 6 scenarios) and [86% on unobstructed free paths] (117 fires).',
    ],
    stats: [
      { label: 'Free-fire (±3 h)', value: '77% · 158 fires' },
      { label: 'Free-path (±3 h)', value: '86% · 117 fires' },
      { label: 'Engine', value: '30 m · Rothermel · WindNinja' },
    ],
  }),
  withFanSpatial({
    id: 'valenhack',
    kind: 'project',
    graphType: 'valenhack',
    title: 'ValenHack',
    splitTop: 'ValenHack',
    splitBottom: 'shortest path',
    subtitle: 'Claude + BFS Municipal Graph Navigator',
    isRecommended: false,
    accentColor: '#ff5e3a',
    secondaryColor: '#ffd6ba',
    biomeMist: '#2b2022',
    externalLink: {
      href: 'https://github.com/Jjumper007/ValenHack',
      label: 'Explore ValenHack on GitHub',
    },
    paragraphs: [
      'A hackathon Manifest V3 Chrome extension and Python server guiding citizens across [València City Council] (`www.valencia.es` & `Sede Electrónica`). From [941 crawled pages] (911 catalog procedures) and 3,839 links, [Claude] picks the procedure and [BFS] computes verified shortest paths with zero hallucinated URLs.',
      'Type or speak via [Alt+G] (Web Speech API) in natural Spanish: an animated bat flies to each link, points out folded menus first, prefetches the next page, and recalculates if you leave the route.',
    ],
    stages: [
      {
        id: 'challenge',
        label: 'Municipal Labyrinth',
        splitTop: 'ValenHack',
        splitBottom: '941 pages mapped',
        headline: 'Turning municipal bureaucracy into a verified directed graph',
        body: 'Citizens navigate [941 crawled pages] (911 procedures & info pages) and 3,839 links across `www.valencia.es` and `Sede Electrónica`. A Python crawler prunes news and noise, keeping every procedure in a deterministic directed graph.',
      },
      {
        id: 'routes',
        label: 'Shortest-Path Routes',
        splitTop: 'Verified',
        splitBottom: 'citizen routes',
        headline: 'Select a real citizen request to trace the shortest path',
        body: '[Claude] maps plain-language Spanish intent to official catalog procedures (with local n-gram fallback) while [BFS] computes the shortest hop-by-hop route—visualized here across [20 core municipal nodes].',
      },
      {
        id: 'voice-guide',
        label: 'Voice & Bat Guide',
        splitTop: 'Alt+G voice',
        splitBottom: 'zero hallucination',
        headline: 'Click-by-click browser guidance with zero invented links',
        body: 'Press [Alt+G] to speak via Chrome’s Web Speech API inside a Shadow DOM panel. An animated bat flies to each link, unfolds collapsed menus first, prefetches the next step, and recalculates if you go off-path.',
      },
    ],
    stats: [
      { label: 'Full crawl', value: '941 pages · 3,839 links' },
      { label: 'Catalog', value: '911 procedures & guides' },
      { label: 'Stack', value: 'Manifest V3 · Python · Claude + BFS' },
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
]

// Ordered continuous tour stops along the inline threshold and forward -Z Sanctuary Fan
export const TOUR_STOP_ORDER = [...TOUR_FAN_STOP_ORDER]

export const ROBOT_QA = [
  {
    question: 'How did AYA earn human trust at Junction 2026?',
    answer:
      'Built in Finland for the Tieto Challenge at Junction 2026, AYA never asks you to believe a second LLM. It compiles Old vs. New C# on Roslyn, lets the old code act as the arbiter across 2,500+ rule-built inputs, drops 15 model false alarms, and ranks every touched unit across 6 tiers for a named human to sign.',
  },
  {
    question: 'What is Centinela (Wildfire Prediction)?',
    answer:
      'Beep boop. Centinela is Juan’s physics-based wildfire propagation engine in Python and Numba. On a 30 m topographic grid, it combines Rothermel spread, WindNinja terrain wind, ember spotting, and 6 weather scenarios—reaching 77% ±3 h arrival accuracy across 158 free-burning first-24h wildfires and 86% on unobstructed free paths.',
  },
  {
    question: 'What is ValenHack?',
    answer:
      'ValenHack is a hackathon Chrome extension (Manifest V3) and Python server for València City Council. Speak via Alt+G or type in natural Spanish: Claude selects from 911 indexed procedures, BFS finds the shortest verified path across 941 pages and 3,839 links with zero hallucinated URLs, and an animated bat guides you click by click.',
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
