const backendBase = (import.meta.env.VITE_API_BASE_URL || '').trim()
const apiKey = (import.meta.env.VITE_API_KEY || '').trim()

function normalizeBase(url: string) {
  if (!url) {
    const current = window.location
    const backendPort = current.port === '4173' ? '8000' : current.port || '8000'
    return `${current.protocol}//${current.hostname}:${backendPort}/api`
  }
  return url.endsWith('/api') ? url : `${url.replace(/\/$/, '')}/api`
}

export const API_BASE = normalizeBase(backendBase)
export const API_HEADERS: HeadersInit = apiKey ? { 'X-API-Key': apiKey } : {}
