import test from 'node:test'
import assert from 'node:assert/strict'
import { validBatch } from '../server/utils/client-diagnostics.mjs'

const batch = {
  id: 'a'.repeat(32), version: '0.2.0', model: 'Test Phone', android: 'Android OS 14',
  entries: [{ run: 'b'.repeat(32), code: 'enter_world', ms: 2000, count: 1 }, { run: 'b'.repeat(32), code: 'Exception', ms: 2200, count: 3, frames: ['NET.GAME_REQ.SendInstallPkg'] }],
}
test('accepts bounded structured diagnostics', () => assert.equal(validBatch(batch), true))
test('rejects raw messages, malformed frames, and excessive entries', () => {
  assert.equal(validBatch({ ...batch, token: 'unexpected' }), false)
  assert.equal(validBatch({ ...batch, entries: [{ ...batch.entries[1], frames: ['https://example.test/?token=secret'] }] }), false)
  assert.equal(validBatch({ ...batch, entries: Array(33).fill(batch.entries[0]) }), false)
  assert.equal(validBatch({ ...batch, entries: [{ ...batch.entries[0], ms: -1 }] }), false)
})
