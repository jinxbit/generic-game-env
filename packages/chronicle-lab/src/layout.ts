// Where a pass keeps what the workbench, compare and origins read: the
// engine's brief and its rolls, the brief sent to Claude and the reply, and
// the kept result. A recipe's pass has a folder per step (pass.json lists
// them); a run made before recipes kept everything in the pass folder.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { readJson } from './store.ts'
import type { StepRecord } from './run.ts'

export interface PassLayout {
  /** The engine's brief step (rolls.json): annalsBrief, or a sources pass's first code step. */
  brief: string
  /** The first llm step: system.md, brief.md, brief.override.md, reply.md. */
  write: string
  /** The step that kept the pass: parsed.json, result.md, checks.json. */
  keep: string
}

/** The pass's folders, each relative to the run (`2-annals/turn-04/2-write`, or the pass itself for an old run). */
export function passLayout(runDir: string, pass: string): PassLayout {
  const record = readJson<StepRecord>(join(runDir, pass, 'pass.json'))
  const chain = record?.chain
  if (!chain?.length) {
    // An old run, or a game-recipe pass that never got as far as its record.
    const at = (f: string) => (existsSync(join(runDir, pass, f)) ? `${pass}/${f}` : pass)
    return { brief: at('1-brief'), write: at('2-write'), keep: at('3-keep') }
  }
  const folder = (c: { folder: string } | undefined) => (c ? `${pass}/${c.folder}` : pass)
  return { brief: folder(chain.find((c) => c.use === 'annalsBrief') ?? chain.find((c) => c.kind === 'code')), write: folder(chain.find((c) => c.kind === 'llm')), keep: folder(chain.at(-1)) }
}
