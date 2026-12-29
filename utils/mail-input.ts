export const MAX_MAIL_QUANTITY = '9223372036854775807'
const MAX_INT = '2147483647'

// Non-stackable rewards use per-object creation or one mail per ring.
export function mailQuantityLimit(type: string) {
  return ['1', '2', '9'].includes(type) ? MAX_MAIL_QUANTITY : MAX_INT
}

export function validMailQuantity(value: string, type: string) {
  const limit = mailQuantityLimit(type)
  return /^[1-9]\d*$/.test(value) && (value.length < limit.length || (value.length === limit.length && value <= limit))
}

export function validEmailReward(value: string) {
  const match = /^([1-9]\d*):(1|2|3|4|5|6|7|9|11|13|21):([1-9]\d*)(?:@([0-9:]+))?$/.exec(value)
  if (!match || !validMailQuantity(match[3], match[2])) return false
  if (match[2] === '3' && !/^[1-9]\d*$/.test(match[4] || '')) return false
  return [match[1], ...(match[4] ? match[4].split(':') : [])].every(n => /^\d+$/.test(n) && Number(n) <= 2147483647)
}

export function mailRecipients(input: string, server: string) {
  if (!/^[1-9]\d{0,4}$/.test(server) || Number(server) > 21474) throw new Error('กรุณาเลือกเซิร์ฟเวอร์ให้ถูกต้อง')
  const serverId = Number(server)
  const entries = input.split('|')
  if (entries.length > 50) throw new Error('ระบุผู้รับได้ตั้งแต่ 1 ถึง 50 คนต่อครั้ง')
  const seen = new Set<number>()
  return entries.map(entry => {
    const match = /^(?:([1-9]\d*):)?(\d{1,10})$/.exec(entry.trim())
    if (!match || !Number(match[2])) throw new Error('กรอก UID เช่น 001 หรือ 100100001 คั่นหลายคนด้วย |')
    const digits = match[2]
    const uid = digits.length <= 5 ? serverId * 100000 + Number(digits) : Number(digits)
    if ((match[1] && match[1] !== server) || uid > 2147483647 || Math.floor(uid / 100000) !== serverId) {
      throw new Error('UID ' + digits + ' ไม่ตรงกับเซิร์ฟเวอร์ ' + server + ' ลองกรอกเลขสั้น เช่น 001')
    }
    if (seen.has(uid)) throw new Error('มีผู้รับซ้ำ UID ' + uid)
    seen.add(uid)
    return { serverId, uid }
  })
}
