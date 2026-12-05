import type { GameOptionsEditorProps } from '@game-platform/sdk/ui'
import { CARD_SETS } from '../data/cards/index.ts'
import { listExpansions } from '../expansions.ts'
import { SCENARIOS } from '../scenarios.ts'
import { MAPS } from '../data/maps/index.ts'
import type { GameOptions } from '../types.ts'

/**
 * The create-game options: colours, the 16 optional rules (Players' guide),
 * alternative game ends, card sets, expansions and focus-group scenarios.
 * Whatever comes back is run through normalizeGameOptions (rules.ts), so an
 * odd value here can't break genesis.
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
  ['kingdomsUnits', 'Kingdoms units (elephants, nukes, Star Wars)'],
  ['privateNotes', 'Private notes (revealed at the end)'],
]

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
        <label className="flex items-center gap-2" title="The CE world map plays with the CE deck; the sample map with the sample cards. Scenarios use the sample map.">
          Map
          <select
            className={box}
            disabled={disabled}
            value={value.map}
            onChange={(e) => {
              const map = e.target.value
              // Each deck's start areas are on its own map, so switch the deck with the map.
              const cardSets = map === 'ce' ? ['ce', ...value.cardSets.filter((s) => s !== 'core-sample' && s !== 'ce')] : ['core-sample', ...value.cardSets.filter((s) => s !== 'core-sample' && s !== 'ce')]
              onChange({ ...value, map, cardSets })
            }}
          >
            {Object.entries(MAPS).map(([id, m]) => (
              <option key={id} value={id}>
                {m.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2">
          Scenario
          <select className={box} disabled={disabled} value={value.scenario ?? ''} onChange={(e) => set('scenario', e.target.value || null)}>
            <option value="">Normal game</option>
            {Object.entries(SCENARIOS).map(([id, s]) => (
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
        {Object.entries(CARD_SETS).map(([id, s]) => (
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
