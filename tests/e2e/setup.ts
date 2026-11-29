import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/** Crée (une fois) un dépôt Git temporaire ; le chemin est transmis via PW_REPO. */
export function ensureRepo(): string {
  if (process.env.PW_REPO) return process.env.PW_REPO
  const repo = mkdtempSync(join(tmpdir(), 'mymind-e2e-'))
  const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, stdio: 'ignore' })
  git('init', '-q')
  git('config', 'user.name', 'Test e2e')
  git('config', 'user.email', 'e2e@example.com')
  git('config', 'commit.gpgsign', 'false')
  writeFileSync(join(repo, '.gitkeep'), '')
  git('add', '.')
  git('commit', '-q', '-m', 'Initialise le dépôt de test')
  process.env.PW_REPO = repo
  return repo
}

export default async function globalSetup() {
  ensureRepo()
}
