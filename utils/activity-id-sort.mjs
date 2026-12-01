/**
 * Sort by numeric ID and keep Theme Boss rows together at their lowest ID.
 * @template {{id: number, configId?: string, giftType?: number}} T
 * @param {readonly T[]} activities
 * @returns {T[]}
 */
export function sortActivitiesById(activities) {
  const isThemeBoss = (activity) => activity.configId === 'recharge-tabs' && activity.giftType === 11
  const firstBossId = activities.reduce(
    (lowest, activity) => isThemeBoss(activity) ? Math.min(lowest, activity.id) : lowest,
    Infinity,
  )
  const sortId = (activity) => isThemeBoss(activity) ? firstBossId : activity.id

  return [...activities].sort((a, b) => sortId(a) - sortId(b) || Number(isThemeBoss(b)) - Number(isThemeBoss(a)) || a.id - b.id)
}
