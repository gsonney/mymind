import { describe, expect, it } from 'vitest'
import type { MapDocument, MapNode } from '#shared/map_document'
import {
  addChild,
  addSibling,
  countDescendants,
  findNode,
  findParent,
  isDescendant,
  moveNode,
  moveSibling,
  navigate,
  removeNode,
  setText,
  toggleCollapse,
} from './tree'

function n(id: string, children: MapNode[] = [], extra: Partial<MapNode> = {}): MapNode {
  return { id, text: id, children, ...extra }
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(deepFreeze)
    Object.freeze(value)
  }
  return value
}

// root
//  ├ R1 (right) ── R1a ── R1a1
//  │              └ R1b
//  ├ L1 (left)
//  ├ R2 (right)
//  └ L2 (left, collapsed) ── L2a
function make(): MapDocument {
  return deepFreeze({
    format: 1,
    title: 't',
    createdAt: 'c',
    updatedAt: 'u',
    root: n('root', [
      n('R1', [n('R1a', [n('R1a1')]), n('R1b')], { side: 'right' }),
      n('L1', [], { side: 'left' }),
      n('R2', [], { side: 'right' }),
      n('L2', [n('L2a')], { side: 'left', collapsed: true }),
    ]),
  })
}

describe('lecture', () => {
  const doc = make()
  it('findNode / findParent', () => {
    expect(findNode(doc.root, 'R1a1')?.id).toBe('R1a1')
    expect(findNode(doc.root, 'nope')).toBeNull()
    expect(findParent(doc.root, 'R1a1')?.id).toBe('R1a')
    expect(findParent(doc.root, 'root')).toBeNull()
  })
  it('isDescendant / countDescendants', () => {
    expect(isDescendant(doc.root, 'R1', 'R1a1')).toBe(true)
    expect(isDescendant(doc.root, 'R1', 'R1')).toBe(false)
    expect(isDescendant(doc.root, 'R1a', 'R1')).toBe(false)
    expect(countDescendants(findNode(doc.root, 'R1')!)).toBe(3)
    expect(countDescendants(findNode(doc.root, 'L1')!)).toBe(0)
  })
})

describe('addChild / addSibling', () => {
  it('addChild sur la racine sans side → right, texte vide', () => {
    const doc = make()
    const r = addChild(doc, 'root')
    const node = findNode(r.doc.root, r.id)!
    expect(node.side).toBe('right')
    expect(node.text).toBe('')
    expect(findNode(doc.root, r.id)).toBeNull()
  })
  it('addChild sur la racine avec side left', () => {
    const r = addChild(make(), 'root', 'left')
    expect(findNode(r.doc.root, r.id)!.side).toBe('left')
  })
  it('addChild déplie le parent, sans side en profondeur', () => {
    const r = addChild(make(), 'L2')
    expect(findNode(r.doc.root, 'L2')!.collapsed).toBeFalsy()
    const child = findNode(r.doc.root, r.id)!
    expect(child.side).toBeUndefined()
    expect(findParent(r.doc.root, r.id)!.id).toBe('L2')
  })
  it('addSibling insère après id', () => {
    const r = addSibling(make(), 'R1a')
    const ids = findNode(r.doc.root, 'R1')!.children.map((c) => c.id)
    expect(ids).toEqual(['R1a', r.id, 'R1b'])
  })
  it('addSibling d’un enfant de racine hérite du côté', () => {
    const r = addSibling(make(), 'L1')
    expect(findNode(r.doc.root, r.id)!.side).toBe('left')
  })
  it('addChild sur parent inconnu : doc inchangé', () => {
    const doc = make()
    const r = addChild(doc, 'nope')
    expect(r.doc).toBe(doc)
    expect(r.id).toBe('nope')
  })
  it('addSibling sur id inconnu : doc inchangé', () => {
    const doc = make()
    const r = addSibling(doc, 'nope')
    expect(r.doc).toBe(doc)
    expect(r.id).toBe('nope')
  })
  it('addSibling sur la racine = addChild', () => {
    const r = addSibling(make(), 'root')
    expect(findParent(r.doc.root, r.id)!.id).toBe('root')
  })
})

describe('setText / toggleCollapse', () => {
  it('setText', () => {
    const d = setText(make(), 'R1b', 'salut')
    expect(findNode(d.root, 'R1b')!.text).toBe('salut')
  })
  it('toggleCollapse bascule', () => {
    const d = toggleCollapse(make(), 'R1')
    expect(findNode(d.root, 'R1')!.collapsed).toBe(true)
    expect(findNode(toggleCollapse(d, 'R1').root, 'R1')!.collapsed).toBeFalsy()
  })
  it('toggleCollapse sans effet sur feuille et racine', () => {
    const doc = make()
    expect(toggleCollapse(doc, 'R2')).toBe(doc)
    expect(toggleCollapse(doc, 'root')).toBe(doc)
  })
})

describe('removeNode', () => {
  it('sélectionne le frère suivant', () => {
    const r = removeNode(make(), 'R1a')
    expect(r.selection).toBe('R1b')
    expect(findNode(r.doc.root, 'R1a')).toBeNull()
  })
  it('sinon le frère précédent', () => {
    expect(removeNode(make(), 'R1b').selection).toBe('R1a')
  })
  it('sinon le parent', () => {
    expect(removeNode(make(), 'R1a1').selection).toBe('R1a')
  })
  it('enfants de racine : voisin du même côté', () => {
    expect(removeNode(make(), 'R2').selection).toBe('R1')
    expect(removeNode(make(), 'R1').selection).toBe('R2')
    expect(removeNode(make(), 'L1').selection).toBe('L2')
  })
  it('seul enfant d’un côté : sélectionne la racine', () => {
    const r = removeNode(removeNode(make(), 'R1').doc, 'R2')
    expect(r.selection).toBe('root')
  })
  it('racine inchangée', () => {
    const doc = make()
    const r = removeNode(doc, 'root')
    expect(r.doc).toBe(doc)
    expect(r.selection).toBe('root')
  })
})

describe('moveSibling', () => {
  it('échange avec le voisin', () => {
    const d = moveSibling(make(), 'R1b', -1)
    expect(findNode(d.root, 'R1')!.children.map((c) => c.id)).toEqual(['R1b', 'R1a'])
  })
  it('bord : inchangé', () => {
    const doc = make()
    expect(moveSibling(doc, 'R1a', -1)).toBe(doc)
  })
  it('enfants de racine : voisin du même côté', () => {
    const d = moveSibling(make(), 'R2', -1)
    expect(d.root.children.map((c) => c.id)).toEqual(['R2', 'L1', 'R1', 'L2'])
  })
})

describe('moveNode', () => {
  it('refuse soi-même, descendant, racine', () => {
    const doc = make()
    expect(moveNode(doc, 'R1', { parentId: 'R1', index: 0 })).toBe(doc)
    expect(moveNode(doc, 'R1', { parentId: 'R1a1', index: 0 })).toBe(doc)
    expect(moveNode(doc, 'root', { parentId: 'R1', index: 0 })).toBe(doc)
  })
  it('nœud profond sous la racine avec side left', () => {
    const d = moveNode(make(), 'R1a1', { parentId: 'root', index: 0, side: 'left' })
    const node = findNode(d.root, 'R1a1')!
    expect(node.side).toBe('left')
    expect(d.root.children[0].id).toBe('R1a1')
    expect(findNode(d.root, 'R1a')!.children).toEqual([])
  })
  it('enfant de racine sous un autre nœud : plus de side', () => {
    const d = moveNode(make(), 'R2', { parentId: 'R1b', index: 0 })
    expect(findNode(d.root, 'R2')!.side).toBeUndefined()
    expect(findParent(d.root, 'R2')!.id).toBe('R1b')
  })
  it('index à la position finale, après retrait', () => {
    const d = moveNode(make(), 'R1a', { parentId: 'R1', index: 1 })
    expect(findNode(d.root, 'R1')!.children.map((c) => c.id)).toEqual(['R1b', 'R1a'])
  })
})

describe('navigate', () => {
  const doc = make()
  it('up/down entre frères', () => {
    expect(navigate(doc, 'R1a', 'down')).toBe('R1b')
    expect(navigate(doc, 'R1b', 'up')).toBe('R1a')
  })
  it('up/down du même côté pour les enfants de racine', () => {
    expect(navigate(doc, 'R1', 'down')).toBe('R2')
    expect(navigate(doc, 'L1', 'down')).toBe('L2')
    expect(navigate(doc, 'R2', 'up')).toBe('R1')
  })
  it('bords : lui-même', () => {
    expect(navigate(doc, 'R1', 'up')).toBe('R1')
    expect(navigate(doc, 'R1a', 'up')).toBe('R1a')
    expect(navigate(doc, 'root', 'up')).toBe('root')
  })
  it('côté droit : right = premier enfant, left = parent', () => {
    expect(navigate(doc, 'R1', 'right')).toBe('R1a')
    expect(navigate(doc, 'R1a', 'left')).toBe('R1')
    expect(navigate(doc, 'R1', 'left')).toBe('root')
  })
  it('côté gauche en miroir', () => {
    expect(navigate(doc, 'L1', 'right')).toBe('root')
    expect(navigate(doc, 'L1', 'left')).toBe('L1')
    const open = toggleCollapse(make(), 'L2')
    expect(navigate(open, 'L2', 'left')).toBe('L2a')
    expect(navigate(open, 'L2a', 'right')).toBe('L2')
  })
  it('nœud replié : right → lui-même', () => {
    const d = toggleCollapse(make(), 'R1')
    expect(navigate(d, 'R1', 'right')).toBe('R1')
    expect(navigate(doc, 'L2', 'left')).toBe('L2')
  })
  it('depuis la racine', () => {
    expect(navigate(doc, 'root', 'right')).toBe('R1')
    expect(navigate(doc, 'root', 'left')).toBe('L1')
  })
})
