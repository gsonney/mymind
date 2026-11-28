import { describe, expect, it } from 'vitest'
import type { MapDocument, MapNode, Side } from '#shared/map_document'
import { layoutMap, lighterSide, SPACING } from './layout'
import type { WidthOf } from './text_measure'

const widthOf: WidthOf = (t) => t.length * 8

function n(id: string, children: MapNode[] = [], side?: Side, collapsed?: boolean): MapNode {
  return { id, text: id, children, side, collapsed }
}
function doc(root: MapNode): MapDocument {
  return { format: 1, title: 't', createdAt: '', updatedAt: '', root }
}
function fourBranches(): MapDocument {
  const branch = (b: string, side: Side) => n(b, [n(b + '1'), n(b + '2'), n(b + '3')], side)
  return doc(n('root', [branch('A', 'right'), branch('B', 'right'), branch('C', 'left'), branch('D', 'left')]))
}

describe('layoutMap', () => {
  it('racine centrée', () => {
    const r = layoutMap(doc(n('root')), widthOf).nodes.get('root')!
    expect(r.x).toBe(-r.w / 2)
    expect(r.y).toBe(0)
    expect(r.branch).toBe(-1)
    expect(r.side).toBeNull()
  })

  it('enfants droits et gauches en miroir', () => {
    const { nodes } = layoutMap(fourBranches(), widthOf)
    const r = nodes.get('root')!
    expect(nodes.get('A')!.x).toBe(r.x + r.w + SPACING.rootGap)
    const c = nodes.get('C')!
    expect(c.x).toBe(r.x - SPACING.rootGap - c.w)
    const c1 = nodes.get('C1')!
    expect(c1.x).toBe(c.x - SPACING.levelGap - c1.w)
  })

  it('pas de chevauchement vertical par côté', () => {
    const { nodes } = layoutMap(fourBranches(), widthOf)
    for (const side of ['left', 'right']) {
      const list = [...nodes.values()].filter((v) => v.side === side && v.depth === 2)
      list.sort((a, b) => a.y - b.y)
      expect(list.length).toBe(6)
      for (let i = 1; i < list.length; i++) {
        expect(list[i].y - list[i].h / 2).toBeGreaterThanOrEqual(list[i - 1].y + list[i - 1].h / 2)
      }
    }
  })

  it('parent centré sur ses enfants', () => {
    const { nodes } = layoutMap(fourBranches(), widthOf)
    const kids = ['A1', 'A2', 'A3'].map((i) => nodes.get(i)!)
    expect(nodes.get('A')!.y).toBeCloseTo((kids[0].y + kids[2].y) / 2)
  })

  it('nœud replié', () => {
    const d = doc(n('root', [n('A', [n('a1', [n('a11')]), n('a2')], 'right', true)]))
    const { nodes, order } = layoutMap(d, widthOf)
    expect(nodes.has('a1')).toBe(false)
    expect(nodes.has('a11')).toBe(false)
    expect(nodes.get('A')!.hiddenCount).toBe(3)
    expect(order).toEqual(['root', 'A'])
  })

  it('branch hérité, order en profondeur', () => {
    const { nodes, order } = layoutMap(fourBranches(), widthOf)
    expect(nodes.get('A1')!.branch).toBe(0)
    expect(nodes.get('D3')!.branch).toBe(3)
    expect(nodes.get('D3')!.side).toBe('left')
    expect(order.indexOf('A')).toBeLessThan(order.indexOf('A1'))
    expect(order[0]).toBe('root')
    expect(order.length).toBe(nodes.size)
  })

  it('bounds englobent tout', () => {
    const { nodes, bounds } = layoutMap(fourBranches(), widthOf)
    for (const v of nodes.values()) {
      expect(v.x).toBeGreaterThanOrEqual(bounds.x0)
      expect(v.x + v.w).toBeLessThanOrEqual(bounds.x1)
      expect(v.y - v.h / 2).toBeGreaterThanOrEqual(bounds.y0)
      expect(v.y + v.h / 2).toBeLessThanOrEqual(bounds.y1)
    }
  })
})

describe('lighterSide', () => {
  it('carte vide → right', () => {
    expect(lighterSide(doc(n('root')), widthOf)).toBe('right')
  })
  it('plus de contenu à droite → left', () => {
    const d = doc(n('root', [n('A', [n('a1'), n('a2')], 'right'), n('B', [], 'left')]))
    expect(lighterSide(d, widthOf)).toBe('left')
  })
})
