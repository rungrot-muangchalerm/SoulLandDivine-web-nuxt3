import { createHash, randomUUID } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises'
import { isAbsolute, join, resolve } from 'node:path'
import type { H3Event } from 'h3'

export const clientUpdatePlatforms = ['windows', 'android'] as const
export type ClientUpdatePlatform = typeof clientUpdatePlatforms[number]

export interface ClientUpdateManifest {
  platform: ClientUpdatePlatform
  version: string
  minimumVersion: string
  androidVersionCode?: number
  releaseNotes: string
  noticeVersion?: string
  fileName: string
  sha256: string
  size: number
  publishedAt: string
}

const artifactNames: Record<ClientUpdatePlatform, string> = {
  windows: 'SoulLandDivine-Setup.exe',
  android: 'SoulLandDivine.apk',
}

export function isClientUpdatePlatform(value: unknown): value is ClientUpdatePlatform {
  return typeof value === 'string' && clientUpdatePlatforms.includes(value as ClientUpdatePlatform)
}

export function getClientUpdateDirectory(event: H3Event) {
  const configuredDirectory = useRuntimeConfig(event).clientUpdateDir
  if (typeof configuredDirectory !== 'string' || configuredDirectory.trim() === '') {
    throw createError({ statusCode: 500, statusMessage: 'CLIENT_UPDATE_DIR ยังไม่ได้ตั้งค่า' })
  }
  return isAbsolute(configuredDirectory)
    ? configuredDirectory
    : resolve(process.cwd(), configuredDirectory)
}

export function getClientUpdateArtifactPath(event: H3Event, platform: ClientUpdatePlatform) {
  return join(getClientUpdateDirectory(event), platform, artifactNames[platform])
}

function isVersion(value: unknown): value is string {
  return typeof value === 'string' && /^\d+(?:\.\d+){2}$/.test(value)
}

function compareVersions(first: string, second: string) {
  const firstParts = first.split('.').map(Number)
  const secondParts = second.split('.').map(Number)
  for (let index = 0; index < Math.max(firstParts.length, secondParts.length); index++) {
    const difference = (firstParts[index] || 0) - (secondParts[index] || 0)
    if (difference !== 0) return difference
  }
  return 0
}

export function isCurrentLuaAsset(asset: string, manifest: Pick<ClientUpdateManifest, 'platform' | 'version'>) {
  const match = /^(android|windows)\/(\d+\.\d+\.\d+)\/(?:Res\.xml|Assets_(\d+\.\d+\.\d+)\/lua\.zip)$/.exec(asset)
  if (!match || match[1] !== manifest.platform) return false
  const [, , player, patch] = match
  const series = manifest.version.slice(0, manifest.version.lastIndexOf('.') + 1)
  return player.startsWith(series) && compareVersions(player, manifest.version) <= 0
    && (!patch || (patch.startsWith(series) && compareVersions(patch, player) > 0))
}

// Follow the same per-player catalog as LuaRelease.Check. Installer metadata stays unchanged.
export async function latestPlayableVersion(directory: string, platform: ClientUpdatePlatform, player: string) {
  if (!isVersion(player)) return player
  const base = join(directory, 'hot-update', 'lua', platform, player)
  try {
    const xml = await readFile(join(base, 'Res.xml'), 'utf8')
    const fields = Object.fromEntries(Array.from(xml.matchAll(/\s(\w+)="([^"]*)"/g), m => [m[1], m[2]]))
    const version = fields.Version
    if (!/^<Lua\s[^<>]*\/>$/.test(xml.trim()) || fields.Platform !== platform || fields.Player !== player || !isVersion(version)
      || version.split('.').slice(0, 2).join('.') !== player.split('.').slice(0, 2).join('.')
      || compareVersions(version, player) <= 0 || !fields.Signature || !/^[a-f0-9]{64}$/.test(fields.Sha256)) return player
    const file = await stat(join(base, 'Assets_' + version, 'lua.zip'))
    if (!file.isFile() || file.size !== Number(fields.Size) || file.size <= 0 || file.size > 2 * 1024 ** 3) return player
    return version
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.warn('Unable to read Lua catalog for', player)
    return player
  }
}

export async function publishClientUpdate(
  event: H3Event,
  input: {
    platform?: unknown
    version?: unknown
    minimumVersion?: unknown
    androidVersionCode?: unknown
    releaseNotes?: unknown
  },
) {
  if (!isClientUpdatePlatform(input.platform)) {
    throw createError({ statusCode: 400, statusMessage: 'เลือก platform เป็น windows หรือ android' })
  }
  if (!isVersion(input.version) || !isVersion(input.minimumVersion)) {
    throw createError({ statusCode: 400, statusMessage: 'version และ minimumVersion ต้องเป็นรูปแบบตัวเลข เช่น 1.2.0' })
  }
  if (compareVersions(input.minimumVersion, input.version) > 0) {
    throw createError({ statusCode: 400, statusMessage: 'minimumVersion ต้องไม่สูงกว่า version' })
  }
  const notes = input.releaseNotes === undefined ? '' : input.releaseNotes
  if (typeof notes !== 'string' || notes.length > 2000) {
    throw createError({ statusCode: 400, statusMessage: 'releaseNotes ต้องเป็นข้อความไม่เกิน 2,000 ตัวอักษร' })
  }
  if (input.platform === 'android'
    && (!Number.isSafeInteger(input.androidVersionCode) || (input.androidVersionCode as number) <= 0)) {
    throw createError({ statusCode: 400, statusMessage: 'Android versionCode ต้องเป็นจำนวนเต็มบวก' })
  }

  const platform = input.platform
  const artifactPath = getClientUpdateArtifactPath(event, platform)
  const artifactInfo = await stat(artifactPath).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return null
    throw error
  })
  if (!artifactInfo?.isFile() || artifactInfo.size === 0) {
    throw createError({ statusCode: 409, statusMessage: `ไม่พบไฟล์ ${artifactNames[platform]} ในโฟลเดอร์อัปเดตของ ${platform}` })
  }

  const hash = createHash('sha256')
  for await (const chunk of createReadStream(artifactPath)) {
    hash.update(chunk)
  }
  const sha256 = hash.digest('hex')

  const previousManifest = await readClientUpdateManifest(event, platform).catch((error) => {
    if (error && typeof error === 'object' && 'statusCode' in error && error.statusCode === 404) return null
    throw error
  })
  if (previousManifest) {
    const versionChange = compareVersions(input.version, previousManifest.version)
    if (versionChange < 0 || (versionChange === 0 && sha256 !== previousManifest.sha256)) {
      throw createError({ statusCode: 409, statusMessage: 'เวอร์ชันต้องเพิ่มขึ้น; หากเผยแพร่เวอร์ชันเดิมต้องใช้ไฟล์เดิม' })
    }
    if (platform === 'android') {
      const previousVersionCode = previousManifest.androidVersionCode
      const versionCode = input.androidVersionCode as number
      if (typeof previousVersionCode !== 'number'
        || (versionChange > 0 && versionCode <= previousVersionCode)
        || (versionChange === 0 && versionCode !== previousVersionCode)) {
        throw createError({ statusCode: 409, statusMessage: 'Android versionCode ต้องเพิ่มขึ้นพร้อม version หรือคงเดิมเมื่อเผยแพร่ซ้ำ' })
      }
    }
  }

  const retained = previousManifest?.releaseNotes &&
    (!notes.trim() || notes.trim() === previousManifest.releaseNotes.trim()) ? previousManifest : null
  const manifest: ClientUpdateManifest = {
    platform,
    version: input.version,
    minimumVersion: input.minimumVersion,
    ...(platform === 'android' ? { androidVersionCode: input.androidVersionCode as number } : {}),
    releaseNotes: retained?.releaseNotes ?? notes.trim(),
    noticeVersion: retained?.noticeVersion || retained?.version || input.version,
    fileName: artifactNames[platform],
    sha256,
    size: artifactInfo.size,
    publishedAt: new Date().toISOString(),
  }
  const manifestPath = join(getClientUpdateDirectory(event), `manifest-${platform}.json`)
  await mkdir(getClientUpdateDirectory(event), { recursive: true })
  const temporaryPath = `${manifestPath}.${randomUUID()}.tmp`
  await writeFile(temporaryPath, JSON.stringify(manifest, null, 2), { encoding: 'utf8', flag: 'wx' })
  await rename(temporaryPath, manifestPath)
  return manifest
}

export async function readClientUpdateManifest(event: H3Event, platform: ClientUpdatePlatform) {
  const manifestPath = join(getClientUpdateDirectory(event), `manifest-${platform}.json`)
  const content = await readFile(manifestPath, 'utf8').catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return null
    throw error
  })
  if (content === null) {
    throw createError({ statusCode: 404, statusMessage: `ยังไม่มีอัปเดตสำหรับ ${platform}` })
  }

  let manifest: ClientUpdateManifest
  try {
    manifest = JSON.parse(content) as ClientUpdateManifest
  } catch {
    throw createError({ statusCode: 500, statusMessage: `manifest ของ ${platform} เสียหาย` })
  }
  if (manifest.platform !== platform || !isVersion(manifest.version) || !isVersion(manifest.minimumVersion)
    || compareVersions(manifest.minimumVersion, manifest.version) > 0
    || (platform === 'android' && (!Number.isSafeInteger(manifest.androidVersionCode) || (manifest.androidVersionCode as number) <= 0))
    || manifest.fileName !== artifactNames[platform] || !/^[a-f0-9]{64}$/.test(manifest.sha256)
    || !Number.isSafeInteger(manifest.size) || manifest.size <= 0
    || typeof manifest.releaseNotes !== 'string' || typeof manifest.publishedAt !== 'string') {
    throw createError({ statusCode: 500, statusMessage: `manifest ของ ${platform} ไม่ถูกต้อง` })
  }
  return manifest
}

export function getClientUpdateFileName(platform: ClientUpdatePlatform) {
  return artifactNames[platform]
}
