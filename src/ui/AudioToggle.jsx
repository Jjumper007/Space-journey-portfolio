import React from 'react'
import { gameActions, useGameState } from '../state/gameState.js'
import { IconSoundOff, IconSoundOn } from './UiIcons.jsx'

export function AudioToggle() {
  const { audioEnabled } = useGameState()

  return (
    <button
      type="button"
      className="audio-toggle"
      onClick={() => gameActions.toggleAudio()}
      aria-pressed={audioEnabled}
      aria-label={audioEnabled ? 'Mute sound' : 'Unmute sound'}
      title={audioEnabled ? 'Mute sound (M)' : 'Unmute sound (M)'}
    >
      {audioEnabled ? (
        <IconSoundOn size={18} strokeWidth={1.35} />
      ) : (
        <IconSoundOff size={18} strokeWidth={1.35} />
      )}
    </button>
  )
}
