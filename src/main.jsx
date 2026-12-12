import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import { Analytics } from '@vercel/analytics/react'
import '@fontsource/gaegu/latin-400.css'
import '@fontsource/gaegu/latin-700.css'
import './styles.css'

createRoot(document.getElementById('root')).render(
  <>
    <App />
    <Analytics />
  </>
)
