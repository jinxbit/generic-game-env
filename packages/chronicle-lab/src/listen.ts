// A run's texts as an ebook, to listen to in ElevenReader (Lior, 22 Dec 2026:
// "Can you add an ElevenReader integration to the lab?"). ElevenReader has no
// public way for another program to add to your library; it opens files you
// give it (.epub, .pdf, .docx, .txt, .html). So the lab makes the file: an
// .epub, because it alone carries chapters. Making it calls no service and costs
// nothing; ElevenReader reads it aloud with your own account there.
//
// The lab's files hold more than the story: ids, event numbers, checks, what
// a story invented. `spokenChapters` leaves out what nobody wants read aloud
// and keeps every word of the text itself. The page offers it (GET
// /api/runs/<id>/listen) for the files `listenable` (items.ts) names, and `lab -- listen`
// writes the same file into the run's folder.
import { crc32 } from 'node:zlib'
import { basename } from 'node:path'
import { WHOLE_TEXTS } from './items.ts'

export interface Block { kind: 'heading' | 'text'; text: string }
export interface Chapter { title: string; blocks: Block[] }

/** Markdown marks, links, code spans and note numbers out of a line; its words stay. */
function plain(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\([^)\s]+\)/g, '$1')
    .replace(/\[\d+\]/g, '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/(^|[^\w*])\*([^*\s][^*]*)\*(?!\w)/g, '$1$2')
    .replace(/(^|[^\w])_([^_\s][^_]*)_(?!\w)/g, '$1$2')
    .replace(/[ \t]+/g, ' ')
    .trim()
}

const ID = /^(?:annal|source|relation|empire|leader|place):\S+$/

/** A heading as it is said: no ids (`annal:30`, `(fall-e69, after period 5)`), no turn, its parts joined by commas. */
function spokenHeading(text: string): string {
  return plain(text.replace(/\s*\(`[^`]+`[^)]*\)/g, '').replace(/^[\w:-]*\d[\w:-]*: /, ''))
    .split(' · ')
    .filter((p) => !ID.test(p) && !/^turn \d+$/.test(p))
    .join(', ')
}

/** An italic line about the text: a source's voice is kept (who is speaking), the lab's own bookkeeping is not. */
function spokenNote(line: string): string {
  const note = line.slice(1, -1)
  // The last: a storyline's gist, turns and folder, which would tell the story before it is heard.
  if (/^(events #|Event: |From \d+ surviving|\d-\w+\/|Each period: |None )/.test(note) || /\(turns \d+ to \d+, \S+\)$/.test(note)) return ''
  return plain(note.replace(/; reads with [\s\S]*$/, '').replace(/ · (?:record|in the manner of) .*$/, ''))
}

/** Sections that are about the text, not part of it. */
const LEFT_OUT = /^(liberties|references|illustrations|see also|the critique|rejected|not written yet)$/i

/** What is worth hearing in one of the lab's Markdown files, as chapters: a chapter per period for annals, else per topmost heading under the file's title. */
export function spokenChapters(markdown: string, title: string): Chapter[] {
  let md = markdown.replace(/\r\n/g, '\n').replace(/^<!--[\s\S]*?-->\n+(?:- (?:\*\*Error:\*\*|Problem:|Game words:)[^\n]*\n)*/, '').replace(/<!--[\s\S]*?-->/g, '')
  const entry = /^### (?:annal|source):\S+ · /m
  const first = md.search(entry)
  // A step's result.md: its checks come before the first entry.
  if (first >= 0) md = md.slice(first)
  const lines = md.split('\n')
  const heads = lines.flatMap((l, i) => (/^#{1,6}\s/.test(l) ? [{ i, level: l.search(/[^#]/) }] : []))
  // The file's own title (its first line, and the only heading of its level, or a whole-run file's "# Annals") is the book's.
  const name = first < 0 && heads.length && !lines.slice(0, heads[0].i).some((l) => l.trim()) ? heads[0] : undefined
  const rest = heads.filter((h) => h !== name)
  const top = Math.min(...rest.map((h) => h.level))
  const chapters: Chapter[] = [{ title: name ? spokenHeading(lines[name.i].slice(name.level)) : title, blocks: [] }]
  const add = (kind: Block['kind'], text: string) => {
    if (text) chapters.at(-1)!.blocks.push({ kind, text })
  }
  let period = ''
  let skip = 0
  let para: string[] = []
  const flush = () => {
    if (para.length) add('text', para.join('\n'))
    para = []
  }
  lines.forEach((raw, i) => {
    if (i === name?.i) return
    const line = raw.trim()
    const level = /^#{1,6}\s/.test(raw) ? raw.search(/[^#]/) : 0
    if (level) {
      flush()
      const text = raw.slice(level).trim()
      if (skip && level > skip) return
      skip = LEFT_OUT.test(text) ? level : 0
      if (skip) return
      const turn = /^(?:annal:\S+) · turn (\d+)/.exec(text)?.[1]
      if (turn) {
        if (turn !== period) chapters.push({ title: `Period ${turn}`, blocks: [] })
        period = turn
        add('heading', spokenHeading(text))
      } else if (level === top) {
        // A source has no title, only what it is: "Oral source, probable".
        const source = /^source:\S+ · (?:\w+:\S+ · )?(\w)(\w*) · (\w+)$/.exec(text)
        chapters.push({ title: source ? `${source[1].toUpperCase()}${source[2]} source, ${source[3]}` : spokenHeading(text) || title, blocks: [] })
      } else add('heading', spokenHeading(text))
      return
    }
    if (skip) return
    // A history's check: warnings to the end of that history.
    if (line === '**Check (warnings only):**') {
      flush()
      skip = 6
      return
    }
    if (!line || /^([-*_])(\s*\1){2,}$/.test(line)) return flush()
    if (/^_[^_].*_$/.test(line) && !para.length) return add('text', spokenNote(line))
    // A list item or a podcast line is a paragraph of its own.
    if (/^([-*+]|\d+[.)])\s/.test(line)) flush()
    para.push(plain(line.replace(/^(?:[-*+]|\d+[.)]|>)\s+/, '')).replace(/ \/ /g, '\n'))
  })
  flush()
  return chapters.filter((c) => c.blocks.some((b) => b.kind === 'text'))
}

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Files as a zip, stored as they are (texts this small need no compression, and an epub's first file must have none). */
function zip(files: [string, string][]): Buffer {
  const parts: Buffer[] = []
  const central: Buffer[] = []
  let at = 0
  for (const [name, text] of files) {
    const path = Buffer.from(name)
    const data = Buffer.from(text)
    // Version, flags (names in UTF-8), method, time, date (1 Jan 1980), crc, sizes, name length, extra length.
    const about = Buffer.alloc(26)
    about.writeUInt16LE(20, 0)
    about.writeUInt16LE(0x0800, 2)
    about.writeUInt16LE(0x21, 8)
    about.writeUInt32LE(crc32(data), 10)
    about.writeUInt32LE(data.length, 14)
    about.writeUInt32LE(data.length, 18)
    about.writeUInt16LE(path.length, 22)
    parts.push(Buffer.from('PK\x03\x04', 'latin1'), about, path, data)
    const tail = Buffer.alloc(14)
    tail.writeUInt32LE(at, 10)
    central.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), about, tail, path)
    at += 30 + path.length + data.length
  }
  const size = central.reduce((n, b) => n + b.length, 0)
  const end = Buffer.alloc(22)
  end.write('PK\x05\x06', 'latin1')
  end.writeUInt16LE(files.length, 8)
  end.writeUInt16LE(files.length, 10)
  end.writeUInt32LE(size, 12)
  end.writeUInt32LE(at, 16)
  return Buffer.concat([...parts, ...central, end])
}

/** The chapters as an EPUB 3 book. `id` names the book: the same run and file give the same one. */
export function epub(book: { id: string; title: string; chapters: Chapter[]; modified?: Date }): Buffer {
  const page = (title: string, body: string) => `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="en" lang="en">\n<head><title>${xml(title)}</title></head>\n<body>\n${body}\n</body>\n</html>\n`
  const files = book.chapters.map((c, i) => ({ name: `chapter-${i + 1}.xhtml`, c }))
  const chapter = (c: Chapter) => page(c.title, [`<h1>${xml(c.title)}</h1>`, ...c.blocks.map((b) => (b.kind === 'heading' ? `<h2>${xml(b.text)}</h2>` : `<p>${xml(b.text).replace(/\n/g, '<br/>')}</p>`))].join('\n'))
  const nav = page('Contents', `<nav epub:type="toc"><h1>Contents</h1><ol>\n${files.map((f) => `<li><a href="${f.name}">${xml(f.c.title)}</a></li>`).join('\n')}\n</ol></nav>`)
  const opf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id" xml:lang="en">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="id">${xml(book.id)}</dc:identifier>
<dc:title>${xml(book.title)}</dc:title>
<dc:language>en</dc:language>
<dc:creator>Chronicle lab</dc:creator>
<meta property="dcterms:modified">${(book.modified ?? new Date()).toISOString().replace(/\.\d+Z$/, 'Z')}</meta>
</metadata>
<manifest>
<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
${files.map((f, i) => `<item id="c${i + 1}" href="${f.name}" media-type="application/xhtml+xml"/>`).join('\n')}
</manifest>
<spine>
${files.map((_, i) => `<itemref idref="c${i + 1}"/>`).join('\n')}
</spine>
</package>
`
  return zip([
    ['mimetype', 'application/epub+zip'],
    ['META-INF/container.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">\n<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>\n</container>\n'],
    ['OEBPS/content.opf', opf],
    ['OEBPS/nav.xhtml', nav],
    ...files.map((f): [string, string] => [`OEBPS/${f.name}`, chapter(f.c)]),
  ])
}

/** One of a run's files as a book: named by the run and what the file is, so two runs' annals sit apart in your library. Null when there is nothing to hear in it. */
export function listenBook(run: { id: string; label: string }, path: string, markdown: string): { name: string; file: Buffer } | null {
  const [, stage = '', pass = '', about = ''] = /^(\d-\w+)\/([^/]+)(?:\/([^/]+))?\//.exec(path) ?? []
  const turn = /^turn-0*(\d+)/.exec(pass)?.[1]
  // A format is known by its own title; a turn by its period; a whole file by its name.
  const own = path.startsWith('4-formats/') ? /^# (.+)$/m.exec(markdown)?.[1] : undefined
  const what = own ? plain(own) : turn ? `${path.startsWith('3-') ? 'Sources' : path.startsWith('2-relations') ? 'Relations' : 'Annals'}, period ${turn}` : basename(path, '.md').replace(/^./, (c) => c.toUpperCase())
  const chapters = spokenChapters(markdown, what)
  if (!chapters.length) return null
  // `<run>-annals`, `<run>-annals-turn-04`, `<run>-sources-turn-05-empire-e69`, `<run>-formats-story-picked`.
  const which = WHOLE_TEXTS.has(path) ? [basename(path, '.md')] : [stage.slice(2), pass, ...(path.startsWith('2-') ? [] : [about])]
  const slug = [run.id, ...which].filter(Boolean).join('-').replace(/[^\w-]+/g, '-')
  return { name: `${slug}.epub`, file: epub({ id: `chronicle-lab:${run.id}/${path}`, title: `${what} (${run.label})`, chapters }) }
}
