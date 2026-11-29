import { execFile } from 'node:child_process'
import { readFile, stat } from 'node:fs/promises'
import { promisify } from 'node:util'
import { MapValidationError, validateMapDocument } from '#shared/map_document'
import type { MapDocument, MapVersion } from '#shared/map_document'
import { GitCommandError, MapNotFoundError } from './errors.js'
import { MapStore } from './map_store.js'

const run = promisify(execFile)

const SHA_PATTERN = /^[0-9a-f]{7,40}$/

export type CommitResult = { status: 'committed'; sha: string } | { status: 'unchanged' }

/** Versions des cartes via git (dépôt = dossier des cartes), sans shell. */
export class MapVersions {
  constructor(private dir: string) {}

  private async git(args: string[]): Promise<string> {
    try {
      const { stdout } = await run('git', args, {
        cwd: this.dir,
        maxBuffer: 64 * 1024 * 1024,
        env: { ...process.env, GIT_TERMINAL_PROMPT: '0', LC_ALL: 'C' },
      })
      return stdout
    } catch (error) {
      const e = error as {
        code?: number | string
        stderr?: string
        stdout?: string
        message: string
      }
      const stderr = String(e.stderr ?? '')
      const stdout = String(e.stdout ?? '')
      const firstLine =
        [stderr, stdout, e.message].map((t) => t.trim().split('\n')[0]).find((l) => l) ??
        'erreur inconnue'
      throw new GitCommandError(firstLine, e.code, stderr, stdout)
    }
  }

  /** Vrai si HEAD existe (au moins un commit). Sonde par code de sortie, indépendante de la langue. */
  private async hasHead(): Promise<boolean> {
    try {
      await this.git(['rev-parse', '--verify', '-q', 'HEAD'])
      return true
    } catch (error) {
      if (error instanceof GitCommandError && error.exitCode === 1) return false
      throw error
    }
  }

  /** Contenu de HEAD:<fichier>, ou null si HEAD ou le fichier n'existe pas encore. */
  private async headContent(file: string): Promise<string | null> {
    if (!(await this.hasHead())) return null
    const listed = await this.git(['ls-tree', '--name-only', 'HEAD', '--', file])
    if (listed.trim() === '') return null
    return this.git(['show', `HEAD:./${file}`])
  }

  private fileFor(slug: string): string {
    if (!MapStore.isValidSlug(slug)) throw new MapValidationError('Identifiant de carte invalide.')
    return `${slug}.json`
  }

  /** Vrai si le dossier des cartes est dans un dépôt git (racine ou sous-dossier). */
  async isRepo(): Promise<boolean> {
    try {
      await stat(this.dir)
    } catch {
      return false
    }
    try {
      const inside = await this.git(['rev-parse', '--is-inside-work-tree'])
      return inside.trim() === 'true'
    } catch (error) {
      // rev-parse sort avec 128 hors d'un dépôt
      if (error instanceof GitCommandError && error.exitCode === 128) return false
      throw error
    }
  }

  async isTracked(slug: string): Promise<boolean> {
    const file = this.fileFor(slug)
    try {
      await this.git(['ls-files', '--error-unmatch', '--', file])
      return true
    } catch (error) {
      if (error instanceof GitCommandError && error.exitCode === 1) return false
      throw error
    }
  }

  async list(slug: string): Promise<MapVersion[]> {
    const file = this.fileFor(slug)
    if (!(await this.hasHead())) return []
    const out = await this.git(['log', '--format=%H%x1f%aI%x1f%s', '--', file])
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
      content = await this.git(['show', `${sha}:./${file}`])
    } catch {
      throw new MapNotFoundError('Version introuvable.')
    }
    let parsed: unknown
    try {
      parsed = JSON.parse(content)
    } catch {
      throw new MapValidationError(
        'Cette version est illisible : son contenu n’est pas un JSON valide.'
      )
    }
    return validateMapDocument(parsed)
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
    if ((await this.headContent(file)) === current) return { status: 'unchanged' }
    await this.git(['add', '--', file])
    try {
      await this.git(['diff', '--cached', '--quiet', '--', file])
      return { status: 'unchanged' } // rien d'indexé pour ce fichier
    } catch (error) {
      if (!(error instanceof GitCommandError && error.exitCode === 1)) throw error
    }
    await this.git(['commit', '-m', message.trim(), '--', file])
    const head = await this.git(['rev-parse', 'HEAD'])
    return { status: 'committed', sha: head.trim() }
  }
}
