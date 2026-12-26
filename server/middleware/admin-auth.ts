import { getRequestURL, setResponseStatus } from 'h3'
import { getAdminSession } from '../utils/admin-session'

const publicApiPaths = new Set([
  '/api/login',
  '/api/logout',
  '/api/set/searchChannel',
  '/api/client-config',
  '/api/client-diagnostics',
  '/api/client-update/manifest',
  '/api/client-update/download/windows',
  '/api/client-update/download/android',
])

export default defineEventHandler(async (event) => {
  const pathname = getRequestURL(event).pathname
  // Retired admin URLs must not fall through to login, the SPA or the legacy POST proxy.
  if (/^\/(?:api\/)?activit(?:y|ies)(?:\/|$)/i.test(pathname)) {
    setResponseStatus(event, 410)
    return 'Gone'
  }
  const isGameAsset = event.method === 'GET' && (pathname.startsWith('/api/game-assets/android/')
    || pathname.startsWith('/api/game-assets/lua/'))
  if (!pathname.startsWith('/api/') || publicApiPaths.has(pathname) || isGameAsset) return

  await getAdminSession(event)
})
