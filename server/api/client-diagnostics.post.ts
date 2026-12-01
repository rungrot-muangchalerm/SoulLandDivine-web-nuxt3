import { createHash, randomUUID } from 'node:crypto'
import { mkdir, rename, unlink, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { createError, defineEventHandler, getHeader, readRawBody, setResponseStatus } from 'h3'
import { MAX_BATCH_BYTES, validBatch } from '../utils/client-diagnostics.mjs'

const slots = 4096
let minute = -1
let requests = 0

export default defineEventHandler(async event => {
  const length = Number(getHeader(event, 'content-length'))
  if (!Number.isSafeInteger(length) || length < 1 || length > MAX_BATCH_BYTES) {
    throw createError({ statusCode: 413 })
  }
  if (getHeader(event, 'content-type')?.split(';')[0].trim() !== 'application/json' ||
      getHeader(event, 'content-encoding')) {
    throw createError({ statusCode: 415 })
  }

  const currentMinute = Math.floor(Date.now() / 60000)
  if (minute !== currentMinute) {
    minute = currentMinute
    requests = 0
  }
  if (++requests > 120) throw createError({ statusCode: 429 })

  const body = await readRawBody(event, false)
  let batch
  try {
    if (!body || body.length !== length) throw new Error()
    batch = JSON.parse(body.toString('utf8'))
  } catch {
    throw createError({ statusCode: 400 })
  }
  if (!validBatch(batch)) throw createError({ statusCode: 400 })

  const dir = resolve(process.env.CLIENT_DIAGNOSTICS_DIR || '.data/client-diagnostics')
  const slot = createHash('sha256').update(batch.id).digest().readUInt32BE() % slots
  const pending = resolve(dir, randomUUID() + '.tmp')
  await mkdir(dir, { recursive: true, mode: 0o700 })
  try {
    await writeFile(pending, JSON.stringify({ receivedAt: new Date().toISOString(), ...batch }), { flag: 'wx', mode: 0o600 })
    await rename(pending, resolve(dir, slot + '.json'))
  } finally {
    await unlink(pending).catch(() => {})
  }
  setResponseStatus(event, 204)
  return null
})
