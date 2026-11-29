/** Date longue en français, ex. « 29 novembre 2026 à 09:19 ». */
export function formatDate(date: string): string {
  const d = new Date(date)
  if (Number.isNaN(d.getTime())) return date
  return d.toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })
}
