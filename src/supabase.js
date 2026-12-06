import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

export const configured = Boolean(url && key)

// True while the page is hidden or being unloaded. On a reload Chrome fires pagehide while the page still
// reports itself visible, so pagehide sets a flag of its own (cleared if the page comes back from the bfcache).
let unloading = false
if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => { unloading = true })
  window.addEventListener('pageshow', () => { unloading = false })
}
export const pageLeaving = () => unloading || (typeof document !== 'undefined' && document.visibilityState === 'hidden')

// A request sent while the page is leaving (a pending delete committed as the reader goes) uses keepalive,
// so the browser finishes it after the page is gone. keepalive bodies are capped at 64 KB.
const fetchThatOutlivesThePage = (input, init = {}) => {
  const small = !init.body || (typeof init.body === 'string' && init.body.length < 60000)
  return fetch(input, pageLeaving() && small ? { ...init, keepalive: true } : init)
}

// The anon key is public by design; Row Level Security is what protects the data.
// PKCE: the magic link returns with ?code=..., which the client exchanges for a session.
export const supabase = createClient(url || 'https://placeholder.supabase.co', key || 'placeholder', {
  auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  global: { fetch: fetchThatOutlivesThePage },
})
