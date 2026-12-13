import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { isVisibleInActivityManagement } from '../utils/activity-schedule-visibility.mjs'
import { sortActivitiesById } from '../utils/activity-id-sort.mjs'

test('hides only the WeChat Official Account row from activity management', () => {
  assert.equal(isVisibleInActivityManagement({ configId: 'recharge-tabs', id: 9 }), false)
  assert.equal(isVisibleInActivityManagement({ configId: 'recharge-tabs', id: 10 }), true)
  assert.equal(isVisibleInActivityManagement({ configId: 'activity-info', id: 9 }), true)
})

test('activity list and direct detail view both use the filtered activity collection', () => {
  const component = readFileSync(new URL('../components/ActivitySchedules.vue', import.meta.url), 'utf8')

  assert.match(component, /isVisibleInActivityManagement\(activity\)/)
  assert.match(component, /activities\.value = managedActivities/)
  assert.match(component, /v-for="activity in configRows" :key="rowKey\(activity\)" class="col-12"/)
  assert.match(component, /activities\.value\.find\(\(activity\) => activity\.id === props\.activityId\)/)
})

test('activity cards keep numeric ID order across normal and Theme Boss activities', () => {
  const activities = [
    { configId: 'recharge-tabs', giftType: 11, id: 11 },
    { configId: 'recharge-tabs', giftType: 11, id: 37 },
    { configId: 'recharge-tabs', giftType: 15, id: 13 },
    { configId: 'recharge-tabs', giftType: 15, id: 2 },
  ]

  assert.deepEqual(sortActivitiesById(activities).map(activity => activity.id), [2, 11, 13, 37])
  assert.deepEqual(activities.map(activity => activity.id), [11, 37, 13, 2])
})
