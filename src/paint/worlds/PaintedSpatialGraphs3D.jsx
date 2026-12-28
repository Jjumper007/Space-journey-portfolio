import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { DATAHELPER_GRAPH, NODES, VALENHACK_GRAPH } from '../../data/portfolioData.js'
import { gameActions, getGameState, useGameSelector, worldRef } from '../../state/gameState.js'
import {
  SANCTUARY_PALETTES,
  getPaintStyleState,
  resolveSanctuaryStyleId,
} from '../paintStyleStore.js'
import {
  getSanctuaryDioramaYaw,
  isSealedBehindEntryPortal,
} from '../sanctuaryFanMath.js'
import {
  createStrokeCloudMaterial,
  syncStrokeMaterialUniforms,
} from '../strokeCloud.js'
import {
  DATA_CARD_SPECS,
  GALLERY_LABEL_TYPOGRAPHY,
  VALEN_CARD_SPECS,
  buildDataHelperGraphModel,
  buildDataHelperGraphStrokes,
  buildDynamicPulsesStrokeGeometry,
  buildPaintedCardStrokes,
  buildPulseRingStrokeGeometry,
  buildValenHackGraphModel,
  buildValenHackGraphStrokes,
  buildWaveTopographyStrokes,
  createCardFacePassMaterial,
  createGalleryLabelPassMaterial,
} from './projectGraphsStrokes.js'

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)))
  return t * t * (3 - 2 * t)
}

function getEffectivePortalApertureRadius() {
  if (worldRef.cameraOverride) {
    const ap = worldRef.portalAperture || 0
    if (ap <= 0.01) return 0
    if (ap >= 0.99) return 9999
    return (
      worldRef.portalApertureWorldRadius ||
      THREE.MathUtils.lerp(0.5, 12.2, Math.min(1, ap / 0.38))
    )
  }
  const ap = worldRef.portalAperture || 0
  if (ap >= 0.99) return 9999
  if (ap <= 0.002 && (worldRef.portalApertureWorldRadius || 0) <= 0.05) return 0
  return worldRef.portalApertureWorldRadius || 0
}

function stepAwakening(current, nodeId, delta) {
  const target = worldRef.nodeAwakening[nodeId] || 0
  if (worldRef.cameraOverride) return target
  const rate = Math.min(1, delta * 4.2)
  return current + (target - current) * rate
}

function stepValue(current, target, delta, speed = 4.6) {
  if (worldRef.cameraOverride) return target
  const rate = Math.min(1, delta * speed)
  return current + (target - current) * rate
}

const _pt = new THREE.Vector3()
const _pt2 = new THREE.Vector3()
const _dir = new THREE.Vector3()
const _nodeWorld = new THREE.Vector3()
const _worldTarget = new THREE.Vector3()

// ============================================================================
// Unified Grotesk Billboard Label Texture Factory (Schibsted Grotesk + IBM Plex Mono)
// Paired with MRT `pass` bypass (`gAux.b = -1.0`) for razor-sharp typography across all 5 Paint Styles
// ============================================================================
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

export function createGalleryLabelCanvasTexture({
  text,
  badge = null,
  accentHex = '#ff5e3a',
  secondaryHex = '#ffd6ba',
  active = false,
  mono = false,
}) {
  const canvas = document.createElement('canvas')
  const width = 640
  const height = 124
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, width, height)

  const fontFamily = mono
    ? GALLERY_LABEL_TYPOGRAPHY.monoFontFamily
    : GALLERY_LABEL_TYPOGRAPHY.editorialFontFamily
  const fontSize = active ? (mono ? 25 : 29) : mono ? 21 : 23
  const fontWeight = mono ? 500 : active ? 600 : 500
  ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`

  const textWidth = ctx.measureText(text).width
  const hasBadge = badge !== null && badge !== undefined && String(badge).length > 0
  const badgeText = hasBadge ? String(badge) : ''
  const badgeW = hasBadge ? (badgeText.length > 1 ? 56 : 36) : 0
  const badgeGap = hasBadge ? 14 : 0
  const padX = active ? 26 : 20
  const pillW = Math.min(width - 20, textWidth + badgeW + badgeGap + padX * 2)
  const pillH = active ? 72 : 52
  const pillX = (width - pillW) * 0.5
  const pillY = (height - pillH) * 0.5

  if (active) {
    // Subtle dark nocturnal canvas backing for crisp readability over all 5 Paint Styles
    ctx.save()
    roundRectPath(ctx, pillX, pillY, pillW, pillH, 12)
    const bgGrad = ctx.createLinearGradient(pillX, pillY, pillX, pillY + pillH)
    bgGrad.addColorStop(0, GALLERY_LABEL_TYPOGRAPHY.backingTop)
    bgGrad.addColorStop(0.5, GALLERY_LABEL_TYPOGRAPHY.backingMid)
    bgGrad.addColorStop(1, GALLERY_LABEL_TYPOGRAPHY.backingBottom)
    ctx.fillStyle = bgGrad
    ctx.fill()

    // Crisp neutral hairline border
    ctx.lineWidth = 1.0
    ctx.strokeStyle = GALLERY_LABEL_TYPOGRAPHY.hairlineActive
    ctx.stroke()
    ctx.restore()

    // Delicate Sanctuary accent rule along lower edge
    ctx.save()
    const lineGrad = ctx.createLinearGradient(pillX + 16, 0, pillX + pillW - 16, 0)
    lineGrad.addColorStop(0, accentHex)
    lineGrad.addColorStop(0.68, secondaryHex)
    lineGrad.addColorStop(1, 'rgba(244, 246, 250, 0.10)')
    ctx.fillStyle = lineGrad
    roundRectPath(ctx, pillX + 16, pillY + pillH - 4.0, pillW - 32, 2.0, 1.0)
    ctx.fill()
    ctx.restore()

    let cursorX = pillX + padX
    if (hasBadge) {
      const bH = 34
      const bY = pillY + (pillH - bH) * 0.5 - 1
      ctx.save()
      roundRectPath(ctx, cursorX, bY, badgeW, bH, badgeText.length > 1 ? 8 : bH * 0.5)
      ctx.fillStyle = 'rgba(244, 246, 250, 0.08)'
      ctx.fill()
      ctx.lineWidth = 1.4
      ctx.strokeStyle = accentHex
      ctx.stroke()
      ctx.font = `500 ${badgeText.length > 1 ? 15 : 18}px ${GALLERY_LABEL_TYPOGRAPHY.monoFontFamily}`
      ctx.fillStyle = GALLERY_LABEL_TYPOGRAPHY.primaryInk
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(badgeText, cursorX + badgeW * 0.5, bY + bH * 0.5 + 0.5)
      ctx.restore()
      cursorX += badgeW + badgeGap
    }

    // Crisp neutral light ink (#f4f6fa)
    ctx.save()
    ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`
    ctx.fillStyle = GALLERY_LABEL_TYPOGRAPHY.primaryInk
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.shadowColor = 'rgba(6, 7, 12, 0.82)'
    ctx.shadowBlur = 4
    ctx.fillText(text, cursorX, pillY + pillH * 0.5 - 1, pillW - (cursorX - pillX) - padX + 4)
    ctx.restore()
  } else {
    // Understated dark nocturnal label for inactive background & hover nodes
    ctx.save()
    roundRectPath(ctx, pillX, pillY, pillW, pillH, 10)
    ctx.fillStyle = GALLERY_LABEL_TYPOGRAPHY.backingInactive
    ctx.fill()
    ctx.lineWidth = 1.0
    ctx.strokeStyle = GALLERY_LABEL_TYPOGRAPHY.hairlineInactive
    ctx.stroke()

    ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`
    ctx.fillStyle = GALLERY_LABEL_TYPOGRAPHY.mutedInk
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.shadowColor = 'rgba(6, 7, 12, 0.72)'
    ctx.shadowBlur = 3
    ctx.fillText(text, width * 0.5, height * 0.5, pillW - padX)
    ctx.restore()
  }

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.minFilter = THREE.LinearFilter
  texture.magFilter = THREE.LinearFilter
  texture.generateMipmaps = false
  texture.needsUpdate = true
  return { texture, aspect: width / height }
}

// ============================================================================
// Painterly Study Plate Illustration Texture Factory (Schibsted Grotesk + IBM Plex Mono)
// Harmonized with each Sanctuary Palette; paired with MRT pass bypass for sharp diagrams
// ============================================================================
export function createPainterlyCardCanvasTexture({
  title,
  subtitle,
  kind,
  formatTag = null,
  accentHex,
  secondaryHex,
  sanctuaryId = 'datahelper',
}) {
  const canvas = document.createElement('canvas')
  const W = 640
  const H = 400
  const SCALE = 2
  canvas.width = W * SCALE
  canvas.height = H * SCALE
  const ctx = canvas.getContext('2d')
  ctx.scale(SCALE, SCALE)

  const pal = SANCTUARY_PALETTES[sanctuaryId] || SANCTUARY_PALETTES.datahelper
  const display = GALLERY_LABEL_TYPOGRAPHY.displayFontFamily
  const editorial = GALLERY_LABEL_TYPOGRAPHY.editorialFontFamily
  const mono = GALLERY_LABEL_TYPOGRAPHY.monoFontFamily
  const primaryInk = GALLERY_LABEL_TYPOGRAPHY.primaryInk
  const secondaryInk = GALLERY_LABEL_TYPOGRAPHY.secondaryInk

  // Subtle dark nocturnal canvas ground for razor-sharp diagram legibility across all 5 Paint Styles
  const bg = ctx.createLinearGradient(0, 0, W, H)
  bg.addColorStop(0, 'rgba(15, 16, 24, 0.90)')
  bg.addColorStop(0.5, 'rgba(11, 12, 18, 0.86)')
  bg.addColorStop(1, 'rgba(14, 15, 22, 0.90)')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)

  // Soft Sanctuary pigment corner washes kept restrained behind neutral light ink
  const washA = ctx.createRadialGradient(W * 0.16, H * 0.18, 12, W * 0.16, H * 0.18, W * 0.62)
  washA.addColorStop(0, sanctuaryId === 'datahelper' ? 'rgba(255, 136, 77, 0.12)' : 'rgba(255, 94, 58, 0.12)')
  washA.addColorStop(1, 'rgba(11, 12, 18, 0.0)')
  ctx.fillStyle = washA
  ctx.fillRect(0, 0, W, H)

  const washB = ctx.createRadialGradient(W * 0.84, H * 0.84, 10, W * 0.84, H * 0.84, W * 0.52)
  washB.addColorStop(0, sanctuaryId === 'datahelper' ? 'rgba(104, 190, 230, 0.11)' : 'rgba(255, 130, 79, 0.10)')
  washB.addColorStop(1, 'rgba(11, 12, 18, 0.0)')
  ctx.fillStyle = washB
  ctx.fillRect(0, 0, W, H)

  // Clean single neutral hairline border (zero heavy antique/brass double-plaque framing)
  ctx.strokeStyle = 'rgba(244, 246, 250, 0.20)'
  ctx.lineWidth = 1.0
  ctx.strokeRect(10, 10, W - 20, H - 20)

  // Delicate architectural drafting rule lines
  ctx.strokeStyle = 'rgba(244, 246, 250, 0.045)'
  ctx.lineWidth = 0.85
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
  ctx.lineWidth = 1.0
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
  ctx.arc(44, 43, 5.0, 0, Math.PI * 2)
  ctx.fill()

  let titleX = 64
  let displayTitle = title
  if (formatTag) {
    const tagStr = String(formatTag).toUpperCase()
    const tagW = 48
    const tagH = 26
    const tagY = 43 - tagH * 0.5
    ctx.save()
    roundRectPath(ctx, titleX, tagY, tagW, tagH, 6)
    ctx.fillStyle = 'rgba(244, 246, 250, 0.08)'
    ctx.fill()
    ctx.lineWidth = 1.2
    ctx.strokeStyle = accentHex
    ctx.stroke()
    ctx.font = `500 13px ${mono}`
    ctx.fillStyle = primaryInk
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(tagStr, titleX + tagW * 0.5, 43.5)
    ctx.restore()
    titleX += tagW + 12
    const prefix = `${formatTag} · `
    if (displayTitle.startsWith(prefix)) {
      displayTitle = displayTitle.slice(prefix.length)
    }
  }

  ctx.font = `600 22px ${display}`
  ctx.fillStyle = primaryInk
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(displayTitle, titleX, 43)

  ctx.font = kind === 'crawl-tree' ? `500 13px ${mono}` : `500 14px ${editorial}`
  ctx.fillStyle = secondaryInk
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
    ctx.lineWidth = 1.5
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
    ctx.strokeStyle = 'rgba(255, 136, 76, 0.34)'
    ctx.lineWidth = 7.2
    drawPath()
    ctx.strokeStyle = accentHex
    ctx.lineWidth = 3.0
    drawPath()
    ctx.strokeStyle = primaryInk
    ctx.lineWidth = 1.25
    drawPath()

    for (let i = 0; i < pts.length; i++) {
      const hot = i === 0 || i === 1 || i === 4 || i === 6
      ctx.fillStyle = hot ? accentHex : 'rgba(244, 246, 250, 0.68)'
      ctx.beginPath()
      ctx.arc(pts[i][0], pts[i][1], hot ? 7.2 : 4.4, 0, Math.PI * 2)
      ctx.fill()
      if (hot) {
        ctx.fillStyle = primaryInk
        ctx.beginPath()
        ctx.arc(pts[i][0], pts[i][1], 3.0, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    ctx.fillStyle = primaryInk
    ctx.font = `500 13px ${mono}`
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
    ctx.strokeStyle = 'rgba(255, 134, 78, 0.32)'
    ctx.lineWidth = 7.2
    drawSpline()
    ctx.strokeStyle = accentHex
    ctx.lineWidth = 3.2
    drawSpline()
    ctx.strokeStyle = primaryInk
    ctx.lineWidth = 1.2
    drawSpline()

    for (let i = 0; i < hops.length; i++) {
      ctx.fillStyle = 'rgba(11, 12, 18, 0.94)'
      ctx.beginPath()
      ctx.arc(hops[i], ys[i], 16, 0, Math.PI * 2)
      ctx.fill()
      ctx.strokeStyle = secondaryHex
      ctx.lineWidth = 1.8
      ctx.stroke()
      ctx.fillStyle = primaryInk
      ctx.font = `500 14px ${mono}`
      ctx.textAlign = 'center'
      ctx.fillText(String(i + 1), hops[i], ys[i] + 0.5)
    }
    ctx.textAlign = 'left'
    ctx.fillStyle = primaryInk
    ctx.font = `500 13px ${mono}`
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
      roundRectPath(ctx, x, 206 - h * 0.5, 4.5, h, 2.2)
      ctx.fill()
    }
    // Mono keycap badge + Schibsted Grotesk editorial caption (mathematically centered)
    const kbdW = 66
    const kbdH = 28
    const kbdGap = 14
    const caption = 'Voice Guided DOM'
    ctx.font = `500 16px ${editorial}`
    const captionW = ctx.measureText(caption).width
    const kbdX = (W - (kbdW + kbdGap + captionW)) * 0.5
    roundRectPath(ctx, kbdX, 318, kbdW, kbdH, 6)
    ctx.fillStyle = 'rgba(244, 246, 250, 0.08)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(244, 246, 250, 0.28)'
    ctx.lineWidth = 1.1
    ctx.stroke()
    ctx.fillStyle = primaryInk
    ctx.font = `500 13.5px ${mono}`
    ctx.textAlign = 'center'
    ctx.fillText('Alt+G', kbdX + kbdW * 0.5, 332.5)
    ctx.font = `500 16px ${editorial}`
    ctx.textAlign = 'left'
    ctx.fillText(caption, kbdX + kbdW + kbdGap, 332.5)
  } else if (kind === 'pdf-doc') {
    for (let r = 0; r < 6; r++) {
      const y = 114 + r * 36
      const w = r === 1 || r === 4 ? 488 : r === 2 ? 350 : 426
      ctx.fillStyle = r === 1 || r === 4 ? 'rgba(255, 136, 77, 0.72)' : 'rgba(244, 246, 250, 0.22)'
      roundRectPath(ctx, 48, y, w, 10, 5)
      ctx.fill()
    }
    const tags = ['SLA Clause', 'Vendor Entity', 'Q4 Renewal']
    let tx = 48
    for (const tag of tags) {
      ctx.strokeStyle = 'rgba(244, 246, 250, 0.30)'
      ctx.lineWidth = 1.1
      roundRectPath(ctx, tx, 326, 158, 34, 17)
      ctx.stroke()
      ctx.fillStyle = primaryInk
      ctx.font = `500 14px ${editorial}`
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
              ? 'rgba(255, 136, 77, 0.38)'
              : 'rgba(244, 246, 250, 0.06)'
        ctx.fillRect(x + 3, y + 3, cw - 6, ch - 6)
        ctx.strokeStyle = 'rgba(244, 246, 250, 0.18)'
        ctx.lineWidth = 1.0
        ctx.strokeRect(x + 3, y + 3, cw - 6, ch - 6)
        if (r === 0) {
          ctx.fillStyle = secondaryInk
          ctx.font = `500 11.5px ${mono}`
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
      ctx.fillStyle = i % 5 === 0 ? pal.accent : 'rgba(123, 198, 230, 0.82)'
      roundRectPath(ctx, x, 204 - h * 0.5, 4.5, h, 2.2)
      ctx.fill()
    }
    ctx.strokeStyle = secondaryHex
    ctx.lineWidth = 2.0
    ctx.beginPath()
    ctx.moveTo(76, 294)
    ctx.quadraticCurveTo(W * 0.5, 256, W - 76, 314)
    ctx.stroke()
    ctx.fillStyle = primaryInk
    ctx.font = `500 13px ${mono}`
    ctx.fillText('WAV', 52, 348)
    ctx.fillStyle = secondaryInk
    ctx.font = `500 15px ${editorial}`
    ctx.fillText('· Speaker diarization & entity extraction', 88, 348)
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.magFilter = THREE.LinearFilter
  tex.needsUpdate = true
  return tex
}

// ============================================================================
// Painted Wash/Gouache Floating Document Card / Study Plate
// ============================================================================
function PaintedDocumentCard({
  spec,
  basePosition,
  baseRotation,
  size = [5.6, 3.5],
  stageWeightsRef,
  awakenRef,
  awakenAgeRef,
  distFadeRef,
  phase = 0,
  seed = 9001,
}) {
  const groupRef = useRef()
  const [w, h] = size

  const { opaqueGeo, additiveGeo, opaqueMat, additiveMat, faceTex, faceMat } = useMemo(() => {
    const strokes = buildPaintedCardStrokes({
      width: w,
      height: h,
      sanctuaryId: spec.sanctuaryId,
      accentHex: spec.accentHex,
      secondaryHex: spec.secondaryHex,
      seed,
      portalClip: true,
    })
    const tex = createPainterlyCardCanvasTexture({
      title: spec.title,
      subtitle: spec.subtitle,
      kind: spec.kind,
      formatTag: spec.formatTag ?? null,
      accentHex: spec.accentHex,
      secondaryHex: spec.secondaryHex,
      sanctuaryId: spec.sanctuaryId,
    })
    return {
      opaqueGeo: strokes.opaqueGeo,
      additiveGeo: strokes.additiveGeo,
      opaqueMat: createStrokeCloudMaterial({ mode: 'opaque', awaken: 1, opacity: 0.96 }),
      additiveMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: 1,
        opacity: 0.35,
        depthWrite: false,
      }),
      faceTex: tex,
      faceMat: createCardFacePassMaterial(tex, { opacity: 0.94 }),
    }
  }, [
    w,
    h,
    spec.sanctuaryId,
    spec.accentHex,
    spec.secondaryHex,
    spec.title,
    spec.subtitle,
    spec.kind,
    spec.formatTag,
    seed,
  ])

  useEffect(() => {
    return () => {
      opaqueGeo.dispose()
      additiveGeo.dispose()
      opaqueMat.dispose()
      additiveMat.dispose()
      faceTex.dispose()
      faceMat.dispose()
    }
  }, [opaqueGeo, additiveGeo, opaqueMat, additiveMat, faceTex, faceMat])

  useFrame(() => {
    const g = groupRef.current
    if (!g) return
    const t = worldRef.time
    const a = awakenRef.current
    const age = awakenAgeRef.current
    const f = distFadeRef.current
    const sw = stageWeightsRef.current

    const stageZ =
      (spec.stageZOffsets?.[0] || 0) * sw.s0 +
      (spec.stageZOffsets?.[1] || 0) * sw.s1 +
      (spec.stageZOffsets?.[2] || 0) * sw.s2
    const stageX =
      (spec.stageXOffsets?.[0] || 0) * sw.s0 +
      (spec.stageXOffsets?.[1] || 0) * sw.s1 +
      (spec.stageXOffsets?.[2] || 0) * sw.s2
    const stageY =
      (spec.stageYOffsets?.[0] || 0) * sw.s0 +
      (spec.stageYOffsets?.[1] || 0) * sw.s1 +
      (spec.stageYOffsets?.[2] || 0) * sw.s2
    const stageFocus =
      (spec.stageOpacity?.[0] ?? 0.86) * sw.s0 +
      (spec.stageOpacity?.[1] ?? 0.86) * sw.s1 +
      (spec.stageOpacity?.[2] ?? 0.98) * sw.s2

    g.position.set(
      basePosition[0] + stageX + Math.sin(t * 0.42 + phase) * 0.12,
      basePosition[1] + stageY + Math.cos(t * 0.56 + phase) * 0.15,
      basePosition[2] + stageZ
    )
    g.rotation.set(
      baseRotation[0] + Math.sin(t * 0.35 + phase) * 0.018,
      baseRotation[1] + Math.cos(t * 0.3 + phase) * 0.028,
      baseRotation[2]
    )

    const vis = (0.22 + a * 0.78) * f * stageFocus
    const paintStyle = getPaintStyleState()
    const syncOpts = {
      styleId: resolveSanctuaryStyleId(spec.sanctuaryId, paintStyle),
      inkContours: paintStyle.inkContours,
    }
    syncStrokeMaterialUniforms(
      opaqueMat,
      { awaken: a, awakenAge: age, opacity: Math.min(1.0, vis) },
      syncOpts
    )
    syncStrokeMaterialUniforms(
      additiveMat,
      { awaken: a, awakenAge: age, opacity: Math.min(0.45, vis * 0.38) },
      syncOpts
    )
    faceMat.opacity = Math.min(0.97, vis * 0.96)
  })

  return (
    <group ref={groupRef} position={basePosition} rotation={baseRotation}>
      <mesh geometry={additiveGeo} material={additiveMat} frustumCulled={false} />
      <mesh geometry={opaqueGeo} material={opaqueMat} frustumCulled={false} />
      <mesh position={[0, 0, 0.055]} material={faceMat}>
        <planeGeometry args={[w * 0.94, h * 0.93]} />
      </mesh>
    </group>
  )
}

// ============================================================================
// Painted Contour-Following Stroke Cloud Wave Topography
// 100% eliminates legacy 64k/72k stardust point buffers & duplicate plane meshes
// ============================================================================
function PaintedWaveTopography({
  sanctuaryId,
  position = [0, -4.5, -10],
  width = 116,
  depth = 92,
  slopeZ = 0.125,
  seed = 941,
  awakenRef,
  awakenAgeRef,
  distFadeRef,
  stageWeightsRef,
}) {
  const groupRef = useRef()

  const { opaqueGeo, additiveGeo, opaqueMat, additiveMat } = useMemo(() => {
    const built = buildWaveTopographyStrokes({
      sanctuaryId,
      width,
      depth,
      slopeZ,
      seed,
      portalClip: true,
    })
    return {
      opaqueGeo: built.opaqueGeo,
      additiveGeo: built.additiveGeo,
      opaqueMat: createStrokeCloudMaterial({ mode: 'opaque', awaken: 0, opacity: 1.0 }),
      additiveMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: 0,
        opacity: 0.9,
        depthWrite: false,
      }),
    }
  }, [sanctuaryId, width, depth, slopeZ, seed])

  useEffect(() => {
    return () => {
      opaqueGeo.dispose()
      additiveGeo.dispose()
      opaqueMat.dispose()
      additiveMat.dispose()
    }
  }, [opaqueGeo, additiveGeo, opaqueMat, additiveMat])

  useFrame(() => {
    const a = awakenRef.current
    const age = awakenAgeRef.current
    const f = distFadeRef.current

    syncStrokeMaterialUniforms(opaqueMat, {
      awaken: a,
      awakenAge: age,
      opacity: f,
    })
    syncStrokeMaterialUniforms(additiveMat, {
      awaken: a,
      awakenAge: age,
      opacity: f * (0.25 + a * 0.75),
    })

    if (groupRef.current && stageWeightsRef?.current) {
      const sw = stageWeightsRef.current
      groupRef.current.position.y = position[1] - sw.s1 * 0.3 - sw.s2 * 0.55
    }
  })

  return (
    <group ref={groupRef} position={position}>
      <mesh geometry={opaqueGeo} material={opaqueMat} frustumCulled={false} />
      <mesh geometry={additiveGeo} material={additiveMat} frustumCulled={false} />
    </group>
  )
}

// ============================================================================
// 1. VALENHACK PAINTED 20-NODE INTERACTIVE 3D MUNICIPAL GRAPH
// ============================================================================
function PaintedValenHackLandscape({ node }) {
  const activeRouteId = useGameSelector(
    (s) => s.selectedRouteId ?? s.activeRouteId ?? VALENHACK_GRAPH.routes[0].id
  )
  const externalSelectedGraphNodeId = useGameSelector((s) => s.selectedGraphNodeId)
  const [hoveredId, setHoveredId] = useState(null)
  const [localSelectedNodeId, setLocalSelectedNodeId] = useState(null)
  const selectedGraphNodeId = externalSelectedGraphNodeId ?? localSelectedNodeId

  const rootGroupRef = useRef()
  const graphGroupRef = useRef()
  const labelRefs = useRef([])
  const hoverHaloRef = useRef()
  const batGuideRef = useRef()
  const voiceRingRefs = useRef([])
  const awakenRef = useRef(worldRef.nodeAwakening[node.id] || 0)
  const awakenAgeRef = useRef(worldRef.nodeAwakening[node.id] >= 0.95 ? 8.0 : 0.0)
  const distFadeRef = useRef(1)
  const stageWeightsRef = useRef({ s0: 1, s1: 0, s2: 0 })

  const PULSE_COUNT = 16
  const dioramaYaw = useMemo(() => getSanctuaryDioramaYaw(node.id), [node.id])

  const graphModel = useMemo(
    () => buildValenHackGraphModel(activeRouteId),
    [activeRouteId]
  )

  const strokes = useMemo(
    () =>
      buildValenHackGraphStrokes(graphModel, {
        selectedGraphNodeId,
        portalClip: true,
      }),
    [graphModel, selectedGraphNodeId]
  )

  const materials = useMemo(() => {
    return {
      nodesOpaqueMat: createStrokeCloudMaterial({ mode: 'opaque', awaken: 0, opacity: 1.0 }),
      nodesAdditiveMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: 0,
        opacity: 0.9,
        depthWrite: false,
      }),
      bgEdgesMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: 0,
        opacity: 0.4,
        depthWrite: false,
      }),
      tetherMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: 0,
        opacity: 0.25,
        depthWrite: false,
      }),
      routeCoreMat: createStrokeCloudMaterial({ mode: 'opaque', awaken: 0, opacity: 1.0 }),
      routeHaloMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: 0,
        opacity: 0.65,
        depthWrite: false,
      }),
      batMat: createStrokeCloudMaterial({ mode: 'opaque', awaken: 0, opacity: 1.0 }),
      pulsesMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: 1,
        opacity: 0.95,
        depthWrite: false,
      }),
      hoverHaloMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: 1,
        opacity: 0.95,
        depthWrite: false,
      }),
      voiceRingMats: [0, 1, 2].map(() =>
        createStrokeCloudMaterial({
          mode: 'additive',
          awaken: 1,
          opacity: 0.0,
          depthWrite: false,
        })
      ),
    }
  }, [])

  const dynamicGeos = useMemo(
    () => ({
      pulsesGeo: buildDynamicPulsesStrokeGeometry(PULSE_COUNT, {
        colorPrimary: '#fff6eb',
        colorSecondary: '#ff7a45',
        length: 0.72,
        width: 0.16,
        portalClip: true,
      }),
      hoverHaloGeo: buildPulseRingStrokeGeometry({
        color: '#ffe4cf',
        radius: 0.74,
        count: 10,
        width: 0.14,
        speed: 0.65,
        portalClip: true,
      }),
      voiceRingGeo: buildPulseRingStrokeGeometry({
        color: '#ff8248',
        radius: 0.64,
        count: 14,
        width: 0.10,
        speed: 0.45,
        portalClip: true,
      }),
    }),
    []
  )

  // All 20 unified Schibsted Grotesk billboard labels with MRT `pass` bypass (`gAux.b = -1.0`)
  const labelAssets = useMemo(() => {
    return graphModel.nodes.map((nd) => {
      const { texture, aspect } = createGalleryLabelCanvasTexture({
        text: nd.label,
        badge: nd.hop,
        accentHex: SANCTUARY_PALETTES.valenhack.accent,
        secondaryHex: SANCTUARY_PALETTES.valenhack.secondary,
        active: nd.onRoute,
        mono: false,
      })
      const material = createGalleryLabelPassMaterial(texture, {
        opacity: nd.onRoute ? 0.98 : 0.30,
        depthTest: !nd.onRoute,
      })
      return { texture, material, aspect }
    })
  }, [graphModel])

  useEffect(() => {
    return () => {
      strokes.nodesOpaqueGeo.dispose()
      strokes.nodesAdditiveGeo.dispose()
      strokes.bgEdgesGeo.dispose()
      strokes.tetherGeo.dispose()
      strokes.routeCoreGeo.dispose()
      strokes.routeHaloGeo.dispose()
      strokes.batGeo.dispose()
    }
  }, [strokes])

  useEffect(() => {
    return () => {
      dynamicGeos.pulsesGeo.dispose()
      dynamicGeos.hoverHaloGeo.dispose()
      dynamicGeos.voiceRingGeo.dispose()
      materials.nodesOpaqueMat.dispose()
      materials.nodesAdditiveMat.dispose()
      materials.bgEdgesMat.dispose()
      materials.tetherMat.dispose()
      materials.routeCoreMat.dispose()
      materials.routeHaloMat.dispose()
      materials.batMat.dispose()
      materials.pulsesMat.dispose()
      materials.hoverHaloMat.dispose()
      for (const m of materials.voiceRingMats) m.dispose()
    }
  }, [dynamicGeos, materials])

  useEffect(() => {
    return () => {
      for (const item of labelAssets) {
        item.texture.dispose()
        item.material.dispose()
      }
    }
  }, [labelAssets])

  useEffect(() => {
    if (!hoveredId) return undefined
    document.body.style.cursor = 'pointer'
    return () => {
      document.body.style.cursor = ''
    }
  }, [hoveredId])

  const handleNodeClick = useCallback(
    (e, nodeId) => {
      e.stopPropagation()
      setLocalSelectedNodeId(nodeId)
      const matching = VALENHACK_GRAPH.routes.filter((r) => r.path.includes(nodeId))
      if (matching.length === 0) return
      const nonCurrent = matching.find((r) => r.id !== activeRouteId)
      const pick = nonCurrent || matching[0]
      gameActions.selectValenRoute(pick.id)
    },
    [activeRouteId]
  )

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05)
    const t = worldRef.time
    awakenRef.current = stepAwakening(awakenRef.current, node.id, delta)
    if (worldRef.cameraOverride) {
      awakenAgeRef.current = awakenRef.current >= 0.5 ? 8.0 : 0.0
    } else if (awakenRef.current > 0.02) {
      awakenAgeRef.current = Math.min(20, awakenAgeRef.current + delta)
    } else {
      awakenAgeRef.current = 0
    }

    const sealed = isSealedBehindEntryPortal(
      state.camera.position.z,
      getEffectivePortalApertureRadius()
    )
    const camDist = state.camera.position.distanceTo(
      _nodeWorld.set(node.position[0], node.position[1], node.position[2])
    )
    const dFade = camDist <= 78 ? 1.0 : camDist >= 118 ? 0.0 : 1.0 - smoothstep(78, 118, camDist)
    distFadeRef.current = dFade

    if (rootGroupRef.current) {
      const visible = !sealed && dFade > 0.005
      rootGroupRef.current.visible = visible
      if (!visible) return
    }

    const sw = stageWeightsRef.current
    const liveUi = getGameState()
    const activeStage = liveUi.focusedNodeId === node.id ? liveUi.projectStage : 1
    sw.s0 = stepValue(sw.s0, activeStage === 0 ? 1 : 0, delta, 5.2)
    sw.s1 = stepValue(sw.s1, activeStage === 1 ? 1 : 0, delta, 5.2)
    sw.s2 = stepValue(sw.s2, activeStage === 2 ? 1 : 0, delta, 5.2)

    const a = awakenRef.current
    const age = awakenAgeRef.current
    const af = a * dFade
    const routeBoost = sw.s0 * 0.52 + sw.s1 * 1.0 + sw.s2 * 0.96

    if (graphGroupRef.current) {
      graphGroupRef.current.position.set(
        6.2 + sw.s1 * 0.2 + sw.s2 * 0.1,
        2.1 + sw.s2 * 0.2,
        -6.5 + sw.s1 * 0.35 - sw.s2 * 0.4
      )
      graphGroupRef.current.rotation.y =
        Math.sin(t * 0.16) * 0.032 + sw.s0 * 0.05 - sw.s2 * 0.04
    }

    const paintStyle = getPaintStyleState()
    const valenSyncOpts = {
      styleId: resolveSanctuaryStyleId('valenhack', paintStyle),
      inkContours: paintStyle.inkContours,
    }
    syncStrokeMaterialUniforms(
      materials.nodesOpaqueMat,
      { awaken: a, awakenAge: age, opacity: dFade },
      valenSyncOpts
    )
    syncStrokeMaterialUniforms(
      materials.nodesAdditiveMat,
      { awaken: a, awakenAge: age, opacity: (0.18 + a * 0.82) * dFade },
      valenSyncOpts
    )
    syncStrokeMaterialUniforms(
      materials.bgEdgesMat,
      {
        awaken: a,
        awakenAge: age,
        opacity: (0.06 + a * (sw.s0 * 0.62 + sw.s1 * 0.18 + sw.s2 * 0.22)) * dFade,
      },
      valenSyncOpts
    )
    syncStrokeMaterialUniforms(
      materials.tetherMat,
      { awaken: a, awakenAge: age, opacity: (0.05 + a * (0.18 + sw.s0 * 0.14)) * dFade },
      valenSyncOpts
    )
    syncStrokeMaterialUniforms(
      materials.routeCoreMat,
      { awaken: a, awakenAge: age, opacity: Math.min(1.0, (0.16 + a * 0.84) * routeBoost * dFade) },
      valenSyncOpts
    )
    syncStrokeMaterialUniforms(
      materials.routeHaloMat,
      {
        awaken: a,
        awakenAge: age,
        opacity: Math.min(0.85, af * routeBoost * (0.48 + 0.08 * Math.sin(t * 3.0))),
      },
      valenSyncOpts
    )
    syncStrokeMaterialUniforms(
      materials.batMat,
      { awaken: a, awakenAge: age, opacity: af },
      valenSyncOpts
    )
    syncStrokeMaterialUniforms(
      materials.pulsesMat,
      { awaken: a, awakenAge: age, opacity: af * routeBoost },
      valenSyncOpts
    )
    syncStrokeMaterialUniforms(
      materials.hoverHaloMat,
      { awaken: 1, awakenAge: 10, opacity: hoveredId ? 0.95 * dFade : 0.0 },
      valenSyncOpts
    )

    // Position instant painterly hover halo burst onto hovered node
    if (hoverHaloRef.current) {
      const hoveredNode = hoveredId ? graphModel.nodeById.get(hoveredId) : null
      hoverHaloRef.current.visible = Boolean(hoveredNode) && dFade > 0.05
      if (hoveredNode) {
        hoverHaloRef.current.position.copy(hoveredNode.vec)
      }
    }

    // Update all 20 pass-through billboard labels
    for (let i = 0; i < graphModel.nodes.length; i++) {
      const nd = graphModel.nodes[i]
      const onRoute = nd.onRoute
      const isHovered = hoveredId === nd.id || selectedGraphNodeId === nd.id
      const bob = Math.sin(t * 1.15 + nd.phase) * (onRoute ? 0.04 : 0.06)

      const label = labelRefs.current[i]
      const asset = labelAssets[i]
      if (label && asset) {
        const yOff = onRoute
          ? nd.hop % 2 === 1
            ? nd.radius + 0.96
            : -(nd.radius + 1.0)
          : nd.radius + 0.64
        label.position.set(nd.vec.x, nd.vec.y + bob + yOff, nd.vec.z)
        const baseW = onRoute ? 5.15 : 3.3
        const hScale = isHovered ? 1.12 : 1.0
        label.scale.set(baseW * hScale, (baseW / asset.aspect) * hScale, 1)

        const showBgLabel =
          nd.tier <= 1 ? 0.14 * sw.s1 + 0.14 * sw.s2 + 0.58 * sw.s0 : 0.44 * sw.s0
        const targetOp = onRoute
          ? Math.min(1, (0.62 + routeBoost * 0.38) * af)
          : (isHovered ? 0.98 : showBgLabel) * af
        asset.material.opacity = targetOp
        label.visible = targetOp > 0.04
      }
    }

    // Update 16 traveling painted light pulses along active shortest-path curve
    if (graphModel.routeCurve) {
      const posAttr = dynamicGeos.pulsesGeo.attributes.aPosPart
      const dirAttr = dynamicGeos.pulsesGeo.attributes.aDirLen
      for (let b = 0; b < PULSE_COUNT; b++) {
        const u = (b / PULSE_COUNT + t * 0.18) % 1.0
        graphModel.routeCurve.getPointAt(u, _pt)
        graphModel.routeCurve.getTangentAt(u, _dir).normalize()
        posAttr.setXYZ(b, _pt.x, _pt.y, _pt.z)
        dirAttr.setXYZW(
          b,
          _dir.x,
          _dir.y,
          _dir.z,
          (0.42 + af * 0.45 * routeBoost) * (0.85 + 0.25 * Math.sin(t * 5.0 + b))
        )
      }
      posAttr.needsUpdate = true
      dirAttr.needsUpdate = true
    }

    // Update painted Bat Guide gliding hop-by-hop along selected route
    if (batGuideRef.current && graphModel.routeCurve) {
      const u = worldRef.cameraOverride ? 0.56 : (0.12 + t * 0.13) % 1.0
      graphModel.routeCurve.getPointAt(u, _pt)
      const lookU = Math.min(0.999, u + 0.025)
      graphModel.routeCurve.getPointAt(lookU, _pt2)
      batGuideRef.current.position.set(_pt.x, _pt.y + 0.44 + Math.sin(t * 7.5) * 0.08, _pt.z)
      if (graphGroupRef.current) {
        _worldTarget.copy(_pt2)
        graphGroupRef.current.localToWorld(_worldTarget)
        batGuideRef.current.lookAt(_worldTarget)
      }
      batGuideRef.current.scale.setScalar(0.72 + sw.s2 * 0.36)
      batGuideRef.current.visible = af > 0.15

      // Stage 2 Alt+G Voice Harmonic Painted Halo Rings
      const ringFocus = sw.s2 * 0.96
      for (let r = 0; r < voiceRingRefs.current.length; r++) {
        const ring = voiceRingRefs.current[r]
        const ringMat = materials.voiceRingMats[r]
        if (!ring || !ringMat) continue
        const phaseU = (t * 0.55 + r * 0.33) % 1.0
        const radiusScale = 0.55 + phaseU * 2.5
        if (r === 0) {
          ring.position.copy(batGuideRef.current.position)
        } else {
          const hopIdx = Math.min(
            graphModel.routePoints.length - 1,
            r === 1
              ? graphModel.routePoints.length - 1
              : Math.floor(graphModel.routePoints.length * 0.5)
          )
          ring.position.copy(graphModel.routePoints[hopIdx])
        }
        ring.scale.setScalar(radiusScale)
        const op = (1.0 - phaseU) * 0.72 * ringFocus * af
        syncStrokeMaterialUniforms(ringMat, { awaken: 1, awakenAge: 10, opacity: op }, valenSyncOpts)
        ring.visible = op > 0.03
      }
    }
  })

  return (
    <group
      position={node.position}
      rotation={[0, dioramaYaw, 0]}
      name="valenhack-painted-3d-landscape"
    >
      <group ref={rootGroupRef}>
        {/* 3 Floating Painterly Study Plates */}
        <group position={[1.2, 0.3, 0]}>
          {VALEN_CARD_SPECS.map((spec, idx) => (
            <PaintedDocumentCard
              key={spec.id}
              spec={spec}
              basePosition={spec.basePos}
              baseRotation={spec.baseRot}
              size={spec.size}
              stageWeightsRef={stageWeightsRef}
              awakenRef={awakenRef}
              awakenAgeRef={awakenAgeRef}
              distFadeRef={distFadeRef}
              phase={idx * 1.9 + 0.5}
              seed={9100 + idx * 71}
            />
          ))}
        </group>

        {/* Curated 20-Node Interactive Municipal Graph */}
        <group ref={graphGroupRef} position={[6.2, 2.1, -6.5]}>
          <mesh geometry={strokes.tetherGeo} material={materials.tetherMat} frustumCulled={false} />
          <mesh geometry={strokes.bgEdgesGeo} material={materials.bgEdgesMat} frustumCulled={false} />
          <mesh geometry={strokes.routeHaloGeo} material={materials.routeHaloMat} frustumCulled={false} />
          <mesh geometry={strokes.routeCoreGeo} material={materials.routeCoreMat} frustumCulled={false} />
          <mesh geometry={strokes.nodesOpaqueGeo} material={materials.nodesOpaqueMat} frustumCulled={false} />
          <mesh geometry={strokes.nodesAdditiveGeo} material={materials.nodesAdditiveMat} frustumCulled={false} />
          <mesh geometry={dynamicGeos.pulsesGeo} material={materials.pulsesMat} frustumCulled={false} />

          {/* Instant Painted Hover Halo Burst */}
          <mesh
            ref={hoverHaloRef}
            geometry={dynamicGeos.hoverHaloGeo}
            material={materials.hoverHaloMat}
            visible={false}
            frustumCulled={false}
          />

          {/* 20 Invisible Low-Poly Hit Proxies + 20 Crisp Pass-Through Gallery Labels */}
          {graphModel.nodes.map((nd, idx) => (
            <group key={nd.id}>
              <mesh
                position={[nd.vec.x, nd.vec.y, nd.vec.z]}
                visible={false}
                onPointerOver={(e) => {
                  e.stopPropagation()
                  setHoveredId(nd.id)
                }}
                onPointerOut={(e) => {
                  e.stopPropagation()
                  setHoveredId((prev) => (prev === nd.id ? null : prev))
                }}
                onClick={(e) => handleNodeClick(e, nd.id)}
              >
                <icosahedronGeometry args={[nd.radius * 1.55, 1]} />
                <meshBasicMaterial />
              </mesh>

              <sprite
                ref={(el) => (labelRefs.current[idx] = el)}
                position={[nd.vec.x, nd.vec.y + nd.radius + 0.78, nd.vec.z]}
                material={labelAssets[idx]?.material}
                renderOrder={nd.onRoute ? 24 : 12}
              />
            </group>
          ))}

          {/* Sculpted Painterly Stroke Cloud Bat Guide */}
          <group ref={batGuideRef} scale={0.72}>
            <mesh geometry={strokes.batGeo} material={materials.batMat} frustumCulled={false} />
          </group>

          {/* Stage 2 Alt+G Voice Harmonic Painted Halo Rings */}
          {[0, 1, 2].map((r) => (
            <mesh
              key={r}
              ref={(el) => (voiceRingRefs.current[r] = el)}
              geometry={dynamicGeos.voiceRingGeo}
              material={materials.voiceRingMats[r]}
              visible={false}
              frustumCulled={false}
            />
          ))}
        </group>
      </group>
    </group>
  )
}

// ============================================================================
// 2. DATAHELPER PAINTED 20-NODE DUAL-LAYER ARCHITECTURE (12 KG + 8 SQL)
// ============================================================================
function PaintedDataHelperLandscape({ node }) {
  const selectedDataModeId = useGameSelector((s) => s.selectedDataModeId)
  const externalSelectedGraphNodeId = useGameSelector((s) => s.selectedGraphNodeId)
  const [hoveredId, setHoveredId] = useState(null)
  const [localSelectedNodeId, setLocalSelectedNodeId] = useState(null)
  const selectedGraphNodeId = externalSelectedGraphNodeId ?? localSelectedNodeId

  const rootGroupRef = useRef()
  const graphGroupRef = useRef()
  const labelRefs = useRef([])
  const hoverHaloRef = useRef()
  const convergeRingRefs = useRef([])
  const awakenRef = useRef(worldRef.nodeAwakening[node.id] || 0)
  const awakenAgeRef = useRef(worldRef.nodeAwakening[node.id] >= 0.95 ? 8.0 : 0.0)
  const distFadeRef = useRef(1)
  const stageWeightsRef = useRef({ s0: 1, s1: 0, s2: 0 })

  const dioramaYaw = useMemo(() => getSanctuaryDioramaYaw(node.id), [node.id])

  const graphModel = useMemo(
    () => buildDataHelperGraphModel(selectedDataModeId),
    [selectedDataModeId]
  )

  const strokes = useMemo(
    () =>
      buildDataHelperGraphStrokes(graphModel, {
        selectedGraphNodeId,
        portalClip: true,
      }),
    [graphModel, selectedGraphNodeId]
  )

  const materials = useMemo(() => {
    return {
      nodesOpaqueMat: createStrokeCloudMaterial({ mode: 'opaque', awaken: 0, opacity: 1.0 }),
      nodesAdditiveMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: 0,
        opacity: 0.9,
        depthWrite: false,
      }),
      kgEdgesMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: 0,
        opacity: 0.55,
        depthWrite: false,
      }),
      sqlEdgesMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: 0,
        opacity: 0.55,
        depthWrite: false,
      }),
      sqlDeckOpaqueMat: createStrokeCloudMaterial({ mode: 'opaque', awaken: 0, opacity: 0.92 }),
      sqlDeckGridMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: 0,
        opacity: 0.45,
        depthWrite: false,
      }),
      bridgesActiveMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: 0,
        opacity: 0.78,
        depthWrite: false,
      }),
      bridgesAmbientMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: 0,
        opacity: 0.34,
        depthWrite: false,
      }),
      communityHalosMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: 0,
        opacity: 0.32,
        depthWrite: false,
      }),
      packetsMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: 1,
        opacity: 0.95,
        depthWrite: false,
      }),
      hoverHaloMat: createStrokeCloudMaterial({
        mode: 'additive',
        awaken: 1,
        opacity: 0.95,
        depthWrite: false,
      }),
      convergeRingMats: [0, 1].map(() =>
        createStrokeCloudMaterial({
          mode: 'additive',
          awaken: 1,
          opacity: 0.0,
          depthWrite: false,
        })
      ),
    }
  }, [])

  const dynamicGeos = useMemo(
    () => ({
      packetsGeo: buildDynamicPulsesStrokeGeometry(graphModel.packets.length, {
        colorPrimary: '#fff0db',
        colorSecondary: '#ff9454',
        length: 0.64,
        width: 0.14,
        portalClip: true,
      }),
      hoverHaloGeo: buildPulseRingStrokeGeometry({
        color: '#fff0db',
        radius: 0.78,
        count: 10,
        width: 0.14,
        speed: -0.62,
        portalClip: true,
      }),
      convergeRingGeo: buildPulseRingStrokeGeometry({
        color: '#68bee6',
        radius: 0.62,
        count: 14,
        width: 0.10,
        speed: 0.48,
        portalClip: true,
      }),
    }),
    [graphModel.packets.length]
  )

  // All 20 unified Grotesk + Mono billboard labels (12 KG + 8 SQL) with MRT `pass` bypass (`gAux.b = -1.0`)
  const labelAssets = useMemo(() => {
    return graphModel.nodes.map((nd) => {
      const isSql = nd.layer === 'sql'
      const active = nd.highlighted
      const { texture, aspect } = createGalleryLabelCanvasTexture({
        text: nd.label,
        badge: active ? (isSql ? 'SQL' : 'KG') : null,
        accentHex: isSql ? SANCTUARY_PALETTES.datahelper.accent : '#68bee6',
        secondaryHex: SANCTUARY_PALETTES.datahelper.secondary,
        active,
        mono: isSql && nd.label.startsWith('sql.'),
      })
      const material = createGalleryLabelPassMaterial(texture, {
        opacity: active ? 0.96 : 0.28,
        depthTest: !active,
      })
      return { texture, material, aspect }
    })
  }, [graphModel])

  useEffect(() => {
    return () => {
      strokes.nodesOpaqueGeo.dispose()
      strokes.nodesAdditiveGeo.dispose()
      strokes.kgEdgesGeo.dispose()
      strokes.sqlEdgesGeo.dispose()
      strokes.sqlDeckOpaqueGeo.dispose()
      strokes.sqlDeckGridGeo.dispose()
      strokes.bridgesActiveGeo.dispose()
      strokes.bridgesAmbientGeo.dispose()
      strokes.communityHalosGeo.dispose()
    }
  }, [strokes])

  useEffect(() => {
    return () => {
      dynamicGeos.packetsGeo.dispose()
      dynamicGeos.hoverHaloGeo.dispose()
      dynamicGeos.convergeRingGeo.dispose()
      materials.nodesOpaqueMat.dispose()
      materials.nodesAdditiveMat.dispose()
      materials.kgEdgesMat.dispose()
      materials.sqlEdgesMat.dispose()
      materials.sqlDeckOpaqueMat.dispose()
      materials.sqlDeckGridMat.dispose()
      materials.bridgesActiveMat.dispose()
      materials.bridgesAmbientMat.dispose()
      materials.communityHalosMat.dispose()
      materials.packetsMat.dispose()
      materials.hoverHaloMat.dispose()
      for (const m of materials.convergeRingMats) m.dispose()
    }
  }, [dynamicGeos, materials])

  useEffect(() => {
    return () => {
      for (const item of labelAssets) {
        item.texture.dispose()
        item.material.dispose()
      }
    }
  }, [labelAssets])

  useEffect(() => {
    if (!hoveredId) return undefined
    document.body.style.cursor = 'pointer'
    return () => {
      document.body.style.cursor = ''
    }
  }, [hoveredId])

  const handleNodeClick = useCallback((e, nd) => {
    e.stopPropagation()
    setLocalSelectedNodeId(nd.id)
    if (nd.id === 'kg-router' || nd.id === 'sql-verified' || nd.id === 'kg-ingest') {
      gameActions.selectDataHelperMode('hybrid')
    } else if (nd.layer === 'kg') {
      gameActions.selectDataHelperMode('graph-community')
    } else {
      gameActions.selectDataHelperMode('exact-sql')
    }
  }, [])

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05)
    const t = worldRef.time
    awakenRef.current = stepAwakening(awakenRef.current, node.id, delta)
    if (worldRef.cameraOverride) {
      awakenAgeRef.current = awakenRef.current >= 0.5 ? 8.0 : 0.0
    } else if (awakenRef.current > 0.02) {
      awakenAgeRef.current = Math.min(20, awakenAgeRef.current + delta)
    } else {
      awakenAgeRef.current = 0
    }

    const sealed = isSealedBehindEntryPortal(
      state.camera.position.z,
      getEffectivePortalApertureRadius()
    )
    const camDist = state.camera.position.distanceTo(
      _nodeWorld.set(node.position[0], node.position[1], node.position[2])
    )
    const dFade = camDist <= 78 ? 1.0 : camDist >= 118 ? 0.0 : 1.0 - smoothstep(78, 118, camDist)
    distFadeRef.current = dFade

    if (rootGroupRef.current) {
      const visible = !sealed && dFade > 0.005
      rootGroupRef.current.visible = visible
      if (!visible) return
    }

    const sw = stageWeightsRef.current
    const liveUi = getGameState()
    const activeStage = liveUi.focusedNodeId === node.id ? liveUi.projectStage : 1
    sw.s0 = stepValue(sw.s0, activeStage === 0 ? 1 : 0, delta, 5.2)
    sw.s1 = stepValue(sw.s1, activeStage === 1 ? 1 : 0, delta, 5.2)
    sw.s2 = stepValue(sw.s2, activeStage === 2 ? 1 : 0, delta, 5.2)

    const a = awakenRef.current
    const age = awakenAgeRef.current
    const af = a * dFade
    const layer = graphModel.activeMode.activeLayer
    const kgWeight = sw.s0 * 0.92 + sw.s2 * 0.96 + sw.s1 * (layer === 'sql' ? 0.28 : 1.0)
    const sqlWeight = sw.s0 * 0.84 + sw.s2 * 0.96 + sw.s1 * (layer === 'kg' ? 0.28 : 1.0)
    const bridgeWeight = sw.s0 * 0.65 + sw.s2 * 1.0 + sw.s1 * (layer === 'both' ? 0.96 : 0.34)

    // Front-facing Sanctuary Fan frame: shifted right (+X) so left editorial UI stays unobstructed
    if (graphGroupRef.current) {
      graphGroupRef.current.position.set(
        3.4 + sw.s1 * 0.35,
        0.35 + sw.s2 * 0.2,
        -1.6 + sw.s1 * 0.35
      )
      graphGroupRef.current.rotation.y =
        Math.sin(t * 0.16) * 0.032 + sw.s0 * 0.04 - sw.s2 * 0.04
    }

    const paintStyle = getPaintStyleState()
    const dhSyncOpts = {
      styleId: resolveSanctuaryStyleId('datahelper', paintStyle),
      inkContours: paintStyle.inkContours,
    }
    syncStrokeMaterialUniforms(
      materials.nodesOpaqueMat,
      { awaken: a, awakenAge: age, opacity: dFade },
      dhSyncOpts
    )
    syncStrokeMaterialUniforms(
      materials.nodesAdditiveMat,
      { awaken: a, awakenAge: age, opacity: (0.18 + a * 0.82) * dFade },
      dhSyncOpts
    )
    syncStrokeMaterialUniforms(
      materials.kgEdgesMat,
      { awaken: a, awakenAge: age, opacity: (0.08 + a * 0.56 * kgWeight) * dFade },
      dhSyncOpts
    )
    syncStrokeMaterialUniforms(
      materials.sqlEdgesMat,
      { awaken: a, awakenAge: age, opacity: (0.08 + a * 0.58 * sqlWeight) * dFade },
      dhSyncOpts
    )
    syncStrokeMaterialUniforms(
      materials.sqlDeckOpaqueMat,
      { awaken: a, awakenAge: age, opacity: (0.28 + a * 0.64 * sqlWeight) * dFade },
      dhSyncOpts
    )
    syncStrokeMaterialUniforms(
      materials.sqlDeckGridMat,
      { awaken: a, awakenAge: age, opacity: (0.08 + a * 0.44 * sqlWeight) * dFade },
      dhSyncOpts
    )
    syncStrokeMaterialUniforms(
      materials.bridgesActiveMat,
      {
        awaken: a,
        awakenAge: age,
        opacity: (0.12 + a * 0.76 * bridgeWeight * (0.86 + 0.14 * Math.sin(t * 2.6))) * dFade,
      },
      dhSyncOpts
    )
    syncStrokeMaterialUniforms(
      materials.bridgesAmbientMat,
      { awaken: a, awakenAge: age, opacity: (0.05 + a * 0.32 * bridgeWeight) * dFade },
      dhSyncOpts
    )
    syncStrokeMaterialUniforms(
      materials.communityHalosMat,
      { awaken: a, awakenAge: age, opacity: 0.26 * kgWeight * af },
      dhSyncOpts
    )
    syncStrokeMaterialUniforms(
      materials.packetsMat,
      { awaken: a, awakenAge: age, opacity: af * Math.max(bridgeWeight, kgWeight, sqlWeight) },
      dhSyncOpts
    )
    syncStrokeMaterialUniforms(
      materials.hoverHaloMat,
      { awaken: 1, awakenAge: 10, opacity: hoveredId ? 0.95 * dFade : 0.0 },
      dhSyncOpts
    )

    if (hoverHaloRef.current) {
      const hoveredNode = hoveredId ? graphModel.nodeById.get(hoveredId) : null
      hoverHaloRef.current.visible = Boolean(hoveredNode) && dFade > 0.05
      if (hoveredNode) {
        hoverHaloRef.current.position.copy(hoveredNode.vec)
      }
    }

    // Update all 20 pass-through billboard labels (12 KG + 8 SQL)
    for (let i = 0; i < graphModel.nodes.length; i++) {
      const nd = graphModel.nodes[i]
      const isHighlighted = nd.highlighted
      const isHovered = hoveredId === nd.id || selectedGraphNodeId === nd.id
      const layerVis = nd.layer === 'kg' ? kgWeight : sqlWeight
      const bob =
        nd.layer === 'kg'
          ? Math.sin(t * 1.1 + nd.phase) * 0.06
          : Math.sin(t * 1.4 + nd.phase) * 0.025

      const label = labelRefs.current[i]
      const asset = labelAssets[i]
      if (label && asset) {
        const yOff =
          nd.layer === 'sql'
            ? i % 2 === 0
              ? -(nd.radius + 0.80)
              : nd.radius + 0.74
            : i % 2 === 0
              ? nd.radius + 0.80
              : -(nd.radius + 0.82)
        label.position.set(nd.vec.x, nd.vec.y + bob + yOff, nd.vec.z)
        const baseW = isHighlighted ? 4.5 : 3.05
        const hScale = isHovered ? 1.12 : 1.0
        label.scale.set(baseW * hScale, (baseW / asset.aspect) * hScale, 1)

        const showBg = nd.community === 'core' ? 0.36 : 0.28 * sw.s0
        const targetOp = isHighlighted
          ? Math.min(1, (0.64 + 0.36 * layerVis) * af)
          : (isHovered ? 0.96 : showBg * layerVis) * af
        asset.material.opacity = targetOp
        label.visible = targetOp > 0.04
      }
    }

    // Update 26 traveling painted data packets ascending & descending between KG & SQL
    const posAttr = dynamicGeos.packetsGeo.attributes.aPosPart
    const dirAttr = dynamicGeos.packetsGeo.attributes.aDirLen
    for (let i = 0; i < graphModel.packets.length; i++) {
      const p = graphModel.packets[i]
      let u = (p.offset + t * p.speed) % 1.0
      if (p.reverse) u = 1.0 - u
      p.curve.getPointAt(u, _pt)
      p.curve.getTangentAt(u, _dir).normalize()
      if (p.reverse) _dir.negate()

      const visW = p.kind === 'bridge' ? bridgeWeight : p.kind === 'kg' ? kgWeight : sqlWeight
      const len = (0.34 + af * 0.42 * visW) * (0.85 + 0.25 * Math.sin(t * 4.5 + i))
      posAttr.setXYZ(i, _pt.x, _pt.y, _pt.z)
      dirAttr.setXYZW(i, _dir.x, _dir.y, _dir.z, len)
    }
    posAttr.needsUpdate = true
    dirAttr.needsUpdate = true

    // Stage 2 Hybrid Router Convergence Painted Halo Rings
    const routerNode = graphModel.nodeById.get('kg-router')
    const verifiedNode = graphModel.nodeById.get('sql-verified')
    const ringTargets = [routerNode?.vec, verifiedNode?.vec]
    for (let r = 0; r < convergeRingRefs.current.length; r++) {
      const ring = convergeRingRefs.current[r]
      const ringMat = materials.convergeRingMats[r]
      const pos = ringTargets[r]
      if (!ring || !ringMat || !pos) continue
      const phaseU = (t * 0.48 + r * 0.45) % 1.0
      ring.position.copy(pos)
      ring.scale.setScalar(0.6 + phaseU * 2.3)
      const op = (1.0 - phaseU) * 0.68 * sw.s2 * af
      syncStrokeMaterialUniforms(ringMat, { awaken: 1, awakenAge: 10, opacity: op }, dhSyncOpts)
      ring.visible = op > 0.03
    }
  })

  return (
    <group
      position={node.position}
      rotation={[0, dioramaYaw, 0]}
      name="datahelper-painted-3d-landscape"
    >
      <group ref={rootGroupRef}>
        {/* 3 Floating Multimodal Painterly Document Cards (PDF, XLS, WAV) */}
        <group position={[1.4, 0.2, 0]}>
          {DATA_CARD_SPECS.map((spec, idx) => (
            <PaintedDocumentCard
              key={spec.id}
              spec={spec}
              basePosition={spec.basePos}
              baseRotation={spec.baseRot}
              size={spec.size}
              stageWeightsRef={stageWeightsRef}
              awakenRef={awakenRef}
              awakenAgeRef={awakenAgeRef}
              distFadeRef={distFadeRef}
              phase={idx * 2.1 + 1.1}
              seed={9400 + idx * 83}
            />
          ))}
        </group>

        {/* Curated 20-Node Dual-Layer Architecture (12 Upper KG + 8 Lower SQL) */}
        <group ref={graphGroupRef} position={[3.4, 0.35, -1.6]}>
          <mesh
            geometry={strokes.communityHalosGeo}
            material={materials.communityHalosMat}
            frustumCulled={false}
          />
          <mesh
            geometry={strokes.sqlDeckOpaqueGeo}
            material={materials.sqlDeckOpaqueMat}
            frustumCulled={false}
          />
          <mesh
            geometry={strokes.sqlDeckGridGeo}
            material={materials.sqlDeckGridMat}
            frustumCulled={false}
          />
          <mesh
            geometry={strokes.kgEdgesGeo}
            material={materials.kgEdgesMat}
            frustumCulled={false}
          />
          <mesh
            geometry={strokes.sqlEdgesGeo}
            material={materials.sqlEdgesMat}
            frustumCulled={false}
          />
          <mesh
            geometry={strokes.bridgesAmbientGeo}
            material={materials.bridgesAmbientMat}
            frustumCulled={false}
          />
          <mesh
            geometry={strokes.bridgesActiveGeo}
            material={materials.bridgesActiveMat}
            frustumCulled={false}
          />
          <mesh
            geometry={strokes.nodesOpaqueGeo}
            material={materials.nodesOpaqueMat}
            frustumCulled={false}
          />
          <mesh
            geometry={strokes.nodesAdditiveGeo}
            material={materials.nodesAdditiveMat}
            frustumCulled={false}
          />
          <mesh
            geometry={dynamicGeos.packetsGeo}
            material={materials.packetsMat}
            frustumCulled={false}
          />

          {/* Instant Painted Hover Halo Burst */}
          <mesh
            ref={hoverHaloRef}
            geometry={dynamicGeos.hoverHaloGeo}
            material={materials.hoverHaloMat}
            visible={false}
            frustumCulled={false}
          />

          {/* 20 Invisible Low-Poly Hit Proxies + 20 Crisp Pass-Through Gallery Labels */}
          {graphModel.nodes.map((nd, idx) => (
            <group key={nd.id}>
              <mesh
                position={[nd.vec.x, nd.vec.y, nd.vec.z]}
                visible={false}
                onPointerOver={(e) => {
                  e.stopPropagation()
                  setHoveredId(nd.id)
                }}
                onPointerOut={(e) => {
                  e.stopPropagation()
                  setHoveredId((prev) => (prev === nd.id ? null : prev))
                }}
                onClick={(e) => handleNodeClick(e, nd)}
              >
                <icosahedronGeometry args={[nd.radius * 1.55, 1]} />
                <meshBasicMaterial />
              </mesh>

              <sprite
                ref={(el) => (labelRefs.current[idx] = el)}
                position={[nd.vec.x, nd.vec.y + nd.radius + 0.74, nd.vec.z]}
                material={labelAssets[idx]?.material}
                renderOrder={nd.highlighted ? 24 : 12}
              />
            </group>
          ))}

          {/* Stage 2 Hybrid Router Convergence Painted Halo Rings */}
          {[0, 1].map((r) => (
            <mesh
              key={r}
              ref={(el) => (convergeRingRefs.current[r] = el)}
              geometry={dynamicGeos.convergeRingGeo}
              material={materials.convergeRingMats[r]}
              visible={false}
              frustumCulled={false}
            />
          ))}
        </group>
      </group>
    </group>
  )
}

export function PaintedSpatialGraphs3D() {
  const valenNode = useMemo(() => NODES.find((n) => n.id === 'valenhack'), [])
  const dataNode = useMemo(() => NODES.find((n) => n.id === 'datahelper'), [])

  return (
    <group name="painted-spatial-graphs-3d">
      {valenNode && <PaintedValenHackLandscape node={valenNode} />}
      {dataNode && <PaintedDataHelperLandscape node={dataNode} />}
    </group>
  )
}

export { PaintedSpatialGraphs3D as SpatialGraphs3D }
