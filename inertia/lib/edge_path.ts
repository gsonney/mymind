export interface Box {
  /** bord gauche */
  x: number
  /** centre vertical */
  y: number
  w: number
  h: number
  /** null pour la racine */
  side: 'left' | 'right' | null
}

type Point = { x: number; y: number }

export function edgeWidths(childDepth: number): [number, number] {
  return childDepth === 1 ? [11, 3.6] : [4.2, 1.4]
}

/** Forme pleine effilée : deux Bézier horizontales de largeur w0 (départ) à w1 (arrivée). */
export function taperPath(from: Point, to: Point, w0: number, w1: number): string {
  const mx = from.x + (to.x - from.x) / 2
  const h0 = w0 / 2
  const h1 = w1 / 2
  return (
    `M${from.x},${from.y - h0} C${mx},${from.y - h0} ${mx},${to.y - h1} ${to.x},${to.y - h1} ` +
    `L${to.x},${to.y + h1} C${mx},${to.y + h1} ${mx},${from.y + h0} ${from.x},${from.y + h0}Z`
  )
}

export function edgeAnchors(parent: Box, child: Box): { from: Point; to: Point } {
  const dir = child.side === 'left' ? -1 : 1
  const from =
    parent.side === null
      ? parent.x + parent.w / 2 + dir * (parent.w / 2 - 14)
      : parent.side === 'right'
        ? parent.x + parent.w - 4
        : parent.x + 4
  const to = dir === 1 ? child.x + 3 : child.x + child.w - 3
  return { from: { x: from, y: parent.y }, to: { x: to, y: child.y } }
}
