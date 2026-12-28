import { useEffect, useState } from 'react'
import * as THREE from 'three'
import { createStrokeStripGeometry } from './strokeCloud.js'

export const BAKED_SANCTUARY_IDS = Object.freeze([
  'origins',
  'tech',
  'python-ai',
  'aya',
  'datahelper',
  'valenhack',
  'data-science',
])

const parsedCache = new Map()
const promiseCache = new Map()

function resolveBaseUrl() {
  try {
    const base = import.meta?.env?.BASE_URL
    if (typeof base === 'string' && base.length > 0) {
      return base.endsWith('/') ? base : `${base}/`
    }
  } catch {
    // Fallback outside Vite runtime (e.g. Node unit tests)
  }
  return '/'
}

/**
 * Parses a lossless SCB1 Float32 Sanctuary binary ArrayBuffer into structured
 * layer TypedArray views without copying vertex attribute memory.
 */
export function parseSanctuaryBinary(arrayBuffer) {
  if (!(arrayBuffer instanceof ArrayBuffer) || arrayBuffer.byteLength < 8) {
    throw new Error('Invalid SCB1 sanctuary binary: buffer too small')
  }

  const bytes = new Uint8Array(arrayBuffer)
  const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3])
  if (magic !== 'SCB1') {
    throw new Error(`Invalid SCB1 sanctuary binary magic: "${magic}"`)
  }

  const view = new DataView(arrayBuffer)
  const manifestLen = view.getUint32(4, true)
  const headerPaddedLen = (8 + manifestLen + 3) & ~3
  if (headerPaddedLen > arrayBuffer.byteLength) {
    throw new Error('Invalid SCB1 sanctuary binary: truncated header')
  }

  const decoder = new TextDecoder('utf-8')
  const manifestText = decoder.decode(new Uint8Array(arrayBuffer, 8, manifestLen))
  const manifest = JSON.parse(manifestText)

  let offset = headerPaddedLen
  const layers = {}

  for (const layerSpec of manifest.layers || []) {
    const count = layerSpec.count || 0
    const takeFloat32 = (numFloats) => {
      const byteLen = numFloats * 4
      if (offset + byteLen > arrayBuffer.byteLength) {
        throw new Error(`Invalid SCB1 sanctuary binary: truncated layer "${layerSpec.name}"`)
      }
      const arr = new Float32Array(arrayBuffer, offset, numFloats)
      offset += byteLen
      return arr
    }

    layers[layerSpec.name] = {
      name: layerSpec.name,
      count,
      boundingSphere: layerSpec.boundingSphere || [0, 0, 0, 1],
      aPosPart: takeFloat32(count * 4),
      aDirLen: takeFloat32(count * 4),
      aNormWid: takeFloat32(count * 4),
      aColEmit: takeFloat32(count * 4),
      aStyle: takeFloat32(count * 4),
      aReveal: takeFloat32(count * 4),
      aShape: takeFloat32(count * 4),
      aCurvature: takeFloat32(count * 3),
    }
  }

  return {
    version: manifest.version || 1,
    id: manifest.id,
    meta: manifest.meta || {},
    layers,
  }
}

/**
 * Builds a fresh 6x2 surface-conforming InstancedBufferGeometry from a parsed SCB1 layer.
 * Safe to dispose per component unmount because underlying Float32Array views remain cached.
 */
export function buildGeometryFromBinaryLayer(layerData) {
  const geo = createStrokeStripGeometry()
  if (!layerData || !layerData.count) {
    geo.instanceCount = 0
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 1)
    return geo
  }

  geo.instanceCount = layerData.count
  geo.setAttribute('aPosPart', new THREE.InstancedBufferAttribute(layerData.aPosPart, 4))
  geo.setAttribute('aDirLen', new THREE.InstancedBufferAttribute(layerData.aDirLen, 4))
  geo.setAttribute('aNormWid', new THREE.InstancedBufferAttribute(layerData.aNormWid, 4))
  geo.setAttribute('aColEmit', new THREE.InstancedBufferAttribute(layerData.aColEmit, 4))
  geo.setAttribute('aStyle', new THREE.InstancedBufferAttribute(layerData.aStyle, 4))
  geo.setAttribute('aReveal', new THREE.InstancedBufferAttribute(layerData.aReveal, 4))
  geo.setAttribute('aShape', new THREE.InstancedBufferAttribute(layerData.aShape, 4))
  geo.setAttribute('aCurvature', new THREE.InstancedBufferAttribute(layerData.aCurvature, 3))

  const bs = layerData.boundingSphere || [0, 0, 0, 1]
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(bs[0], bs[1], bs[2]), bs[3])
  return geo
}

export function getCachedSanctuaryBinary(sanctuaryId) {
  return parsedCache.get(sanctuaryId) || null
}

export function loadSanctuaryBinary(sanctuaryId) {
  if (parsedCache.has(sanctuaryId)) {
    return Promise.resolve(parsedCache.get(sanctuaryId))
  }
  if (promiseCache.has(sanctuaryId)) {
    return promiseCache.get(sanctuaryId)
  }

  const url = `${resolveBaseUrl()}sanctuaries/${sanctuaryId}.bin`
  const p = fetch(url)
    .then((res) => {
      if (!res.ok) {
        throw new Error(`Failed to fetch sanctuary binary ${url} (${res.status})`)
      }
      return res.arrayBuffer()
    })
    .then((buf) => {
      const parsed = parseSanctuaryBinary(buf)
      parsedCache.set(sanctuaryId, parsed)
      return parsed
    })
    .catch((err) => {
      promiseCache.delete(sanctuaryId)
      throw err
    })

  promiseCache.set(sanctuaryId, p)
  return p
}

export function preloadAllSanctuaries() {
  return Promise.allSettled(BAKED_SANCTUARY_IDS.map((id) => loadSanctuaryBinary(id)))
}

export function useSanctuaryBinary(sanctuaryId) {
  const [data, setData] = useState(() => getCachedSanctuaryBinary(sanctuaryId))

  useEffect(() => {
    const cached = getCachedSanctuaryBinary(sanctuaryId)
    if (cached) {
      setData(cached)
      return
    }
    let cancelled = false
    loadSanctuaryBinary(sanctuaryId)
      .then((parsed) => {
        if (!cancelled) setData(parsed)
      })
      .catch((err) => {
        console.error(`[SanctuaryBinary] Failed loading "${sanctuaryId}":`, err)
      })
    return () => {
      cancelled = true
    }
  }, [sanctuaryId])

  return data
}
