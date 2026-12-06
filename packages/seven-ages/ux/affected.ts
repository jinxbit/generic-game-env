// @ts-nocheck — a Node script; the app's tsconfig (which type-checks packages/) has no Node types.
// Lists the manual test cases a code change touches:
//
//   node packages/seven-ages/ux/affected.ts            # uncommitted changes (vs HEAD, plus new files)
//   node packages/seven-ages/ux/affected.ts main       # everything since main
//
// Run it from the repo root (Node 22.18+, which loads ./playtestCovers.ts as is). It reads the cases' ids, sections and titles
// from ./playtestCases.ts as text (that file imports the engine, which Node
// can't load on its own) and what each case covers from ./playtestCovers.ts.
// The play-test page shows the same thing live, per case, by hashing files.

import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { coversOf } from './playtestCovers.ts'

const base = process.argv[2] ?? 'HEAD'
const sh = (cmd: string) => execSync(cmd, { encoding: 'utf8' }).split('\n').map((x) => x.trim()).filter(Boolean)
const changed = new Set([...sh(`git diff --name-only ${base}`), ...sh('git ls-files --others --exclude-standard')])

const text = readFileSync(new URL('./playtestCases.ts', import.meta.url), 'utf8')
const cases = [...text.matchAll(/id: '([^']+)', section: '([^']+)', title: '([^']+)', tag: '([RE])'/g)].map((m) => ({ id: m[1], section: m[2], title: m[3], tag: m[4] }))

let n = 0
for (const c of cases) {
  const hit = coversOf(c).filter((f) => changed.has(f))
  if (!hit.length) continue
  n++
  console.log(`${c.id.padEnd(4)} ${c.tag}  ${c.title}  —  ${hit.map((f) => f.replace('packages/seven-ages/src/', '')).join(', ')}`)
}
console.log(n ? `\n${n} of ${cases.length} cases touched by changes since ${base}. On the play-test page a case that had passed shows as “changed”.` : `No case touched by changes since ${base}.`)
