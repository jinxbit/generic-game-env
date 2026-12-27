import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './keepPage.ts'
import { App } from './App.tsx'
import './lab.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
