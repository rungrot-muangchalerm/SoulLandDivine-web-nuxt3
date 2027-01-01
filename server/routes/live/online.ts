import type { Peer } from 'crossws'
import Redis from 'ioredis'

// One subscription per web process for server 1001, gate 1.
const key = 'soulland:online:1001:1'
const peers = new Set<Peer>()
let subscriber: Redis | undefined
let latest: number | null = null
let expiry: ReturnType<typeof setTimeout> | undefined
let revision = 0

function send(peer: Peer) {
  try {
    peer.send(JSON.stringify({ online: latest }))
  } catch {
    peers.delete(peer)
  }
}

function update(value: string | null, lifetime = 12000) {
  revision++
  clearTimeout(expiry)
  const count = value && /^\d+$/.test(value) ? Number(value) : null
  latest = Number.isSafeInteger(count) && lifetime > 0 ? count : null
  if (latest !== null) expiry = setTimeout(() => update(null), lifetime)
  // Heartbeats also let browsers detect a half-open connection.
  for (const peer of peers) send(peer)
}

function listen() {
  if (subscriber) return
  const config = useRuntimeConfig()
  const reader = new Redis({
    host: config.gameRedisHost, port: Number(config.gameRedisPort),
    password: config.gameRedisPassword || undefined, db: 10,
    maxRetriesPerRequest: 1, connectTimeout: 3000, autoResubscribe: false,
  })
  const sub = subscriber = reader.duplicate()
  reader.on('error', () => {})
  sub.on('error', () => update(null))
  sub.on('close', () => update(null))
  sub.on('message', (_, value) => update(value))
  sub.on('ready', async () => {
    try {
      await sub.subscribe(key)
      const before = revision
      const [value, ttl] = await Promise.all([reader.get(key), reader.pttl(key)])
      if (revision === before) update(value, ttl)
    } catch {
      sub.disconnect(true)
    }
  })
  useNitroApp().hooks.hook('close', () => {
    clearTimeout(expiry)
    sub.disconnect()
    reader.disconnect()
  })
}

export default defineWebSocketHandler({
  open(peer) {
    listen()
    peers.add(peer)
    send(peer)
  },
  message(peer) { peer.close(1008, 'Read only') },
  close(peer) { peers.delete(peer) },
  error(peer) { peers.delete(peer) },
})
