// A run's texts as an ebook to hear (listen.ts): what is left out, how it is cut into chapters, and that the file is a sound epub.
import { crc32 } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { listenable } from '../items.ts'
import { epub, listenBook, spokenChapters } from '../listen.ts'

const ANNALS = `# Annals

### annal:30 · turn 3 · c. 1720 BC · Tamhuret, Nubia

The clans came down to the river.

Sakaye took the name of king.

_events #30 · known to empire:e69 · serves annal:30:ambition:e69_

### annal:30:ambition:e69 · turn 3 · c. 1700 BC · Nubia

They sought to hold Nubia.

_events #30 · known to empire:e69 · follows from annal:30_

### annal:59 · turn 4 · c. 1665 BC · Egypt

Kush & Egypt fought.

_events #59_
`

/** The files of a stored zip, each checked against its crc. */
function unzip(b: Buffer): Map<string, string> {
  const out = new Map<string, string>()
  const end = b.length - 22
  let at = b.readUInt32LE(end + 16)
  for (let n = b.readUInt16LE(end + 10); n > 0; n--) {
    const size = b.readUInt32LE(at + 24)
    const len = b.readUInt16LE(at + 28)
    const name = b.toString('utf8', at + 46, at + 46 + len)
    const local = b.readUInt32LE(at + 42)
    expect(b.readUInt32LE(local)).toBe(0x04034b50)
    const data = b.subarray(local + 30 + len, local + 30 + len + size)
    expect(crc32(data)).toBe(b.readUInt32LE(at + 16))
    out.set(name, data.toString('utf8'))
    at += 46 + len
  }
  return out
}

describe('spokenChapters', () => {
  it('reads annals as a chapter per period, without ids and event lines', () => {
    const c = spokenChapters(ANNALS, 'Annals')
    expect(c.map((x) => x.title)).toEqual(['Period 3', 'Period 4'])
    expect(c[0].blocks).toEqual([
      { kind: 'heading', text: 'c. 1720 BC, Tamhuret, Nubia' },
      { kind: 'text', text: 'The clans came down to the river.' },
      { kind: 'text', text: 'Sakaye took the name of king.' },
      { kind: 'heading', text: 'c. 1700 BC, Nubia' },
      { kind: 'text', text: 'They sought to hold Nubia.' },
    ])
  })

  it("leaves a step's checks out", () => {
    const text = JSON.stringify(spokenChapters(`# 2-annals/turn-04\n\n**Game words:**\n- annal:59: battle\n\n**New names:** Sakaye\n\n${ANNALS.slice(ANNALS.indexOf('### annal:59'))}`, 'Annals, period 4'))
    expect(text).not.toMatch(/Game words|New names|events|annal:/)
    expect(text).toContain('Kush & Egypt fought.')
  })

  it('reads a story without its checks, liberties and references, and an article without its note numbers', () => {
    const story = `<!-- 4-formats/story/picked: story about annal:59; 900 words -->\n\n- Problem: a name\n- Game words: battle\n\n# The Water Carrier\n\n_Teti: a boy of the camp · in the manner of Mary Renault_\n\nThe *reeds* bent.\n\n_Event: annal:59; narrator: a boy_\n\n## Liberties\n\n- the boy\n\n## References\n\n- annal:59\n`
    expect(spokenChapters(story, 'x')).toEqual([{ title: 'The Water Carrier', blocks: [{ kind: 'text', text: 'Teti: a boy of the camp' }, { kind: 'text', text: 'The reeds bent.' }] }])
    const article = '# Kingdom of Kush\n\nA state on the [river](place:nile).[1]\n\n- Capital: Kerma\n- Fell: 1634 BC\n\n## History\nIt fought.\n\n## References\n1. The Annals'
    expect(spokenChapters(article, 'x').map((c) => [c.title, c.blocks.map((b) => b.text)])).toEqual([['Kingdom of Kush', ['A state on the river.', 'Capital: Kerma', 'Fell: 1634 BC']], ['History', ['It fought.']]])
  })

  it('keeps who speaks a source, each storyline without its gist, and each history without its check', () => {
    const sources = '# Sources\n\n## source:1 · empire:e69 · oral · probable\n\n_The singers of the Bow; reads with annal:30; device: the wells_\n\nSing the year. / Sing it again.\n'
    expect(spokenChapters(sources, 'Sources')).toEqual([{ title: 'Oral source, probable', blocks: [{ kind: 'text', text: 'The singers of the Bow' }, { kind: 'text', text: 'Sing the year.\nSing it again.' }] }])
    const storylines = '# Storylines\n\n## The Ring\n\n_a conqueror conquered (turns 3 to 9, 4-formats/storyline/ring-1x2y)_\n\nThe ring came north.\n\n## Not written yet\n\n_a land lost (turns 4 to 8, 4-formats/storyline/land-3)_\n\nWaiting for a reply.\n'
    expect(spokenChapters(storylines, 'Storylines')).toEqual([{ title: 'The Ring', blocks: [{ kind: 'text', text: 'The ring came north.' }] }])
    const histories = '# Histories\n\n## The fall of Kush (`fall-e69`, after period 5)\n\n_From 4 surviving accounts; 1 known only as once told; 2 lost._\n\nKush fell.\n\n**Check (warnings only):**\n\n- a name nobody gave\n\n## The end of the age (`age-1`, after period 6)\n\nIt ended.\n'
    expect(spokenChapters(histories, 'Histories').map((c) => [c.title, c.blocks.map((b) => b.text)])).toEqual([['The fall of Kush', ['Kush fell.']], ['The end of the age', ['It ended.']]])
  })
})

describe('the book', () => {
  it('is a sound epub: mimetype first, every chapter in the spine and contents, text escaped', () => {
    const file = epub({ id: 'x', title: 'Annals (Kush & co)', chapters: spokenChapters(ANNALS, 'Annals') })
    expect(file.toString('latin1', 30, 58)).toBe('mimetypeapplication/epub+zip')
    const files = unzip(file)
    expect([...files.keys()]).toEqual(['mimetype', 'META-INF/container.xml', 'OEBPS/content.opf', 'OEBPS/nav.xhtml', 'OEBPS/chapter-1.xhtml', 'OEBPS/chapter-2.xhtml'])
    expect(files.get('OEBPS/content.opf')).toContain('<dc:title>Annals (Kush &amp; co)</dc:title>')
    expect(files.get('OEBPS/chapter-2.xhtml')).toContain('<p>Kush &amp; Egypt fought.</p>')
  })

  it('is named by the run and the text, and there is none when nothing was written', () => {
    const run = { id: '2026-12-22-kush', label: 'Kush' }
    expect(listenBook(run, 'annals.md', ANNALS)?.name).toBe('2026-12-22-kush-annals.epub')
    expect(listenBook(run, '2-annals/turn-04/3-keep/result.md', ANNALS)?.name).toBe('2026-12-22-kush-annals-turn-04.epub')
    expect(listenBook(run, '4-formats/story/picked/3-keep/result.md', '# The Water Carrier\n\nThe reeds bent.')?.name).toBe('2026-12-22-kush-formats-story-picked.epub')
    expect(listenBook(run, 'annals.md', '# Annals\n\n')).toBeNull()
  })

  it('is offered for the texts a run wrote, not its prompts and records', () => {
    expect(['annals.md', '4-formats/story/picked/3-keep/result.md'].every(listenable)).toBe(true)
    expect(['ledger.md', 'run.json', '2-annals/turn-04/2-write/brief.md'].some(listenable)).toBe(false)
  })
})
