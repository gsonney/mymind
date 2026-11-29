import type { MapDocument, MapSummary, MapVersion } from '#shared/map_document'

export class ApiError extends Error {
  constructor(
    public status: number,
    public body: unknown
  ) {
    super(`Erreur API ${status}`)
    this.name = 'ApiError'
  }
}

type Created = { slug: string; doc: MapDocument; hash: string }

export interface MapApi {
  list(): Promise<MapSummary[]>
  get(slug: string): Promise<{ doc: MapDocument; hash: string }>
  create(title: string): Promise<Created>
  importDoc(doc: unknown): Promise<Created>
  save(
    slug: string,
    doc: MapDocument,
    expectedHash: string | null,
    opts?: { keepalive?: boolean }
  ): Promise<{ hash: string; doc: MapDocument }>
  rename(slug: string, title: string): Promise<void>
  remove(slug: string): Promise<void>
  duplicate(slug: string): Promise<Created>
  versions(slug: string): Promise<{ enabled: boolean; tracked: boolean; versions: MapVersion[] }>
  version(slug: string, sha: string): Promise<MapDocument>
  commitVersion(
    slug: string,
    message: string
  ): Promise<{ status: 'committed' | 'unchanged'; sha?: string }>
}

export function createMapApi(base = '/api/maps'): MapApi {
  async function request<T>(
    path: string,
    method = 'GET',
    body?: unknown,
    keepalive = false
  ): Promise<T> {
    const response = await fetch(base + path, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      keepalive,
    })
    const text = await response.text()
    let parsed: unknown = null
    if (text) {
      try {
        parsed = JSON.parse(text)
      } catch {
        parsed = text
      }
    }
    if (!response.ok) throw new ApiError(response.status, parsed)
    return parsed as T
  }

  const seg = encodeURIComponent

  return {
    list: () => request('/'),
    get: (slug) => request(`/${seg(slug)}`),
    create: (title) => request('/', 'POST', { title }),
    importDoc: (doc) => request('/import', 'POST', { doc }),
    save: (slug, doc, expectedHash, opts) =>
      request(`/${seg(slug)}`, 'PUT', { doc, expectedHash }, opts?.keepalive ?? false),
    rename: async (slug, title) => {
      const { doc, hash } = await request<{ doc: MapDocument; hash: string }>(`/${seg(slug)}`)
      const renamedRoot = doc.root.text === doc.title ? { ...doc.root, text: title } : doc.root
      await request(`/${seg(slug)}`, 'PUT', {
        doc: { ...doc, title, root: renamedRoot },
        expectedHash: hash,
      })
    },
    remove: async (slug) => {
      await request(`/${seg(slug)}`, 'DELETE')
    },
    duplicate: (slug) => request(`/${seg(slug)}/duplicate`, 'POST'),
    versions: (slug) => request(`/${seg(slug)}/versions`),
    version: async (slug, sha) => {
      const { doc } = await request<{ doc: MapDocument }>(`/${seg(slug)}/versions/${seg(sha)}`)
      return doc
    },
    commitVersion: (slug, message) => request(`/${seg(slug)}/versions`, 'POST', { message }),
  }
}
