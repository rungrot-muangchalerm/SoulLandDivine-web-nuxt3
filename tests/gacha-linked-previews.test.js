import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import ts from 'typescript'

const source = readFileSync(new URL('../utils/gacha-schedule-links.ts', import.meta.url), 'utf8')
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
const links = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`)
const overridesSource = readFileSync(new URL('../utils/activity-schedule-overrides.ts', import.meta.url), 'utf8')
const overridesJs = ts.transpileModule(source + '\n' + overridesSource.replace(/^import .*gacha-schedule-links.*$/m,''), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText
const overrides = await import(`data:text/javascript;base64,${Buffer.from(overridesJs).toString('base64')}`)
const serverFile = new URL('../../SoulLandDivine-server/docs/Game_Server/Common/ServerModels/Draw/GachaRotation.cs', import.meta.url)

test('admin protection covers all server rotation links exactly once', {skip: !existsSync(serverFile)}, () => {
  const server = readFileSync(serverFile,'utf8')
  const groups = [...server.matchAll(/\{ (\d+), new\[\] \{ ([\d, ]+) \} \}/g)]
  const ids = []
  for (const [,pool,items] of groups) {
    const activities = items.split(',').map(Number)
    assert.deepEqual(links.getGachaScheduleActivities(Number(pool)), activities)
    ids.push(...activities)
  }
  assert.ok(ids.length >= 51)
  assert.equal(new Set(ids).size, ids.length)
  assert.deepEqual([...overrides.GACHA_LINKED_RECHARGE_ACTIVITY_IDS].sort(), ids.sort())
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
const type16ControllerByActivityId = type16PoolByActivityId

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
    const controllerId = type16ControllerByActivityId.get(activityId)
    assert.equal(links.linkedGachaPools.get(activityId), controllerId, `activity ${activityId} follows controller ${controllerId}`)
    assert.ok(links.getGachaScheduleActivities(controllerId).includes(activityId), `controller ${controllerId} previews activity ${activityId}`)
  }
})

test('every Type 16 activity is protected and shows its controlling Gacha', () => {
  for (const [activityId, controllerId] of type16ControllerByActivityId) {
    assert.equal(overrides.isGachaLinkedRechargeActivity('recharge-tabs', activityId), true, `activity ${activityId} cannot be manually detached`)
    assert.match(overrides.getGachaLinkedRechargeActivityMessage('recharge-tabs', activityId) ?? '', new RegExp(`ID ${controllerId}`), `activity ${activityId} explains its controller`)
    assert.match(overrides.getGachaLinkedRechargeActivityNotice('recharge-tabs', activityId) ?? '', new RegExp(`ID ${controllerId}`), `activity ${activityId} displays its controller notice`)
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
test('Activities page hides every Gacha-linked activity regardless of GiftType', () => {
  const linkedIds = overrides.GACHA_LINKED_RECHARGE_ACTIVITY_IDS
  for (const activityId of linkedIds) {
    assert.equal(overrides.isGachaLinkedRechargeActivity('recharge-tabs', activityId), true, 'linked activity ' + activityId + ' is hidden')
  }
  for (const dailyRechargeId of [241, 34, 46, 56, 109, 242]) {
    assert.ok(linkedIds.includes(dailyRechargeId), 'daily recharge activity ' + dailyRechargeId + ' is linked')
    assert.equal(overrides.isGachaLinkedRechargeActivity('recharge-tabs', dailyRechargeId), true)
  }
  assert.equal(overrides.isGachaLinkedRechargeActivity('recharge-tabs', 99999), false)
  assert.equal(overrides.isGachaLinkedRechargeActivity('activity-info', 24), false)

  const componentFile = new URL('../components/ActivitySchedules.vue', import.meta.url)
  assert.ok(existsSync(componentFile))
  const component = readFileSync(componentFile, 'utf8')
  assert.ok(component.includes('const managedActivities = sortActivitiesByImage(result.activities).filter('))
  assert.ok(component.includes('isVisibleInActivityManagement(activity)'))
  assert.ok(component.includes('!isControlledRechargeActivity(activity.configId, activity.id)'))
  assert.ok(component.includes('activities.value = managedActivities'))
  assert.ok(component.includes('drafts.value = Object.fromEntries(managedActivities.map('))
  assert.ok(!component.includes('isHiddenGachaLinkedType16Activity'))
})


test('Luosha Land activity 1123 is exclusively controlled by poison gacha 103', () => {
  assert.deepEqual(links.getGachaScheduleActivities(103), [1123, 1124, 272, 141])
  assert.equal(overrides.isGachaLinkedRechargeActivity('recharge-tabs', 1123), true)
  assert.match(overrides.getGachaLinkedRechargeActivityMessage('recharge-tabs', 1123), /ID 103/)
  assert.match(overrides.getGachaLinkedRechargeActivityNotice('recharge-tabs', 1123), /ID 103/)
})


test('permanent gift tabs cannot be scheduled manually', () => {
  for (const id of [15, 16, 20]) {
    assert.equal(overrides.isControlledRechargeActivity('recharge-tabs', id), true)
    assert.equal(overrides.isControlledRechargeActivity('recharge-time', id), false)
    assert.match(overrides.getControlledRechargeActivityMessage('recharge-tabs', id), /กิจกรรมถาวร/)
  }
})

test('ThemeBoss rows stay independently schedulable and deity activities follow Gacha 42', () => {
  assert.deepEqual(overrides.PROTECTED_RECHARGE_ACTIVITY_IDS, [1, 6, 7, 8])
  const tabs = new URL('../../SoulLandDivine-server/Data/XML/Recharge/RechargeGiftTab.xml', import.meta.url)
  const rows = parseXmlRows(readFileSync(tabs, 'utf8'))
  const themeBossIds = rows.filter(row => row.GiftType === '11').map(row => Number(row.id))
  assert.ok(themeBossIds.length > 0)
  for (const rowId of themeBossIds) {
    assert.equal(overrides.isProtectedRechargeActivity('recharge-tabs', rowId), false, 'ThemeBoss row ' + rowId + ' must not be permanent')
    assert.equal(overrides.isGachaLinkedRechargeActivity('recharge-tabs', rowId), false, 'ThemeBoss row ' + rowId + ' must not be Gacha-linked')
  }
  for (const rowId of [33, 138, 152, 162]) {
    assert.equal(overrides.isGachaLinkedRechargeActivity('recharge-tabs', rowId), false)
    assert.equal(overrides.isControlledRechargeActivity('recharge-tabs', rowId), true)
  }
  for (const rowId of [32, 137]) {
    assert.equal(overrides.isGachaLinkedRechargeActivity('recharge-tabs', rowId), true)
    assert.match(overrides.getGachaLinkedRechargeActivityNotice('recharge-tabs', rowId), /ID 42/)
    assert.ok(links.getGachaScheduleActivities(42).includes(rowId))
  }
})

test('Summer Day is independent and does not show unverified supporting activities', () => {
  const overrideText = readFileSync(new URL('../utils/activity-schedule-overrides.ts', import.meta.url), 'utf8')
  const page = readFileSync(new URL('../components/ActivitySchedules.vue', import.meta.url), 'utf8')
  const server = readFileSync(new URL('../server/utils/activity-schedules.ts', import.meta.url), 'utf8')
  const route = readFileSync(new URL('../server/api/activities/index.get.ts', import.meta.url), 'utf8')
  assert.equal(overrides.isControlledRechargeActivity('recharge-time', 1), false)
  assert.equal(overrides.isControlledRechargeActivity('recharge-time', 3), false)
  assert.doesNotMatch(page, /ActivityDiceSales|getIslandHighDiceSupportingActivities|isIslandHighDiceSupporter/)
  assert.doesNotMatch(overrideText, /ISLAND_HIGH_DICE_SUPPORTERS|getIslandHighDiceSupportingActivities/)
  assert.doesNotMatch(server, /isIslandHighDiceSupporter/)
  assert.doesNotMatch(route, /config.id === 'recharge-time'/)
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
  const overrideText = readFileSync(new URL('../utils/activity-schedule-overrides.ts', import.meta.url), 'utf8')
})

test('date overrides cannot generate perpetual activity windows', () => {
  const now = new Date(2027, 0, 1)
  for (const config of ['recharge-time', 'direct-purchase-time', 'activity-info', 'special-activity',
    'special-activity-table', 'overseas-activity', 'hunting-unlocks']) {
    for (const active of [false, true]) {
      assert.throws(() => overrides.getActivityOverrideFields(config, active, now), /Unsupported/)
    }
  }
  assert.throws(() => overrides.getActivityOverrideFields('recharge-tabs', true, now), /duration/)
  const closed = overrides.getActivityOverrideFields('recharge-tabs', false, now)
  assert.equal(overrides.isActivityForceClosed('recharge-tabs', closed), true)
})
