import type { GameOptionsEditorProps } from '@game-platform/sdk/ui'
import { CARD_SETS } from '../data/cards/index.ts'
import { listExpansions } from '../expansions.ts'
import { SCENARIOS } from '../scenarios.ts'
import { MAPS, NEW_ROOM_MAP } from '../data/maps/index.ts'
import type { GameOptions } from '../types.ts'
import { AUTOMATIC_NARRATIVE } from '../chronicleAI.ts'

/**
 * The create-game options: colours, the 16 optional rules (Players' guide),
 * whether the first seated player moves first instead of a bid,
 * the maximum empires per player (01.002), alternative game ends, card sets, expansions and focus-group scenarios.
 * Whatever comes back is run through normalizeGameOptions (rules.ts), so an
 * odd value here can't break genesis.
 *
 * The CE world map is the only map offered: the sample map, its card set and
 * its scenarios stay in the code so older rooms and replays still work, and
 * such a room shows them with a button to move to the CE map.
 */

type BoolKey = { [K in keyof GameOptions]: GameOptions[K] extends boolean ? K : never }[keyof GameOptions]

const OPTIONAL_RULES: [BoolKey, string][] = [
  ['totalHistory', '1. Total history'],
  ['notFullDeck', '2. Not the full deck'],
  ['redemption', '3. Redemption'],
  ['enhancedStart', '4. Enhanced start'],
  ['enhancedPlay', '5. Enhanced play'],
  ['pursuit', '6. Pursuit'],
  ['technology', '7. Technology'],
  ['cadencedProgress', '9. Cadenced progress'],
  ['neutralKingdoms', '10. Neutral kingdoms'],
  ['secretVictory', '11. Secret victory'],
  ['deusVult', '12. Deus Vult!'],
  ['quickConflict', '13. Quick conflict'],
  ['marines', '14. Marines'],
  ['hocking', '15. Hocking'],
  ['artefactEffects', '16. Artefact pre-requisites & effects'],
  ['firstPlayerStarts', 'First player starts (the first seat moves first, no bid)'],
  ['kingdomsUnits', 'Kingdoms units (elephants, nukes, Star Wars)'],
  ['privateNotes', 'Private notes (revealed at the end)'],
  // Offered only while the automatic narrative is on (chronicleAI.ts AUTOMATIC_NARRATIVE).
  ...(AUTOMATIC_NARRATIVE ? [['autoChronicle', 'Claude writes the chronicle after every round'] as [BoolKey, string]] : []),
]

/** The cap choices: the rulebook's number (0), or a fixed number for every player. */
const MAX_EMPIRE_CHOICES: [number, string][] = [[0, 'Rulebook'], [1, '1'], [2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6']]

/** Card sets whose start areas are on the sample map only: not offered on the CE map. */
const SAMPLE_ONLY_SETS: Record<string, true> = { 'core-sample': true }

/** A scenario laid out on the map new rooms play on (the sample-map scenarios are kept only for older rooms). */
function onNewRoomMap(id: string): boolean {
  return SCENARIOS[id]?.options?.map === NEW_ROOM_MAP
}

const box = 'rounded-md border border-neutral-700 bg-neutral-900 px-2 py-1 text-neutral-100 disabled:opacity-50'

export function OptionsEditor({ value, onChange, disabled = false }: GameOptionsEditorProps<GameOptions>) {
  const set = <K extends keyof GameOptions>(key: K, v: GameOptions[K]) => onChange({ ...value, [key]: v })
  const toggleIn = (key: 'cardSets' | 'expansions', id: string) => set(key, value[key].includes(id) ? value[key].filter((x) => x !== id) : [...value[key], id])
  return (
    <div className="flex flex-col gap-3 text-sm text-neutral-300">
      <div className="flex flex-wrap gap-4">
        <label className="flex items-center gap-2">
          Colours
          <select className={box} disabled={disabled} value={value.colours} onChange={(e) => set('colours', Number(e.target.value))}>
            <option value={5}>5 (Classic, 15 empires)</option>
            <option value={6}>6</option>
            <option value={7}>7 (Deluxe, 21 empires)</option>
          </select>
        </label>
        <label className="flex items-center gap-2">
          8. Take that!
          <select className={box} disabled={disabled} value={value.takeThat} onChange={(e) => set('takeThat', e.target.value as GameOptions['takeThat'])}>
            <option value="off">off</option>
            <option value="on">on</option>
            <option value="strict">strict</option>
          </select>
        </label>
        <p className="flex items-center gap-2" title="New rooms play on the CE world map with the CE deck.">
          Map: <span className="text-neutral-100">{MAPS[value.map]?.name ?? value.map}</span>
          {value.map !== NEW_ROOM_MAP && (
            // An older room still on the sample map (or another): offer only the way to the CE map.
            <button type="button" className={box} disabled={disabled} onClick={() => onChange({ ...value, map: NEW_ROOM_MAP, cardSets: ['ce', ...value.cardSets.filter((x) => x !== 'core-sample' && x !== 'ce')], scenario: value.scenario && onNewRoomMap(value.scenario) ? value.scenario : null })}>
              Use the CE map
            </button>
          )}
        </p>
        <label className="flex items-center gap-2">
          Scenario
          <select className={box} disabled={disabled} value={value.scenario ?? ''} onChange={(e) => set('scenario', e.target.value || null)}>
            <option value="">Normal game</option>
            {Object.entries(SCENARIOS).filter(([id]) => onNewRoomMap(id) || id === value.scenario).map(([id, s]) => (
              <option key={id} value={id}>
                {s.title} ({s.focus.split(' ')[0]})
              </option>
            ))}
          </select>
        </label>
      </div>

      <fieldset className="grid grid-cols-1 gap-1 sm:grid-cols-2">
        <legend className="mb-1 text-neutral-400">Optional rules</legend>
        {OPTIONAL_RULES.map(([key, label]) => (
          <label key={key} className="flex items-center gap-2">
            <input type="checkbox" disabled={disabled} checked={value[key]} onChange={(e) => set(key, e.target.checked)} />
            {label}
          </label>
        ))}
      </fieldset>

      <fieldset className="flex flex-wrap items-center gap-1.5">
        <legend className="mb-1 text-neutral-400">Maximum empires each player may hold (not the number of players)</legend>
        {MAX_EMPIRE_CHOICES.map(([n, label]) => (
          <button
            key={n}
            type="button"
            disabled={disabled}
            aria-pressed={value.maxEmpires === n}
            title={n === 0 ? 'Empires in the game ÷ players, rounded up (01.002).' : `A player holding ${n} empire${n === 1 ? '' : 's'} places markers only on their empires and starts no new one.`}
            // Not `box` plus overrides: Tailwind orders utilities by its own stylesheet, not by class order, so neutral colours would win.
            className={`rounded-md border px-2 py-1 disabled:opacity-50 ${value.maxEmpires === n ? 'border-amber-500 bg-amber-900/60 font-semibold text-amber-100' : 'border-neutral-700 bg-neutral-900 text-neutral-100 hover:border-neutral-500'}`}
            onClick={() => set('maxEmpires', n)}
          >
            {n === 0 ? `${label}: ${value.colours * 3} empires ÷ players` : `${label} each`}
          </button>
        ))}
      </fieldset>

      <fieldset className="flex flex-wrap gap-4">
        <legend className="mb-1 text-neutral-400">Game end (0 = off)</legend>
        {(
          [
            ['endAfterTurn', 'After turn'],
            ['endAtGlory', 'At glory'],
            ['endAtAge', 'At age'],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="flex items-center gap-2">
            {label}
            <input type="number" min={0} className={`${box} w-20`} disabled={disabled} value={value[key]} onChange={(e) => set(key, Number(e.target.value))} />
          </label>
        ))}
      </fieldset>

      <fieldset className="flex flex-wrap gap-4">
        <legend className="mb-1 text-neutral-400">Card sets</legend>
        {Object.entries(CARD_SETS).filter(([id]) => !(id in SAMPLE_ONLY_SETS) || value.map !== NEW_ROOM_MAP || value.cardSets.includes(id)).map(([id, s]) => (
          <label key={id} className="flex items-center gap-2">
            <input type="checkbox" disabled={disabled} checked={value.cardSets.includes(id)} onChange={() => toggleIn('cardSets', id)} />
            {s.name}
          </label>
        ))}
      </fieldset>

      {listExpansions().length > 0 && (
        <fieldset className="flex flex-wrap gap-4">
          <legend className="mb-1 text-neutral-400">Expansions</legend>
          {listExpansions().map((x) => (
            <label key={x.id} className="flex items-center gap-2" title={x.description}>
              <input type="checkbox" disabled={disabled} checked={value.expansions.includes(x.id)} onChange={() => toggleIn('expansions', x.id)} />
              {x.name}
            </label>
          ))}
        </fieldset>
      )}
    </div>
  )
}
