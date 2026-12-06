// The CE empire specials, classified (src/data/cards/ce/specialFamilies.ts).
//
//   npx tsx scripts/listSpecials.ts          counts per family, then what stays text
//   npx tsx scripts/listSpecials.ts --all    every clause: no, name, status, families, text
import { allSpecialClauses, FAMILY_LABEL, type SpecialFamily } from '../src/data/cards/ce/specialFamilies.ts'

const cards = allSpecialClauses()
if (process.argv.includes('--all')) {
  for (const c of cards) for (const cl of c.clauses) console.log(`${c.no}\t${c.name}\t${cl.status}\t${cl.families.join(',')}\t${cl.text}`)
} else {
  const clauses = cards.flatMap((c) => c.clauses.map((cl) => ({ ...cl, no: c.no, name: c.name })))
  const byFamily = new Map<SpecialFamily, { clauses: number; cards: Set<number>; active: number }>()
  for (const cl of clauses) {
    for (const f of cl.families) {
      const row = byFamily.get(f) ?? { clauses: 0, cards: new Set(), active: 0 }
      row.clauses += 1
      row.cards.add(cl.no)
      if (cl.status !== 'text') row.active += 1
      byFamily.set(f, row)
    }
  }
  console.log(`${cards.length} cards with a special, ${clauses.length} clauses.`)
  console.log('family\tcards\tclauses\tin force')
  for (const [f, row] of [...byFamily].sort((a, b) => b[1].clauses - a[1].clauses)) console.log(`${FAMILY_LABEL[f]}\t${row.cards.size}\t${row.clauses}\t${row.active}`)
  const full = cards.filter((c) => c.clauses.every((cl) => cl.status === 'active')).length
  const none = cards.filter((c) => c.clauses.every((cl) => cl.status === 'text')).length
  console.log(`\nCards fully in force: ${full}; partly: ${cards.length - full - none}; text only: ${none}.`)
  console.log('\nStays text:')
  for (const cl of clauses) if (cl.status !== 'active') console.log(`  c${cl.no} ${cl.name}: ${cl.text}${cl.note ? ` (${cl.note})` : ''}`)
}
