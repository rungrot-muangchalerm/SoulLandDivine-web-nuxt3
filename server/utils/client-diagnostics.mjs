const codes = new Set(['unity_start', 'login_request', 'enter_world', 'enter_zone', 'world_ui_ready', 'Error', 'Exception', 'Assert'])
const frame = /^[A-Za-z_][A-Za-z0-9_.+`<>]{0,119}$/
const label = /^[\p{L}\p{N} ._()+-]{1,80}$/u
const identifier = value => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value)
const whole = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max
const ownKeys = (value, keys) => value && typeof value === 'object' &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key))

export const MAX_BATCH_BYTES = 16 * 1024
export function validBatch(batch) {
  return !!(ownKeys(batch, ['id', 'version', 'model', 'android', 'entries']) &&
    identifier(batch.id) &&
    [batch.version, batch.model, batch.android].every(value => typeof value === 'string' && label.test(value)) &&
    Array.isArray(batch.entries) && whole(batch.entries.length, 1, 32) &&
    batch.entries.every(entry => {
      if (!entry || !identifier(entry.run) || !codes.has(entry.code) || !whole(entry.ms, 0, 86400000) || !whole(entry.count, 1, 10000)) return false
      if (['Error', 'Exception', 'Assert'].includes(entry.code)) {
        return ownKeys(entry, ['run', 'code', 'ms', 'count', 'frames']) && Array.isArray(entry.frames) &&
          entry.frames.length <= 3 && entry.frames.every(value => typeof value === 'string' && frame.test(value))
      }
      return ownKeys(entry, ['run', 'code', 'ms', 'count']) ||
        (ownKeys(entry, ['run', 'code', 'ms', 'count', 'frames']) && Array.isArray(entry.frames) && entry.frames.length === 0)
    }))
}
