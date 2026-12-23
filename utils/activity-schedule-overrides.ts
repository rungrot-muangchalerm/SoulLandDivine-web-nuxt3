import { linkedGachaPools } from './gacha-schedule-links'

const permanentEnd = '9999-12-31 23:59:59'
const closedCampTime = '0:00:00:00'

export const PROTECTED_RECHARGE_ACTIVITY_IDS = [1, 6, 7, 8]
export const GACHA_LINKED_RECHARGE_ACTIVITY_IDS = [...linkedGachaPools.keys()]

export function isProtectedRechargeActivity(configId: string, id: number) {
  return configId === 'recharge-tabs' && PROTECTED_RECHARGE_ACTIVITY_IDS.includes(id)
}

export function isGachaLinkedRechargeActivity(configId: string, id: number) {
  return configId === 'recharge-tabs' && GACHA_LINKED_RECHARGE_ACTIVITY_IDS.includes(id)
}

export function getGachaLinkedRechargeActivityMessage(configId: string, id: number) {
  if (!isGachaLinkedRechargeActivity(configId, id)) return undefined
  return `กิจกรรม ID ${id} เปิดตามรอบตู้กาชา ID ${linkedGachaPools.get(id)}`
}

export const getGachaLinkedRechargeActivityNotice = getGachaLinkedRechargeActivityMessage



export const BOSS_LINKED_RECHARGE_ACTIVITY_IDS = [255, 29, 239, 21, 22, 257, 23, 240, 38, 256, 258]
const bossParentByFollowerActivityId: Record<number, number> = {
  255: 10,
  29: 11,
  239: 12,
  21: 13,
  22: 14,
  257: 15,
  23: 16,
  240: 17,
  38: 18,
  256: 19,
  258: 20,
}

/** Resolve actual follower activities from the full API result, not the
 * independently manageable list (which intentionally hides followers).
 * Same mapping powers the disabled child controls and the parent previews.
 */
export function getBossLinkedRechargeActivities<T extends { id: number; configId: string }>(
  configId: string,
  bossId: number,
  activities: readonly T[],
): T[] {
  if (configId !== 'recharge-tabs' || !Number.isSafeInteger(bossId)) return []
  return activities.filter(
    activity => activity.configId === 'recharge-tabs'
      && bossParentByFollowerActivityId[activity.id] === bossId,
  )
}

export function getBossLinkedRechargeParentId(configId: string, childId: number): number | undefined {
  return configId === 'recharge-tabs' ? bossParentByFollowerActivityId[childId] : undefined
}
export function isBossLinkedRechargeActivity(configId: string, id: number) {
  return configId === 'recharge-tabs' && bossParentByFollowerActivityId[id] !== undefined
}

export function getBossLinkedRechargeActivityNotice(configId: string, id: number) {
  if (!isBossLinkedRechargeActivity(configId, id)) return undefined
  return 'เปิด–ปิดตามกิจกรรมบอสธีม ID ' + bossParentByFollowerActivityId[id] + ' เท่านั้น'
}

/** Super Sales parents ordered by increasing Shrekland cumulative-score ceiling.
 * Periods 4 and 5 tie at 100000 points; preserve their period order.
 * The child ID is never a standalone activity controller.
 */
export const SUPER_SALES_SHREKLAND_LINKS = [
  { superSalesId: 207, shreklandId: 269, period: 1, maxScore: 15000 },
  { superSalesId: 212, shreklandId: 270, period: 2, maxScore: 30000 },
  { superSalesId: 216, shreklandId: 279, period: 3, maxScore: 50000 },
  { superSalesId: 220, shreklandId: 122, period: 4, maxScore: 100000 },
  { superSalesId: 222, shreklandId: 130, period: 5, maxScore: 100000 },
] as const

const superSalesParentByShreklandId: Record<number, number> = Object.fromEntries(
  SUPER_SALES_SHREKLAND_LINKS.map(link => [link.shreklandId, link.superSalesId]),
)

export function getSuperSalesLinkedShreklandParentId(configId: string, childId: number): number | undefined {
  return configId === 'recharge-tabs' ? superSalesParentByShreklandId[childId] : undefined
}

export function isSuperSalesLinkedShreklandActivity(configId: string, id: number) {
  return getSuperSalesLinkedShreklandParentId(configId, id) !== undefined
}

export function getSuperSalesLinkedShreklandActivityNotice(configId: string, id: number) {
  const parentId = getSuperSalesLinkedShreklandParentId(configId, id)
  return parentId !== undefined
    ? 'เปิด–ปิดตามกิจกรรม Super Sales ID ' + parentId + ' เท่านั้น'
    : undefined
}

export function getSuperSalesLinkedShreklandActivities<T extends { id: number; configId: string }>(
  configId: string,
  parentId: number,
  activities: readonly T[],
): T[] {
  if (configId !== 'recharge-tabs') return []
  return activities.filter(activity => activity.configId === 'recharge-tabs'
    && superSalesParentByShreklandId[activity.id] === parentId)
}
function isPermanentGift(configId: string, id: number) {
  return configId === 'recharge-tabs' && [15, 16, 20].includes(id)
}

function isDragonBoat(configId: string, id: number) {
  return configId === 'recharge-tabs' && [33, 138, 152, 162].includes(id)
}

export function isControlledRechargeActivity(configId: string, id: number) {
  if (isPermanentGift(configId, id) || isDragonBoat(configId, id)) return true
  return isGachaLinkedRechargeActivity(configId, id) || isBossLinkedRechargeActivity(configId, id)
    || isSuperSalesLinkedShreklandActivity(configId, id)
}

export function getControlledRechargeActivityMessage(configId: string, id: number) {
  if (isPermanentGift(configId, id)) return 'กิจกรรมถาวร เซิร์ฟเวอร์เปิดให้อัตโนมัติ'
  if (isDragonBoat(configId, id)) return 'Dragon Boat follows the monthly server calendar.'
  return getBossLinkedRechargeActivityNotice(configId, id)
    ?? getSuperSalesLinkedShreklandActivityNotice(configId, id)
    ?? getGachaLinkedRechargeActivityMessage(configId, id)
}

export function getActivityOverrideFields(
  configId: string,
  active: boolean,
  now: Date,
): Record<string, string> {
  const nowText = formatDateTime(now)
  switch (configId) {
    case 'recharge-time':
    case 'direct-purchase-time':
      return {
        ShowStart: active ? nowText : permanentEnd,
        ShowEnd: permanentEnd,
        ShowWeekStart: '',
        ShowWeekEnd: '',
        TabShowEnd: active ? permanentEnd : nowText,
        GiveReward: active ? permanentEnd : nowText,
      }
    case 'recharge-tabs':
      return active
        ? {
            ShowStart: nowText,
            ShowEnd: permanentEnd,
            ShowWeekStart: '',
            ShowWeekEnd: '',
            TabShowEnd: permanentEnd,
            GiveReward: permanentEnd,
            OpenStart: '-1',
            OpenEnd: '0',
          }
        : {
            ShowStart: '',
            ShowEnd: '',
            ShowWeekStart: '',
            ShowWeekEnd: '',
            TabShowEnd: nowText,
            GiveReward: nowText,
            OpenStart: '-1',
            OpenEnd: '0',
          }
    case 'activity-info':
      return {
        OpenStart: '-1',
        OpenEnd: '0',
        StartDate: active ? nowText : permanentEnd,
        EndDate: permanentEnd,
        StartTime: '00:00:00',
        EndTime: '24:00:00',
      }
    case 'special-activity':
      return { OpenStart: active ? nowText : permanentEnd, OpenEnd: permanentEnd }
    case 'special-activity-table':
      return { ShowStart: active ? nowText : permanentEnd, ShowEnd: permanentEnd }
    case 'overseas-activity':
      return {
        ActivityStart: active ? nowText : permanentEnd,
        ActivityEnd: permanentEnd,
        TabShowEnd: permanentEnd,
      }
    case 'camp-timers':
      return {
        BeginTime: active ? '0:00:00:00' : closedCampTime,
        EndTime: active ? '8:00:00:00' : closedCampTime,
      }
    case 'integral-boss':
      return active
        ? { Opentime: '00:00', PreStartTime: '0', Lastime: '1440' }
        : { Opentime: '' }
    case 'theme-boss-time':
      return active
        ? { StartTime: '00:00', EndTime: '24:00' }
        : { StartTime: '23:59', EndTime: '23:59' }
    case 'hunting-unlocks':
      return { OpenTime: active ? '2000-01-01 00:00:00' : permanentEnd }
    case 'wish-pool':
      return { OpenTime: active ? '0:0' : '36500:23' }
    default:
      throw new Error(`Unsupported activity schedule: ${configId}`)
  }
}

export function isActivityAlwaysOpen(configId: string, fields: Record<string, string>) {
  switch (configId) {
    case 'recharge-tabs':
    case 'recharge-time':
    case 'direct-purchase-time':
      return fields.ShowStart !== undefined
        && fields.ShowStart !== ''
        && fields.ShowStart !== permanentEnd
        && fields.ShowEnd === permanentEnd
        && fields.ShowWeekStart === ''
        && fields.ShowWeekEnd === ''
    case 'activity-info':
      return fields.OpenStart === '-1'
        && fields.OpenEnd === '0'
        && fields.EndDate === permanentEnd
        && fields.StartTime === '00:00:00'
        && fields.EndTime === '24:00:00'
        && fields.StartDate !== permanentEnd
    case 'special-activity':
      return fields.OpenStart !== undefined
        && fields.OpenStart !== permanentEnd
        && fields.OpenEnd === permanentEnd
    case 'special-activity-table':
      return fields.ShowStart !== undefined
        && fields.ShowStart !== permanentEnd
        && fields.ShowEnd === permanentEnd
    case 'overseas-activity':
      return fields.ActivityStart !== undefined
        && fields.ActivityStart !== permanentEnd
        && fields.ActivityEnd === permanentEnd
        && fields.TabShowEnd === permanentEnd
    case 'camp-timers':
      return fields.BeginTime === '0:00:00:00' && fields.EndTime === '8:00:00:00'
    case 'integral-boss':
      return fields.Opentime === '00:00' && fields.PreStartTime === '0' && fields.Lastime === '1440'
    case 'theme-boss-time':
      return fields.StartTime === '00:00' && fields.EndTime === '24:00'
    case 'hunting-unlocks':
      return fields.OpenTime === '2000-01-01 00:00:00'
    case 'wish-pool':
      return fields.OpenTime === '0:0'
    default:
      return false
  }
}

export function isActivityForceClosed(configId: string, fields: Record<string, string>) {
  switch (configId) {
    case 'recharge-time':
    case 'direct-purchase-time':
      return fields.ShowStart === permanentEnd && fields.ShowEnd === permanentEnd
    case 'recharge-tabs':
      return fields.ShowStart === '' && fields.ShowEnd === ''
    case 'activity-info':
      return fields.StartDate === permanentEnd && fields.EndDate === permanentEnd
    case 'special-activity':
      return fields.OpenStart === permanentEnd && fields.OpenEnd === permanentEnd
    case 'special-activity-table':
      return fields.ShowStart === permanentEnd && fields.ShowEnd === permanentEnd
    case 'overseas-activity':
      return fields.ActivityStart === permanentEnd && fields.ActivityEnd === permanentEnd
    case 'camp-timers':
      return fields.BeginTime === closedCampTime && fields.EndTime === closedCampTime
    case 'integral-boss':
      return fields.Opentime === ''
    case 'theme-boss-time':
      return fields.StartTime === '23:59' && fields.EndTime === '23:59'
    case 'hunting-unlocks':
      return fields.OpenTime === permanentEnd
    case 'wish-pool':
      return fields.OpenTime === '36500:23'
    default:
      return false
  }
}

function formatDateTime(date: Date) {
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}
