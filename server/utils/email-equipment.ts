import equipmentStarLevels from '../../data/email-equipment-star-levels.json' with { type: 'json' }
import { getEquipmentQuality } from './equipment-quality.ts'

/**
 * Inventory stores EquipmentInfo.TypeId; the game resolves Star from EquipmentModel.Star in Equipment.xml.
 * This map mirrors that server-owned catalog so the Web can filter and validate the selected TypeId.
 */
const starLevels = equipmentStarLevels as Record<string, number>

export function getEquipmentStarLevel(id: string | number): number | undefined {
  const key = String(id).trim()
  return Object.hasOwn(starLevels, key) ? starLevels[key] : undefined
}

export function getEmailEquipmentSelectionError(
  rewards: string[],
  selections: unknown,
): string | undefined {
  const equipmentIds = [...new Set(rewards.flatMap((reward) => {
    const match = /^([1-9]\d*):5:[1-9]\d*(?:@.*)?$/.exec(reward)
    return match ? [match[1]] : []
  }))]

  if (equipmentIds.length === 0) {
    return selections === undefined
      || (Array.isArray(selections) && selections.length === 0)
      ? undefined
      : 'พบข้อมูลระดับดาวของอุปกรณ์ที่ไม่ได้อยู่ในรายการรางวัล'
  }

  if (!Array.isArray(selections) || selections.length !== equipmentIds.length) {
    return 'กรุณาระบุข้อมูลคุณภาพและระดับดาวของอุปกรณ์ให้ครบ'
  }

  const expectedIds = new Set(equipmentIds)
  const validatedIds = new Set<string>()

  for (const selection of selections) {
    if (!selection || typeof selection !== 'object' || Array.isArray(selection)) {
      return 'ข้อมูลคุณภาพและระดับดาวของอุปกรณ์ไม่ถูกต้อง'
    }

    const item = selection as Record<string, unknown>
    const id = typeof item.id === 'string' ? item.id : ''
    if (!expectedIds.has(id)) {
      return 'รายการอุปกรณ์ที่ส่งมาไม่ตรงกับรายการรางวัล'
    }
    if (validatedIds.has(id)) {
      return 'พบรายการอุปกรณ์ซ้ำในข้อมูลระดับดาว'
    }

    const quality = getEquipmentQuality(id)
    const starLevel = getEquipmentStarLevel(id)
    if (quality === undefined || starLevel === undefined) {
      return `ไม่พบข้อมูลอุปกรณ์ ${id} ใน Game Server`
    }
    if (!Number.isSafeInteger(item.quality) || item.quality !== quality) {
      return `คุณภาพของอุปกรณ์ ${id} ไม่ตรงกับข้อมูล Game Server`
    }
    if (!Number.isSafeInteger(item.starLevel) || item.starLevel !== starLevel) {
      return `ระดับดาวของอุปกรณ์ ${id} ไม่ตรงกับข้อมูล Game Server`
    }

    validatedIds.add(id)
  }

  if (validatedIds.size !== equipmentIds.length) {
    return 'ข้อมูลอุปกรณ์ไม่ตรงกับรายการรางวัล'
  }

  return undefined
}
