import type { MapDocument } from '#shared/map_document'
import type { LaidNode, LayoutResult } from './layout'
import { findNode, isDescendant, type MoveTarget } from './tree'

export type DropTarget = MoveTarget & { indicator: { x: number; y: number; w: number } }

const BAND = 8

const inBox = (n: LaidNode, p: { x: number; y: number }) =>
  p.x >= n.x && p.x <= n.x + n.w && p.y >= n.y - n.h / 2 && p.y <= n.y + n.h / 2

/** Cible de dépôt (coordonnées carte) pour un nœud glissé, ou `null` si le dépôt est interdit. */
export function dropTarget(
  layout: LayoutResult,
  doc: MapDocument,
  draggedId: string,
  point: { x: number; y: number }
): DropTarget | null {
  const root = doc.root
  const dragged = findNode(root, draggedId)
  if (!dragged || draggedId === root.id) return null
  const forbidden = (id: string) => id === draggedId || isDescendant(root, draggedId, id)

  // 1. sur la boîte d'un nœud
  for (const id of layout.order) {
    const n = layout.nodes.get(id)!
    if (!inBox(n, point)) continue
    if (forbidden(id)) return null
    const parent = findNode(root, id)!
    const index = parent.children.filter((c) => c.id !== draggedId).length
    const indicator = { x: n.x, y: n.y + n.h / 2 + 4, w: n.w }
    if (id === root.id) {
      return { parentId: id, index, side: point.x < n.x + n.w / 2 ? 'left' : 'right', indicator }
    }
    return { parentId: id, index, indicator }
  }

  // 2. entre deux frères visibles (même côté sous la racine)
  for (const id of layout.order) {
    const parent = findNode(root, id)!
    if (parent.collapsed || parent.children.length < 2) continue
    const kids = parent.children
    for (let i = 0; i < kids.length - 1; i++) {
      const [a, b] = [kids[i], kids[i + 1]]
      if (a.id === draggedId || b.id === draggedId) continue
      if (id === root.id && (a.side ?? 'right') !== (b.side ?? 'right')) continue
      const na = layout.nodes.get(a.id)
      const nb = layout.nodes.get(b.id)
      if (!na || !nb || forbidden(id)) continue
      const top = na.y + na.h / 2
      const bottom = nb.y - nb.h / 2
      const x0 = Math.min(na.x, nb.x) - BAND
      const x1 = Math.max(na.x + na.w, nb.x + nb.w) + BAND
      if (point.x < x0 || point.x > x1 || point.y < top - BAND || point.y > bottom + BAND) continue
      const index = kids.filter((c) => c.id !== draggedId).findIndex((c) => c.id === b.id)
      return {
        parentId: id,
        index,
        ...(id === root.id ? { side: b.side ?? 'right' } : {}),
        indicator: { x: Math.min(na.x, nb.x), y: (top + bottom) / 2, w: Math.max(na.w, nb.w) },
      }
    }
  }
  return null
}
