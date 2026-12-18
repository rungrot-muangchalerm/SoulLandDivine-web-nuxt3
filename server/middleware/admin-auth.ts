import { getRequestURL } from 'h3'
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
  const isAndroidAsset = event.method === 'GET' && pathname.startsWith('/api/game-assets/android/')
  if (!pathname.startsWith('/api/') || publicApiPaths.has(pathname) || isAndroidAsset) return

  await getAdminSession(event)
})
