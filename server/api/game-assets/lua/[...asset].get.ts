import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { getClientUpdateDirectory, isClientUpdatePlatform, isCurrentLuaAsset, readClientUpdateManifest } from '../../../utils/client-updates'

export default defineEventHandler(async event => {
  const asset = getRouterParam(event, 'asset', { decode: true })
  setHeader(event, 'cache-control', 'no-store')
  const platform = asset?.split('/', 1)[0]
  if (!asset || !isClientUpdatePlatform(platform)
    || !isCurrentLuaAsset(asset, await readClientUpdateManifest(event, platform))) {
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
