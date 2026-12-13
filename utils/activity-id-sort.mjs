/**
 * Sort activity cards by their numeric ID.
 * @template {{id: number}} T
 * @param {readonly T[]} activities
 * @returns {T[]}
 */
export function sortActivitiesById(activities) {
  return [...activities].sort((a, b) => a.id - b.id)
}
