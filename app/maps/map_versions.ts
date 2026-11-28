import { execFile } from 'node:child_process'
import { readFile, realpath } from 'node:fs/promises'
import { promisify } from 'node:util'
import { MapValidationError, validateMapDocument } from '#shared/map_document'
import type { MapDocument, MapVersion } from '#shared/map_document'
import { MapNotFoundError } from './errors.js'
import { MapStore } from './map_store.js'

const run = promisify(execFile)

const SHA_PATTERN = /^[0-9a-f]{7,40}$/

export type CommitResult = { status: 'committed'; sha: string } | { status: 'unchanged' }

/** Versions des cartes via git (dépôt = dossier des cartes), sans shell. */
export class MapVersions {
  constructor(private dir: string) {}

  private async git(args: string[]): Promise<string> {
    const { stdout } = await run('git', args, {
      cwd: this.dir,
      maxBuffer: 64 * 1024 * 1024,
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
    })
    return stdout
  }

  private fileFor(slug: string): string {
    if (!MapStore.isValidSlug(slug)) throw new MapValidationError('Identifiant de carte invalide.')
    return `${slug}.json`
  }

  /** Vrai seulement si le dossier des cartes est la racine d'un dépôt git. */
  async isRepo(): Promise<boolean> {
    try {
      const top = (await this.git(['rev-parse', '--show-toplevel'])).trim()
      return (await realpath(top)) === (await realpath(this.dir))
    } catch {
      return false
    }
  }

  async isTracked(slug: string): Promise<boolean> {
    const file = this.fileFor(slug)
    try {
      await this.git(['ls-files', '--error-unmatch', '--', file])
      return true
    } catch {
      return false
    }
  }

  async list(slug: string): Promise<MapVersion[]> {
    const file = this.fileFor(slug)
    let out: string
    try {
      out = await this.git(['log', '--format=%H%x1f%aI%x1f%s', '--', file])
    } catch {
      return []
    }
    return out
      .split('\n')
      .filter((line) => line !== '')
      .map((line) => {
        const [sha, date, message] = line.split('\x1f')
        return { sha, date, message }
      })
  }

  async show(slug: string, sha: string): Promise<MapDocument> {
    const file = this.fileFor(slug)
    if (typeof sha !== 'string' || !SHA_PATTERN.test(sha)) {
      throw new MapValidationError('Identifiant de version invalide.')
    }
    let content: string
    try {
      content = await this.git(['show', `${sha}:${file}`])
    } catch {
      throw new MapNotFoundError('Version introuvable.')
    }
    return validateMapDocument(JSON.parse(content))
  }

  async commit(slug: string, message: string): Promise<CommitResult> {
    const file = this.fileFor(slug)
    if (typeof message !== 'string' || message.trim() === '') {
      throw new MapValidationError('Le message de version est obligatoire.')
    }
    let current: string
    try {
      current = await readFile(`${this.dir}/${file}`, 'utf8')
    } catch {
      throw new MapNotFoundError()
    }
    if (await this.isTracked(slug)) {
      try {
        if ((await this.git(['show', `HEAD:${file}`])) === current) return { status: 'unchanged' }
      } catch {
        // pas encore de HEAD : on committe
      }
    }
    await this.git(['add', '--', file])
    await this.git(['commit', '-m', message.trim(), '--', file])
    return { status: 'committed', sha: (await this.git(['rev-parse', 'HEAD'])).trim() }
  }
}
