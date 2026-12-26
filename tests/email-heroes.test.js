import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'

const read = name => JSON.parse(readFileSync(new URL('../data/' + name, import.meta.url), 'utf8'))
const rewards = read('email-reward-catalog.json')
const cards = read('code-card-catalog.json')
const heroes = rewards.filter(r => r.rewardType === '7')
const fragments = rewards.filter(r => r.rewardType === '9')

test('mail catalog has unique localized heroes, fragments and god marks with images', () => {
  assert.ok(heroes.length >= 90)
  assert.ok(fragments.length >= 135)
  for (const group of [heroes, fragments]) {
    assert.equal(new Set(group.map(r => r.id)).size, group.length)
    for (const row of group) {
      assert.match(row.name, /[ก-๙]/)
      assert.ok(existsSync(new URL('../public' + row.iconUrl, import.meta.url)), row.id)
    }
  }
  for (const hero of heroes) {
    const card = cards.heroes.find(c => c.id === hero.id)
    assert.equal(card?.name, hero.name)
    assert.ok(card.job && card.quality && card.recommendedRingIds.length)
    assert.ok(card.recommendedRingIds.every(id => cards.rings.some(r => r.id === id)))
  }
})

test('event heroes can be distinguished from their normal forms in each reward category', () => {
  for (const [id, name] of [[95, 'เสียวอู่ อาชูร่า'], [97, 'ถังซาน อาชูร่า'], [112, 'เชียนเริ่นเสวี่ย เทพสุริยัน']]) {
    assert.equal(heroes.find(h => Number(h.id) === id)?.name, name)
    for (const offset of [9000, 19000]) {
      assert.ok(fragments.find(f => Number(f.id) === offset + id)?.name.includes(name))
    }
  }
})
