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

import * as diagnostics from '../server/utils/client-diagnostics.mjs'
const run = 'c'.repeat(32)
const mark = (code, ms) => ({run, code, ms, count:1, frames:[]})
const perf = (code, name, ms, count=1) => ({run, code, ms, count, frames:[name]})
const stored = (id, entries, version='0.3.0') => ({...batch, id:id.repeat(32), version, receivedAt:'2026-12-08T00:00:00Z', entries})
test('accepts bounded login profiles without accepting raw messages or arbitrary metadata', () => {
  const valid = perf('perf_manager','RechargeManager.Init',1200)
  assert.equal(validBatch({...batch,entries:[valid]}),true)
  assert.equal(validBatch({...batch,entries:[perf('perf_queue','login_flush',3,0)]}),true)
  assert.equal(validBatch({...batch,entries:[{...valid,frames:['https://private.test/'] }]}),false)
  assert.equal(validBatch({...batch,entries:[{...valid,frames:[]}]}),false)
  assert.equal(validBatch({...batch,entries:[{...valid,raw:'not allowed'}]}),false)
})
test('summarizes sequential attempts across batches, ignores duplicate batch IDs, and keeps versions separate', () => {
  const a=stored('d',[mark('unity_start',1000),mark('login_request',2000),mark('enter_world',2500)])
  const b=stored('e',[mark('enter_zone',32500),mark('world_ui_ready',40000),perf('perf_manager','RechargeManager.Init',25000),mark('login_request',50000),mark('enter_world',50500)])
  const other=stored('f',[{...mark('login_request',100),run:'d'.repeat(32)},{...mark('world_ui_ready',300),run:'d'.repeat(32)}],'0.4.0')
  const s=diagnostics.summarizeDiagnostics([b,a,a,other])
  assert.equal(s.batches,3)
  assert.equal(s.runs,2)
  const v=s.versions.find(x=>x.version==='0.3.0')
  assert.equal(v.attempts,2)
  assert.equal(v.complete,1)
  assert.equal(v.phases.login_world.n,2)
  assert.equal(v.phases.world_zone.median,30000)
  assert.equal(v.phases.login_ui.median,38000)
  assert.equal(v.profiles[0].median,25000)
  assert.equal(s.versions.find(x=>x.version==='0.4.0').complete,0)
})