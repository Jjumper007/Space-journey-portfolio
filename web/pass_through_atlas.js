// 2048x2048 Canvas2D Pass-Through Typography & Label Atlas for Painted Ignition.
// - Top half (y: 0..1024, v in [0.0, 0.5)): 8x4 grid of 256x256 cells for the 32 Tech CODE_TOKENS
//   rendered in crisp white (#ffffff) IBM Plex Mono so per-instance 12-bit vTint colors them cleanly.
// - Bottom half (y: 1024..2048, v in [0.5, 1.0)):
//   * Region A (x: 0..1760, y: 1024..1536): 5x8 grid of 352x64 px node pill labels
//       indices 0..19  -> 20 ValenHack municipal graph nodes
//       indices 20..39 -> 20 DataHelper dual-layer (12 KG + 8 SQL) nodes
//   * Region B (x: 0..1248, y: 1536..2048): 3x2 grid of 416x256 px floating study plates
//       row 0, col 0..2 -> 3 ValenHack study plates (panel-crawl, panel-voice, panel-bfs)
//       row 1, col 0..2 -> 3 DataHelper study plates (dh-pdf, dh-xls, dh-wav)

export const PASS_THROUGH_ATLAS_SIZE = 2048
export const PASS_THROUGH_GLYPH_COLS = 8
export const PASS_THROUGH_GLYPH_ROWS = 4
export const PASS_THROUGH_GLYPH_CELL_PX = 256

export const SG_LABEL_COLS = 5
export const SG_LABEL_CELL_W = 352
export const SG_LABEL_CELL_H = 64
export const SG_LABEL_ORIGIN_Y = 1024

export const SG_PLATE_COLS = 3
export const SG_PLATE_CELL_W = 416
export const SG_PLATE_CELL_H = 256
export const SG_PLATE_ORIGIN_Y = 1536

// Aspect ratio of Tech code-glyph cards (1.22 x 0.62) so glyphs rasterized into square
// 256x256 cells project onto 1.22 x 0.62 quads with true 1:1 monospace proportions.
const TECH_GLYPH_QUAD_ASPECT = 1.22 / 0.62

const FONT_DISPLAY = '"Schibsted Grotesk", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
const FONT_MONO = '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace'

const INK_PRIMARY = '#f4f6fa'
const INK_SECONDARY = 'rgba(244, 246, 250, 0.82)'

export const CODE_TOKENS = [
  '{ }',
  '=>',
  'fn',
  'const',
  'gl_Position',
  '∫',
  'λ',
  '∑',
  '01',
  '[]',
  'vec3',
  'return',
  'async',
  'mat4',
  '∂/∂t',
  'shader',
  'React',
  'THREE',
  'GLSL',
  'SQL',
  'RAG',
  '0xFF',
  '∇·v',
  'float',
  'uTime',
  'mix()',
  'dot()',
  'map()',
  'import',
  'class',
  'for()',
  '//',
]

// Exact 20 ValenHack municipal graph nodes (indices 0..19 matching spatial_graphs.blood)
export const VALENHACK_NODE_LABELS = Object.freeze([
  { label: 'Portal valencia.es', tier: 0 },
  { label: 'Sede Electrónica', tier: 0 },
  { label: 'Catálogo Trámites', tier: 0 },
  { label: 'Carpeta Ciudadana', tier: 1 },
  { label: 'Hacienda y Tributos', tier: 1 },
  { label: 'Padrón Municipal', tier: 1 },
  { label: 'Movilidad y ORA', tier: 1 },
  { label: 'Licencias y Obras', tier: 1 },
  { label: 'Cultura y Museos', tier: 1 },
  { label: 'Cita Previa Municipal', tier: 1 },
  { label: 'Oficina Tributaria', tier: 2 },
  { label: 'Autoliquidación IBI / IVTM', tier: 2 },
  { label: 'Pago Online Tributos', tier: 2 },
  { label: 'Cambio de Domicilio', tier: 2 },
  { label: 'Solicitud Empadronamiento', tier: 2 },
  { label: 'Volante / Certificado Padrón', tier: 2 },
  { label: 'Descarga PDF Firmado', tier: 2 },
  { label: 'Distintivo Residente ORA', tier: 2 },
  { label: 'Bono Vivienda Joven', tier: 2 },
  { label: 'Declaración Responsable', tier: 2 },
])

const DH_COMM_HEX = Object.freeze({
  core: '#fff0db',
  legal: '#ffb872',
  ops: '#7bc6e6',
  finance: '#ff8248',
})

// Exact 20 DataHelper dual-layer nodes (indices 0..11 KG + 12..19 SQL matching spatial_graphs.blood)
export const DATAHELPER_NODE_LABELS = Object.freeze([
  { label: 'Multimodal Ingest', layer: 'kg', comm: 'core' },
  { label: 'Master Agreements', layer: 'kg', comm: 'legal' },
  { label: 'SLA & Penalty Clauses', layer: 'kg', comm: 'legal' },
  { label: 'Renewal Timelines', layer: 'kg', comm: 'legal' },
  { label: 'Vendor Entities', layer: 'kg', comm: 'ops' },
  { label: 'Logistics Notes (PDF)', layer: 'kg', comm: 'ops' },
  { label: 'Call Transcripts (WAV)', layer: 'kg', comm: 'ops' },
  { label: 'Account Hierarchy', layer: 'kg', comm: 'ops' },
  { label: 'Invoice Graph (XML)', layer: 'kg', comm: 'finance' },
  { label: 'Q4 Cost Centers', layer: 'kg', comm: 'finance' },
  { label: 'Compliance Summary', layer: 'kg', comm: 'finance' },
  { label: 'Hybrid Query Router', layer: 'kg', comm: 'core' },
  { label: 'sql.dim_vendors', layer: 'sql', comm: 'ops' },
  { label: 'sql.fact_contracts', layer: 'sql', comm: 'legal' },
  { label: 'sql.invoice_items', layer: 'sql', comm: 'finance' },
  { label: 'sql.general_ledger', layer: 'sql', comm: 'finance' },
  { label: 'sql.delivery_logs', layer: 'sql', comm: 'ops' },
  { label: 'sql.quarterly_totals', layer: 'sql', comm: 'finance' },
  { label: 'sql.variance_checks', layer: 'sql', comm: 'legal' },
  { label: 'Exact Numeric Answer', layer: 'sql', comm: 'core' },
])

export const SPATIAL_STUDY_PLATES = Object.freeze([
  // Row 0: ValenHack 3 study plates
  {
    row: 0,
    col: 0,
    title: 'valencia.es · Crawl',
    subtitle: '941 pages · 3,839 links',
    kind: 'crawl-tree',
    formatTag: null,
    sanctuaryId: 'valenhack',
    accentHex: '#ff5e3a',
    secondaryHex: '#ffd6ba',
  },
  {
    row: 0,
    col: 1,
    title: 'Alt+G · Voice & Bat',
    subtitle: 'Chrome DOM Guide',
    kind: 'voice-bat',
    formatTag: null,
    sanctuaryId: 'valenhack',
    accentHex: '#ff824f',
    secondaryHex: '#ffe4cf',
  },
  {
    row: 0,
    col: 2,
    title: 'Shortest-Path BFS',
    subtitle: 'Zero hallucinated URLs',
    kind: 'bfs-route',
    formatTag: null,
    sanctuaryId: 'valenhack',
    accentHex: '#ff5e3a',
    secondaryHex: '#ffd6ba',
  },
  // Row 1: DataHelper 3 study plates
  {
    row: 1,
    col: 0,
    title: 'PDF · Contracts',
    subtitle: 'Entity Extraction',
    kind: 'pdf-doc',
    formatTag: 'PDF',
    sanctuaryId: 'datahelper',
    accentHex: '#ff884d',
    secondaryHex: '#ffead0',
  },
  {
    row: 1,
    col: 1,
    title: 'XLS · Ledgers',
    subtitle: 'SQL Table Schema',
    kind: 'xls-grid',
    formatTag: 'XLS',
    sanctuaryId: 'datahelper',
    accentHex: '#ff884d',
    secondaryHex: '#ffead0',
  },
  {
    row: 1,
    col: 2,
    title: 'WAV · Voice Notes',
    subtitle: 'Audio Graph Nodes',
    kind: 'wav-audio',
    formatTag: 'WAV',
    sanctuaryId: 'datahelper',
    accentHex: '#68bee6',
    secondaryHex: '#fff0db',
  },
])

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w * 0.5, h * 0.5)
  ctx.beginPath()
  ctx.moveTo(x + rad, y)
  ctx.lineTo(x + w - rad, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad)
  ctx.lineTo(x + w, y + h - rad)
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h)
  ctx.lineTo(x + rad, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad)
  ctx.lineTo(x, y + rad)
  ctx.quadraticCurveTo(x, y, x + rad, y)
  ctx.closePath()
}

function selectTokenFontSizePx(token) {
  if (token.length <= 2) return 168
  if (token.length <= 4) return 146
  if (token.length <= 6) return 118
  return 88
}

function drawTechCodeTokens(ctx) {
  const cell = PASS_THROUGH_GLYPH_CELL_PX
  const scaleX = 1.0 / TECH_GLYPH_QUAD_ASPECT
  const virtualW = cell * TECH_GLYPH_QUAD_ASPECT
  const maxTextW = virtualW * 0.88

  ctx.save()
  ctx.clearRect(0, 0, PASS_THROUGH_ATLAS_SIZE, PASS_THROUGH_ATLAS_SIZE / 2)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  for (let i = 0; i < CODE_TOKENS.length; i++) {
    const token = CODE_TOKENS[i]
    const col = i % PASS_THROUGH_GLYPH_COLS
    const row = Math.floor(i / PASS_THROUGH_GLYPH_COLS)
    const cx = col * cell + cell * 0.5
    const cy = row * cell + cell * 0.5

    ctx.save()
    ctx.beginPath()
    ctx.rect(col * cell + 2, row * cell + 2, cell - 4, cell - 4)
    ctx.clip()

    ctx.translate(cx, cy)
    ctx.scale(scaleX, 1.0)

    let fontPx = selectTokenFontSizePx(token)
    ctx.font = `700 ${fontPx}px ${FONT_MONO}`
    const measured = ctx.measureText(token).width
    if (measured > maxTextW && measured > 1) {
      fontPx = Math.max(40, Math.floor((fontPx * maxTextW) / measured))
      ctx.font = `700 ${fontPx}px ${FONT_MONO}`
    }

    ctx.lineJoin = 'round'
    ctx.miterLimit = 2
    ctx.lineWidth = Math.max(6, fontPx * 0.14)
    ctx.strokeStyle = 'rgba(10, 18, 26, 0.78)'
    ctx.strokeText(token, 0, 4)

    ctx.fillStyle = '#ffffff'
    ctx.fillText(token, 0, 4)

    ctx.restore()
  }

  ctx.restore()
}

function drawNodeLabelPill(ctx, cellX, cellY, { text, badge, accentHex, secondaryHex, mono }) {
  const W = SG_LABEL_CELL_W
  const H = SG_LABEL_CELL_H

  ctx.save()
  ctx.beginPath()
  ctx.rect(cellX + 1, cellY + 1, W - 2, H - 2)
  ctx.clip()
  ctx.translate(cellX, cellY)

  const fontFamily = mono ? FONT_MONO : FONT_DISPLAY
  let fontSize = mono ? 16 : 18
  const fontWeight = mono ? 500 : 600
  ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`

  const hasBadge = Boolean(badge)
  const badgeW = hasBadge ? (badge.length > 2 ? 38 : 30) : 0
  const badgeGap = hasBadge ? 9 : 0
  const padX = 14
  const maxTextW = W - 18 - badgeW - badgeGap - padX * 2
  let textW = ctx.measureText(text).width
  if (textW > maxTextW && textW > 1) {
    fontSize = Math.max(12, Math.floor((fontSize * maxTextW) / textW))
    ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`
    textW = Math.min(maxTextW, ctx.measureText(text).width)
  }

  const pillW = Math.min(W - 12, textW + badgeW + badgeGap + padX * 2)
  const pillH = 44
  const pillX = (W - pillW) * 0.5
  const pillY = (H - pillH) * 0.5

  // Nocturnal canvas pill backing with neutral hairline border
  roundRectPath(ctx, pillX, pillY, pillW, pillH, 9)
  const bgGrad = ctx.createLinearGradient(pillX, pillY, pillX, pillY + pillH)
  bgGrad.addColorStop(0, 'rgba(13, 14, 21, 0.90)')
  bgGrad.addColorStop(0.5, 'rgba(11, 12, 18, 0.86)')
  bgGrad.addColorStop(1, 'rgba(9, 10, 15, 0.90)')
  ctx.fillStyle = bgGrad
  ctx.fill()

  ctx.lineWidth = 1.0
  ctx.strokeStyle = 'rgba(244, 246, 250, 0.24)'
  ctx.stroke()

  // Delicate Sanctuary / community accent rule along lower edge
  const lineGrad = ctx.createLinearGradient(pillX + 10, 0, pillX + pillW - 10, 0)
  lineGrad.addColorStop(0, accentHex)
  lineGrad.addColorStop(0.72, secondaryHex)
  lineGrad.addColorStop(1, 'rgba(244, 246, 250, 0.10)')
  ctx.fillStyle = lineGrad
  roundRectPath(ctx, pillX + 10, pillY + pillH - 3.2, pillW - 20, 2.0, 1.0)
  ctx.fill()

  let cursorX = pillX + padX
  if (hasBadge) {
    const bH = 22
    const bY = pillY + (pillH - bH) * 0.5 - 1
    roundRectPath(ctx, cursorX, bY, badgeW, bH, 6)
    ctx.fillStyle = 'rgba(244, 246, 250, 0.08)'
    ctx.fill()
    ctx.lineWidth = 1.2
    ctx.strokeStyle = accentHex
    ctx.stroke()
    ctx.font = `500 10.5px ${FONT_MONO}`
    ctx.fillStyle = INK_PRIMARY
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(badge, cursorX + badgeW * 0.5, bY + bH * 0.5 + 0.5)
    cursorX += badgeW + badgeGap
  }

  ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`
  ctx.fillStyle = INK_PRIMARY
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, cursorX, pillY + pillH * 0.5 - 0.5, maxTextW + 2)

  ctx.restore()
}

function drawStudyPlateCell(ctx, cellX, cellY, spec) {
  const W = 640
  const H = 400
  const sx = (SG_PLATE_CELL_W - 4) / W
  const sy = (SG_PLATE_CELL_H - 4) / H

  ctx.save()
  ctx.beginPath()
  ctx.rect(cellX + 2, cellY + 2, SG_PLATE_CELL_W - 4, SG_PLATE_CELL_H - 4)
  ctx.clip()
  ctx.translate(cellX + 2, cellY + 2)
  ctx.scale(sx, sy)

  const { title, subtitle, kind, formatTag, accentHex, secondaryHex, sanctuaryId } = spec

  // Nocturnal canvas backing
  const bg = ctx.createLinearGradient(0, 0, W, H)
  bg.addColorStop(0, 'rgba(15, 16, 24, 0.92)')
  bg.addColorStop(0.5, 'rgba(11, 12, 18, 0.88)')
  bg.addColorStop(1, 'rgba(14, 15, 22, 0.92)')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)

  // Restrained Sanctuary pigment corner washes
  const washA = ctx.createRadialGradient(W * 0.16, H * 0.18, 12, W * 0.16, H * 0.18, W * 0.62)
  washA.addColorStop(
    0,
    sanctuaryId === 'datahelper' ? 'rgba(255, 136, 77, 0.14)' : 'rgba(255, 94, 58, 0.14)'
  )
  washA.addColorStop(1, 'rgba(11, 12, 18, 0.0)')
  ctx.fillStyle = washA
  ctx.fillRect(0, 0, W, H)

  const washB = ctx.createRadialGradient(W * 0.84, H * 0.84, 10, W * 0.84, H * 0.84, W * 0.52)
  washB.addColorStop(
    0,
    sanctuaryId === 'datahelper' ? 'rgba(104, 190, 230, 0.13)' : 'rgba(255, 130, 79, 0.12)'
  )
  washB.addColorStop(1, 'rgba(11, 12, 18, 0.0)')
  ctx.fillStyle = washB
  ctx.fillRect(0, 0, W, H)

  // Crisp neutral hairline frame + architectural drafting grid
  ctx.strokeStyle = 'rgba(244, 246, 250, 0.22)'
  ctx.lineWidth = 1.2
  ctx.strokeRect(10, 10, W - 20, H - 20)

  ctx.strokeStyle = 'rgba(244, 246, 250, 0.05)'
  ctx.lineWidth = 0.9
  for (let gx = 52; gx < W - 26; gx += 52) {
    ctx.beginPath()
    ctx.moveTo(gx, 82)
    ctx.lineTo(gx, H - 24)
    ctx.stroke()
  }
  for (let gy = 114; gy < H - 24; gy += 44) {
    ctx.beginPath()
    ctx.moveTo(28, gy)
    ctx.lineTo(W - 28, gy)
    ctx.stroke()
  }

  // Header divider & Sanctuary pigment dot
  ctx.strokeStyle = 'rgba(244, 246, 250, 0.16)'
  ctx.lineWidth = 1.1
  ctx.beginPath()
  ctx.moveTo(28, 74)
  ctx.lineTo(W - 28, 74)
  ctx.stroke()

  ctx.fillStyle = 'rgba(244, 246, 250, 0.10)'
  ctx.beginPath()
  ctx.arc(44, 43, 10, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = accentHex
  ctx.beginPath()
  ctx.arc(44, 43, 5.2, 0, Math.PI * 2)
  ctx.fill()

  let titleX = 64
  let displayTitle = title
  if (formatTag) {
    const tagStr = String(formatTag).toUpperCase()
    const tagW = 48
    const tagH = 26
    const tagY = 43 - tagH * 0.5
    roundRectPath(ctx, titleX, tagY, tagW, tagH, 6)
    ctx.fillStyle = 'rgba(244, 246, 250, 0.08)'
    ctx.fill()
    ctx.lineWidth = 1.3
    ctx.strokeStyle = accentHex
    ctx.stroke()
    ctx.font = `500 13px ${FONT_MONO}`
    ctx.fillStyle = INK_PRIMARY
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(tagStr, titleX + tagW * 0.5, 43.5)
    titleX += tagW + 12
    const prefix = `${formatTag} · `
    if (displayTitle.startsWith(prefix)) {
      displayTitle = displayTitle.slice(prefix.length)
    }
  }

  ctx.font = `600 22px ${FONT_DISPLAY}`
  ctx.fillStyle = INK_PRIMARY
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(displayTitle, titleX, 43)

  ctx.font = kind === 'crawl-tree' ? `500 13px ${FONT_MONO}` : `500 14px ${FONT_DISPLAY}`
  ctx.fillStyle = INK_SECONDARY
  ctx.textAlign = 'right'
  ctx.fillText(subtitle, W - 30, 43)
  ctx.textAlign = 'left'

  if (kind === 'crawl-tree') {
    const pts = [
      [88, 238],
      [210, 162],
      [216, 292],
      [350, 132],
      [362, 222],
      [354, 310],
      [524, 164],
      [536, 268],
    ]
    const links = [
      [0, 1],
      [0, 2],
      [1, 3],
      [1, 4],
      [2, 4],
      [2, 5],
      [3, 6],
      [4, 6],
      [4, 7],
      [5, 7],
    ]
    ctx.strokeStyle = 'rgba(244, 246, 250, 0.28)'
    ctx.lineWidth = 1.6
    for (const [a, b] of links) {
      ctx.beginPath()
      ctx.moveTo(pts[a][0], pts[a][1])
      ctx.quadraticCurveTo(
        (pts[a][0] + pts[b][0]) * 0.5,
        (pts[a][1] + pts[b][1]) * 0.5 - 14,
        pts[b][0],
        pts[b][1]
      )
      ctx.stroke()
    }
    const drawPath = () => {
      ctx.beginPath()
      ctx.moveTo(pts[0][0], pts[0][1])
      ctx.lineTo(pts[1][0], pts[1][1])
      ctx.lineTo(pts[4][0], pts[4][1])
      ctx.lineTo(pts[6][0], pts[6][1])
      ctx.stroke()
    }
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = 'rgba(255, 136, 76, 0.36)'
    ctx.lineWidth = 7.4
    drawPath()
    ctx.strokeStyle = accentHex
    ctx.lineWidth = 3.2
    drawPath()
    ctx.strokeStyle = INK_PRIMARY
    ctx.lineWidth = 1.3
    drawPath()

    for (let i = 0; i < pts.length; i++) {
      const hot = i === 0 || i === 1 || i === 4 || i === 6
      ctx.fillStyle = hot ? accentHex : 'rgba(244, 246, 250, 0.68)'
      ctx.beginPath()
      ctx.arc(pts[i][0], pts[i][1], hot ? 7.4 : 4.6, 0, Math.PI * 2)
      ctx.fill()
      if (hot) {
        ctx.fillStyle = INK_PRIMARY
        ctx.beginPath()
        ctx.arc(pts[i][0], pts[i][1], 3.2, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    ctx.fillStyle = INK_PRIMARY
    ctx.font = `500 13.5px ${FONT_MONO}`
    ctx.fillText('NODES 941 · LINKS 3,839 · BFS DEPTH <= 5', 38, 360)
  } else if (kind === 'bfs-route') {
    const hops = [82, 196, 310, 424, 538]
    const ys = [232, 166, 210, 158, 194]
    ctx.strokeStyle = 'rgba(244, 246, 250, 0.14)'
    ctx.lineWidth = 1.0
    for (let i = 0; i < hops.length; i++) {
      ctx.beginPath()
      ctx.moveTo(hops[i], 112)
      ctx.lineTo(hops[i], 274)
      ctx.stroke()
    }
    const drawSpline = () => {
      ctx.beginPath()
      ctx.moveTo(hops[0], ys[0])
      for (let i = 1; i < hops.length; i++) {
        const mx = (hops[i - 1] + hops[i]) * 0.5
        ctx.bezierCurveTo(mx, ys[i - 1], mx, ys[i], hops[i], ys[i])
      }
      ctx.stroke()
    }
    ctx.lineCap = 'round'
    ctx.strokeStyle = 'rgba(255, 134, 78, 0.34)'
    ctx.lineWidth = 7.4
    drawSpline()
    ctx.strokeStyle = accentHex
    ctx.lineWidth = 3.2
    drawSpline()
    ctx.strokeStyle = INK_PRIMARY
    ctx.lineWidth = 1.25
    drawSpline()

    for (let i = 0; i < hops.length; i++) {
      ctx.fillStyle = 'rgba(11, 12, 18, 0.94)'
      ctx.beginPath()
      ctx.arc(hops[i], ys[i], 16, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = secondaryHex
      ctx.lineWidth = 1.8
      ctx.stroke()
      ctx.fillStyle = INK_PRIMARY
      ctx.font = `500 14px ${FONT_MONO}`
      ctx.textAlign = 'center'
      ctx.fillText(String(i + 1), hops[i], ys[i] + 0.5)
    }
    ctx.textAlign = 'left'
    ctx.fillStyle = INK_PRIMARY
    ctx.font = `500 13.5px ${FONT_MONO}`
    ctx.fillText('VERIFIED PATH · 0 HALLUCINATED URLS', 46, 354)
  } else if (kind === 'voice-bat') {
    ctx.strokeStyle = 'rgba(244, 246, 250, 0.22)'
    ctx.lineWidth = 1.0
    ctx.beginPath()
    ctx.moveTo(42, 206)
    ctx.lineTo(W - 42, 206)
    ctx.stroke()
    const bars = 34
    for (let i = 0; i < bars; i++) {
      const x = 52 + i * 16.2
      const env = Math.sin((i / (bars - 1)) * Math.PI)
      const amp =
        (16 + Math.abs(Math.sin(i * 0.62) * 46 + Math.cos(i * 1.18) * 20)) *
        (0.35 + env * 0.75)
      const h = Math.max(11, amp * 1.35)
      const isHot = i >= 10 && i <= 23
      ctx.fillStyle = isHot ? accentHex : 'rgba(244, 246, 250, 0.44)'
      roundRectPath(ctx, x, 206 - h * 0.5, 4.6, h, 2.3)
      ctx.fill()
    }
    const kbdW = 68
    const kbdH = 28
    const kbdGap = 14
    const caption = 'Voice Guided DOM'
    ctx.font = `500 16px ${FONT_DISPLAY}`
    const captionW = ctx.measureText(caption).width
    const kbdX = (W - (kbdW + kbdGap + captionW)) * 0.5
    roundRectPath(ctx, kbdX, 318, kbdW, kbdH, 6)
    ctx.fillStyle = 'rgba(244, 246, 250, 0.08)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(244, 246, 250, 0.28)'
    ctx.lineWidth = 1.2
    ctx.stroke()
    ctx.fillStyle = INK_PRIMARY
    ctx.font = `500 13.5px ${FONT_MONO}`
    ctx.textAlign = 'center'
    ctx.fillText('Alt+G', kbdX + kbdW * 0.5, 332.5)
    ctx.font = `500 16px ${FONT_DISPLAY}`
    ctx.textAlign = 'left'
    ctx.fillText(caption, kbdX + kbdW + kbdGap, 332.5)
  } else if (kind === 'pdf-doc') {
    for (let r = 0; r < 6; r++) {
      const y = 114 + r * 36
      const w = r === 1 || r === 4 ? 488 : r === 2 ? 350 : 426
      ctx.fillStyle = r === 1 || r === 4 ? 'rgba(255, 136, 77, 0.76)' : 'rgba(244, 246, 250, 0.24)'
      roundRectPath(ctx, 48, y, w, 10, 5)
      ctx.fill()
    }
    const tags = ['SLA Clause', 'Vendor Entity', 'Q4 Renewal']
    let tx = 48
    for (const tag of tags) {
      ctx.strokeStyle = 'rgba(244, 246, 250, 0.32)'
      ctx.lineWidth = 1.2
      roundRectPath(ctx, tx, 326, 158, 34, 17)
      ctx.stroke()
      ctx.fillStyle = INK_PRIMARY
      ctx.font = `500 14px ${FONT_DISPLAY}`
      ctx.textAlign = 'center'
      ctx.fillText(tag, tx + 79, 343)
      tx += 176
    }
    ctx.textAlign = 'left'
  } else if (kind === 'xls-grid') {
    const startX = 46
    const startY = 112
    const cols = 4
    const rows = 5
    const cw = 136
    const ch = 46
    const colHeaders = ['VENDOR_ID', 'COST_CTR', 'Q4_TOTAL', 'VARIANCE']
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = startX + c * cw
        const y = startY + r * ch
        ctx.fillStyle =
          r === 0
            ? 'rgba(244, 246, 250, 0.14)'
            : r === 3
              ? 'rgba(255, 136, 77, 0.40)'
              : 'rgba(244, 246, 250, 0.06)'
        ctx.fillRect(x + 3, y + 3, cw - 6, ch - 6)
        ctx.strokeStyle = 'rgba(244, 246, 250, 0.20)'
        ctx.lineWidth = 1.1
        ctx.strokeRect(x + 3, y + 3, cw - 6, ch - 6)
        if (r === 0) {
          ctx.fillStyle = INK_SECONDARY
          ctx.font = `500 12px ${FONT_MONO}`
          ctx.textAlign = 'center'
          ctx.fillText(colHeaders[c], x + cw * 0.5, y + ch * 0.5)
        }
      }
    }
    ctx.textAlign = 'left'
  } else {
    // WAV voice notes card
    for (let i = 0; i < 32; i++) {
      const x = 44 + i * 17.4
      const h = 14 + Math.abs(Math.sin(i * 0.55) * 52 + Math.cos(i * 1.3) * 24)
      ctx.fillStyle = i % 5 === 0 ? '#ff884d' : 'rgba(123, 198, 230, 0.84)'
      roundRectPath(ctx, x, 204 - h * 0.5, 4.6, h, 2.3)
      ctx.fill()
    }
    ctx.strokeStyle = secondaryHex
    ctx.lineWidth = 2.0
    ctx.beginPath()
    ctx.moveTo(76, 294)
    ctx.quadraticCurveTo(W * 0.5, 256, W - 76, 314)
    ctx.stroke()
    ctx.fillStyle = INK_PRIMARY
    ctx.font = `500 13.5px ${FONT_MONO}`
    ctx.fillText('WAV', 52, 348)
    ctx.fillStyle = INK_SECONDARY
    ctx.font = `500 15px ${FONT_DISPLAY}`
    ctx.fillText('· Speaker diarization & entity extraction', 90, 348)
  }

  ctx.restore()
}

function drawSpatialGraphBottomHalf(ctx) {
  ctx.save()
  ctx.clearRect(0, SG_LABEL_ORIGIN_Y, PASS_THROUGH_ATLAS_SIZE, PASS_THROUGH_ATLAS_SIZE / 2)

  // 1. 20 ValenHack node pill labels (indices 0..19 -> rows 0..3)
  for (let i = 0; i < VALENHACK_NODE_LABELS.length; i++) {
    const item = VALENHACK_NODE_LABELS[i]
    const col = i % SG_LABEL_COLS
    const row = Math.floor(i / SG_LABEL_COLS)
    const accentHex = item.tier === 0 ? '#ff5e3a' : item.tier === 1 ? '#ff8854' : '#96a8c6'
    const secondaryHex = item.tier === 0 ? '#ffd6ba' : '#f4f6fa'
    drawNodeLabelPill(ctx, col * SG_LABEL_CELL_W, SG_LABEL_ORIGIN_Y + row * SG_LABEL_CELL_H, {
      text: item.label,
      badge: `T${item.tier}`,
      accentHex,
      secondaryHex,
      mono: false,
    })
  }

  // 2. 20 DataHelper node pill labels (indices 20..39 -> rows 4..7)
  for (let i = 0; i < DATAHELPER_NODE_LABELS.length; i++) {
    const item = DATAHELPER_NODE_LABELS[i]
    const idx = VALENHACK_NODE_LABELS.length + i
    const col = idx % SG_LABEL_COLS
    const row = Math.floor(idx / SG_LABEL_COLS)
    const isSql = item.layer === 'sql'
    const accentHex = isSql ? '#ff884d' : DH_COMM_HEX[item.comm] || '#68bee6'
    drawNodeLabelPill(ctx, col * SG_LABEL_CELL_W, SG_LABEL_ORIGIN_Y + row * SG_LABEL_CELL_H, {
      text: item.label,
      badge: isSql ? 'SQL' : 'KG',
      accentHex,
      secondaryHex: '#ffead0',
      mono: isSql && item.label.startsWith('sql.'),
    })
  }

  // 3. 6 High-Detail Floating Study Plates (3 ValenHack + 3 DataHelper)
  for (let i = 0; i < SPATIAL_STUDY_PLATES.length; i++) {
    const plate = SPATIAL_STUDY_PLATES[i]
    const px = plate.col * SG_PLATE_CELL_W
    const py = SG_PLATE_ORIGIN_Y + plate.row * SG_PLATE_CELL_H
    drawStudyPlateCell(ctx, px, py, plate)
  }

  ctx.restore()
}

export function createPassThroughAtlas(gl, { extAniso = null, maxAniso = 1, anisoCap = 4 } = {}) {
  const canvas = document.createElement('canvas')
  canvas.width = PASS_THROUGH_ATLAS_SIZE
  canvas.height = PASS_THROUGH_ATLAS_SIZE
  const ctx = canvas.getContext('2d', { alpha: true })
  if (!ctx) {
    throw new Error('Failed to create 2D context for PassThroughQuad atlas')
  }

  ctx.clearRect(0, 0, PASS_THROUGH_ATLAS_SIZE, PASS_THROUGH_ATLAS_SIZE)
  drawTechCodeTokens(ctx)
  drawSpatialGraphBottomHalf(ctx)

  const texture = gl.createTexture()
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)

  if (extAniso) {
    const level = Math.max(1, Math.min(anisoCap, maxAniso))
    gl.texParameterf(gl.TEXTURE_2D, extAniso.TEXTURE_MAX_ANISOTROPY_EXT, level)
  }

  let disposed = false
  let fontsReadyUploaded = false

  function uploadFull() {
    if (disposed) return
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, canvas)
    gl.generateMipmap(gl.TEXTURE_2D)
  }

  function uploadRegion(x, y, w, h) {
    if (disposed) return
    const rx = Math.max(0, Math.min(PASS_THROUGH_ATLAS_SIZE - 1, x | 0))
    const ry = Math.max(0, Math.min(PASS_THROUGH_ATLAS_SIZE - 1, y | 0))
    const rw = Math.max(1, Math.min(PASS_THROUGH_ATLAS_SIZE - rx, w | 0))
    const rh = Math.max(1, Math.min(PASS_THROUGH_ATLAS_SIZE - ry, h | 0))
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
    if (rx === 0 && ry === 0 && rw === PASS_THROUGH_ATLAS_SIZE && rh === PASS_THROUGH_ATLAS_SIZE) {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, canvas)
    } else {
      const imgData = ctx.getImageData(rx, ry, rw, rh)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, rx, ry, rw, rh, gl.RGBA, gl.UNSIGNED_BYTE, imgData)
    }
    gl.generateMipmap(gl.TEXTURE_2D)
  }

  // Initial synchronous upload so Frame 0 has valid glyphs, node pills, and study plates immediately
  uploadFull()

  // Re-rasterize both halves once local .woff2 IBM Plex Mono / Schibsted Grotesk finish loading
  if (typeof document !== 'undefined' && document.fonts) {
    const warmLoads = []
    if (typeof document.fonts.load === 'function') {
      warmLoads.push(document.fonts.load('500 64px "IBM Plex Mono"').catch(() => null))
      warmLoads.push(document.fonts.load('600 48px "Schibsted Grotesk"').catch(() => null))
    }
    const yieldMacro = () => new Promise((resolve) => setTimeout(resolve, 0))
    Promise.all([document.fonts.ready, ...warmLoads])
      .then(async () => {
        if (disposed) return
        drawTechCodeTokens(ctx)
        await yieldMacro()
        if (disposed) return
        drawSpatialGraphBottomHalf(ctx)
        await yieldMacro()
        if (disposed) return
        uploadFull()
        fontsReadyUploaded = true
      })
      .catch(() => {})
  }

  return {
    texture,
    canvas,
    ctx,
    size: PASS_THROUGH_ATLAS_SIZE,
    isFontsReadyUploaded() {
      return fontsReadyUploaded
    },
    redrawCodeTokens() {
      drawTechCodeTokens(ctx)
      uploadRegion(0, 0, PASS_THROUGH_ATLAS_SIZE, PASS_THROUGH_ATLAS_SIZE / 2)
    },
    redrawSpatialGraphs() {
      drawSpatialGraphBottomHalf(ctx)
      uploadRegion(0, PASS_THROUGH_ATLAS_SIZE / 2, PASS_THROUGH_ATLAS_SIZE, PASS_THROUGH_ATLAS_SIZE / 2)
    },
    drawBottomHalf(drawFn) {
      if (disposed || typeof drawFn !== 'function') return
      ctx.save()
      ctx.beginPath()
      ctx.rect(0, PASS_THROUGH_ATLAS_SIZE / 2, PASS_THROUGH_ATLAS_SIZE, PASS_THROUGH_ATLAS_SIZE / 2)
      ctx.clip()
      drawFn(ctx, {
        x: 0,
        y: PASS_THROUGH_ATLAS_SIZE / 2,
        width: PASS_THROUGH_ATLAS_SIZE,
        height: PASS_THROUGH_ATLAS_SIZE / 2,
      })
      ctx.restore()
      uploadRegion(0, PASS_THROUGH_ATLAS_SIZE / 2, PASS_THROUGH_ATLAS_SIZE, PASS_THROUGH_ATLAS_SIZE / 2)
    },
    uploadFull,
    uploadRegion,
    setAnisotropy(nextCap) {
      if (disposed || !extAniso) return
      gl.bindTexture(gl.TEXTURE_2D, texture)
      const level = Math.max(1, Math.min(nextCap, maxAniso))
      gl.texParameterf(gl.TEXTURE_2D, extAniso.TEXTURE_MAX_ANISOTROPY_EXT, level)
    },
    dispose() {
      if (disposed) return
      disposed = true
      gl.deleteTexture(texture)
    },
  }
}
