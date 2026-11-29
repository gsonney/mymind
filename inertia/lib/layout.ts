import type { MapDocument, MapNode, Side } from '#shared/map_document'
import { measureNode, type WidthOf } from './text_measure'

export interface LaidNode {
  id: string
  parentId: string | null
  depth: number
  side: Side | null
  branch: number
  x: number
  y: number
  w: number
  h: number
  lines: string[]
  hiddenCount: number
}

export interface LayoutResult {
  nodes: Map<string, LaidNode>
  order: string[]
  bounds: { x0: number; y0: number; x1: number; y1: number }
}

export const SPACING = { rootGap: 70, levelGap: 44, leafStep: 37, groupGap: 26 }

function countDesc(node: MapNode): number {
  return node.children.reduce((s, c) => s + 1 + countDesc(c), 0)
}

function visibleChildren(node: MapNode): MapNode[] {
  return node.collapsed ? [] : node.children
}

function sideOf(child: MapNode): Side {
  return child.side ?? 'right'
}

function createMetrics(widthOf: WidthOf) {
  const measures = new Map<string, ReturnType<typeof measureNode>>()
  const measure = (node: MapNode, depth: number) => {
    let m = measures.get(node.id)
    if (!m) measures.set(node.id, (m = measureNode(node.text, depth, widthOf)))
    return m
  }
  const slots = new Map<string, number>()
  const slotOf = (node: MapNode, depth: number): number => {
    let s = slots.get(node.id)
    if (s === undefined) {
      const kids = visibleChildren(node)
      const own = Math.max(SPACING.leafStep, measure(node, depth).h + 8)
      s = kids.length
        ? Math.max(
            kids.reduce((t, c) => t + slotOf(c, depth + 1), 0) +
              (depth >= 1 ? SPACING.groupGap : 0),
            own
          )
        : own
      slots.set(node.id, s)
    }
    return s
  }
  return { measure, slotOf }
}

function sideTotals(
  doc: MapDocument,
  slotOf: (n: MapNode, d: number) => number
): Record<Side, number> {
  const totals: Record<Side, number> = { left: 0, right: 0 }
  for (const c of visibleChildren(doc.root)) totals[sideOf(c)] += slotOf(c, 1)
  return totals
}

export function layoutMap(doc: MapDocument, widthOf: WidthOf): LayoutResult {
  const nodes = new Map<string, LaidNode>()
  const order: string[] = []
  const { measure, slotOf } = createMetrics(widthOf)

  const rootM = measure(doc.root, 0)
  const root: LaidNode = {
    id: doc.root.id,
    parentId: null,
    depth: 0,
    side: null,
    branch: -1,
    x: -rootM.w / 2,
    y: 0,
    w: rootM.w,
    h: rootM.h,
    lines: rootM.lines,
    hiddenCount: doc.root.collapsed ? countDesc(doc.root) : 0,
  }
  nodes.set(root.id, root)
  order.push(root.id)

  const place = (
    node: MapNode,
    parent: LaidNode,
    depth: number,
    side: Side,
    branch: number,
    slotTop: number
  ) => {
    const slot = slotOf(node, depth)
    const m = measure(node, depth)
    const gap = parent.depth === 0 ? SPACING.rootGap : SPACING.levelGap
    const laid: LaidNode = {
      id: node.id,
      parentId: parent.id,
      depth,
      side,
      branch,
      x: side === 'right' ? parent.x + parent.w + gap : parent.x - gap - m.w,
      y: slotTop + slot / 2,
      w: m.w,
      h: m.h,
      lines: m.lines,
      hiddenCount: node.collapsed ? countDesc(node) : 0,
    }
    nodes.set(laid.id, laid)
    order.push(laid.id)
    const kids = visibleChildren(node)
    const kidsTotal = kids.reduce((s, c) => s + slotOf(c, depth + 1), 0)
    let top = slotTop + (slot - kidsTotal) / 2
    for (const k of kids) {
      place(k, laid, depth + 1, side, branch, top)
      top += slotOf(k, depth + 1)
    }
  }

  const rootKids = visibleChildren(doc.root)
  const totals = sideTotals(doc, slotOf)
  const offsets: Record<Side, number> = { left: -totals.left / 2, right: -totals.right / 2 }
  rootKids.forEach((c, i) => {
    const side = sideOf(c)
    place(c, root, 1, side, i, offsets[side])
    offsets[side] += slotOf(c, 1)
  })

  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  for (const v of nodes.values()) {
    x0 = Math.min(x0, v.x)
    x1 = Math.max(x1, v.x + v.w)
    y0 = Math.min(y0, v.y - v.h / 2)
    y1 = Math.max(y1, v.y + v.h / 2)
  }
  return { nodes, order, bounds: { x0, y0, x1, y1 } }
}

/** Côté dont le contenu visible est le plus léger (Σ slots) ; égalité → 'right'. */
export function lighterSide(doc: MapDocument, widthOf: WidthOf): Side {
  const t = sideTotals(doc, createMetrics(widthOf).slotOf)
  return t.left < t.right ? 'left' : 'right'
}
