import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { normalizeArchivePage } from '../utils/code-card-archive.ts'

test('archive loads cards from all batches without a batch selector', () => {
  const archive = readFileSync(new URL('../pages/code-cards/archive.vue', import.meta.url), 'utf8')
  assert.match(archive, /\/api\/code-cards\/archive/)
  assert.doesNotMatch(archive, /<select/)
  assert.doesNotMatch(archive, /เลือกชุดบัตร/)
  assert.match(archive, /<CodeCardArchiveItem/)
  assert.match(archive, /v-for="card in visibleCards"/)
  assert.ok(archive.includes("path: '/code-cards/archive/:id?'"))
  assert.match(archive, /normalizeArchivePage\(route.params.id\)/)
  assert.match(archive, /query: \{ page: currentPage \}/)
  assert.ok(archive.includes(':to="pageUrl(currentPage + 1)"'))
  assert.ok(archive.includes(':to="pageUrl(currentPage - 1)"'))
})

test('archive endpoint checks admin and uses bounded server pagination over ALL cards', () => {
  const route = readFileSync(new URL('../server/api/code-cards/archive.get.ts', import.meta.url), 'utf8')
  assert.match(route, /await cardAdmin\(event\)/)
  assert.match(route, /FROM character_card_codes c JOIN character_card_batches b/)
  assert.match(route, /ORDER BY CASE WHEN c\.code_text LIKE 'CVE-%' THEN 0 ELSE 1 END ASC, CASE WHEN c\.status = 'used' THEN 1 ELSE 0 END ASC, b\.created_at DESC, c\.id DESC LIMIT \? OFFSET \?/)
  for (const endpoint of [route, readFileSync(new URL('../server/api/code-cards/cards.get.ts', import.meta.url), 'utf8')]) {
    assert.match(endpoint, /code: x\.code_text \?\? ''/)
    assert.doesNotMatch(endpoint, /code_ciphertext|decryptCardCode|code_hash/)
  }
  assert.match(route, /normalizeArchivePage/)
  assert.doesNotMatch(route, /WHERE batch_id=\?/)
})

test('archive page validation bounds malformed numbers and large offsets', () => {
  assert.equal(normalizeArchivePage(undefined), 1)
  assert.equal(normalizeArchivePage(''), 1)
  assert.equal(normalizeArchivePage('-1'), 1)
  assert.equal(normalizeArchivePage('1.5'), 1)
  assert.equal(normalizeArchivePage('abc'), 1)
  assert.equal(normalizeArchivePage('2'), 2)
  assert.equal(normalizeArchivePage('999999999999'), 1)
})
