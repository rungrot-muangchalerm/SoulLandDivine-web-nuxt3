import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import ts from 'typescript'
import NodeCache from 'node-cache'
import { randomUUID } from 'node:crypto'

// Only explicitly mocked imports are available. No connection to the game or database.
function load(name, mocks) {
  const source = readFileSync(new URL('../server/utils/' + name + '.ts', import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  })
  const exports = {}
  Function('exports', 'require', 'createError', outputText)(exports, key => {
    assert.ok(Object.hasOwn(mocks, key), key)
    return mocks[key]
  }, options => new Error(options.message))
  return exports
}

function setup(players, missing = 0) {
  const packets = []
  const delivered = new Set()
  const db = {
    async execute(sql, args) {
      if (sql.includes('FROM `character`')) {
        assert.match(sql, /SELECT DISTINCT uid/)
        const [min, end] = sql.includes('uid >= ?') ? args : [0, Infinity]
        return [players.filter(p => p.uid >= min && p.uid < end &&
          (!sql.includes('channelName = ?') || p.channel === args.at(-1)))]
      }
      assert.match(sql, /CAST\(uid AS CHAR\).*email_items.*owner_uid = \? AND email_id = \?/)
      const [uid, mailId] = args
      if (!mailId) assert.deepEqual(args.slice(2), ['test', 'admin', 'body', '9097:9:370'])
      const rows = [{ id: '18314287211884642314' }]
      if (delivered.has(uid)) rows.push({ id: '18314287211884642315' })
      return [rows]
    },
  }
  const delivery = load('email-delivery', {
    './database': { getGameDatabase: () => db },
    'node:timers/promises': { setTimeout: async () => {} },
    './game-server': {
      async sendGamePacket(payload, protocol, channel) {
        packets.push({ payload, protocol, channel })
        const uid = payload.uid || Number(payload.serverIdAndUid.split(':')[1])
        if (uid !== missing) delivered.add(uid)
        return { result: 1 }
      },
    },
  })
  const queue = load('custom-email-queue', {
    './email-delivery': delivery, 'node:crypto': { randomUUID }, 'node-cache': { default: NodeCache },
  })
  return { packets, ...delivery, ...queue }
}

const job = { title: 'test', content: 'body', senderName: 'admin', username: 'admin', channel: 'default' }

test('broadcast queues one personal packet per eligible UID and detects missing mail despite ACK', async () => {
  const players = Array.from({ length: 272 }, (_, i) => ({ uid: 100100001 + i, channel: 'default' }))
  const api = setup([...players, { uid: 100200001, channel: 'default' }, { uid: 100100300, channel: 'other' }], 100100003)
  const targets = await api.broadcastTargets(1001, 'default')
  assert.equal(targets.length, 272)
  assert.equal((await api.broadcastTargets(0, 'default')).length, 273)
  assert.deepEqual(await api.broadcastTargets(1003, 'default'), [])
  const id = api.enqueueCustomEmail({ ...job, targets, rewardBatches: [{ rewards: ['9097:9:370'], repeatCount: 1 }] })
  await new Promise(resolve => setImmediate(resolve))
  const status = api.getCustomEmailJob(id)
  assert.equal(status.sent, 271)
  assert.equal(status.failedCount, 1)
  assert.equal(status.result, 0)
  assert.match(status.failures[0].recipient, /100100003/)
  assert.deepEqual(api.packets.map(p => p.payload.uid), players.map(p => p.uid))
  assert.ok(api.packets.every(p => p.protocol === 10045 && p.payload.serverId === 1001 && p.channel === 'default'))
})

test('template delivery uses the per-player protocol and rejects UID zero or wrong server', async () => {
  const api = setup([])
  const template = { ...job, mailId: 5 }
  for (const uid of [0, 100200001]) {
    await assert.rejects(api.deliverEmail(template, { serverId: 1001, uid }, ''), /UID/)
  }
  await api.deliverEmail(template, { serverId: 1001, uid: 100100001 }, '9095:9:370')
  assert.deepEqual(api.packets, [{
    protocol: 15003, channel: 'default',
    payload: { mailId: 5, serverIdAndUid: '1001:100100001', reward: '9095:9:370' },
  }])
})

test('template packet keeps the exact decimal quantity past JS safe integer range', async () => {
  const api = setup([])
  const reward = '501:1:9223372036854775807'
  await api.deliverEmail({ ...job, mailId: 5 }, { serverId: 1001, uid: 100100001 }, reward)
  assert.equal(api.packets.length, 1)
  assert.equal(api.packets[0].payload.reward, reward)
})
