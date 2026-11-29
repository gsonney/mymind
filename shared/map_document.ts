export type Side = 'left' | 'right'

export interface MapNode {
  id: string
  text: string
  side?: Side
  collapsed?: boolean
  children: MapNode[]
}

export interface MapDocument {
  format: 1
  title: string
  createdAt: string
  updatedAt: string
  root: MapNode
}

export interface MapSummary {
  slug: string
  title: string
  updatedAt: string
}

export interface MapVersion {
  sha: string
  date: string
  message: string
}

export class MapValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'MapValidationError'
  }
}

export function newNodeId(): string {
  let suffix = ''
  while (suffix.length < 8) suffix += Math.random().toString(36).slice(2)
  return 'n_' + suffix.slice(0, 8)
}

export function newMapDocument(title: string, now: Date = new Date()): MapDocument {
  const iso = now.toISOString()
  return {
    format: 1,
    title,
    createdAt: iso,
    updatedAt: iso,
    root: { id: newNodeId(), text: title, children: [] },
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function requireString(value: unknown, message: string): string {
  if (typeof value !== 'string') throw new MapValidationError(message)
  return value
}

const MAX_DEPTH = 200

function repairNode(raw: unknown, depth: number, seen: Set<string>, rootIndex: number): MapNode {
  if (depth > MAX_DEPTH) {
    throw new MapValidationError(`La carte est trop profonde (${MAX_DEPTH} niveaux au maximum).`)
  }
  if (!isRecord(raw)) throw new MapValidationError('Un nœud de la carte doit être un objet.')
  const text = requireString(raw.text, 'Le texte d’un nœud doit être une chaîne.')
  if (!Array.isArray(raw.children)) {
    throw new MapValidationError('Les enfants d’un nœud doivent former un tableau.')
  }

  let id = typeof raw.id === 'string' && raw.id !== '' ? raw.id : ''
  while (id === '' || seen.has(id)) id = newNodeId()
  seen.add(id)

  const node: MapNode = { id, text, children: [] }
  if (depth === 1) {
    node.side =
      raw.side === 'left' || raw.side === 'right'
        ? raw.side
        : rootIndex % 2 === 0
          ? 'right'
          : 'left'
  }
  if (typeof raw.collapsed === 'boolean') node.collapsed = raw.collapsed
  node.children = raw.children.map((child, index) => repairNode(child, depth + 1, seen, index))
  return node
}

export function validateMapDocument(input: unknown): MapDocument {
  if (!isRecord(input)) throw new MapValidationError('Le document doit être un objet.')
  if (input.format !== 1) throw new MapValidationError('Le format de carte doit valoir 1.')
  if (!isRecord(input.root)) throw new MapValidationError('La racine de la carte est absente.')
  const title = requireString(input.title, 'Le titre de la carte doit être une chaîne.')
  const createdAt = requireString(input.createdAt, 'La date de création doit être une chaîne.')
  const updatedAt = requireString(input.updatedAt, 'La date de mise à jour doit être une chaîne.')
  return {
    format: 1,
    title,
    createdAt,
    updatedAt,
    root: repairNode(input.root, 0, new Set(), 0),
  }
}

function orderNode(node: MapNode): MapNode {
  const ordered: MapNode = { id: node.id, text: node.text } as MapNode
  if (node.side !== undefined) ordered.side = node.side
  if (node.collapsed !== undefined) ordered.collapsed = node.collapsed
  ordered.children = node.children.map(orderNode)
  return ordered
}

export function serializeMapDocument(doc: MapDocument): string {
  const ordered = {
    format: doc.format,
    title: doc.title,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    root: orderNode(doc.root),
  }
  return JSON.stringify(ordered, null, 2) + '\n'
}
