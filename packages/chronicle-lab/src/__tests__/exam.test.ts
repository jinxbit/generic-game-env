// The exam of the 7 Ages computer player (src/exam): its positions can be
// reached and every version's kept answers cover them. Which answers are right
// is not pinned here: that is what the exam is for.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { answer, positionOf, readQuestions, type Answer } from '../exam/exam.ts'
import { VERSIONS } from '../exam/versions.ts'

const HERE = join(import.meta.dirname, '../exam')
const { dir, questions } = readQuestions(join(HERE, 'positions/questions.json'))

describe('the exam of the computer player', () => {
  it('asks each question once, with an expert’s move and a way to judge it', () => {
    expect(new Set(questions.map((q) => q.id)).size).toBe(questions.length)
    for (const q of questions) {
      expect(q.expert, `question ${q.id}`).toBeTruthy()
      expect(Boolean(q.plan) !== Boolean(q.check), `question ${q.id}`).toBe(true)
      expect(existsSync(join(dir, q.game)), q.game).toBe(true)
    }
  })

  it('has every version’s answers to all of it', () => {
    expect(readdirSync(join(HERE, 'answers')).sort()).toEqual(Object.keys(VERSIONS).map((v) => `${v}.json`).sort())
    for (const v of Object.keys(VERSIONS)) {
      const answers = JSON.parse(readFileSync(join(HERE, 'answers', `${v}.json`), 'utf8')) as Answer[]
      expect(answers.map((a) => a.id)).toEqual(questions.map((q) => q.id))
      expect(answers.filter((a) => a.error)).toEqual([])
    }
  })

  // Turn 2: five Babylonian Spears next door to the Mitanni's capital.
  it('gives a version the position and judges what its whole action comes to', () => {
    const q = questions.find((x) => x.id === 1)!
    const { state, empireId } = positionOf(q, dir)
    expect(state.game.turn).toBe(2)
    expect(state.game.empires[empireId!].name).toBe('Mitanni')
    expect(answer({ ...q, check: 'A.all === B.all' }, dir, {})).toMatchObject({ id: 1, ok: true })
    expect(answer({ ...q, check: 'A.all > B.all' }, dir, {})).toMatchObject({ id: 1, ok: false })
  }, 60_000)
})
