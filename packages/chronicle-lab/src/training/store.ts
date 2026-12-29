// The training folder: one folder per round, `round.json` for what it is and
// `games*.jsonl` for the games played, one line each, written as they end.
// Beside them only what the AI weighed is kept (thoughts.ts), so a round survives whatever stops its program: the
// next start plays the games that have no line yet. Two machines may play the
// same round, each into its own games file.
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { runsDir } from '../env.ts'
import { saveThoughts } from './thoughts.ts'
import type { GameResult, Round } from './types.ts'

export function trainingDir(): string {
  return resolve(process.env.AI_TRAINING_DIR || join(runsDir(), '.ai-training'))
}

export const roundDir = (id: string, dir = trainingDir()) => {
  if (!/^[\w-]+$/.test(id)) throw new Error(`No round is called "${id}".`)
  return join(dir, id)
}

export function saveRound(round: Round, dir = trainingDir()): void {
  mkdirSync(roundDir(round.id, dir), { recursive: true })
  writeFileSync(join(roundDir(round.id, dir), 'round.json'), JSON.stringify(round, null, 2) + '\n')
}

export function readRound(id: string, dir = trainingDir()): Round {
  return JSON.parse(readFileSync(join(roundDir(id, dir), 'round.json'), 'utf8')) as Round
}

export function listRounds(dir = trainingDir()): Round[] {
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter((id) => existsSync(join(dir, id, 'round.json')))
    .map((id) => readRound(id, dir))
    .sort((a, b) => a.created.localeCompare(b.created))
}

/** The games of a round, in order, each once: a line cut off as the program stopped is left out and its game played again. */
export function readGames(id: string, dir = trainingDir()): GameResult[] {
  const folder = roundDir(id, dir)
  const games = new Map<number, GameResult>()
  for (const file of existsSync(folder) ? readdirSync(folder).filter((f) => /^games.*\.jsonl$/.test(f)).sort() : []) {
    for (const line of readFileSync(join(folder, file), 'utf8').split('\n')) {
      if (!line.trim()) continue
      try {
        const game = JSON.parse(line) as GameResult
        if (!games.has(game.n)) games.set(game.n, game)
      } catch {
        continue
      }
    }
  }
  return [...games.values()].sort((a, b) => a.n - b.n)
}

export function addGame(id: string, game: GameResult, machine = '', dir = trainingDir()): void {
  const { thoughts, ...line } = game
  if (thoughts) saveThoughts(id, game.n, game.at, thoughts, dir)
  // A line cut off earlier has no line end: starting on a fresh one keeps this game whole.
  appendFileSync(join(roundDir(id, dir), `games${machine ? `-${machine}` : ''}.jsonl`), '\n' + JSON.stringify(line) + '\n')
}
