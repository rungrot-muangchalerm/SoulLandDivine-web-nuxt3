import type { FileHandle } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { pipeline } from 'node:stream/promises'
import type { ClientUpdatePlatform } from './client-updates'

// Serve one range. Ignore multipart and unknown ranges as a normal GET.
function byteRange(header: string, size: number) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header.trim())
  if (!match || (!match[1] && !match[2])) return
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]))
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1
  return { start, end }
}

export async function sendClientFile(req: IncomingMessage, res: ServerResponse, file: FileHandle, size: number, sha256: string, platform: ClientUpdatePlatform) {
  const tag = '"' + sha256 + '"'
  res.setHeader('ETag', tag)
  // Chromium allows parallel downloads when this header is absent. Explicitly
  // discourage splitting APKs, but still honor direct resume requests below.
  res.setHeader('Accept-Ranges', platform === 'android' ? 'none' : 'bytes')
  res.setHeader('Cache-Control', 'private, no-cache, no-transform')
  const validator = req.headers['if-none-match']
  if (validator === '*' || validator?.split(',').some(value => value.trim().replace(/^W\//, '') === tag)) {
    res.statusCode = 304
    res.end()
    return
  }
  const ifRange = req.headers['if-range']
  const range = req.method === 'GET' && (!ifRange || ifRange === tag)
    ? byteRange(req.headers.range ?? '', size) : undefined
  if (range && range.start > range.end) {
    res.statusCode = 416
    res.setHeader('Content-Range', 'bytes */' + size)
    res.setHeader('Content-Length', 0)
    res.end()
    return
  }
  const { start, end } = range ?? { start: 0, end: size - 1 }
  if (range) {
    res.statusCode = 206
    res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`)
  }
  res.setHeader('Content-Length', end - start + 1)
  if (req.method === 'HEAD' || res.destroyed) {
    res.end()
    return
  }
  try {
    await pipeline(file.createReadStream({ start, end }), res)
  } catch (error) {
    if (['ERR_STREAM_PREMATURE_CLOSE', 'ECONNRESET'].includes((error as NodeJS.ErrnoException).code ?? '')) return
    throw error
  }
}
