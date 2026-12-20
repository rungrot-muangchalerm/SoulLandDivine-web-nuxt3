import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { verifyInstaller } from '../utils/verify-installer.ts'

const bytes = Buffer.alloc(2 * 1024 * 1024 + 17, 3)
const expected = { size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }
const file = new Blob([bytes])
const signal = new AbortController().signal

test('verifies the entire installer including a partial last slice', async () => {
  const progress = []
  assert.equal(await verifyInstaller(file, expected, signal, n => progress.push(n)), 'ok')
  assert.deepEqual(progress, [2 * 1024 * 1024, file.size])
})

test('rejects incomplete files before hashing and detects same-size corruption', async () => {
  assert.equal(await verifyInstaller(file.slice(1), expected, signal, assert.fail), 'size')
  const changed = new Blob([file.slice(0, -1), 'X'])
  assert.equal(await verifyInstaller(changed, expected, signal, () => {}), 'mismatch')
  await assert.rejects(verifyInstaller(file, { ...expected, sha256: '' }, signal, assert.fail), /manifest/)
})

test('stops on cancellation', async () => {
  const controller = new AbortController()
  await assert.rejects(verifyInstaller(file, expected, controller.signal, () => controller.abort()), { name: 'AbortError' })
})
