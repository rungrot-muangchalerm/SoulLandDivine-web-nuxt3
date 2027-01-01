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
  const catalog = asset.endsWith('Res.xml')
  if (!catalog) setHeader(event, 'cache-control', 'public, max-age=31536000, immutable')
  setHeader(event, 'content-type', catalog ? 'application/xml' : 'application/zip')
  if (process.env.SLD_NGINX_SENDFILE === '1' && event.node.req.headers['x-sld-sendfile'] === '1') {
    setHeader(event, 'X-Accel-Redirect', `/_sld/lua/${asset}`)
    return ''
  }
  const data = await readFile(file).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') throw createError({ statusCode: 404 })
    throw error
  })
  setHeader(event, 'content-length', data.length)
  return data
})
