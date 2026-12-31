import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { isCurrentLuaAsset, latestPlayableVersion } from '../server/utils/client-updates.ts'

test('only current minor and requested platform can fetch Lua files', () => {
  const live = { platform: 'android', version: '0.12.2' }
  for (const path of ['android/0.12.0/Res.xml', 'android/0.12.1/Assets_0.12.3/lua.zip']) {
    assert.ok(isCurrentLuaAsset(path, live))
    assert.ok(!isCurrentLuaAsset(path, { ...live, version: '0.13.0' }))
  }
  for (const path of ['0.11.0/Res.xml', 'android/0.11.0/Res.xml', 'windows/0.12.0/Res.xml',
    'android/0.12.0/Assets_0.13.1/lua.zip', 'android/0.12.1/Assets_0.12.1/lua.zip',
    'android/0.12.3/Res.xml', 'android/../Res.xml']) assert.ok(!isCurrentLuaAsset(path, live))
})

test('latest version ignores missing or swapped platform catalogs', async t => {
  const root = await mkdtemp(join(tmpdir(), 'lua-test-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  for (const platform of ['android', 'windows']) {
    const base = join(root, 'hot-update', 'lua', platform, '0.12.0')
    await mkdir(join(base, 'Assets_0.12.1'), { recursive: true })
    await writeFile(join(base, 'Res.xml'), '<Lua Platform="android" Player="0.12.0" Version="0.12.1" Size="1" Signature="test" Sha256="' + 'a'.repeat(64) + '" />')
    assert.equal(await latestPlayableVersion(root, platform, '0.12.0'), '0.12.0')
    await writeFile(join(base, 'Assets_0.12.1', 'lua.zip'), 'x')
    assert.equal(await latestPlayableVersion(root, platform, '0.12.0'), platform === 'android' ? '0.12.1' : '0.12.0')
  }
})
