import { newNodeId } from '#shared/map_document'
import type { MapDocument, MapNode, Side } from '#shared/map_document'

export type Dir = 'left' | 'right' | 'up' | 'down'
export interface MoveTarget {
  parentId: string
  index: number
  side?: Side
}

export function findNode(root: MapNode, id: string): MapNode | null {
  if (root.id === id) return root
  for (const child of root.children) {
    const found = findNode(child, id)
    if (found) return found
  }
  return null
}

export function findParent(root: MapNode, id: string): MapNode | null {
  for (const child of root.children) {
    if (child.id === id) return root
    const found = findParent(child, id)
    if (found) return found
  }
  return null
}

/** `id` est un descendant strict de `ancestorId`. */
export function isDescendant(root: MapNode, ancestorId: string, id: string): boolean {
  const ancestor = findNode(root, ancestorId)
  return ancestor !== null && ancestor.id !== id && findNode(ancestor, id) !== null
}

export function countDescendants(node: MapNode): number {
  return node.children.reduce((sum, child) => sum + 1 + countDescendants(child), 0)
}

/** Copie le chemin jusqu'au nœud `id` et applique `fn` ; renvoie le même nœud si `id` est absent. */
function updateNode(node: MapNode, id: string, fn: (n: MapNode) => MapNode): MapNode {
  if (node.id === id) return fn(node)
  let changed = false
  const children = node.children.map((child) => {
    const next = updateNode(child, id, fn)
    if (next !== child) changed = true
    return next
  })
  return changed ? { ...node, children } : node
}

function withRoot(doc: MapDocument, root: MapNode): MapDocument {
  return root === doc.root ? doc : { ...doc, root }
}

function unfolded(node: MapNode): MapNode {
  if (!node.collapsed) return node
  const { collapsed: _collapsed, ...rest } = node
  return rest
}

function insertChild(doc: MapDocument, parentId: string, child: MapNode, index?: number): MapDocument {
  return withRoot(
    doc,
    updateNode(doc.root, parentId, (parent) => {
      const children = parent.children.slice()
      children.splice(index ?? children.length, 0, child)
      return { ...unfolded(parent), children }
    })
  )
}

export function addChild(
  doc: MapDocument,
  parentId: string,
  side?: Side
): { doc: MapDocument; id: string } {
  if (!findNode(doc.root, parentId)) return { doc, id: parentId }
  const id = newNodeId()
  const child: MapNode = { id, text: '', children: [] }
  if (parentId === doc.root.id) child.side = side ?? 'right'
  return { doc: insertChild(doc, parentId, child), id }
}

export function addSibling(
  doc: MapDocument,
  id: string,
  side?: Side
): { doc: MapDocument; id: string } {
  if (!findNode(doc.root, id)) return { doc, id }
  const parent = findParent(doc.root, id)
  if (!parent) return addChild(doc, doc.root.id, side)
  const sibling = parent.children.find((c) => c.id === id)!
  const newId = newNodeId()
  const child: MapNode = { id: newId, text: '', children: [] }
  if (parent.id === doc.root.id) child.side = side ?? sibling.side ?? 'right'
  const index = parent.children.indexOf(sibling) + 1
  return { doc: insertChild(doc, parent.id, child, index), id: newId }
}

export function setText(doc: MapDocument, id: string, text: string): MapDocument {
  return withRoot(doc, updateNode(doc.root, id, (node) => ({ ...node, text })))
}

export function removeNode(
  doc: MapDocument,
  id: string
): { doc: MapDocument; selection: string } {
  const parent = findParent(doc.root, id)
  if (!parent) return { doc, selection: id === doc.root.id ? id : doc.root.id }
  const index = parent.children.findIndex((c) => c.id === id)
  const isRootLevel = parent.id === doc.root.id
  const next = neighborIndex(parent, isRootLevel, id, 1)
  const prev = neighborIndex(parent, isRootLevel, id, -1)
  const selection = (next >= 0 ? parent.children[next] : prev >= 0 ? parent.children[prev] : parent).id
  const root = updateNode(doc.root, parent.id, (p) => ({
    ...p,
    children: p.children.filter((c) => c.id !== id),
  }))
  return { doc: withRoot(doc, root), selection }
}

export function toggleCollapse(doc: MapDocument, id: string): MapDocument {
  const node = findNode(doc.root, id)
  if (!node || id === doc.root.id || node.children.length === 0) return doc
  return withRoot(
    doc,
    updateNode(doc.root, id, (n) => (n.collapsed ? unfolded(n) : { ...n, collapsed: true }))
  )
}

/** Indice du frère voisin dans `delta`, restreint au même côté pour les enfants de la racine. */
function neighborIndex(parent: MapNode, isRootLevel: boolean, id: string, delta: -1 | 1): number {
  const index = parent.children.findIndex((c) => c.id === id)
  const side = parent.children[index]?.side
  for (let i = index + delta; i >= 0 && i < parent.children.length; i += delta) {
    if (!isRootLevel || parent.children[i].side === side) return i
  }
  return -1
}

export function moveSibling(doc: MapDocument, id: string, delta: -1 | 1): MapDocument {
  const parent = findParent(doc.root, id)
  if (!parent) return doc
  const from = parent.children.findIndex((c) => c.id === id)
  const to = neighborIndex(parent, parent.id === doc.root.id, id, delta)
  if (to < 0) return doc
  const root = updateNode(doc.root, parent.id, (p) => {
    const children = p.children.slice()
    ;[children[from], children[to]] = [children[to], children[from]]
    return { ...p, children }
  })
  return withRoot(doc, root)
}

/** `target.index` est la position dans les enfants du nouveau parent, une fois le nœud retiré. */
export function moveNode(doc: MapDocument, id: string, target: MoveTarget): MapDocument {
  if (id === doc.root.id || id === target.parentId) return doc
  if (isDescendant(doc.root, id, target.parentId)) return doc
  const node = findNode(doc.root, id)
  if (!node || !findNode(doc.root, target.parentId)) return doc

  const { side: _side, ...bare } = node
  const moved: MapNode =
    target.parentId === doc.root.id ? { ...bare, side: target.side ?? node.side ?? 'right' } : bare

  const removed = removeNode(doc, id).doc
  const parent = findNode(removed.root, target.parentId)!
  const index = Math.max(0, Math.min(target.index, parent.children.length))
  return insertChild(removed, target.parentId, moved, index)
}

function sideOf(root: MapNode, id: string): Side | null {
  const top = root.children.find((c) => c.id === id || findNode(c, id) !== null)
  return top?.side ?? null
}

export function navigate(doc: MapDocument, id: string, dir: Dir): string {
  const root = doc.root
  const node = findNode(root, id)
  if (!node) return id

  if (id === root.id) {
    if (dir === 'up' || dir === 'down') return id
    return root.children.find((c) => c.side === dir)?.id ?? id
  }

  const parent = findParent(root, id)!
  if (dir === 'up' || dir === 'down') {
    const i = neighborIndex(parent, parent.id === root.id, id, dir === 'up' ? -1 : 1)
    return i < 0 ? id : parent.children[i].id
  }

  const outward: Side = sideOf(root, id) ?? 'right'
  if (dir === outward) {
    return !node.collapsed && node.children.length > 0 ? node.children[0].id : id
  }
  return parent.id
}
