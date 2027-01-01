import { open } from 'node:fs/promises'
import { setHeader } from 'h3'
import { sendClientFile } from '../../../utils/send-client-file'
import {
  getClientUpdateArtifactPath,
  getClientUpdateFileName,
  isClientUpdatePlatform,
  readClientUpdateManifest,
} from '../../../utils/client-updates'

export default defineEventHandler(async (event) => {
  const platform = getRouterParam(event, 'platform')
  if (!isClientUpdatePlatform(platform)) {
    throw createError({ statusCode: 404, statusMessage: 'ไม่พบไฟล์อัปเดต' })
  }

  const manifest = await readClientUpdateManifest(event, platform)
  const artifactPath = getClientUpdateArtifactPath(event, platform)
  const file = await open(artifactPath, 'r').catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return null
    throw error
  })
  if (!file) {
    throw createError({ statusCode: 404, statusMessage: 'ไม่พบไฟล์อัปเดต' })
  }
  try {
    const info = await file.stat()
    if (!info.isFile() || info.size !== manifest.size) {
      throw createError({ statusCode: 409, statusMessage: 'ไฟล์อัปเดตเปลี่ยนหลังเผยแพร่ กรุณาเผยแพร่ manifest ใหม่' })
    }
    setHeader(event, 'content-type', platform === 'android' ? 'application/vnd.android.package-archive' : 'application/octet-stream')
    setHeader(event, 'content-disposition', `attachment; filename="${getClientUpdateFileName(platform)}"`)
    if (process.env.SLD_NGINX_SENDFILE === '1' && event.node.req.headers['x-sld-sendfile'] === '1') {
      setHeader(event, 'X-Accel-Redirect', `/_sld/download/${platform}/${getClientUpdateFileName(platform)}`)
      return ''
    }
    await sendClientFile(event.node.req, event.node.res, file, info.size, manifest.sha256, platform)
  } finally {
    await file.close()
  }
})
