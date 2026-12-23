// The admin activity editor protects these rows. The preview uses the live server mapping.
const scheduleActivitiesByControllerId: Record<number, number[]> = {
  4: [18, 19],
  9: [46, 47],
  10: [54, 53],
  5: [25, 27],
  7: [34, 35],
  6: [24, 241, 31],
  8: [43, 242, 999],
  99: [901, 902],
  11: [56, 57],
  12: [109, 110],
  98: [903],
  13: [116, 117],
  15: [126, 127],
  40: [128],
  17: [78, 79],
  41: [131, 243],
  19: [132, 271, 133],
  42: [32, 33, 137],
  21: [144, 145],
  20: [146],
  23: [147, 148],
  43: [149],
  25: [121, 150],
  24: [151],
  26: [157, 158],
  44: [160],
  27: [161, 260],
  29: [163, 164],
  28: [166],
  103: [1123, 1124, 272, 141],
}

export function getGachaScheduleActivities(poolId: number) {
  return scheduleActivitiesByControllerId[poolId] ?? []
}

export const linkedGachaPools = new Map(
  Object.entries(scheduleActivitiesByControllerId).flatMap(([pool, ids]) =>
    ids.map(id => [id, Number(pool)] as const)),
)
