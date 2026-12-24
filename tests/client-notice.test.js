import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { getClientUpdateArtifactPath, publishClientUpdate, readClientUpdateManifest } from '../server/utils/client-updates.ts'

test('installer releases preserve the last announcement until edited', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'client-notice-'))
  globalThis.useRuntimeConfig = () => ({ clientUpdateDir: dir })
  globalThis.createError = error => error
  t.after(async () => {
    delete globalThis.useRuntimeConfig
    delete globalThis.createError
    await rm(dir, { recursive: true, force: true })
  })
  for (const platform of ['windows', 'android']) {
    await mkdir(join(dir, platform))
    await writeFile(getClientUpdateArtifactPath({}, platform), 'installer')
    const publish = (version, androidVersionCode, releaseNotes) => publishClientUpdate({}, {
      platform, minimumVersion: '0.8.0', version, androidVersionCode, releaseNotes,
    })
    const original = await publish('0.8.0', 8, 'ประกาศเดิม')
    delete original.noticeVersion
    await writeFile(join(dir, `manifest-${platform}.json`), JSON.stringify(original))
    for (const [i, text] of ['', '  ', undefined, 'ประกาศเดิม'].entries()) {
      const version = `1000000.0.${i}`
      await publish(version, 9 + i, text)
      const current = await readClientUpdateManifest({}, platform)
      assert.equal(current.version, version)
      assert.equal(current.noticeVersion, '0.8.0')
      assert.equal(current.releaseNotes, 'ประกาศเดิม')
    }
    const edited = await publish('1000000.0.3', 12, 'ประกาศใหม่')
    assert.equal(edited.noticeVersion, edited.version)
    assert.equal(edited.releaseNotes, 'ประกาศใหม่')
  }
})
