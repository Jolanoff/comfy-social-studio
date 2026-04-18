const backendBase = (import.meta.env.VITE_API_BASE_URL || '').trim()
const apiKey = (import.meta.env.VITE_API_KEY || '').trim()

function normalizeBase(url: string) {
  if (!url) {
    return `${window.location.protocol}//${window.location.hostname}:8000/api`
  }
  return url.endsWith('/api') ? url : `${url.replace(/\/$/, '')}/api`
}

export const API_BASE = normalizeBase(backendBase)
export const API_HEADERS: HeadersInit = apiKey ? { 'X-API-Key': apiKey } : {}
