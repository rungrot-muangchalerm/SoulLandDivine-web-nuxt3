import test from 'node:test'
import assert from 'node:assert/strict'
import { pagedList } from '../utils/paged-list.js'

function setup(query, id = '3', options = {}) {
  const calls = []
  const mixin = pagedList({
    server: 'selectedServer', fields: ['uid', 'order'], required: ['uid', 'selected_time'],
    range: 'selected_time', load: vm => calls.push(vm.cur_page), ...options,
  })
  const vm = {
    ...mixin.data(), ...mixin.methods, page_size: 20, reason: 'private',
    $route: { name: 'ItemProduce', params: { id }, query },
    $router: { push: target => calls.push(target), replace: target => calls.push(target),
      resolve: () => ({ fullPath: '/new' }) },
  }
  mixin.mounted.call(vm)
  return { calls, vm, mixin }
}

const filters = { serverId: '1001', uid: '001', order: 'false',
  from: '2026-12-01 00:00:00', to: '2026-12-31 23:59:59' }

test('restore a deep link and keep submitted filters while paging', () => {
  const { calls, vm } = setup(filters)
  assert.deepEqual(calls, [3])
  assert.equal(vm.selectedServer, '1001')
  assert.equal(vm.uid, '001')
  assert.equal(vm.order, false)
  assert.deepEqual(vm.selected_time, [filters.from, filters.to])
  vm.uid = '002'
  vm.goToPage(4)
  assert.deepEqual(calls.at(-1).query, filters)
  vm.searchList()
  assert.deepEqual(calls.at(-1).params, { id: '1' })
  assert.deepEqual(calls.at(-1).query, { ...filters, uid: '002' })
})

test('back navigation restores filters and rejects incomplete or reversed dates', () => {
  const { calls, vm, mixin } = setup(filters)
  for (const to of ['', '2025-12-31 23:59:59', 'bad']) {
    vm.$route.query = { ...filters, to }
    mixin.watch['$route.fullPath'].call(vm, '/changed', '/original')
    assert.deepEqual(vm.tableData, [])
  }
  assert.deepEqual(calls, [3])
  vm.$route.query = filters
  mixin.watch['$route.fullPath'].call(vm, '/original', '/changed')
  assert.deepEqual(calls, [3, 3])
})

test('invalid and oversized pages are corrected without losing filters', () => {
  for (const id of ['abc', '-1', '0', '100001']) {
    assert.equal(setup(filters, id).calls[0].params.id, '1')
  }
  const { calls, vm, mixin } = setup(filters)
  mixin.watch.total_size.call(vm, 25)
  assert.deepEqual(calls.at(-1), { name: 'ItemProduce', params: { id: '2' }, query: filters })
})

test('zero report type is a valid filter', () => {
  const { vm, calls } = setup({ type: '0' }, '2', {
    fields: ['type'], required: ['type'], range: null, server: null,
  })
  assert.equal(vm.type, 0)
  assert.deepEqual(calls, [2])
})
