import './quotaGate.js' // first: stops every request while the quota is used up
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { seasonReset } from './seasonReset.js'

// Season restart (22 Dec 2026): every transaction and day before it is removed — here and in the cloud — before the app opens.
const SUPABASE_URL = "https://lvqrylyxfwtslxchiots.supabase.co";
const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imx2cXJ5bHl4Znd0c2x4Y2hpb3RzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzk3MTI2MzAsImV4cCI6MjA5NTI4ODYzMH0.9_1tRNxna6FmiIru8fPbXpDv1njf12gC1EsITTfGzBg";

seasonReset(SUPABASE_URL, SUPABASE_KEY).catch(() => { }).then(async () => {
  const { default: App } = await import('./App.jsx')
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
