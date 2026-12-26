# Effect tests

Every effect in an area of the rules, written down, tested in a simulated game, and playable from beginning to end on the play-test page.

| Area | List | Cases |
| --- | --- | --- |
| Artefacts | [artefacts/EFFECTS.md](artefacts/EFFECTS.md) | `artefacts/*.cases.ts` |
| Religions and governments | [faiths/EFFECTS.md](faiths/EFFECTS.md) | `faiths/*.cases.ts` |
| Event cards | [events/EFFECTS.md](events/EFFECTS.md) | `events/*.cases.ts` |
| Combat | [combat/EFFECTS.md](combat/EFFECTS.md) | `combat/*.cases.ts` |
| Empire specials | [specials/EFFECTS.md](specials/EFFECTS.md) | `specials/*.cases.ts` |
| Leaders | [leaders/EFFECTS.md](leaders/EFFECTS.md) | `leaders/*.cases.ts` |
| Glory and Harvest | [glory/EFFECTS.md](glory/EFFECTS.md) | `glory/*.cases.ts` |
| Movement | [movement/EFFECTS.md](movement/EFFECTS.md) | `movement/*.cases.ts` |
| Disorder | [disorder/EFFECTS.md](disorder/EFFECTS.md) | `disorder/*.cases.ts` |
| Production and trade | [production/EFFECTS.md](production/EFFECTS.md) | `production/*.cases.ts` |
| Starting and ending empires | [starting/EFFECTS.md](starting/EFFECTS.md) | `starting/*.cases.ts` |

## The rule

**A change to an effect changes three things in the same pull request: the code, its line in the area's `EFFECTS.md`, and its cases.** So does a new ruling, a new rules version, a new card or artefact. A change nobody listed is a change nobody tested.

`effects.test.ts` runs with the rest of the tests and fails when:

- an effect on a list has no case (or no `none: why` in its Cases column);
- a case names an effect that isn't listed, or two ids are the same;
- the game has something in the area that has no section in the list, or the list has one the game doesn't;
- the text the game shows differs from the one the list quotes ("In the game");
- a list's Cases column is out of date;
- a case doesn't play out as it says.

What it can't notice is an effect missing from the list, or behaviour that changed where no case looks. That part is up to whoever makes the change.

After adding or renaming a case, fill in the Cases column:

```bash
npx vitest run packages/seven-ages/effects -u
```

`-u` writes only that column. Read the diff before committing it.

## Watching a case

Open the play-test page (`/packages/seven-ages/ux/playtest.html` in development, `/playtest` where it is deployed) and choose the area in the list of parts. The main button under the board (Alt+↓) plays one step on the real board and shows what was checked after it; the one beside it plays the case through. Making a move of your own takes the game over from there.

## Files

- `areas.ts` finds the areas: every folder here with an `area.ts`. Nothing else has to be registered.
- `doc.ts` reads a list and fills in its Cases column.
- `kit.ts` is what cases are written with, and the one runner that both the tests and the play-test page use.
- `<area>/area.ts` says what the area is and names everything the game has in it (`subjects`), from the game's own data where there is some.
- `<area>/EFFECTS.md` is the list.
- `<area>/*.cases.ts` export `cases`. As many files as is handy; the page shows them in the order of the list.

## Adding an area

1. Make the folder and its `area.ts`. `order` is its place on the page.
2. Write `EFFECTS.md` **before reading the code**: from the rulebook, the cards and the recorded rulings (`../RULES.md`). A list copied from the code can only confirm what the code does.
   - One line for one thing that can be true or false. Split "and".
   - Say what does *not* happen too: who is out of Range, what isn't halved, who doesn't pay.
   - Give limits both sides: the last age it works in and the first it doesn't.
   - Name a ruling where the rulebook is open.
   - Ids are a prefix and a number (`COL-3`), unique over all areas. Never reuse or renumber one.
3. Write the cases, a few subjects at a time, and run them.
4. When a case fails, decide who is right from the rulebook and the rulings, not from the code. If the code is wrong, fix it (a change that would alter a game already played needs a new rules version, see `/CLAUDE.md`) and note it in `../RULES.md`. If the rules can be read both ways and no ruling settles it, ask Lior.

## Writing a case

```ts
{
  id: 'SHY-3a',                          // the effect it is mostly about, and a letter
  title: 'The Great Shipyard: cheaper ships, as many as you like',
  covers: ['SHY-3', 'SHY-4', 'SHY-5'],   // every effect it shows
  start: () => world({                   // the position it starts from
    red: { areas: ['rome', 'apulia'], money: 40, onMap: { rome: ['greatShipyard'] } },
    blue: { areas: ['greece'] },
    markers: [['red', 'production']],
  }),
  script: [
    play('Red produces.', flip('red', 'production')),
    play('Two Galleys in Rome, at 4 each instead of 5.', build('red', 'galley', 'rome', 2), gainsMoney('red', -8)),
    play('A Galley in Apulia costs 5.', build('red', 'galley', 'apulia'), gainsMoney('red', -5)),
    refuse('A second Galley doesn’t fit in Apulia.', build('red', 'galley', 'apulia'), /Place at most 1 unit/),
  ],
}
```

- `world` puts empires straight on the map; what a case doesn't mention gets a plain default (one unit in each area, age 1, no money problems). Seats are `red`, `blue`, `green` and `orange`, each its own player unless `owner` says otherwise.
- `play` makes a move that must be allowed, `refuse` one that must be refused **for the reason given**, `look` only checks, and `until` lets simple players go on until something is true. `lucky(seed, step)` fixes the dice of a step.
- `gainsMoney`, `gainsGlory` and `gainsLevels` compare with the step before.
- The sentence of a step and the text of a check are what someone watching reads. Say what happens and why the number is what it is, in the words of the rules.

What we learned from the artefacts:

- **Set the position up, don't play up to it.** A case is 1 to 7 steps. The effect's own moment has to be played with real moves, though: don't check a function where a move can be made.
- **Show the difference.** An effect that adds 1 needs the same position without it, or something out of its reach in the same case.
- **Work the number out by hand from the rules first**, then run the case. Copying the number from a failing check tests nothing.
- **A refusal can be right for the wrong reason.** Too little money, no counters left (there are only 4 Galleys in a set) or a Dark age refuse a move before the rule in question does; match the reason's words.
- **Some levels are Dark ages** (7, 13, 15, 18, 19, 21, 33, 37, 41, 43, 45, 49). `age: 4` picks the first level of the age that isn't.
- **At the end of a turn** every empire not in a Dark age gains a level by free progress, and entering an age takes its leaders. Count both.
- **The last marker ends the turn**, with its Free progress and Harvest, in the same step. A case about glory or levels puts one more marker on the table after the action it is about (`['green', 'civilise']`; the order of play is Start, Production, Trade, Manoeuvre, Destiny, Civilise).
- **Some empires are asked something first.** Christians next to other empires, and the holders of the Oracle or Satellites, may use a power before their action: `noPower(seat)`. A card with a reaction asks its holder too, so choose plain cards for a trade.
- **An army leaves one unit behind** in every area it comes from or goes through: 8 units send 7.
- **Where a family has the same effect** (each artefact's ages and place), write one function that makes the case (`artefacts/parts.ts`: `when` for the ages and conditions of a card, `trade` for a trade of one card each; `faiths/parts.ts`: `takes` for a Manoeuvre that takes areas).
- **A deck of one value beats a seed.** `deck: [3]` in `world` leaves only cards worth 3, so every card picked is known and the case survives a change in what is drawn. Use `lucky` only where two picks have to differ.
- **A card in somebody's hand asks questions.** Whoever holds a card for a moment is asked at it, and the game waits: play `passWindow(seat)` (`events/parts.ts`) after the card that matters, or leave it out of the hand. A player keeps being asked until they pass.
- **Ids are unique over all areas**, also over those still on their way: event cards are `C<card>-<n>`, empire specials `E<card>-<n>`.
- **What cancels what is a table** (`events/cancels.cases.ts`): where, on whom and by whom each event is played, and one line for each card that takes it back. A new cancel clause is a new line.


What we learned from combat:

- **The charts on the map are rules too.** The cost chart says Elephants are cavalry and Star Wars aircraft; the Terrain Effects Chart has notes the rulebook doesn't repeat.
- **Give every card in the deck one value** (`deck: [4]`), so the sums can be followed.
- **A side's last unit commits itself**, and with it the round is fought. Leave a spare unit when the case is about what somebody commits.
- **After a round the next one may begin at once** and be over in the same step. Checks on "the round just fought" need both sides to have units left.
- **Cities are worth 1, 3, 5 or 7.** `world` takes any number, the rules don't.
- **A fleet at sea needs a coast of its own next door**, or it is lost when the action ends.

What we learned from glory and the Harvest:

- **Plain cards score too.** Most cards have a homeland icon, and an empire put straight on the map has no homeland, so its player loses 1 at every Harvest. Check one category (`harvested`, `glory/parts.ts`: `paid`) rather than the player's total, or use cards that earn nothing (Assyrians 7, Goths 19).
- **A category always has somebody first.** Blue and Green compete with what a case doesn't mention: one land area, a capital of 1, 20 money.
- **A ship at sea without an area of its own beside it** may be lost before the Harvest. Put it next to a coast its empire holds.
- **More than four empires** go in `others`, each with its colour, card and owner.
- **A category's name** in a check is the one the Harvest report uses: `all areas in world`, `temples of pantheism`.

What we learned from movement:

- **Say which areas on the way are the mover's own.** Going through an empty area needs a unit left there, and one that isn't mentioned in `areas` is empty.
- **Two areas that both lie on a sea can still be a coast hop apart.** Name every sea in the path when the case is about sailing.
- **A Galley left alone at sea at the end of the action is lost** when no coast of its own is beside it; check its fate only when the case is about that.
- **`spent` gives the points a type has used**, which shows a cost better than the first area that is out of reach.
- **Compare arrows and coasts with the printed map**, not with the game's data: four arrows had no sea there.

What we learned from disorder:

- **One subject, many areas.** What a card, a battle or a religion does with disorder stays on that list; a list of general rules names those lists at its top instead of repeating them.
- **A capital gets a city of 1.** Where a case counts what an area pays or needs, put the capital somewhere else (`honan` first in `areas`).
- **Vacant land is tidied up when the action ends**, not in the step that emptied it: check who holds it after `endAction`.

What we learned from production and trade:

- **Compare the game's data with the printed map and charts too**, not only the rules: five areas had the wrong terrain, and no rule would have shown it. Write the numbers of a chart into the cases by hand (`production/building.cases.ts`: `CHART`), don't import them.
- **A Production takes its upkeep in the same step as its income.** Check the income by itself with `earns` and `pays` (`production/parts.ts`), the treasury with `gainsMoney`.
- **Building the year after a trade** takes a turn: play it to its end (`until(…, nextTurn)`) and place new markers (`placeMarkers`).
- **Green is as advanced as Red** unless a case says otherwise. That matters where one empire's age counts for everybody (Elephants).
- **Run the new cases on the older rules as well** (`src/__tests__/printedProduction.test.ts`): a case that also passes there doesn't show the change.

What we learned from starting and ending empires:

- **A family of 165 cards needs a table, not 165 cases by hand.** `starting/cards.ts` is typed from the printed cards, never from the game's own data, and `starting/cards.cases.ts` turns each line into its cases. What a card has of its own is in `starting/unusual.cases.ts`.
- **An empire started during a case** has no id you know beforehand. Leave `red` out of the `world` and use the seat all the same: `empireOf` finds the empire its player started.
- **The most advanced empire sets the age**, so its level is part of every position. `TOP` in `starting/parts.ts` has one for each age that keeps most set-up numbers off level 1.
- **A case over two turns** places the markers again with `placeMarkers`, one move for each player.
