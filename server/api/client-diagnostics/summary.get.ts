import { readdir, readFile, stat } from 'node:fs/promises'
import { resolve } from 'node:path'
import { getAdminSession } from '../../utils/admin-session'
import { MAX_BATCH_BYTES, summarizeDiagnostics } from '../../utils/client-diagnostics.mjs'

export default defineEventHandler(async event => {
  const session = await getAdminSession(event)
  if (session.authorization !== 'admin') throw createError({ statusCode: 403, statusMessage: 'Admin only' })
  setHeader(event, 'Cache-Control', 'no-store')
  const dir = resolve(process.env.CLIENT_DIAGNOSTICS_DIR || '.data/client-diagnostics')
  const entries = await readdir(dir, { withFileTypes: true }).catch((e: NodeJS.ErrnoException) => {
    if (e.code === 'ENOENT') return []
    throw e
  })
  const files = entries.filter(f => f.isFile() && /^\d{1,4}\.json$/.test(f.name) && Number(f.name.slice(0,-5)) < 4096).slice(0,4096)
  const batches = []
  for(let i=0;i<files.length;i+=32) {
    const rows = await Promise.all(files.slice(i,i+32).map(async f => {
      try {
        const path = resolve(dir,f.name)
        if ((await stat(path)).size > MAX_BATCH_BYTES+512) return null
        return JSON.parse(await readFile(path,'utf8'))
      } catch { return null }
    }))
    batches.push(...rows)
  }
  return summarizeDiagnostics(batches)
})