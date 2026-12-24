import { CLOUD_URL, login } from './cloud.js' // first: under every other use of fetch
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { seasonReset } from './seasonReset.js'

// Season restart (22 Dec 2026): every transaction and day before it is removed — here and in the cloud — before the app opens.
const SUPABASE_URL = CLOUD_URL, SUPABASE_KEY = "cloudflare"; // the database moved to Cloudflare (24 Dec 2026); the password is added by cloud.js

login().then(() => seasonReset(SUPABASE_URL, SUPABASE_KEY)).catch(() => { }).then(async () => {
  const { default: App } = await import('./App.jsx')
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
