// `npm run exam -- <version> [--ids 1,2] [--questions <file>] [--jobs 3] [--no-keep]`: has a version of the computer player
// (versions.ts) sit the exam and keeps its answers; `npm run exam -- compare <older> <newer>` tells where two of them differ.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { answer, readQuestions, type Answer, type Question } from './exam.ts'
import { VERSIONS } from './versions.ts'

const HERE = import.meta.dirname
const args = process.argv.slice(2)
const flag = (name: string) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : undefined)
const file = resolve(flag('questions') ?? join(HERE, 'positions/questions.json'))
const { dir, questions } = readQuestions(file)
const kept = (version: string) => join(dirname(file) === join(HERE, 'positions') ? HERE : dirname(file), 'answers', `${version}.json`)
const read = (version: string) => JSON.parse(readFileSync(kept(version), 'utf8')) as Answer[]

function score(answers: Answer[]): string {
  const by = new Map<string, [number, number]>()
  for (const a of answers) {
    const { kind } = questions.find((q) => q.id === a.id)!
    const [right, all] = by.get(kind) ?? [0, 0]
    by.set(kind, [right + (a.ok ? 1 : 0), all + 1])
  }
  return `${answers.filter((a) => a.ok).length} of ${answers.length} right (${[...by].map(([k, [r, n]]) => `${k} ${r}/${n}`).join(', ')})`
}
const place = (q: Question) => `${q.id} ${q.kind}: ${q.empire ?? 'no empire'} of ${q.seat}`
const said = (a?: Answer) => (a ? `${a.ok ? 'right' : 'wrong'}: ${a.error ?? a.chose ?? (a.did.join(' ') || 'nothing')}` : 'not asked')

if (args[0] === 'compare') {
  const [older, newer] = [read(args[1]), read(args[2])]
  for (const q of questions) {
    const [a, b] = [older, newer].map((x) => x.find((y) => y.id === q.id))
    if (JSON.stringify(a) !== JSON.stringify(b)) console.log(`${place(q)}\n  expert: ${q.expert ?? ''}\n  ${args[1]}: ${said(a)}\n  ${args[2]}: ${said(b)}`)
  }
  console.log(`${args[1]}: ${score(older)}\n${args[2]}: ${score(newer)}`)
} else {
  const version = VERSIONS[args[0]]
  if (!version) throw new Error(`Which version? One of ${Object.keys(VERSIONS).join(', ')}.`)
  const ids = flag('ids')?.split(',').map(Number)
  const asked = questions.filter((q) => !ids || ids.includes(q.id))
  if (flag('part')) {
    const answers = asked.map((q) => {
      const { id, ok, did, chose, error } = answer(q, dir, version.numbers)
      return { id, ok, did, ...(chose === undefined ? {} : { chose }), ...(error ? { error } : {}) } satisfies Answer
    })
    writeFileSync(flag('part')!, JSON.stringify(answers))
  } else {
    // Several at a time: each process takes whole games, so that none is replayed twice.
    const jobs = Number(flag('jobs') ?? 3)
    const byGame = new Map<string, number[]>()
    for (const q of asked) byGame.set(q.game, [...(byGame.get(q.game) ?? []), q.id])
    const shares: number[][] = Array.from({ length: jobs }, () => [])
    for (const mine of [...byGame.values()].sort((a, b) => b.length - a.length)) shares.sort((a, b) => a.length - b.length)[0].push(...mine)
    const parts = await Promise.all(shares.filter((x) => x.length).map((mine, i) => new Promise<Answer[]>((done, fail) => {
      const out = join(process.env.TMPDIR ?? '/tmp', `exam-${process.pid}-${i}.json`)
      spawn(process.execPath, [...process.execArgv, import.meta.filename, args[0], '--ids', mine.join(), '--questions', file, '--part', out], { stdio: 'inherit' })
        .on('exit', (code) => (code ? fail(new Error(`A part of the exam ended with ${code}.`)) : done(JSON.parse(readFileSync(out, 'utf8')) as Answer[])))
    })))
    const answers = parts.flat().sort((a, b) => a.id - b.id)
    for (const a of answers) console.log(`${a.ok ? 'yes' : 'NO '} ${place(questions.find((q) => q.id === a.id)!)} | ${a.error ?? a.chose ?? a.did.join(' ').slice(0, 200)}`)
    console.log(score(answers))
    if (!ids && !args.includes('--no-keep')) {
      if (!existsSync(dirname(kept(args[0])))) mkdirSync(dirname(kept(args[0])))
      writeFileSync(kept(args[0]), `${JSON.stringify(answers, null, 1)}\n`)
    }
  }
}
