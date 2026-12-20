import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { getClientUpdateDirectory } from '../../../utils/client-updates'

export default defineEventHandler(async event => {
  const asset = getRouterParam(event, 'asset', { decode: true })
  setHeader(event, 'cache-control', 'no-store')
  if (!asset || !/^\d+\.\d+\.\d+\/(?:Res\.xml|Assets_\d+\.\d+\.\d+\/lua\.zip)$/.test(asset)) {
    throw createError({ statusCode: 404 })
  }
  const file = join(getClientUpdateDirectory(event), 'hot-update', 'lua', asset)
  const data = await readFile(file).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') throw createError({ statusCode: 404 })
    throw error
  })
  const catalog = asset.endsWith('Res.xml')
  if (!catalog) setHeader(event, 'cache-control', 'public, max-age=31536000, immutable')
  setHeader(event, 'content-type', catalog ? 'application/xml' : 'application/zip')
  setHeader(event, 'content-length', data.length)
  return data
})
