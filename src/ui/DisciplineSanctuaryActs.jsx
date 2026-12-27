import React, { useRef } from 'react'
import {
  COMPANION_ROBOT_PROMPTS,
  clampSanctuaryAct,
  getDisciplineSanctuaryAct,
  getNextRobotPromptIndex,
} from '../data/sanctuaryPageContent.js'
import { gameActions } from '../state/gameState.js'
import { SanctuaryMetricsList, SculpturalHeadline } from './SanctuaryEmblems.jsx'
import { IconChevronRight } from './UiIcons.jsx'

export function DisciplineSanctuaryActs({
  node,
  actIndex = 0,
  robotQuestionIdx = 0,
}) {
  const promptRefs = useRef([])
  const safeAct = clampSanctuaryAct(actIndex)
  const act = getDisciplineSanctuaryAct(node?.id, safeAct)
  if (!node || !act) return null

  if (safeAct === 0) {
    return (
      <>
        <SculpturalHeadline
          className="sanctuary-headline"
          segments={act.headlineSegments}
          fallbackText={act.headline}
          sanctuaryId={node.id}
        />
        <p className="sanctuary-subline">
          <span className="sanctuary-micro-label">{node.title}</span>
          <span className="meta-dot" aria-hidden="true">
            ·
          </span>
          <span className="sanctuary-subtitle">{act.subtitle}</span>
        </p>
      </>
    )
  }

  if (safeAct === 1) {
    return (
      <>
        {act.lead && <h2 className="sanctuary-act-lead">{act.lead}</h2>}
        <p className="sanctuary-prose">{act.body}</p>
        <SanctuaryMetricsList metricItems={act.metricItems} metrics={act.metrics} />
      </>
    )
  }

  if (node.id === 'python-ai') {
    const promptCount = COMPANION_ROBOT_PROMPTS.length
    const safeRobotIdx = Math.max(
      0,
      Math.min(promptCount - 1, Math.round(robotQuestionIdx || 0))
    )
    const activeQa = COMPANION_ROBOT_PROMPTS[safeRobotIdx] || COMPANION_ROBOT_PROMPTS[0]

    const handlePromptKeyDown = (event, idx) => {
      const nextIdx = getNextRobotPromptIndex(idx, event.key, promptCount)
      if (nextIdx !== null) {
        event.preventDefault()
        event.stopPropagation()
        gameActions.selectRobotQuestion(nextIdx)
        promptRefs.current[nextIdx]?.focus()
      }
    }

    return (
      <>
        {act.lead && <h2 className="sanctuary-act-lead">{act.lead}</h2>}
        <div className="sanctuary-dialogue" data-sanctuary-interactive="true">
          <div
            className="sanctuary-prompt-list"
            role="tablist"
            aria-orientation="vertical"
            aria-label="Companion Robot prompts"
          >
            {COMPANION_ROBOT_PROMPTS.map((qa, idx) => {
              const isSelected = idx === safeRobotIdx
              return (
                <button
                  key={qa.q}
                  ref={(el) => {
                    promptRefs.current[idx] = el
                  }}
                  type="button"
                  role="tab"
                  id={`robot-tab-${idx}`}
                  aria-selected={isSelected}
                  aria-controls="robot-answer-panel"
                  tabIndex={isSelected ? 0 : -1}
                  data-sanctuary-interactive="true"
                  className={`sanctuary-prompt-line${isSelected ? ' is-selected' : ''}`}
                  onClick={() => gameActions.selectRobotQuestion(idx)}
                  onKeyDown={(event) => handlePromptKeyDown(event, idx)}
                >
                  <span className="sanctuary-prompt-indicator" aria-hidden="true">
                    <IconChevronRight size={13} />
                  </span>
                  <span className="sanctuary-prompt-text">{qa.q}</span>
                </button>
              )
            })}
          </div>

          <div
            id="robot-answer-panel"
            className="sanctuary-dialogue-answer"
            role="tabpanel"
            aria-labelledby={`robot-tab-${safeRobotIdx}`}
            aria-live="polite"
          >
            <p className="sanctuary-prose sanctuary-prose--answer">{activeQa?.a}</p>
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
