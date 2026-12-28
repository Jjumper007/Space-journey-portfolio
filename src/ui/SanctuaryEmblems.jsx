import React from 'react'
import { parseSanctuaryMetricItems } from '../data/sanctuaryPageContent.js'

export const SANCTUARY_EMBLEM_IDS = Object.freeze([
  'origins',
  'tech',
  'python-ai',
  'aya',
  'data-science',
  'valenhack',
  'datahelper',
])

export const SANCTUARY_EMBLEM_META = Object.freeze({
  origins: Object.freeze({
    id: 'origins',
    motif: 'Orbital harmonic arc',
  }),
  tech: Object.freeze({
    id: 'tech',
    motif: 'Spatial 3D wireframe prism',
  }),
  'python-ai': Object.freeze({
    id: 'python-ai',
    motif: 'Neural constellation graph',
  }),
  aya: Object.freeze({
    id: 'aya',
    motif: 'Arbiter balance fulcrum and twin pans',
  }),
  'data-science': Object.freeze({
    id: 'data-science',
    motif: 'Topographic terrain and wind contours',
  }),
  valenhack: Object.freeze({
    id: 'valenhack',
    motif: 'Civic shortest-path route compass',
  }),
  datahelper: Object.freeze({
    id: 'datahelper',
    motif: 'Dual-plane Knowledge Graph and SQL grid',
  }),
})

const EMBLEM_SVG_PROPS = {
  viewBox: '0 0 36 36',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: '1.5',
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': 'true',
  focusable: 'false',
}

const STROKE_EFFECT = {
  vectorEffect: 'non-scaling-stroke',
}

function OriginsGeometry() {
  return (
    <>
      <path {...STROKE_EFFECT} d="M6.5 18A11.5 11.5 0 0 1 28.4 13" />
      <path {...STROKE_EFFECT} d="M29.5 18A11.5 11.5 0 0 1 7.6 23" />
      <path
        {...STROKE_EFFECT}
        d="M4.5 18C8.2 18 9.4 11.5 13 11.5C16.6 11.5 19.4 24.5 23 24.5C26.6 24.5 27.8 18 31.5 18"
      />
      <circle {...STROKE_EFFECT} cx="18" cy="18" r="2.2" />
    </>
  )
}

function TechGeometry() {
  return (
    <>
      <polygon {...STROKE_EFFECT} points="18,4.5 30,11.25 30,24.75 18,31.5 6,24.75 6,11.25" />
      <path {...STROKE_EFFECT} d="M6 11.25L18 18L30 11.25" />
      <path {...STROKE_EFFECT} d="M18 18V31.5" />
      <path {...STROKE_EFFECT} d="M18 4.5V12.2" opacity="0.55" />
    </>
  )
}

function PythonAiGeometry() {
  return (
    <>
      <circle {...STROKE_EFFECT} cx="18" cy="7" r="2.25" />
      <circle {...STROKE_EFFECT} cx="29" cy="17.5" r="2.25" />
      <circle {...STROKE_EFFECT} cx="19.5" cy="29" r="2.25" />
      <circle {...STROKE_EFFECT} cx="7" cy="19.5" r="2.25" />
      <circle {...STROKE_EFFECT} cx="17.5" cy="18" r="1.75" />
      <path {...STROKE_EFFECT} d="M19.6 8.6L27.3 15.9" />
      <path {...STROKE_EFFECT} d="M27.4 19.3L21 27.2" />
      <path {...STROKE_EFFECT} d="M17.5 27.8L8.9 20.9" />
      <path {...STROKE_EFFECT} d="M8.6 17.8L16.3 8.7" />
      <path {...STROKE_EFFECT} d="M17.9 9.3L17.6 16.2" />
      <path {...STROKE_EFFECT} d="M19.3 17.9L26.7 17.6" />
      <path {...STROKE_EFFECT} d="M15.8 18.4L9.2 19.3" />
    </>
  )
}

function AyaGeometry() {
  return (
    <>
      <path {...STROKE_EFFECT} d="M18 6V25" />
      <polygon {...STROKE_EFFECT} points="18,24.5 22.4,30.5 13.6,30.5" />
      <circle {...STROKE_EFFECT} cx="18" cy="10.5" r="1.8" />
      <path {...STROKE_EFFECT} d="M7.5 10.5H16.2" />
      <path {...STROKE_EFFECT} d="M19.8 10.5H28.5" />
      <path {...STROKE_EFFECT} d="M16.2 15.5H19.8" />
      <path {...STROKE_EFFECT} d="M16.2 19.5H19.8" />
      <path {...STROKE_EFFECT} d="M9.5 10.5L6.5 19.2" />
      <path {...STROKE_EFFECT} d="M9.5 10.5L12.5 19.2" />
      <path {...STROKE_EFFECT} d="M5.6 19.2A4.2 4.2 0 0 0 13.4 19.2Z" />
      <path {...STROKE_EFFECT} d="M26.5 10.5L23.5 19.2" />
      <path {...STROKE_EFFECT} d="M26.5 10.5L29.5 19.2" />
      <path {...STROKE_EFFECT} d="M22.6 19.2A4.2 4.2 0 0 0 30.4 19.2Z" />
    </>
  )
}

function DataHelperGeometry() {
  return (
    <>
      <circle {...STROKE_EFFECT} cx="18" cy="6.5" r="2" />
      <circle {...STROKE_EFFECT} cx="10.5" cy="13" r="2" />
      <circle {...STROKE_EFFECT} cx="25.5" cy="13" r="2" />
      <path {...STROKE_EFFECT} d="M16.4 7.9L12 11.7" />
      <path {...STROKE_EFFECT} d="M19.6 7.9L24 11.7" />
      <path {...STROKE_EFFECT} d="M12.5 13H23.5" />
      <path {...STROKE_EFFECT} d="M10.5 15V21.5" />
      <path {...STROKE_EFFECT} d="M25.5 15V21.5" />
      <polygon {...STROKE_EFFECT} points="18,18.5 30,24 18,29.5 6,24" />
      <path {...STROKE_EFFECT} d="M12 21.25L24 26.75" />
      <path {...STROKE_EFFECT} d="M24 21.25L12 26.75" />
    </>
  )
}

function ValenHackGeometry() {
  return (
    <>
      <polygon {...STROKE_EFFECT} points="18,4.5 31.5,18 18,31.5 4.5,18" />
      <circle {...STROKE_EFFECT} cx="10.5" cy="18" r="1.9" />
      <circle {...STROKE_EFFECT} cx="18" cy="12" r="1.9" />
      <circle {...STROKE_EFFECT} cx="25.5" cy="18" r="1.9" />
      <path {...STROKE_EFFECT} d="M12.1 16.7L16.4 13.3" />
      <path {...STROKE_EFFECT} d="M19.6 13.3L23.9 16.7" />
      <path {...STROKE_EFFECT} d="M18 19.5V26" opacity="0.6" />
      <circle {...STROKE_EFFECT} cx="18" cy="26" r="1.4" />
    </>
  )
}

function DataScienceGeometry() {
  return (
    <>
      <path {...STROKE_EFFECT} d="M4.5 27.5C10.5 24 14 21.5 18.5 21.5C23 21.5 26.5 24.5 31.5 27.5" />
      <path {...STROKE_EFFECT} d="M6.5 22.5C11.2 19 14.2 16 18.5 16C22.8 16 25.8 19 29.5 22.5" />
      <path {...STROKE_EFFECT} d="M10 17C13.2 13.8 15.6 11.5 18.5 11.5C21.4 11.5 23.8 13.8 27 17" />
      <path {...STROKE_EFFECT} d="M9 8.5H25.5" />
      <path {...STROKE_EFFECT} d="M22.8 5.8L25.5 8.5L22.8 11.2" />
    </>
  )
}

const EMBLEM_COMPONENTS = Object.freeze({
  origins: OriginsGeometry,
  tech: TechGeometry,
  'python-ai': PythonAiGeometry,
  aya: AyaGeometry,
  'data-science': DataScienceGeometry,
  valenhack: ValenHackGeometry,
  datahelper: DataHelperGeometry,
})

export function SanctuaryEmblem({ sanctuaryId = 'origins', className = '' }) {
  const resolvedId = EMBLEM_COMPONENTS[sanctuaryId] ? sanctuaryId : 'origins'
  const Geometry = EMBLEM_COMPONENTS[resolvedId]

  return (
    <svg
      {...EMBLEM_SVG_PROPS}
      data-emblem={resolvedId}
      className={`sanctuary-emblem sanctuary-emblem--${resolvedId} ${className}`.trim()}
    >
      <Geometry />
    </svg>
  )
}

export function SculpturalHeadline({
  segments,
  fallbackText,
  sanctuaryId,
  className = 'sanctuary-headline',
}) {
  if (!Array.isArray(segments) || segments.length === 0) {
    return <h1 className={className}>{fallbackText}</h1>
  }
  return (
    <h1 className={className}>
      {segments.map((seg, idx) => {
        if (seg.type === 'emblem') {
          return (
            <React.Fragment key={`emblem-${idx}`}>
              {idx > 0 ? ' ' : null}
              <span className="sanctuary-emblem-wrap" aria-hidden="true">
                <SanctuaryEmblem sanctuaryId={seg.sanctuaryId || sanctuaryId} />
              </span>
            </React.Fragment>
          )
        }
        const toneClass =
          seg.tone === 'quiet'
            ? 'sanctuary-headline-quiet'
            : 'sanctuary-headline-focal'
        return (
          <React.Fragment key={`seg-${idx}`}>
            {idx > 0 ? ' ' : null}
            <span className={toneClass}>{seg.text}</span>
          </React.Fragment>
        )
      })}
    </h1>
  )
}

export function SanctuaryMetricsList({ metricItems, metrics }) {
  const items =
    Array.isArray(metricItems) && metricItems.length > 0
      ? metricItems
      : parseSanctuaryMetricItems(metrics)
  if (items.length === 0) return null
  return (
    <ul className="sanctuary-metrics" aria-label="Key metrics">
      {items.map((item, idx) => (
        <li key={`${item}-${idx}`} className="sanctuary-metric-token">
          {idx > 0 && (
            <span className="sanctuary-metric-sep" aria-hidden="true">
              ·
            </span>
          )}
          <span>{item}</span>
        </li>
      ))}
    </ul>
  )
}
