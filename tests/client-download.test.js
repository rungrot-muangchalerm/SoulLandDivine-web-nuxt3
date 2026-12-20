import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtemp, open, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { sendClientFile } from '../server/utils/send-client-file.ts'

test('client download resumes, revalidates and closes interrupted transfers', { timeout: 10000 }, async t => {
  const dir = await mkdtemp(join(tmpdir(), 'client-download-'))
  const path = join(dir, 'test.apk')
  await writeFile(path, '0123456789')
  const closed = Promise.withResolvers()
  const server = createServer(async (req, res) => {
    const file = await open(path)
    try {
      await sendClientFile(req, res, file, (await file.stat()).size, 'abc', req.url === '/apk' ? 'android' : 'windows')
    } finally {
      await file.close()
      if (req.url === '/abort') closed.resolve(file.fd)
    }
  })
  t.after(async () => {
    server.close()
    server.closeAllConnections()
    await rm(dir, { recursive: true })
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const url = 'http://127.0.0.1:' + server.address().port
  const head = await fetch(url, { method: 'HEAD' })
  assert.equal(head.headers.get('content-length'), '10')
  assert.equal(head.headers.get('accept-ranges'), 'bytes')
  assert.equal(head.headers.get('etag'), '"abc"')
  const apkHead = await fetch(url + '/apk', { method: 'HEAD' })
  assert.equal(apkHead.headers.get('accept-ranges'), 'none')
  const apk = await fetch(url + '/apk')
  assert.equal(apk.headers.get('accept-ranges'), 'none')
  assert.equal(apk.headers.get('content-length'), '10')
  assert.equal(await apk.text(), '0123456789')
  const resume = await fetch(url + '/apk', { headers: { Range: 'bytes=4-', 'If-Range': apk.headers.get('etag') } })
  assert.equal(resume.status, 206)
  assert.equal(resume.headers.get('accept-ranges'), 'none')
  assert.equal(resume.headers.get('content-range'), 'bytes 4-9/10')
  assert.equal(await resume.text(), '456789')
  for (const [headers, status, body, range = null] of [
    [{}, 200, '0123456789'],
    [{ Range: 'bytes=4-', 'If-Range': '"abc"' }, 206, '456789', 'bytes 4-9/10'],
    [{ Range: 'bytes=0-3' }, 206, '0123', 'bytes 0-3/10'],
    [{ Range: 'bytes=-2' }, 206, '89', 'bytes 8-9/10'],
    [{ Range: 'bytes=10-' }, 416, '', 'bytes */10'],
    [{ Range: 'bytes=4-', 'If-Range': '"old"' }, 200, '0123456789'],
    [{ 'If-None-Match': '"abc"' }, 304, ''],
  ]) {
    const response = await fetch(url, { headers })
    assert.equal(response.status, status)
    assert.equal(response.headers.get('content-range'), range)
    assert.equal(await response.text(), body)
  }
  const large = await open(path, 'r+')
  await large.truncate(64 * 1024 * 1024)
  await large.close()
  const response = await fetch(url + '/abort')
  await response.body.cancel()
  assert.equal(await closed.promise, -1)
})
