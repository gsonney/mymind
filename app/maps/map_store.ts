import { createHash, randomBytes } from 'node:crypto'
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  MapValidationError,
  newMapDocument,
  serializeMapDocument,
  validateMapDocument,
  type MapDocument,
  type MapSummary,
} from '#shared/map_document'
import { MapConflictError, MapNotFoundError } from './errors.js'

const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/

type Stored = { slug: string; doc: MapDocument; hash: string }

function sha256(bytes: Buffer | string): string {
  return createHash('sha256').update(bytes).digest('hex')
}

export class MapStore {
  constructor(private dir: string) {}

  static isValidSlug(slug: string): boolean {
    return SLUG_PATTERN.test(slug)
  }

  static slugify(title: string): string {
    const slug = title
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64)
      .replace(/-+$/, '')
    return slug === '' ? 'carte' : slug
  }

  pathFor(slug: string): string {
    if (!MapStore.isValidSlug(slug)) throw new MapValidationError('Identifiant de carte invalide.')
    return join(this.dir, `${slug}.json`)
  }

  async list(): Promise<MapSummary[]> {
    let names: string[]
    try {
      names = await readdir(this.dir)
    } catch (error: any) {
      if (error.code === 'ENOENT') return []
      throw error
    }
    const summaries: MapSummary[] = []
    for (const name of names) {
      if (!name.endsWith('.json')) continue
      const slug = name.slice(0, -'.json'.length)
      if (!MapStore.isValidSlug(slug)) continue
      try {
        const { doc } = await this.read(slug)
        summaries.push({ slug, title: doc.title, updatedAt: doc.updatedAt })
      } catch {
        // fichier illisible ou invalide : ignoré
      }
    }
    return summaries.sort((a, b) =>
      a.updatedAt < b.updatedAt ? 1 : a.updatedAt > b.updatedAt ? -1 : 0
    )
  }

  async read(slug: string): Promise<{ doc: MapDocument; hash: string }> {
    const path = this.pathFor(slug)
    let bytes: Buffer
    try {
      bytes = await readFile(path)
    } catch (error: any) {
      if (error.code === 'ENOENT') throw new MapNotFoundError()
      throw error
    }
    let parsed: unknown
    try {
      parsed = JSON.parse(bytes.toString('utf8'))
    } catch {
      throw new MapValidationError('Le fichier de la carte n’est pas du JSON valide.')
    }
    return { doc: validateMapDocument(parsed), hash: sha256(bytes) }
  }

  async create(title: string): Promise<Stored> {
    return this.insert(newMapDocument(title))
  }

  async importDoc(doc: MapDocument): Promise<Stored> {
    return this.insert(validateMapDocument(doc))
  }

  async write(
    slug: string,
    doc: MapDocument,
    expectedHash: string | null
  ): Promise<{ hash: string; doc: MapDocument }> {
    const path = this.pathFor(slug)
    const valid = validateMapDocument(doc)
    if (expectedHash !== null) {
      let current: Buffer
      try {
        current = await readFile(path)
      } catch (error: any) {
        if (error.code === 'ENOENT') throw new MapNotFoundError()
        throw error
      }
      const currentHash = sha256(current)
      if (currentHash !== expectedHash) throw new MapConflictError(currentHash)
    }
    const next: MapDocument = { ...valid, updatedAt: new Date().toISOString() }
    const content = serializeMapDocument(next)
    await this.atomicWrite(path, content)
    return { hash: sha256(content), doc: next }
  }

  async remove(slug: string): Promise<void> {
    try {
      await rm(this.pathFor(slug))
    } catch (error: any) {
      if (error.code === 'ENOENT') throw new MapNotFoundError()
      throw error
    }
  }

  async duplicate(slug: string): Promise<Stored> {
    const { doc } = await this.read(slug)
    const now = new Date().toISOString()
    return this.insert({ ...doc, title: `${doc.title} (copie)`, createdAt: now, updatedAt: now })
  }

  private async insert(doc: MapDocument): Promise<Stored> {
    await mkdir(this.dir, { recursive: true })
    const base = MapStore.slugify(doc.title)
    const content = serializeMapDocument(doc)
    for (let n = 1; ; n++) {
      const suffix = n === 1 ? '' : `-${n}`
      const slug = base.slice(0, 64 - suffix.length).replace(/-+$/, '') + suffix
      try {
        // 'wx' : échoue si le fichier existe déjà, pas d'écrasement concurrent
        await writeFile(this.pathFor(slug), content, { flag: 'wx' })
      } catch (error: any) {
        if (error.code === 'EEXIST') continue
        throw error
      }
      return { slug, doc, hash: sha256(content) }
    }
  }

  private async atomicWrite(path: string, content: string): Promise<void> {
    const tmp = `${path}.${randomBytes(6).toString('hex')}.tmp`
    try {
      await writeFile(tmp, content)
      await rename(tmp, path)
    } catch (error) {
      await rm(tmp, { force: true })
      throw error
    }
  }
}
