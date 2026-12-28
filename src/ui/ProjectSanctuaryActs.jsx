import React, { useRef } from 'react'
import { AYA_ARBITER, DATAHELPER_GRAPH, VALENHACK_GRAPH } from '../data/portfolioData.js'
import {
  clampSanctuaryAct,
  formatAyaCaseReadout,
  formatDataHelperModeReadout,
  getNextGraphControlIndex,
  getProjectSanctuaryAct,
  getValenRouteHopLabels,
} from '../data/sanctuaryPageContent.js'
import { gameActions } from '../state/gameState.js'
import { SanctuaryMetricsList, SculpturalHeadline } from './SanctuaryEmblems.jsx'
import { IconArrowRight, IconChevronRight, IconExternal } from './UiIcons.jsx'

function ExternalProjectLink({ link }) {
  if (!link?.href) return null
  return (
    <a
      className="sanctuary-ext-link"
      href={link.href}
      target="_blank"
      rel="noopener noreferrer"
      data-sanctuary-interactive="true"
    >
      <span>GitHub</span>
      <IconExternal size={13} />
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  )
}

export function ProjectSanctuaryActs({
  node,
  actIndex = 0,
  selectedRouteId,
  selectedDataModeId,
  selectedAyaCaseId,
}) {
  const controlRefs = useRef([])
  const safeAct = clampSanctuaryAct(actIndex)
  const act = getProjectSanctuaryAct(node?.id, safeAct)
  if (!node || !act) return null

  const externalLink = node.externalLink || node.links?.[0] || null

  if (safeAct === 0) {
    return (
      <>
        <SculpturalHeadline
          className="sanctuary-headline"
          segments={act.headlineSegments}
          fallbackText={node.title}
          sanctuaryId={node.id}
        />
        <p className="sanctuary-subline">
          <span className="sanctuary-micro-label">{act.label}</span>
          <span className="meta-dot" aria-hidden="true">
            ·
          </span>
          <span className="sanctuary-subtitle">{act.subtitle}</span>
        </p>
        <p className="sanctuary-prose">{act.body}</p>
        <SanctuaryMetricsList metricItems={act.metricItems} metrics={act.metrics} />
        <ExternalProjectLink link={externalLink} />
      </>
    )
  }

  if (safeAct === 1) {
    const isValenHack = node.id === 'valenhack'
    const isAya = node.id === 'aya'
    const items = isValenHack
      ? VALENHACK_GRAPH.routes
      : isAya
        ? AYA_ARBITER.cases
        : DATAHELPER_GRAPH.modes
    const activeId = isValenHack
      ? selectedRouteId
      : isAya
        ? selectedAyaCaseId
        : selectedDataModeId
    const foundIdx = items.findIndex((item) => item.id === activeId)
    const selectedIdx = foundIdx >= 0 ? foundIdx : 0
    const activeItem = items[selectedIdx] || items[0]

    const selectItem = (itemId) => {
      if (isValenHack) {
        gameActions.selectValenRoute(itemId)
      } else if (isAya) {
        gameActions.selectAyaCase(itemId)
      } else {
        gameActions.selectDataHelperMode(itemId)
      }
    }

    const handleControlKeyDown = (event, idx) => {
      const nextIdx = getNextGraphControlIndex(idx, event.key, items.length)
      if (nextIdx !== null) {
        event.preventDefault()
        event.stopPropagation()
        const nextItem = items[nextIdx]
        if (nextItem) {
          selectItem(nextItem.id)
        }
        controlRefs.current[nextIdx]?.focus()
      }
    }

    const hopLabels = isValenHack ? getValenRouteHopLabels(activeItem) : []
    const hopCount = Math.max(0, hopLabels.length - 1)
    const tablistLabel = isValenHack
      ? 'ValenHack citizen routes'
      : isAya
        ? 'AYA Junction 2026 challenge PRs'
        : 'DataHelper retrieval modes'

    return (
      <>
        {act.lead && <h2 className="sanctuary-act-lead">{act.lead}</h2>}
        <p className="sanctuary-prose sanctuary-prose--compact">{act.body}</p>
        <div className="sanctuary-graph-controls" data-sanctuary-interactive="true">
          <div
            className="sanctuary-prompt-list sanctuary-prompt-list--graph"
            role="tablist"
            aria-orientation="vertical"
            aria-label={tablistLabel}
          >
            {items.map((item, idx) => {
              const isSelected = idx === selectedIdx
              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    controlRefs.current[idx] = el
                  }}
                  type="button"
                  role="tab"
                  id={`${node.id}-graph-tab-${idx}`}
                  aria-selected={isSelected}
                  aria-controls={`${node.id}-graph-readout`}
                  tabIndex={isSelected ? 0 : -1}
                  data-sanctuary-interactive="true"
                  className={`sanctuary-prompt-line${isSelected ? ' is-selected' : ''}`}
                  onMouseEnter={() => selectItem(item.id)}
                  onFocus={() => selectItem(item.id)}
                  onClick={() => selectItem(item.id)}
                  onKeyDown={(event) => handleControlKeyDown(event, idx)}
                >
                  <span className="sanctuary-prompt-indicator" aria-hidden="true">
                    <IconChevronRight size={13} />
                  </span>
                  <span className="sanctuary-prompt-text">{item.prompt}</span>
                </button>
              )
            })}
          </div>

          <div
            id={`${node.id}-graph-readout`}
            className="sanctuary-graph-readout"
            role="tabpanel"
            aria-labelledby={`${node.id}-graph-tab-${selectedIdx}`}
            aria-live="polite"
          >
            <p className="sanctuary-readout-hops">
              {isValenHack ? (
                <>
                  <span>{`${hopCount} verified hops`}</span>
                  <span className="meta-dot" aria-hidden="true">
                    ·
                  </span>
                  {hopLabels.map((label, hopIdx) => (
                    <React.Fragment key={`${activeItem.id}-${hopIdx}`}>
                      {hopIdx > 0 && (
                        <IconArrowRight size={11} className="sanctuary-readout-sep" />
                      )}
                      <span>{label}</span>
                    </React.Fragment>
                  ))}
                </>
              ) : isAya ? (
                formatAyaCaseReadout(activeItem)
              ) : (
                formatDataHelperModeReadout(activeItem)
              )}
            </p>
            {!isValenHack && activeItem?.summary && (
              <p className="sanctuary-readout-summary">{activeItem.summary}</p>
            )}
          </div>
        </div>
      </>
    )
  }

  return (
    <>
      {act.lead && <h2 className="sanctuary-act-lead">{act.lead}</h2>}
      <p className="sanctuary-prose">{act.body}</p>
      <SanctuaryMetricsList metricItems={act.metricItems} metrics={act.metrics} />
    </>
  )
}
