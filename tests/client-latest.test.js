import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { latestPlayableVersion } from '../server/utils/client-updates.ts'

test('download page follows complete compatible patches without changing installer version', async t => {
  const root = await mkdtemp(join(tmpdir(), 'client-latest-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const player = '0.12.1'
  const base = join(root, 'hot-update', 'lua', 'windows', player)
  const latest = () => latestPlayableVersion(root, 'windows', player)
  assert.equal(await latest(), player)
  await mkdir(base, { recursive: true })
  const publish = async (version, target = player) => {
    const folder = join(base, 'Assets_' + version)
    await mkdir(folder, { recursive: true })
    await writeFile(join(base, 'Res.xml'), `<Lua Platform="windows" Player="${target}" Version="${version}" Sha256="${'a'.repeat(64)}" Size="3" Signature="test" />`)
    return join(folder, 'lua.zip')
  }
  const file = await publish('0.12.3')
  assert.equal(await latest(), player)
  await writeFile(file, 'ab')
  assert.equal(await latest(), player)
  await writeFile(file, 'abc')
  assert.equal(await latest(), '0.12.3')
  await writeFile(await publish('0.12.10'), 'abc')
  assert.equal(await latest(), '0.12.10')
  for (const [version, target] of [['0.13.0', player], ['0.12.0', player], ['0.12.4', '0.12.0']]) {
    await writeFile(await publish(version, target), 'abc')
    assert.equal(await latest(), player)
  }
  await writeFile(join(base, 'Res.xml'), '<broken>')
  assert.equal(await latest(), player)
})
