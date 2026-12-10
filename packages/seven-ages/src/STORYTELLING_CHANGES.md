# Storytelling changes

A running log of every change to how the chronicle tells the game, from PR 55 on. Newest last. Kept next to the annals code. A copy is in the project files (`seven-ages-annals/storytelling-changes.md`).

Each change is marked with where it lives:
- **engine**: what the game computes, rolls and puts in a brief (`chronicleReadings.ts`, `chronicleHappenings.ts`, `chronicleBattleSheet.ts`, `chronicleFortunes.ts`, `chronicleAnnals.ts` brief builders);
- **guide**: the instructions the AI reads (the guide texts in `chronicleAnnals.ts`, `chronicleGuide.ts`, `chronicle.ts`);
- **pool**: the shared term lists the engine rolls from or quotes (`data/chronicleTerms.ts`).

Metrics come from `__tests__/annalsSamples.test.ts` on the recorded game Ancient Citadel, sample "Nubia and the fall of Kush" (events #75–79). Judge scores (out of 50) come from a blind Claude judge comparing two annals written from the brief. Judge noise is about ±2.

## Before the measured loop (merged)

| PR / commit | Where | What changed and why | Metrics |
|---|---|---|---|
| PR 55 | engine, guide | Numbers only in battles: no fixed size table per age, sizes judged from the people and place; no repeated round figures. Automatic chronicle in two passes (annals at round end, then the story chapter). | not measured |
| PR 56 | engine, guide | Battles reach the annals as engine-written sheets: no round numbers; losses never "none"; cards read as "outside the commander's control", never luck; bouts of any length; circumstance menus per card band. | not measured |
| PR 58 | engine, guide, pool | The engine de-games, the annals interpret its cues. Forces as qualities, never unit names; lands outside any tracked state; contest lens per pair of empires; origin rolls; betrayal mechanics tagged; ledger with Calendar/Names/Translations/Origins/Contests/Threads/Links; rolled turn spans from 1800 BC. Story pass gets fortunes (story points, fidelity/fortune, relative change, glory shifts). | not measured |

## On branch claude/annals-grouped-brief (not merged)

| Round / commit | Where | What changed and why | Metrics |
|---|---|---|---|
| 178dbb3 | engine | The brief regrouped per happening: each event with what it changed, its contest sheet, origin and forces abroad together. The raw JSON log was dropped (Lior: one action was split across sections). | not measured |
| 7e79b21 | engine, guide, pool | Story pass: a contest is told as one arc, each side's spending once; how each people's story ends is rolled (closings); the engine's weight sets length (great / notable / minor). | not measured |
| 58c1532 | engine | Brief bugs: contest sheet under its own event, orphan loss lines, "(manoeuvre)" labels, "of a ruler", duplicate "Then", lens instructions moved out of the facts. | not measured |
| dede905, 00ef176, 34e0a39 | test | Annals briefs for chosen events of a recorded game generated as a unit test, so every change shows as a diff. | — |
| Round 0 | — | Starting point. | 15,569 tokens; 12.3% repeated 6-grams; 18 duplicate lines; judge 38 |
| Round 1 (fa2e5b4) | engine | The 50 empire cards and whole map replaced by short lines for only the places, cards and artefacts in the told events; ids and reach only for the empires involved. Why: 75% of the brief was unused reference. | 3,836 tokens; 4.5%; 0 duplicates; judge 40 |
| Round 2 (fa2e5b4) | engine, pool | Each side's outside-control circumstance gets a rolled domain (their ranks, the other side, news from elsewhere, the land, what they carried, their leaders, the locals, sky, gods), never the same for both sides. The rallied side is named. Why: every run used fever and a low Nile. | 3,874 tokens; 4.4%; judge 41; freshness 5→7 |
| Round 3 (c326cc6) | engine, pool, guide | Rolled first sounds for new names per people (names were the same in every run). Rolled "edge in arms" (what the better-armed side had). Sea moves get the same reading as land moves, plus a rolled kind of venture. Guide: every quality on the sheet must show concretely. | 4,192 tokens; judge 35 (vs round 2: 40): fever and low Nile came back |
| Round 4 (c326cc6) | engine, pool | The form of each misfortune is rolled too (a quarrel, a mistake, a broken promise, an absence, …; sickness/hunger rare). Why: "lay in their leaders" became a fever death. | 4,208 tokens; 4.3%; judge 40 (vs round 2: 39) |
| Round 5 | engine, guide | Target register: Tacitus (reference text in `__tests__/fixtures/annals-reference/`, judge only). Guide: each year named from the world (a ruler's year, an omen); the material details a cause runs on; rumour and unsettled blame as facts of their own; at most one short barbed judgement per great entry; the last line opens what follows; weight sets length in the annals too. Engine: each event line carries its weight; losing a capital counts as great. Why: Lior's Tacitus sample. Note: this loosens the earlier "dry annals, no praise or blame" rule. | 4,543 tokens; 4.1%; judge 39 vs round 4: 35 (reference scored 39/40) |
| Sample 2 (Babylon vs Phoenicia, #19–23, #57) | engine, test | Second sample in the test. Fixes it exposed: rule numbers ("(06.031)") and "losing an Archer to the policing" leaked from event text (now "at some cost"); a player's other empire (Kush) leaked into a focused brief's details (now only the told empires); two peoples were rolled the same name sounds (now one shuffle dealt three sounds to each people). | 4,593 tokens; 4.1%; judge 41 (absolute, Tacitus reference) |
| Sources 1 (branch claude/project-thread-yr976q) | engine, guide | New layer after the annals: per-empire meta-annals reinforced one turn late by a critique (problems only) and typed sources (oral / inscription / historian / rival; attested / probable / disputed; device named), checked against the annals and ledger (`chronicleSources.ts`). The annals pass itself is unchanged. Experiment one call vs two (`__tests__/fixtures/annal-sources/README.md`): two calls preferred by a blind judge in 4 of 4 empires. | two calls: 29 sources kept, 0 rejected; critique caught judge's top 5 in 4/4 (one call: 1/4); ~1.9× prompt tokens |
| Sources 2 (same branch) | engine, guide | Deeper layers: a further pass on reinforced turns reads the sources too; the critique also checks sources (canon, tension, opened questions, missing voices, stock devices) and new sources rest on, answer or dispute earlier ones (`restsOn`, `stance`), still checked against the annals. Graph view. | Pirate State layer 2: 6/8 points on sources; 5 kept (all resting on earlier sources, 1 disputing), 1 rejected |
| Sources 3 (same branch) | engine, guide | Sources in another people's voice (`voiceOf`, or a rival version's people) are filed in that people's annals too and read by their passes; still only a people the entry was known to. | — |
| Lab 1 (chronicle lab) | engine, test | The chronicle lab (`packages/chronicle-lab`) runs the annals locally from a game export, turn by turn, with every brief, reply, check and cost kept as files. A brief for chosen events (`only`: the lab's slices, the samples test) now carries the arc entries those events call for, and the reply is checked against those events alone (`parseAnnalsReply`/`annalsAction` take `only`). In-game briefs are unchanged. | Kush slice (`empire:e69`): 3 turns, briefs 4.8k–5.9k tokens |
