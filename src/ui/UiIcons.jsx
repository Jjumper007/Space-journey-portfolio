import React from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  Volume2,
  VolumeX,
} from 'lucide-react'

const BASE_PROPS = {
  strokeWidth: 1.65,
  'aria-hidden': true,
}

export function IconExternal({ size = 14, className = '' }) {
  return (
    <span className={`ui-icon ui-icon--external ${className}`.trim()} aria-hidden="true">
      <ArrowUpRight size={size} {...BASE_PROPS} />
    </span>
  )
}

export function IconArrowRight({ size = 14, className = '' }) {
  return (
    <span className={`ui-icon ui-icon--right ${className}`.trim()} aria-hidden="true">
      <ArrowRight size={size} {...BASE_PROPS} />
    </span>
  )
}

export function IconChevronRight({ size = 14, className = '' }) {
  return (
    <span className={`ui-icon ui-icon--chevron ${className}`.trim()} aria-hidden="true">
      <ChevronRight size={size} {...BASE_PROPS} />
    </span>
  )
}

export function IconSoundOn({ size = 14, strokeWidth = BASE_PROPS.strokeWidth, className = '' }) {
  return (
    <span className={`ui-icon ${className}`.trim()} aria-hidden="true">
      <Volume2 size={size} {...BASE_PROPS} strokeWidth={strokeWidth} />
    </span>
  )
}

export function IconSoundOff({ size = 14, strokeWidth = BASE_PROPS.strokeWidth, className = '' }) {
  return (
    <span className={`ui-icon ${className}`.trim()} aria-hidden="true">
      <VolumeX size={size} {...BASE_PROPS} strokeWidth={strokeWidth} />
    </span>
  )
}
