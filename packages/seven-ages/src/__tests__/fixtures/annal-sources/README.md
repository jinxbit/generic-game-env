# Annal sources: one call or two? (9 Dec 2026)

Lior's question: does reinforcing the annals need two LLM calls (a critique
that only lists problems, then a call that writes sources answering it), or
is one call doing both enough? His worry (note 3): one call "will pick gaps
it already knows how to fill".

## Set-up

- The recorded Ancient Citadel game, complete annals turns 1-5 (round 5
  voice, `../annals-full`). One turn late: each window is the empire's
  entries of turns 1-4; turn 5 is the known future.
- Four meta-annals: Kush, Babylonians, Minoans, Early Finns.
- Two arms, same material (`chronicleSources.ts`): **two calls**
  (`critique.brief.md` → `critique.reply.md`, then `sources.brief.md` →
  `sources.reply.md`) and **one call** (`expand.brief.md` → `expand.reply.md`).
  Every call was one Claude (Opus 5.5) answering the brief as it stands, with
  nothing else.
- The engine's checks (`parseSourcesReply`) on every source, metrics in each
  `metrics.json`, the accounts in `two-call.md` / `one-call.md`.
- A blind judge per empire (Opus 5.5) wrote its own top 5 weaknesses
  *before* seeing either account, then read both as X and Y
  (`judge-labels.json` says which was which) and scored them
  (`judge.json`).

## Results

| | Two calls | One call |
|---|---|---|
| Judge's preference | **4 of 4** (Kush clear; Babylonians, Minoans, Finns slight) | 0 |
| Judge's top-5 weaknesses the critique caught | 5, 5, 5, 5 | 5, 4, 4, 4.5 |
| Critique left out a hard-to-fix weakness | never | 2 of 4 (Babylonians: the 40 silent years and the Kalhatu numbers; Minoans: Egypt's silence for 80 years) |
| Critique score (judge, /10) | 8.0 | 7.25 |
| Bridging score (/10) | 8.5 | 7.5 |
| Canon: clear violations found by the judge | 1 (Minoans: "long, swift hulls" against annal:25's broad-bellied ships) | 0 |
| Canon: borderline cases | 4 | 2 |
| Sources kept / rejected by the engine's checks | 29 / 0 | 28 / 0 |
| Critique points answered by a source | 100% | 100% |
| Prompt tokens (4 empires) | 54,800 | 28,600 |
| Reply tokens | 12,100 | 10,100 |

What it shows:

- **Lior's worry is real, but small.** The one-call critique twice left out
  exactly the weaknesses a source can't easily fix (a long silence, an
  implausible size, a great power that never reacts), and answered 100% of
  what it did list. The two-call critique listed those too.
- **Two calls write better bridges** (judged 8.5 vs 7.5): Kush's sources
  formed one chain of cause into the known 1628 BC ending (Dimai's tallies
  keep the claim alive → Isadu's embassy is a bid to pay once → the gold held
  back as blood-price is the gold handed out in 1628 BC).
- **It costs about 1.9× the prompt** (the shared material is sent twice),
  about 7k extra tokens per empire per turn here. With prompt caching on the
  shared part, the second call's material is cheap.
- **The engine's checks caught nothing; the judge caught one real breach.**
  The writers kept to the annals' numbers, dates and ids, so the mechanical
  checks pass. A contradiction of a described detail (ship types) needs
  reading, not regexes: the next turn's critique should also check the
  previous sources against the annals (see below).
- **Stock devices recur already**: a priestess's word starting the sally
  (both arms, Kush), an omen or misread rite, the heir who dies of fever,
  winter stores drawing raiders. The devices list in the brief only prevents
  repeats *within* a game.
- Noise: one run per arm per empire; a judge's margin of "slight" is within
  noise on its own. Four of four in the same direction is the signal.

## Recommendation

Two calls. Keep the critique call blind to writing, as Lior's notes say.
Next improvements, in order:
1. Add canon review to the critique call: it also lists any earlier source
   that contradicts an entry, so a bad source is set aside one turn later.
2. A short list of banned stock devices (omens, fever-dead heirs, a
   priestess's word, winter stores drawing raiders), kept in the guide and
   grown from what judges flag.
3. Cache the shared material between the two calls.

## Layer 2: sources from sources (Pirate State)

Lior (9 Dec 2026): new sources created from the sources, by the same
process. After layer 1 was kept, the same two calls ran again on the same
turns, reading the annals and the layer 1 sources (`pirate-state/layer-2/`).

- The critique turned on the sources: 6 of its 8 points were about sources.
  Two sources disagreed on who led the ships (the benches' choice, Meneskos,
  or Kerdon), a person was named and dropped, a single source carried a
  whole explanation, and the Lady's curse in a rival version was flagged as
  a stock prophecy that comes true.
- 5 sources kept, 1 rejected (it attached only to the known future). All 5
  rest on earlier sources: a later scribe at Orinna reconciles the two
  leaders ("two keepings": the benches steered, the house of Zorai held the
  gate), a furnace-stone of Orinna dates the copper sent down, Utana's
  storeroom clay shows the copper reached Crete through island traders, a
  Gubla tally shows a toll-ship driving off a raider, and one source
  **disputes** the curse (its last line appears only on clay pressed after
  Salmenos burned).
