import { describe, expect, it } from 'vitest'
import type { MapDocument, MapNode, Side } from '#shared/map_document'
import { dropTarget } from './drop_target'
import { layoutMap, type LayoutResult } from './layout'
import type { WidthOf } from './text_measure'

const widthOf: WidthOf = (t) => t.length * 8
const n = (id: string, children: MapNode[] = [], side?: Side): MapNode => ({
  id,
  text: id,
  children,
  side,
})
const doc: MapDocument = {
  format: 1,
  title: 't',
  createdAt: '',
  updatedAt: '',
  root: n('root', [
    n('A', [n('a1'), n('a2'), n('a3')], 'right'),
    n('B', [n('b1')], 'right'),
    n('C', [n('c1')], 'left'),
  ]),
}
const layout: LayoutResult = layoutMap(doc, widthOf)
const box = (id: string) => layout.nodes.get(id)!
const center = (id: string) => ({ x: box(id).x + box(id).w / 2, y: box(id).y })

describe('dropTarget', () => {
  it('sur une feuille : dernier enfant', () => {
    expect(dropTarget(layout, doc, 'b1', center('a2'))).toMatchObject({ parentId: 'a2', index: 0 })
  })
  it('sur un nœud avec enfants : après le dernier', () => {
    expect(dropTarget(layout, doc, 'b1', center('A'))).toMatchObject({ parentId: 'A', index: 3 })
  })
  it('sur soi-même ou un descendant : null', () => {
    expect(dropTarget(layout, doc, 'A', center('A'))).toBeNull()
    expect(dropTarget(layout, doc, 'A', center('a2'))).toBeNull()
  })
  it('ailleurs : null', () => {
    expect(dropTarget(layout, doc, 'b1', { x: 5000, y: 5000 })).toBeNull()
  })
  it('entre deux frères : bon index', () => {
    const a1 = box('a1')
    const a2 = box('a2')
    const gapY = (a1.y + a1.h / 2 + a2.y - a2.h / 2) / 2
    const t = dropTarget(layout, doc, 'b1', { x: a1.x + 4, y: gapY })
    expect(t).toMatchObject({ parentId: 'A', index: 1 })
    expect(t!.indicator.w).toBeGreaterThan(0)
  })
  it("réordonnancement : l'index tient compte du retrait du nœud", () => {
    const a2 = box('a2')
    const a3 = box('a3')
    const gapY = (a2.y + a2.h / 2 + a3.y - a3.h / 2) / 2
    expect(dropTarget(layout, doc, 'a1', { x: a2.x + 4, y: gapY })).toMatchObject({
      parentId: 'A',
      index: 1,
    })
  })
  it('racine : côté selon le point', () => {
    const r = box('root')
    expect(dropTarget(layout, doc, 'b1', { x: r.x + 4, y: r.y })).toMatchObject({
      parentId: 'root',
      index: 3,
      side: 'left',
    })
    expect(dropTarget(layout, doc, 'b1', { x: r.x + r.w - 4, y: r.y })).toMatchObject({
      side: 'right',
    })
  })
  it('entre deux branches de la racine : même côté', () => {
    const A = box('A')
    const B = box('B')
    const gapY = (A.y + A.h / 2 + B.y - B.h / 2) / 2
    expect(dropTarget(layout, doc, 'c1', { x: A.x + 4, y: gapY })).toMatchObject({
      parentId: 'root',
      index: 1,
      side: 'right',
    })
  })
})
