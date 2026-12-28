import React, { useEffect, useRef } from 'react'
import { CHAPTER_RAIL_STOPS } from '../state/scrollTimelineMath.js'
import { gameActions, useGameSelector, worldRef } from '../state/gameState.js'

const RAIL_FILL_EPSILON = 0.0002

export function formatChapterStopAriaLabel(stop) {
  if (!stop) return ''
  const num = typeof stop.numberLabel === 'string' ? stop.numberLabel : ''
  const title = typeof stop.title === 'string' ? stop.title : ''
  return `${num} ${title}`.trim()
}

export function computeRailFillScale(progress) {
  if (!Number.isFinite(progress)) return 0
  if (progress < 0) return 0
  if (progress > 1) return 1
  return progress
}

export function ChapterRail() {
  const activeChapterId = useGameSelector((s) => s.activeChapterId)
  const fillRef = useRef(null)

  useEffect(() => {
    if (typeof window === 'undefined') return undefined
    const fillEl = fillRef.current
    if (!fillEl) return undefined

    let rafId = 0
    let lastScale = -1

    const tick = () => {
      const p = computeRailFillScale(worldRef.timelineProgress)
      if (Math.abs(p - lastScale) > RAIL_FILL_EPSILON) {
        fillEl.style.transform = `scaleY(${p.toFixed(4)})`
        lastScale = p
      }
      rafId = window.requestAnimationFrame(tick)
    }

    rafId = window.requestAnimationFrame(tick)

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
    }
  }, [])

  return (
    <nav id="rail" className="chapter-rail" aria-label="Portfolio chapters">
      <div className="chapter-rail-track" aria-hidden="true">
        <i
          ref={fillRef}
          className="chapter-rail-fill"
          style={{ transform: 'scaleY(0)' }}
        />
      </div>

      <ol className="chapter-rail-list">
        {CHAPTER_RAIL_STOPS.map((stop) => {
          const isActive = activeChapterId === stop.id
          return (
            <li
              key={stop.id}
              className="chapter-rail-item"
              style={{ top: `${(stop.scrollProgress * 100).toFixed(3)}%` }}
            >
              <button
                type="button"
                className={`chapter-rail-stop${isActive ? ' is-active' : ''}`}
                aria-label={formatChapterStopAriaLabel(stop)}
                aria-current={isActive ? 'location' : undefined}
                data-chapter={stop.id}
                onClick={() => gameActions.scrollToChapter(stop.id, 0)}
              >
                <span className="chapter-rail-label">
                  <span className="chapter-rail-num">{stop.numberLabel}</span>
                  <span className="chapter-rail-title">{stop.title}</span>
                </span>
                <span className="chapter-rail-dot" aria-hidden="true" />
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
