import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { getEquipmentStarLevel, getEmailEquipmentSelectionError } from '../server/utils/email-equipment.ts'
import { getEquipmentQuality } from '../server/utils/equipment-quality.ts'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const equipmentNames = JSON.parse(readFileSync(resolve(root, 'data/email-item-names.json'), 'utf8'))['5']

test('quality 9 equipment exposes star level independently from quality', () => {
  const equipment = [
    ['3333011', 9, 1],
    ['3333111', 9, 2],
    ['3333211', 9, 3],
    ['3333311', 9, 4],
    ['3333411', 9, 5],
  ]

  for (const [id, quality, starLevel] of equipment) {
    assert.equal(getEquipmentQuality(id), quality, `unexpected quality for equipment ${id}`)
    assert.equal(getEquipmentStarLevel(id), starLevel, `unexpected star level for equipment ${id}`)
  }
})

test('every equipment in the web catalog has a supported server-configured star level', () => {
  const starMap = JSON.parse(readFileSync(resolve(root, 'data/email-equipment-star-levels.json'), 'utf8'))

  assert.equal(Object.keys(starMap).length, Object.keys(equipmentNames).length)
  for (const id of Object.keys(equipmentNames)) {
    assert.ok([1, 2, 3, 4, 5].includes(starMap[id]), `equipment ${id} has no supported star level`)
    assert.ok(getEquipmentQuality(id) > 0, 'equipment quality must be mapped')
    assert.equal(getEquipmentStarLevel(id), starMap[id])
  }
})

test('API equipment metadata validation requires quality and star level to match the item ID', () => {
  const rewards = ['3333111:5:1']

  assert.equal(
    getEmailEquipmentSelectionError(rewards, [{ id: '3333111', quality: 9, starLevel: 2 }]),
    undefined,
  )
  assert.match(
    getEmailEquipmentSelectionError(rewards, [{ id: '3333111', quality: 8, starLevel: 2 }]),
    /คุณภาพ/,
  )
  assert.match(
    getEmailEquipmentSelectionError(rewards, [{ id: '3333111', quality: 9, starLevel: 3 }]),
    /ระดับดาว/,
  )
  assert.match(getEmailEquipmentSelectionError(rewards, []), /อุปกรณ์/)
})

test('API equipment metadata validation rejects missing, duplicate and unrelated selections', () => {
  const rewards = ['3333111:5:1', '3333211:5:1']

  assert.match(
    getEmailEquipmentSelectionError(rewards, [{ id: '3333111', quality: 9, starLevel: 2 }]),
    /อุปกรณ์/,
  )
  assert.match(
    getEmailEquipmentSelectionError(rewards, [
      { id: '3333111', quality: 9, starLevel: 2 },
      { id: '3333111', quality: 9, starLevel: 2 },
    ]),
    /ซ้ำ|ตรงกับรายการ|อุปกรณ์/,
  )
  assert.match(
    getEmailEquipmentSelectionError(rewards, [
      { id: '3333111', quality: 9, starLevel: 2 },
      { id: '3333411', quality: 9, starLevel: 5 },
    ]),
    /ตรงกับรายการ|อุปกรณ์/,
  )
})

test('non-equipment rewards do not require equipment metadata', () => {
  assert.equal(getEmailEquipmentSelectionError(['200001:2:10'], []), undefined)
})

test('equipment picker filters and submits quality and star level independently', () => {
  const emailPage = readFileSync(resolve(root, 'components/legacy-pages/email/SendEmail.vue'), 'utf8')
  const apiRoute = readFileSync(resolve(root, 'server/api/[...path].post.ts'), 'utf8')

  assert.match(emailPage, /selectedEquipmentQuality/)
  assert.match(emailPage, /selectedEquipmentStarLevel/)
  assert.match(emailPage, /String\(item\.starLevel\) === this\.selectedEquipmentStarLevel/)
  assert.match(emailPage, /starLevel: item\.starLevel/)
  assert.match(emailPage, /equipmentSelections/)
  assert.match(emailPage, /starLevel: Number\(reward\.starLevel\)/)
  assert.equal(
    apiRoute.match(/validateEmailEquipmentSelections\(rewards, body\.equipmentSelections\)/g)?.length,
    2,
  )
})

test('multiple equipment with different star levels can share one mail', () => {
  const rewards = ['3333111:5:1', '3333211:5:2', '200001:2:5']
  const selections = [
    { id: '3333111', quality: 9, starLevel: 2 },
    { id: '3333211', quality: 9, starLevel: 3 },
  ]

  assert.equal(getEmailEquipmentSelectionError(rewards, selections), undefined)
})

test('email item API exposes the authoritative star level for every equipment source', () => {
  const itemsApi = readFileSync(resolve(root, 'server/api/email/items.post.ts'), 'utf8')

  assert.match(itemsApi, /starLevel: match\[2\] === '5' \? getEquipmentStarLevel\(match\[1\]\)/)
  assert.match(itemsApi, /starLevel: reward\.rewardType === '5' \? getEquipmentStarLevel\(reward\.id\)/)
  assert.match(itemsApi, /starLevel: rewardType === '5' \? getEquipmentStarLevel\(id\)/)
})

test('equipment must have an explicit star selection before it can be added', () => {
  const emailPage = readFileSync(resolve(root, 'components/legacy-pages/email/SendEmail.vue'), 'utf8')

  assert.match(emailPage, /label: 'เลือกระดับดาว'/)
  assert.match(emailPage, /this\.selectedEquipmentStarLevel && String\(item\.starLevel\) === this\.selectedEquipmentStarLevel/)
  assert.match(emailPage, /checked && item\.rewardType === '5'/)
})
