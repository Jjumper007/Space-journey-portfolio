import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import * as THREE from 'three'
import { AYA_ARBITER, DATAHELPER_GRAPH, PALETTE, VALENHACK_GRAPH } from '../../src/data/portfolioData.js'
import { worldRef } from '../../src/state/gameState.js'
import {
  PAINT_STYLES,
  PAINT_STYLE_IDS,
  paintStyleActions,
  usePaintStyle,
} from '../../src/paint/paintStyleStore.js'
import { SanctuaryDebugScene } from './SanctuaryDebugScene.jsx'
import {
  DEFAULT_ROW_SPACING,
  buildSanctuaryRow,
  getOverviewCameraFraming,
} from './sanctuaryRowLayout.js'
import { RECOMMENDED_SANCTUARY_STYLES } from './sanctuaries/BlenderSanctuaries.jsx'

export default function SanctuaryDebugApp() {
  const { styleId, activeSanctuaryId, inkContours } = usePaintStyle()

  const [spacing, setSpacing] = useState(DEFAULT_ROW_SPACING)
  const [selectedId, setSelectedId] = useState('all')
  const [paletteMode, setPaletteMode] = useState('auto')
  const [useBlenderVersion, setUseBlenderVersion] = useState(true)
  const [perSanctuaryStyle, setPerSanctuaryStyle] = useState(true)
  const [awakening, setAwakening] = useState(1.0)
  const [paused, setPaused] = useState(false)
  const [fogEnabled, setFogEnabled] = useState(false)
  const [showGrid, setShowGrid] = useState(true)
  const [showLabels, setShowLabels] = useState(true)
  const [showCushions, setShowCushions] = useState(false)
  const [showProjectGraphs, setShowProjectGraphs] = useState(true)
  const [showWaveSea, setShowWaveSea] = useState(false)
  const [ayaCaseId, setAyaCaseId] = useState(AYA_ARBITER.cases[0].id)
  const [valenRouteId, setValenRouteId] = useState(VALENHACK_GRAPH.routes[0].id)
  const [dataHelperModeId, setDataHelperModeId] = useState(DATAHELPER_GRAPH.modes[0].id)
  const [panelOpen, setPanelOpen] = useState(false)
  const [uiHidden, setUiHidden] = useState(false)

  const replayStateRef = useRef({ active: false, progress: 1 })
  const [goalNonce, setGoalNonce] = useState(0)

  const rowNodes = useMemo(() => buildSanctuaryRow(spacing), [spacing])

  const cameraGoal = useMemo(() => {
    if (selectedId === 'all') {
      return { ...getOverviewCameraFraming(spacing, rowNodes.length), nonce: goalNonce }
    }
    const found = rowNodes.find((n) => n.id === selectedId)
    if (!found) {
      return { ...getOverviewCameraFraming(spacing, rowNodes.length), nonce: goalNonce }
    }
    return {
      cameraPos: found.inspectCameraPos,
      target: found.inspectTarget,
      nonce: goalNonce,
    }
  }, [selectedId, spacing, rowNodes, goalNonce])

  const initialCamera = useMemo(() => getOverviewCameraFraming(DEFAULT_ROW_SPACING), [])

  const focusTarget = useCallback(
    (id) => {
      setSelectedId(id)
      setGoalNonce((n) => n + 1)
      if (perSanctuaryStyle && id !== 'all' && RECOMMENDED_SANCTUARY_STYLES[id]) {
        paintStyleActions.setPaintStyle(RECOMMENDED_SANCTUARY_STYLES[id])
      }
    },
    [perSanctuaryStyle]
  )

  const replayPaintFront = useCallback(() => {
    setAwakening(1.0)
    replayStateRef.current = { active: true, progress: 0 }
  }, [])

  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = e.target?.tagName?.toLowerCase()
      if (tag === 'input' || tag === 'select' || tag === 'textarea') return

      if (e.key === '0' || e.key === 'r' || e.key === 'R') {
        focusTarget('all')
      } else if (e.key >= '1' && e.key <= '7') {
        const idx = Number(e.key) - 1
        if (rowNodes[idx]) focusTarget(rowNodes[idx].id)
      } else if (e.key === 'h' || e.key === 'H') {
        setUiHidden((v) => !v)
      } else if (e.key === 'g' || e.key === 'G') {
        setShowGrid((v) => !v)
      } else if (e.key === 'p' || e.key === 'P') {
        setPaused((v) => !v)
      } else if (e.key === 'b' || e.key === 'B') {
        setUseBlenderVersion((v) => !v)
      } else if (e.key === '[') {
        setPerSanctuaryStyle(false)
        paintStyleActions.cyclePaintStyle(-1)
      } else if (e.key === ']') {
        setPerSanctuaryStyle(false)
        paintStyleActions.cyclePaintStyle(1)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [focusTarget, rowNodes])

  const paletteLockId = paletteMode === 'auto' ? null : paletteMode

  return (
    <div className="sdebug-root">
      <Canvas
        dpr={[1, 2]}
        gl={{
          antialias: false,
          powerPreference: 'high-performance',
          toneMapping: THREE.NoToneMapping,
        }}
        camera={{
          position: initialCamera.cameraPos,
          fov: 46,
          near: 0.2,
          far: 2400,
        }}
      >
        <color attach="background" args={[PALETTE.voidBg]} />
        <Suspense fallback={null}>
          <SanctuaryDebugScene
            rowNodes={rowNodes}
            spacing={spacing}
            selectedId={selectedId}
            cameraGoal={cameraGoal}
            paletteLockId={paletteLockId}
            paused={paused}
            awakening={awakening}
            replayStateRef={replayStateRef}
            fogEnabled={fogEnabled}
            showGrid={showGrid}
            showLabels={showLabels}
            showCushions={showCushions}
            showProjectGraphs={showProjectGraphs}
            showWaveSea={showWaveSea}
            ayaCaseId={ayaCaseId}
            valenRouteId={valenRouteId}
            dataHelperModeId={dataHelperModeId}
            useBlenderVersion={useBlenderVersion}
            perSanctuaryStyle={perSanctuaryStyle}
            onSelectSanctuary={focusTarget}
          />
        </Suspense>
      </Canvas>

      {uiHidden ? (
        <button
          type="button"
          className="sdebug-ui-restore"
          onClick={() => setUiHidden(false)}
        >
          Show Debug UI [H]
        </button>
      ) : (
        <>
          <header className="sdebug-topbar">
            <nav className="sdebug-pill-bar" aria-label="Sanctuary Row Navigation">
              <span className="sdebug-brand">
                <span className="sdebug-dot" />
                Sanctuary Debug
              </span>

              <button
                type="button"
                className={`sdebug-nav-btn ${selectedId === 'all' ? 'is-active' : ''}`}
                onClick={() => focusTarget('all')}
              >
                <span className="sdebug-nav-idx">0</span>
                <span>All Row</span>
              </button>

              {rowNodes.map((node) => (
                <button
                  key={node.id}
                  type="button"
                  className={`sdebug-nav-btn ${selectedId === node.id ? 'is-active' : ''}`}
                  onClick={() => focusTarget(node.id)}
                >
                  <span
                    className="sdebug-nav-swatch"
                    style={{ background: node.accentColor }}
                  />
                  <span className="sdebug-nav-idx">{node.rowIndex + 1}</span>
                  <span>{node.title}</span>
                </button>
              ))}
            </nav>

            <div className="sdebug-pill-bar">
              <button
                type="button"
                className={`sdebug-nav-btn ${useBlenderVersion ? 'is-active' : ''}`}
                onClick={() => setUseBlenderVersion((v) => !v)}
                title="Toggle Blender Improved vs Original Baseline [B]"
              >
                {useBlenderVersion ? 'Blender v2 [B]' : 'Baseline [B]'}
              </button>
              <button
                type="button"
                className={`sdebug-nav-btn ${paused ? 'is-active' : ''}`}
                onClick={() => setPaused((v) => !v)}
              >
                {paused ? 'Resume [P]' : 'Pause [P]'}
              </button>
              <button
                type="button"
                className={`sdebug-nav-btn ${panelOpen ? 'is-active' : ''}`}
                onClick={() => setPanelOpen((v) => !v)}
              >
                {panelOpen ? 'Hide Inspector' : 'Inspector'}
              </button>
              <button
                type="button"
                className="sdebug-nav-btn"
                onClick={() => setUiHidden(true)}
                title="Clean Canvas [H]"
              >
                Clean [H]
              </button>
            </div>
          </header>

          {panelOpen && (
            <aside className="sdebug-panel" aria-label="Sanctuary Prototype Inspector">
              <div className="sdebug-section">
                <div className="sdebug-label-row">
                  <span>Paint Style</span>
                  <span className="sdebug-value">
                    {perSanctuaryStyle
                      ? `Per-Sanctuary (${PAINT_STYLES[styleId]?.shortLabel})`
                      : PAINT_STYLES[styleId]?.label}
                  </span>
                </div>
                <div className="sdebug-style-grid">
                  <button
                    type="button"
                    className={`sdebug-chip ${perSanctuaryStyle ? 'is-active' : ''}`}
                    onClick={() => {
                      const next = !perSanctuaryStyle
                      setPerSanctuaryStyle(next)
                      if (next && selectedId !== 'all' && RECOMMENDED_SANCTUARY_STYLES[selectedId]) {
                        paintStyleActions.setPaintStyle(RECOMMENDED_SANCTUARY_STYLES[selectedId])
                      }
                    }}
                  >
                    <span>Auto Best</span>
                  </button>
                  {PAINT_STYLE_IDS.map((id) => (
                    <button
                      key={id}
                      type="button"
                      className={`sdebug-chip ${!perSanctuaryStyle && styleId === id ? 'is-active' : ''}`}
                      onClick={() => {
                        setPerSanctuaryStyle(false)
                        paintStyleActions.setPaintStyle(id)
                      }}
                    >
                      <span className="paint-swatch" data-style={id} />
                      <span>{PAINT_STYLES[id].shortLabel}</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    className={`sdebug-chip ${inkContours ? 'is-active' : ''}`}
                    onClick={() => paintStyleActions.setInkContours(!inkContours)}
                  >
                    <span>Ink Outlines</span>
                  </button>
                </div>
              </div>

              <div className="sdebug-section">
                <div className="sdebug-label-row">
                  <span>Atmosphere Palette</span>
                  <span className="sdebug-value">
                    {paletteMode === 'auto' ? `Auto (${activeSanctuaryId})` : paletteMode}
                  </span>
                </div>
                <select
                  id="sdebug-palette-mode"
                  name="paletteMode"
                  className="sdebug-select"
                  value={paletteMode}
                  onChange={(e) => setPaletteMode(e.target.value)}
                >
                  <option value="auto">Auto (Nearest Sanctuary)</option>
                  {rowNodes.map((n) => (
                    <option key={n.id} value={n.id}>
                      Lock: {n.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sdebug-section">
                <div className="sdebug-label-row">
                  <span>Awakening / Underpainting</span>
                  <span className="sdebug-value">{Math.round(awakening * 100)}%</span>
                </div>
                <input
                  id="sdebug-awakening"
                  name="awakening"
                  type="range"
                  className="sdebug-slider"
                  min="0"
                  max="1"
                  step="0.01"
                  value={awakening}
                  onChange={(e) => {
                    replayStateRef.current.active = false
                    setAwakening(Number(e.target.value))
                  }}
                />
                <div className="sdebug-action-row">
                  <button
                    type="button"
                    className="sdebug-btn"
                    onClick={() => {
                      replayStateRef.current.active = false
                      setAwakening(0)
                    }}
                  >
                    Underpaint
                  </button>
                  <button type="button" className="sdebug-btn" onClick={replayPaintFront}>
                    Replay Front
                  </button>
                </div>
              </div>

              <div className="sdebug-section">
                <div className="sdebug-label-row">
                  <span>Row Spacing</span>
                  <span className="sdebug-value">{spacing}u</span>
                </div>
                <input
                  id="sdebug-spacing"
                  name="spacing"
                  type="range"
                  className="sdebug-slider"
                  min="48"
                  max="140"
                  step="4"
                  value={spacing}
                  onChange={(e) => setSpacing(Number(e.target.value))}
                />
              </div>

              <div className="sdebug-section">
                <div className="sdebug-label-row">
                  <span>Scene Layers</span>
                </div>
                <div className="sdebug-toggle-list">
                  <button
                    type="button"
                    className={`sdebug-chip ${showGrid ? 'is-active' : ''}`}
                    onClick={() => setShowGrid((v) => !v)}
                  >
                    Grid & Rings
                  </button>
                  <button
                    type="button"
                    className={`sdebug-chip ${showLabels ? 'is-active' : ''}`}
                    onClick={() => setShowLabels((v) => !v)}
                  >
                    3D Labels
                  </button>
                  <button
                    type="button"
                    className={`sdebug-chip ${showProjectGraphs ? 'is-active' : ''}`}
                    onClick={() => setShowProjectGraphs((v) => !v)}
                  >
                    Project Graphs
                  </button>
                  <button
                    type="button"
                    className={`sdebug-chip ${showWaveSea ? 'is-active' : ''}`}
                    onClick={() => setShowWaveSea((v) => !v)}
                  >
                    Wave Sea
                  </button>
                  <button
                    type="button"
                    className={`sdebug-chip ${showCushions ? 'is-active' : ''}`}
                    onClick={() => setShowCushions((v) => !v)}
                  >
                    Cushions
                  </button>
                  <button
                    type="button"
                    className={`sdebug-chip ${fogEnabled ? 'is-active' : ''}`}
                    onClick={() => setFogEnabled((v) => !v)}
                  >
                    Scene Fog
                  </button>
                </div>
              </div>

              <div className="sdebug-section">
                <div className="sdebug-label-row">
                  <span>AYA Arbiter PR (Junction 2026)</span>
                </div>
                <select
                  id="sdebug-aya-case"
                  name="ayaCase"
                  className="sdebug-select"
                  value={ayaCaseId}
                  onChange={(e) => {
                    const nextId = e.target.value
                    setAyaCaseId(nextId)
                    worldRef.selectedAyaCaseId = nextId
                  }}
                  aria-label="AYA Arbiter Case"
                >
                  {AYA_ARBITER.cases.map((c) => (
                    <option key={c.id} value={c.id}>
                      AYA: {c.prompt} ({c.tiltDeg}°)
                    </option>
                  ))}
                </select>
              </div>

              {showProjectGraphs && (
                <div className="sdebug-section">
                  <div className="sdebug-label-row">
                    <span>Project Graph States</span>
                  </div>
                  <select
                    id="sdebug-datahelper-mode"
                    name="dataHelperMode"
                    className="sdebug-select"
                    value={dataHelperModeId}
                    onChange={(e) => setDataHelperModeId(e.target.value)}
                    aria-label="DataHelper Mode"
                  >
                    {DATAHELPER_GRAPH.modes.map((m) => (
                      <option key={m.id} value={m.id}>
                        DataHelper: {m.id}
                      </option>
                    ))}
                  </select>
                  <select
                    id="sdebug-valenhack-route"
                    name="valenRoute"
                    className="sdebug-select"
                    value={valenRouteId}
                    onChange={(e) => setValenRouteId(e.target.value)}
                    aria-label="ValenHack Route"
                  >
                    {VALENHACK_GRAPH.routes.map((r) => (
                      <option key={r.id} value={r.id}>
                        ValenHack: {r.id}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </aside>
          )}

          <div className="sdebug-footer-hint">
            <span className="sdebug-hint-item">
              <span className="ui-kbd">LMB</span> Orbit
            </span>
            <span className="sdebug-hint-item">
              <span className="ui-kbd">RMB</span> Pan
            </span>
            <span className="sdebug-hint-item">
              <span className="ui-kbd">Scroll</span> Zoom
            </span>
            <span className="sdebug-hint-item">
              <span className="ui-kbd">1-7</span> Focus
            </span>
            <span className="sdebug-hint-item">
              <span className="ui-kbd">0</span> Row
            </span>
            <span className="sdebug-hint-item">
              <span className="ui-kbd">[ ]</span> Style
            </span>
          </div>
        </>
      )}
    </div>
  )
}
