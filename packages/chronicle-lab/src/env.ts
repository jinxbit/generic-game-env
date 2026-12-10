// Where the lab finds its settings and keeps its runs. Local first (Lior,
// 10 Dec 2026): the lab runs on the player's own PC, reads `.env.local` at
// the repo root (git-ignored, the same file the app uses) and keeps runs in a
// folder outside the repo, `../chronicle-runs` beside it by default
// (C:\dev\chronicle-runs next to C:\dev\generic-game-env).
//
// Settings (environment or `.env.local`):
// - ANTHROPIC_API_KEY: for the `api` writer (the Max plan's API credits).
// - CHRONICLE_RUNS_DIR: where runs go.
// - CHRONICLE_MODEL: the model, by default the one the game's chronicle uses.
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'

/** The repo root (this file is packages/chronicle-lab/src/env.ts). */
export const REPO_ROOT = resolve(import.meta.dirname, '../../..')

/** The model the game's chronicle uses (supabase/functions/_shared/claude.ts). */
export const DEFAULT_MODEL = 'claude-opus-5-5'

/** Reads KEY=value lines from `.env.local` and `.env` into process.env, never overriding what is already set. */
export function loadEnv(root = REPO_ROOT): void {
  for (const name of ['.env.local', '.env']) {
    const file = resolve(root, name)
    if (!existsSync(file)) continue
    for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
      const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line)
      if (!m || line.trim().startsWith('#')) continue
      const value = m[2].replace(/^(['"])(.*)\1$/, '$2')
      if (process.env[m[1]] === undefined) process.env[m[1]] = value
    }
  }
}

/** The folder that holds every run. */
export function runsDir(): string {
  return resolve(process.env.CHRONICLE_RUNS_DIR || resolve(REPO_ROOT, '..', 'chronicle-runs'))
}

export function model(): string {
  return process.env.CHRONICLE_MODEL || DEFAULT_MODEL
}
