import { setTimeout as delay } from 'node:timers/promises'
import { getGameDatabase } from './database'
import { sendGamePacket } from './game-server'

export interface EmailTarget {
  serverId: number
  uid: number
}

export async function broadcastTargets(serverId: number, channel: string): Promise<EmailTarget[]> {
  if (!Number.isSafeInteger(serverId) || serverId < 0 || serverId > 21474 || channel === '*') {
    throw createError({ statusCode: 400, message: 'เซิร์ฟเวอร์หรือช่องทางไม่ถูกต้อง' })
  }
  const clauses = ['uid BETWEEN 100000 AND 2147483647']
  const params: (string | number)[] = []
  if (serverId) {
    clauses.push('uid >= ? AND uid < ?')
    params.push(serverId * 100000, (serverId + 1) * 100000)
  }
  if (channel) {
    clauses.push('channelName = ?')
    params.push(channel)
  }
  const [rows] = await getGameDatabase().execute(
    'SELECT DISTINCT uid FROM `character` WHERE ' + clauses.join(' AND ') + ' ORDER BY uid',
    params,
  )
  return (rows as Array<{ uid: number }>).map(({ uid }) => ({
    uid: Number(uid), serverId: Math.floor(Number(uid) / 100000),
  }))
}

interface Delivery {
  channel: string
  title: string
  senderName: string
  content: string
  mailId?: number
}

export async function deliverEmail(job: Delivery, target: EmailTarget, reward: string) {
  const { serverId, uid } = target
  if (!Number.isSafeInteger(uid) || uid <= 0 || serverId <= 0 || Math.floor(uid / 100000) !== serverId) {
    throw new Error('UID ไม่ตรงกับเซิร์ฟเวอร์')
  }
  const { mailId, title, senderName, content } = job
  // The game accepts the packet before RelationServer inserts the mail.
  // Keep 64-bit IDs as strings and exclude existing copies, even for identical rewards.
  async function matchingIds() {
    const clauses = ['owner_uid = ?', 'email_id = ?']
    const args: (string | number)[] = [uid, mailId || 0]
    if (!mailId) {
      clauses.push('BINARY title = ?', 'BINARY from_name = ?', 'BINARY body = ?')
      args.push(title, senderName, content)
    }
    // With no override a template supplies its own default rewards.
    if (!mailId || reward) {
      clauses.push("BINARY COALESCE(reward, '') = ?")
      args.push(reward)
    }
    const [rows] = await getGameDatabase().execute(
      'SELECT CAST(uid AS CHAR) AS id FROM email_items WHERE ' + clauses.join(' AND '), args,
    )
    return (rows as Array<{ id: string }>).map(row => row.id)
  }
  const before = new Set(await matchingIds())
  const payload = mailId
    ? { mailId, serverIdAndUid: `${serverId}:${uid}`, reward }
    : { serverId, uid, title, senderName, content, reward }
  const result = await sendGamePacket(payload, mailId ? 15003 : 10045, job.channel) as { result?: number } | null
  if (result?.result !== 1) throw new Error('เซิร์ฟเวอร์ไม่ยืนยันคำขอ')
  // Only retry the read. A second send could duplicate a late delivery.
  for (const ms of [50, 100, 250, 600, 1000, 2000]) {
    await delay(ms)
    if ((await matchingIds()).some(id => !before.has(id))) return
  }
  throw new Error('ยังไม่พบจดหมายใหม่ กรุณาตรวจกล่องจดหมายก่อนส่งซ้ำ')
}
