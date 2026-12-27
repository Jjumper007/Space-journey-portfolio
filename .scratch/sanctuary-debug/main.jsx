import React from 'react'
import { createRoot } from 'react-dom/client'
import '../../src/styles/tokens.css'
import './debug.css'
import SanctuaryDebugApp from './SanctuaryDebugApp.jsx'

createRoot(document.getElementById('root')).render(<SanctuaryDebugApp />)
