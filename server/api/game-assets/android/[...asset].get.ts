import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import { getRouterParam, sendStream, setHeader } from 'h3'
import { getClientUpdateDirectory } from '../../../utils/client-updates'

const publicAssetRoot = 'https://soul-land-advent-of-the-gods.aoatheallrandom.com/api/game-assets/android/'
const resourceFile = /^Assets_\d+\.\d+\.\d+\/(?:[a-f0-9]{32}\.ab|Sound\/[\w -]+\.(?:acf|acb|awb)|Video\/[\w -]+\.(?:usm|mp4))$/i

export default defineEventHandler(async (event) => {
  const asset = getRouterParam(event, 'asset', { decode: true })
  if (asset === 'route.txt') {
    setHeader(event, 'cache-control', 'no-store')
    return {
      resAddr: publicAssetRoot,
      resAddr2: publicAssetRoot,
      serverListAddr: publicAssetRoot,
      serverListAddr2: publicAssetRoot,
      review: '0',
      log: '0',
    }
  }

  const isCatalog = asset === 'Res.xml' || asset === 'ServerList.xml'
  if (!asset || (!isCatalog && !resourceFile.test(asset))) throw createError({ statusCode: 404 })

  const file = join(getClientUpdateDirectory(event), 'hot-update', 'android', asset)
  const info = await stat(file).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return null
    throw error
  })
  if (!info?.isFile()) throw createError({ statusCode: 404 })

  setHeader(event, 'content-type', isCatalog ? 'application/xml' : 'application/octet-stream')
  setHeader(event, 'content-length', info.size)
  setHeader(event, 'cache-control', isCatalog ? 'no-store' : 'public, max-age=31536000, immutable')
  return sendStream(event, createReadStream(file))
})
