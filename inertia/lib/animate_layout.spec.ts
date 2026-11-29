import { describe, expect, it } from 'vitest'
import type { LaidNode, LayoutResult } from './layout'
import { interpolateLayout } from './animate_layout'

function node(id: string, parentId: string | null, x: number, y: number): LaidNode {
  return {
    id,
    parentId,
    depth: parentId ? 1 : 0,
    side: parentId ? 'right' : null,
    branch: 0,
    x,
    y,
    w: 50,
    h: 20,
    lines: [id],
    hiddenCount: 0,
  }
}
function layout(...nodes: LaidNode[]): LayoutResult {
  return {
    nodes: new Map(nodes.map((n) => [n.id, n])),
    order: nodes.map((n) => n.id),
    bounds: { x0: 0, y0: 0, x1: 100, y1: 100 },
  }
}

describe('interpolateLayout', () => {
  const a = layout(node('r', null, 0, 0), node('a', 'r', 100, 40))
  const b = layout(node('r', null, 10, 0), node('a', 'r', 200, 80), node('n', 'a', 300, 120))

  it('t = 0 : positions de départ', () => {
    const r = interpolateLayout(a, b, 0)
    expect(r.nodes.get('a')!.x).toBe(100)
    expect(r.nodes.get('a')!.y).toBe(40)
  })
  it('t = 1 : positions cibles exactes', () => {
    const r = interpolateLayout(a, b, 1)
    expect(r.nodes.get('a')!.x).toBe(200)
    expect(r.nodes.get('n')!.y).toBe(120)
    expect(r.bounds).toEqual(b.bounds)
  })
  it('interpole à mi-chemin', () => {
    expect(interpolateLayout(a, b, 0.5).nodes.get('a')!.x).toBe(150)
  })
  it('nouveau nœud à t = 0 : position du parent', () => {
    const n = interpolateLayout(a, b, 0).nodes.get('n')!
    expect(n.x).toBe(100)
    expect(n.y).toBe(40)
  })
  it('nœud disparu absent', () => {
    expect(interpolateLayout(b, a, 0.5).nodes.has('n')).toBe(false)
  })
  it('sans départ : cible telle quelle', () => {
    expect(interpolateLayout(null, b, 0.2).nodes.get('a')!.x).toBe(200)
  })
})
