/**
 * Sort activity cards by their numeric ID.
 * @template {{id: number}} T
 * @param {readonly T[]} activities
 * @returns {T[]}
 */
export function sortActivitiesById(activities) {
  return [...activities].sort((a, b) => a.id - b.id)
}

/**
 * Keep cards with the same banner together. The lowest ID determines
 * the position of each group, and IDs ascend within the group.
 * @template {{id: number, imageUrl?: string, fields?: {TabAtlas?: string, TabIcon?: string}}} T
 * @param {readonly T[]} activities
 * @returns {T[]}
 */
export function sortActivitiesByImage(activities) {
  const groups = new Map()

  for (const activity of sortActivitiesById(activities)) {
    const { TabAtlas, TabIcon } = activity.fields ?? {}
    const key = TabAtlas && TabIcon ? TabAtlas + '/' + TabIcon : activity.imageUrl || activity
    const group = groups.get(key)
    if (group) {
      group.push(activity)
    } else {
      groups.set(key, [activity])
    }
  }

  return [...groups.values()].flat()
}
