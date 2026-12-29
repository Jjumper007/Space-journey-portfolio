// 2048x2048 Canvas2D Pass-Through Typography & Label Atlas for Painted Ignition.
// - Top half (y: 0..1024, v in [0.0, 0.5)): 8x4 grid of 256x256 cells for the 32 Tech CODE_TOKENS
//   rendered in crisp white (#ffffff) IBM Plex Mono so per-instance 12-bit vTint colors them cleanly.
// - Bottom half (y: 1024..2048, v in [0.5, 1.0)): reserved & exposed via drawBottomHalf() for
//   DataHelper & ValenHack node labels and floating study plates.

export const PASS_THROUGH_ATLAS_SIZE = 2048
export const PASS_THROUGH_GLYPH_COLS = 8
export const PASS_THROUGH_GLYPH_ROWS = 4
export const PASS_THROUGH_GLYPH_CELL_PX = 256

// Aspect ratio of Tech code-glyph cards (1.22 x 0.62) so glyphs rasterized into square
// 256x256 cells project onto 1.22 x 0.62 quads with true 1:1 monospace proportions.
const TECH_GLYPH_QUAD_ASPECT = 1.22 / 0.62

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
    const fontFamily = '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace'
    ctx.font = `700 ${fontPx}px ${fontFamily}`
    const measured = ctx.measureText(token).width
    if (measured > maxTextW && measured > 1) {
      fontPx = Math.max(40, Math.floor((fontPx * maxTextW) / measured))
      ctx.font = `700 ${fontPx}px ${fontFamily}`
    }

    // Subtle dark-ink contrast outline keeps crisp glyphs readable even across luminous portal/sun glow,
    // while the pure #ffffff fill takes full per-instance vTint (emerald / ivory / warm amber).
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

  // Initial synchronous upload so Frame 0 has valid glyphs immediately
  uploadFull()

  // Re-rasterize top-half code tokens once local .woff2 IBM Plex Mono / Schibsted Grotesk finish loading
  if (typeof document !== 'undefined' && document.fonts) {
    const warmLoads = []
    if (typeof document.fonts.load === 'function') {
      warmLoads.push(document.fonts.load('500 64px "IBM Plex Mono"').catch(() => null))
      warmLoads.push(document.fonts.load('600 48px "Schibsted Grotesk"').catch(() => null))
    }
    Promise.all([document.fonts.ready, ...warmLoads])
      .then(() => {
        if (disposed) return
        drawTechCodeTokens(ctx)
        uploadRegion(0, 0, PASS_THROUGH_ATLAS_SIZE, PASS_THROUGH_ATLAS_SIZE / 2)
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
    /**
     * Hook for Ticket 08 (DataHelper & ValenHack node labels and floating study plates)
     * to draw into the reserved bottom half (y: 1024..2048, v in [0.5, 1.0)) and re-upload.
     */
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
