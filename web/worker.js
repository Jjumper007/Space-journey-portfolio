// Zero-dependency Web Worker for off-main-thread Blood WASM compilation,
// procedural Brush Tip atlas / RG8 gradient / canvas weave / Stroke Cloud generation,
// and (in Ticket 04+) progressive zero-copy Sanctuary slab streaming.

const ABI_MAGIC = 0x5049474e
const ABI_VERSION = 2

const QUALITY_TIER_HIGH = 0
const QUALITY_TIER_LOW = 2

const ATLAS_BYTE_LEN = 8_388_608 // 2048 * 1024 * 4
const ATLAS_LOW_BYTE_LEN = 2_097_152 // 1024 * 512 * 4
const GRAD_BYTE_LEN = 1_048_576 // 1024 * 512 * 2 (RG8)
const GRAD_LOW_BYTE_LEN = 262_144 // 512 * 256 * 2 (RG8)
const WEAVE_BYTE_LEN = 1_048_576 // 512 * 512 * 4

const STRIP_VERTICES_FLOAT_LEN = 105 // 21 verts * 5 floats (6x2)
const STRIP_INDEX_COUNT = 72
const STRIP_LOD_VERTICES_FLOAT_LEN = 30 // 6 verts * 5 floats (2x1)
const STRIP_LOD_INDEX_COUNT = 12
const STROKE_FLOATS = 31
const STROKE_STRIDE_BYTES = 124
const BUFFER_PTRS_WORDS = 12
const MANIFEST_WORDS = 32

function copyWasmSlice(memory, ptr, byteLen) {
  return new Uint8Array(memory.buffer, ptr, byteLen).slice().buffer
}

async function handleInit(msg) {
  const wasmUrl = msg.wasmUrl || new URL('./painted_ignition.wasm', self.location.href).href
  const qualityTier = (msg.qualityTier >>> 0) <= QUALITY_TIER_LOW ? (msg.qualityTier >>> 0) : QUALITY_TIER_HIGH
  const initialStyleId = (msg.initialStyleId >>> 0) < 5 ? (msg.initialStyleId >>> 0) : 0

  const resp = await fetch(wasmUrl)
  if (!resp.ok) {
    throw new Error(`Worker failed to fetch painted_ignition.wasm (${resp.status})`)
  }
  const wasmBytes = await resp.arrayBuffer()
  const wasmModule = await WebAssembly.compile(wasmBytes)
  const instance = await WebAssembly.instantiate(wasmModule, {})
  const exports = instance.exports
  if (typeof exports.__wasm_call_ctors === 'function') {
    exports.__wasm_call_ctors()
  }

  const memory = exports.memory
  const engineBytes = exports.ignition_engine_bytes() >>> 0
  const manifestBytes = exports.ignition_manifest_bytes() >>> 0
  const ptrsBytes = exports.ignition_buffer_ptrs_bytes() >>> 0
  const stripLodVertsBytes = exports.ignition_strip_lod_verts_bytes() >>> 0
  const stripLodIndicesBytes = exports.ignition_strip_lod_indices_bytes() >>> 0
  const maxStrokes = exports.ignition_max_strokes() >>> 0
  const ribbonVertFloats = exports.ignition_thread_ribbon_vert_floats() >>> 0
  const ribbonIndexCount = exports.ignition_thread_ribbon_index_count() >>> 0

  const isLow = qualityTier === QUALITY_TIER_LOW
  const atlasAllocBytes = isLow ? ATLAS_LOW_BYTE_LEN : ATLAS_BYTE_LEN
  const gradAllocBytes = isLow ? GRAD_LOW_BYTE_LEN : GRAD_BYTE_LEN

  const alloc = (bytes) => {
    const ptr = exports.blood_alloc(bytes, 16) >>> 0
    if (ptr === 0) throw new Error(`Worker blood_alloc(${bytes}, 16) failed`)
    return ptr
  }

  const enginePtr = alloc(engineBytes)
  const manifestPtr = alloc(manifestBytes)
  const ptrsPtr = alloc(ptrsBytes)
  const atlasPtr = alloc(atlasAllocBytes)
  const gradPtr = alloc(gradAllocBytes)
  const weavePtr = alloc(WEAVE_BYTE_LEN)
  const stripVertsPtr = alloc(STRIP_VERTICES_FLOAT_LEN * 4)
  const stripIndicesPtr = alloc(160)
  const stripLodVertsPtr = alloc(stripLodVertsBytes)
  const stripLodIndicesPtr = alloc(Math.max(32, stripLodIndicesBytes))
  const strokesPtr = alloc(maxStrokes * STROKE_STRIDE_BYTES)
  const ribbonVertsPtr = alloc(ribbonVertFloats * 4)
  const ribbonIndicesPtr = alloc(ribbonIndexCount * 2)

  const ptrsView = new Uint32Array(memory.buffer, ptrsPtr, BUFFER_PTRS_WORDS)
  ptrsView[0] = atlasPtr
  ptrsView[1] = gradPtr
  ptrsView[2] = weavePtr
  ptrsView[3] = stripVertsPtr
  ptrsView[4] = stripIndicesPtr
  ptrsView[5] = stripLodVertsPtr
  ptrsView[6] = stripLodIndicesPtr
  ptrsView[7] = strokesPtr
  ptrsView[8] = 0
  ptrsView[9] = qualityTier
  ptrsView[10] = initialStyleId
  ptrsView[11] = 0

  const initOk = exports.ignition_init(
    enginePtr,
    manifestPtr,
    atlasPtr,
    atlasAllocBytes,
    gradPtr,
    gradAllocBytes,
    weavePtr,
    WEAVE_BYTE_LEN,
    stripVertsPtr,
    STRIP_VERTICES_FLOAT_LEN,
    stripIndicesPtr,
    STRIP_INDEX_COUNT,
    stripLodVertsPtr,
    STRIP_LOD_VERTICES_FLOAT_LEN,
    stripLodIndicesPtr,
    STRIP_LOD_INDEX_COUNT,
    strokesPtr,
    maxStrokes * STROKE_FLOATS,
    ptrsPtr
  ) >>> 0

  if (initOk === 0) {
    throw new Error('Worker ignition_init failed')
  }

  const ribbonOk = exports.ignition_build_thread_ribbon(
    enginePtr,
    ribbonVertsPtr,
    ribbonVertFloats,
    ribbonIndicesPtr,
    ribbonIndexCount
  ) >>> 0
  if (ribbonOk === 0) {
    throw new Error('Worker ignition_build_thread_ribbon failed')
  }

  const mU32 = new Uint32Array(memory.buffer, manifestPtr, MANIFEST_WORDS)
  const magic = mU32[0] >>> 0
  const version = mU32[1] >>> 0
  if (magic !== ABI_MAGIC || version !== ABI_VERSION) {
    throw new Error(`Worker invalid InitManifest: magic=0x${magic.toString(16)}, version=${version}`)
  }

  const atlasByteLen = mU32[5] >>> 0
  const gradByteLen = mU32[9] >>> 0
  const weaveByteLen = mU32[13] >>> 0
  const stripVertsByteLen = (mU32[15] >>> 0) * (mU32[16] >>> 0)
  const stripIndicesByteLen = (mU32[18] >>> 0) * 2
  const stripLodVertsByteLen = (mU32[20] >>> 0) * (mU32[16] >>> 0)
  const stripLodIndicesByteLen = (mU32[22] >>> 0) * 2
  const totalStrokeCount = mU32[24] >>> 0
  const strokeStrideBytes = mU32[25] >>> 0
  const registeredBatchCount = mU32[28] >>> 0
  const strokesByteLen = Math.max(STROKE_STRIDE_BYTES, totalStrokeCount * strokeStrideBytes)

  const staticSliceFirsts = new Uint32Array(registeredBatchCount)
  for (let i = 0; i < registeredBatchCount; i++) {
    staticSliceFirsts[i] = exports.ignition_registered_slice_first(enginePtr, i) >>> 0
  }

  const manifestBuffer = copyWasmSlice(memory, manifestPtr, manifestBytes)
  const engineBuffer = copyWasmSlice(memory, enginePtr, engineBytes)
  const atlasBuffer = copyWasmSlice(memory, atlasPtr, atlasByteLen)
  const gradBuffer = copyWasmSlice(memory, gradPtr, gradByteLen)
  const weaveBuffer = copyWasmSlice(memory, weavePtr, weaveByteLen)
  const stripVertsBuffer = copyWasmSlice(memory, stripVertsPtr, stripVertsByteLen)
  const stripIndicesBuffer = copyWasmSlice(memory, stripIndicesPtr, stripIndicesByteLen)
  const stripLodVertsBuffer = copyWasmSlice(memory, stripLodVertsPtr, stripLodVertsByteLen)
  const stripLodIndicesBuffer = copyWasmSlice(memory, stripLodIndicesPtr, stripLodIndicesByteLen)
  const strokesBuffer = copyWasmSlice(memory, strokesPtr, strokesByteLen)
  const ribbonVertsBuffer = copyWasmSlice(memory, ribbonVertsPtr, ribbonVertFloats * 4)
  const ribbonIndicesBuffer = copyWasmSlice(memory, ribbonIndicesPtr, ribbonIndexCount * 2)
  const staticSliceFirstsBuffer = staticSliceFirsts.buffer

  const transferList = [
    manifestBuffer,
    engineBuffer,
    atlasBuffer,
    gradBuffer,
    weaveBuffer,
    stripVertsBuffer,
    stripIndicesBuffer,
    stripLodVertsBuffer,
    stripLodIndicesBuffer,
    strokesBuffer,
    ribbonVertsBuffer,
    ribbonIndicesBuffer,
    staticSliceFirstsBuffer,
  ]

  const payload = {
    type: 'init-complete',
    wasmModule,
    wasmBytes: null,
    engineBytes,
    ribbonIndexCount,
    manifestBuffer,
    engineBuffer,
    atlasBuffer,
    gradBuffer,
    weaveBuffer,
    stripVertsBuffer,
    stripIndicesBuffer,
    stripLodVertsBuffer,
    stripLodIndicesBuffer,
    strokesBuffer,
    ribbonVertsBuffer,
    ribbonIndicesBuffer,
    staticSliceFirstsBuffer,
  }

  try {
    self.postMessage(payload, transferList)
  } catch {
    // Fallback for environments that disallow structured-cloning WebAssembly.Module
    payload.wasmModule = null
    payload.wasmBytes = wasmBytes
    transferList.push(wasmBytes)
    self.postMessage(payload, transferList)
  }
}

self.onmessage = async (event) => {
  const msg = event.data
  if (!msg || typeof msg.type !== 'string') return

  switch (msg.type) {
    case 'init':
      try {
        await handleInit(msg)
      } catch (err) {
        self.postMessage({
          type: 'init-error',
          message: err && err.message ? err.message : String(err),
        })
      }
      break
    // Ticket 04 will extend this Worker message channel with progressive Sanctuary slab streaming.
    default:
      break
  }
}
