import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import ts from 'typescript'

test('retired activity pages, history and schedule controls are not exposed', () => {
  for (const path of ['pages/activities/index.vue', 'pages/activities/[id].vue', 'pages/activity.vue',
    'pages/activities/history/index.vue', 'pages/activities/history/[instanceId].vue',
    'server/api/activities/index.get.ts', 'server/api/activities/history/garden.get.ts',
    'server/api/activities/history/garden/[instanceId].get.ts', 'server/api/activities/open.post.ts',
    'server/api/activities/schedule.post.ts', 'server/api/activities/schedule/batch.post.ts']) {
    assert.equal(existsSync(new URL('../'+path, import.meta.url)), false, path)
  }
  for (const page of ['pages/gacha.vue', 'components/AdminHeader.vue', 'components/AdminSidebarMenu.vue']) {
    assert.doesNotMatch(readFileSync(new URL('../'+page, import.meta.url),'utf8'), /\/activit(y|ies)\b|useActivityListFilters/)
  }
})

test('the page is read-only for dates and retains rate management', () => {
  const page = readFileSync(new URL('../pages/gacha.vue',import.meta.url),'utf8')
  assert.doesNotMatch(page,/togglePool|changeSchedule|datetime-local|gacha-schedule\//)
  assert.match(page,/gacha-characters/)
  assert.equal(existsSync(new URL('../server/api/gacha/rate-up.post.ts',import.meta.url)), false)
})

test('show all slots, including 24 and former followers, and end at midnight Thai time', async () => {
  const input = readFileSync(new URL('../server/utils/gacha-rate-up.ts',import.meta.url),'utf8').replace(/^import .*$/gm,'')
  const module = ts.transpileModule(input,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText
  const {getGachaPools} = await import('data:text/javascript;base64,'+Buffer.from(module).toString('base64'))
  const xml = '<idspace id="DrawTime"><class id="24" RotationSlot="25"/><class id="4" RotationSlot="1" RotationActivities="18,19" BeginTime="2026-12-01 00:00:00" EndTime="2026-12-07 23:59:59"/></idspace>'
  const pools = getGachaPools(xml,new Date('2026-12-07T16:59:59.999Z'))
  assert.deepEqual(pools.map(p => p.id),[4,24])
  assert.deepEqual(pools[0].activities,[18,19])
  assert.ok(pools[0].active)
  assert.equal(getGachaPools(xml,new Date('2026-12-07T17:00:00Z'))[0].active,false)
  const overlap = xml.replace('</idspace>', '<class id="41" GodMonthSlot="2"/><class id="40" GodMonthSlot="1" BeginTime="2026-12-01 00:00:00" EndTime="2026-12-07 23:59:59"/></idspace>')
  const both = getGachaPools(overlap, new Date('2026-11-30T17:00:00Z'))
  assert.deepEqual(both.map(p => p.id), [4,24,40,41])
  assert.deepEqual(both.filter(p => p.active).map(p => p.id), [4,40])
  assert.equal(both[2].godMonthSlot,1)
  assert.equal(getGachaPools(overlap,new Date('2026-12-07T17:00:00Z'))[2].active,false)
})

const type16PoolByActivityId = new Map([
  [18, 4], [27, 5], [31, 6], [35, 7], [43, 8], [47, 9], [54, 10], [57, 11],
  [110, 12], [117, 13], [127, 15], [79, 17], [133, 19], [145, 21], [147, 23],
  [150, 25], [157, 26], [163, 29], [902, 99], [1124, 103],
])

function parseXmlRows(xml) {
  return [...xml.matchAll(/<class\b([^>]*)\/>/g)].map((match) =>
    Object.fromEntries([...match[1].matchAll(/([\w]+)="([^"]*)"/g)].map((attribute) => [attribute[1], attribute[2]])),
  )
}

test('every Type 16 Hero Seven Day activity points at its real DrawTime pool', () => {
  const clientFile = new URL('../../SoulLandDivine-client/Assets/Resources/XML/Server/Recharge/RechargeGiftTab.xml', import.meta.url)
  const drawTimeFile = new URL('../../SoulLandDivine-server/Data/XML/Draw/DrawTime.xml', import.meta.url)
  assert.ok(existsSync(clientFile), 'client RechargeGiftTab.xml exists')
  assert.ok(existsSync(drawTimeFile), 'server DrawTime.xml exists')
  const activities = parseXmlRows(readFileSync(clientFile, 'utf8')).filter((row) => row.GiftType === '16')
  const drawTimeIds = new Set(parseXmlRows(readFileSync(drawTimeFile, 'utf8')).map((row) => Number(row.id)))
  assert.equal(activities.length, type16PoolByActivityId.size, 'all 20 Type 16 activities are present')
  for (const [activityId, poolId] of type16PoolByActivityId) {
    const activity = activities.find((row) => Number(row.id) === activityId)
    assert.ok(activity, `activity ${activityId} exists`)
    assert.equal(Number(activity.DrawPoolId), poolId, `activity ${activityId} uses DrawPoolId ${poolId}`)
    assert.ok(drawTimeIds.has(poolId), `DrawTime pool ${poolId} exists`)
  }
})

test('Hero Seven Day client state is isolated by activity period', () => {
  const managerFile = new URL('../../SoulLandDivine-client/Assets/Lua/Manager/Recharge/RechargeManager.lua', import.meta.url)
  const netFile = new URL('../../SoulLandDivine-client/Assets/Lua/Net/Net_Recharge.lua', import.meta.url)
  const widgetFile = new URL('../../SoulLandDivine-client/Assets/Lua/UI/Widget/Recharge/Widget_HeroSevenDay.lua', import.meta.url)
  assert.ok(existsSync(managerFile) && existsSync(netFile) && existsSync(widgetFile))

  const manager = readFileSync(managerFile, 'utf8')
  const net = readFileSync(netFile, 'utf8')
  const widget = readFileSync(widgetFile, 'utf8')
  assert.match(manager, /heroDaysInfoByPeriod/)
  assert.match(manager, /GetHeroDaysInfo\(giftTabData\.subType\)/)
  assert.match(net, /tonumber\(msg\.Period\)/)
  assert.match(net, /SetHeroDaysRewardList\(msg\.Id, msg\.GetList\)/)
  assert.match(net, /function Net_Recharge:ReqHeroDaysReward\(rewardId\)/)
  assert.match(manager, /GetData\("HeroDaysRewards", rewardId\)/)
  assert.match(manager, /GetHeroDaysInfo\(reward:GetInt\("Period"\)\)/)
  assert.match(widget, /NetDispatch\(EventConst\.REQ_HERODAYS_REWARD, id\)/)
  assert.match(widget, /GetHeroDaysInfo\(self\.rechargeGiftData\.subType\)/)
  assert.match(widget, /SetHeroDaysInfo\(self\.rechargeGiftData\.subType, nil\)/)
  assert.doesNotMatch(widget, /local mTimeRun|local gameObject, transform/)
})
test('all 21 dice products are real sale entries in the original configuration', () => {
  const packs = readFileSync(new URL('../../SoulLandDivine-server/Data/XML/Recharge/RechargeGiftItem.xml', import.meta.url), 'utf8')
  const mall = readFileSync(new URL('../../SoulLandDivine-server/Data/XML/Recharge/CarnivalMall.xml', import.meta.url), 'utf8')
  for (let id = 6301; id <= 6309; id++) {
    const line = packs.split('\n').find(row => row.includes('id="' + id + '"'))
    assert.ok(line && /GiftType="24" SubType="1"/.test(line) && /402[012]:2:/.test(line), 'pack ' + id)
  }
  for (let id = 1; id <= 12; id++) {
    const line = mall.split('\n').find(row => row.includes('id="' + id + '"'))
    assert.ok(line && /402[012]:2:/.test(line) && /Price="503:1:/.test(line), 'mall item ' + id)
  }
})
test('Super Sales never auto-links to Summer Day without a real dice product', () => {
  const tabs = readFileSync(new URL('../../SoulLandDivine-server/Data/XML/Recharge/RechargeGiftTab.xml', import.meta.url), 'utf8')
  const gifts = readFileSync(new URL('../../SoulLandDivine-server/Data/XML/Recharge/RechargeGiftItem.xml', import.meta.url), 'utf8')
  const milestones = readFileSync(new URL('../../SoulLandDivine-server/Data/XML/Recharge/NewRechargeGift.xml', import.meta.url), 'utf8')
  const salesRows = tabs.split('\n').filter(row => /<class /.test(row) && /GiftType="39"/.test(row))
  const saleProducts = gifts.split('\n').filter(row => /<class /.test(row) && /GiftType="39"/.test(row))
  const milestoneRows = milestones.split('\n').filter(row => /<class /.test(row) && /Reward="/.test(row))
  assert.equal(salesRows.length, 23)
  assert.equal(saleProducts.length, 216)
  assert.equal(salesRows.filter(row => row.includes('SubType="24"')).length, 1)
  const limited = saleProducts.filter(row => row.includes('SubType="24"'))
  assert.equal(limited.length, 9)
  assert.ok(limited.some(row => row.includes('id="2216"') && row.includes('8515:2:1')))
  for (const row of [...saleProducts, ...milestoneRows]) {
    const reward = row.match(/Reward="([^"]+)"/)?.[1] || ''
    assert.ok(!reward.split('|').some(item => /^402[012]:2:/.test(item)), 'Super Sales incorrectly supplies dice: ' + row)
  }
})
