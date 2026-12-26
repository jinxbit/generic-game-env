// What a player can submit at each step, described as small forms the
// ActionPanel renders. The forms only gather the action's fields; the rules
// (rules.ts) decide whether it's legal and say why not. Keep this in step with
// the GameAction union in ../types.ts.

import { ARTEFACT_BY_ID } from '../data/artefacts.ts'
import { cardById } from '../data/cards/index.ts'
import { COLOURS, UNIT_TYPES } from '../data/units.ts'
import { agesText } from './agesText.ts'
import { pendingRedrawSide, pendingRetreatSide } from '../engine/conflict.ts'
import type { GameData, GameAction, PlayerId, Religion } from '../types.ts'

export type FieldKind = 'card' | 'cards' | 'area' | 'path' | 'empire' | 'myEmpire' | 'units' | 'unitType' | 'number' | 'bool' | 'face' | 'text' | 'longText' | 'religion' | 'leader' | 'select' | 'numbers'

export interface Field {
  key: string
  label: string
  kind: FieldKind
  optional?: boolean
  options?: { value: string; label: string }[]
  /** For 'numbers': one number per option (BUY_GLORY, HOCK). */
  default?: unknown
}

export interface ActionSpec {
  type: GameAction['type']
  label: string
  help?: string
  fields: Field[]
  /** Fields filled in from the step (prompt ids...). */
  fixed?: Record<string, unknown>
}

const FACES = ['start', 'production', 'trade', 'manoeuvre', 'destiny', 'civilise', 'discard', 'wild']
const ACTIONS = FACES.filter((f) => f !== 'wild')
const RELIGIONS: Religion[] = ['buddhism', 'christianity', 'confucianism', 'hinduism', 'islam', 'judaism', 'pantheism']

const opt = (xs: string[]) => xs.map((x) => ({ value: x, label: x }))

export function cardLabel(id: number): string {
  if (!id) return 'hidden card'
  const c = cardById(id)
  return `#${c.id} ${c.empire.name} [age${c.empire.ages.length > 1 ? 's' : ''} ${agesText(c.empire.ages)}] · ${ARTEFACT_BY_ID[c.artefact]?.name ?? c.artefact} · ${c.event.name} (value ${c.value})`
}

/** Specs for the forms the viewer could use now. */
export function specsFor(g: GameData, me: PlayerId): ActionSpec[] {
  const s = g.step
  const out: ActionSpec[] = []
  // A card waiting for an answer comes before the step (rules version 11).
  if (g.reaction) return [{ type: 'REACT', label: 'Cancel the event, or leave the card empty to let it happen', fields: [{ key: 'cardId', label: 'Cancel (or change) with', kind: 'card', optional: true }, { key: 'target', label: 'Blowback: new target', kind: 'text', optional: true }, { key: 'choice', label: 'Intervention: card id to use', kind: 'text', optional: true }] }]
  if (g.nineLives) return [{ type: 'NINE_LIVES', label: 'Nine Lives: draw another card?', fields: [{ key: 'redraw', label: 'Throw it back and draw another', kind: 'bool' }] }]
  if (g.plague) return [{ type: 'PLAGUE_AREA', label: 'Carry the plague on', fields: [{ key: 'area', label: 'Area', kind: 'area' }] }]
  if (g.choices?.length) return [{ type: 'ANSWER_ARTEFACT', label: 'Answer what the artefact asks', fields: [{ key: 'pick', label: 'Answer (an area’s id, or a word such as keep, full, yes)', kind: 'text' }] }]
  if (g.window) return [{ type: 'PASS_WINDOW', label: 'Pass (play no card now)', fields: [] }]
  switch (s.kind) {
    case 'subdeck':
      out.push({ type: 'SUBDECK_PICK', label: 'Pick from your sub-deck', fixed: { prompt: s.prompt }, fields: [{ key: 'middle', label: 'Into the middle', kind: 'select', options: (g.subdecks?.[me] ?? []).map((c) => ({ value: String(c), label: cardLabel(c) })) }, { key: 'discard', label: 'Discard', kind: 'select', options: (g.subdecks?.[me] ?? []).map((c) => ({ value: String(c), label: cardLabel(c) })) }, { key: 'happy', label: 'Happy with the deck', kind: 'bool' }] })
      break
    case 'redemption':
      out.push({ type: 'REDEEM', label: 'Redeem cards', help: 'Discard any cards and draw replacements (Option 3).', fields: [{ key: 'discard', label: 'Discard', kind: 'cards' }] })
      break
    case 'bid':
      out.push({ type: 'BID', label: 'Bid a card', help: 'The highest card wins first move (00.008).', fixed: { prompt: s.prompt }, fields: [{ key: 'cardId', label: 'Card', kind: 'card' }] })
      break
    case 'colour':
      out.push({ type: 'CHOOSE_COLOUR', label: 'Choose your colour', fields: [{ key: 'colour', label: 'Colour', kind: 'select', options: opt([...COLOURS]) }] })
      break
    case 'enhancedDiscard':
      out.push({ type: 'DISCARD_TO_LIMIT', label: 'Discard down to 6', fields: [{ key: 'discard', label: 'Discard', kind: 'cards' }] })
      break
    case 'draft':
      out.push({ type: 'DRAFT_MARKER', label: 'Draft a marker', fields: [{ key: 'face', label: 'Marker', kind: 'select', options: opt([...new Set(s.pool)]) }] })
      break
    case 'markers':
      out.push({ type: 'PLACE_MARKERS', label: 'Place your action markers', fixed: { prompt: s.prompt }, fields: [] })
      break
    case 'cadence':
      out.push({ type: 'PLACE_CADENCE', label: 'Place cadence markers', fields: [{ key: 'noProgress', label: 'No progress', kind: 'select', options: opt(ACTIONS) }, { key: 'noProgressIfTradeNeg', label: 'No progress if trade < 0', kind: 'select', options: opt(ACTIONS) }, { key: 'extraIfTradeHigh', label: 'Extra if trade high', kind: 'select', options: opt(ACTIONS) }] })
      break
    case 'flip':
      out.push({ type: 'FLIP', label: `Flip a ${s.action} marker`, fields: [{ key: 'markerId', label: 'Marker', kind: 'select', options: g.markers.filter((m) => m.owner === me && !m.flipped && (m.face === s.action || (m.face === 'wild' && (!m.plan || m.plan === s.action)))).map((m) => ({ value: m.id, label: `${m.face} on ${m.empireId ? g.empires[m.empireId]?.name ?? 'a fallen empire' : 'no empire'}` })) }, { key: 'forumPass', label: 'Forum pass', kind: 'bool', optional: true }], fixed: { as: s.action } })
      out.push({ type: 'PASS_ACTION', label: 'Pass', fields: [] })
      out.push({ type: 'USE_PLUS_GO', label: '+1 go (Forum)', fields: [{ key: 'as', label: 'As', kind: 'select', options: opt(ACTIONS) }, { key: 'empireId', label: 'Empire', kind: 'myEmpire' }] })
      break
    case 'preAction':
      out.push({ type: 'PRE_ACTION', label: 'Use a power before the action', fields: [{ key: 'power', label: 'Power', kind: 'select', options: opt(['none', 'christianityConvert', 'christianityDisorder', 'buddhismCalm', 'populistCalm', 'oracle', 'satellites']) }, { key: 'area', label: 'Area', kind: 'area', optional: true }, { key: 'target', label: 'Target player', kind: 'text', optional: true }, { key: 'cards', label: 'Cards', kind: 'number', optional: true }] })
      break
    case 'heresyVote':
      if (!s.proposal) out.push({ type: 'HERESY_PROPOSE', label: `Propose atonement (${s.pick} levels)`, fields: [{ key: 'removeWithLeader', label: 'Remove it with a Religious leader', kind: 'bool' }] })
      else out.push({ type: 'HERESY_VOTE', label: 'Vote on the proposal', fixed: { prompt: s.prompt }, fields: [{ key: 'yes', label: 'Agree', kind: 'bool' }] })
      break
    case 'startEmpire':
      out.push({ type: 'START_EMPIRE', label: 'Start an empire', fields: [{ key: 'cardId', label: 'Empire card', kind: 'card' }, { key: 'counterSet', label: 'Counter set', kind: 'select', options: ['light', 'striped', 'dark'].map((sh) => ({ value: `${g.players[me]?.colour ?? 'red'}-${sh}`, label: `${g.players[me]?.colour ?? 'red'} ${sh}` })) }] })
      out.push({ type: 'END_ACTION', label: 'Start no empire', fields: [] })
      break
    case 'setup':
      if (s.stage === 'capital') out.push({ type: 'SETUP_CAPITAL', label: 'Place the capital', fields: [{ key: 'area', label: 'Area', kind: 'area' }] })
      else if (s.stage === 'forts') {
        out.push({ type: 'BUILD_FORT', label: 'Build a fort', fields: [{ key: 'area', label: 'Area', kind: 'area' }] })
        out.push({ type: 'END_ACTION', label: 'No more forts', fields: [] })
      } else if (s.stage === 'special') {
        out.push({ type: 'SETUP_SPECIAL', label: 'Disorder an adjacent area (special)', fields: [{ key: 'disorder', label: 'Area', kind: 'area' }] })
        out.push({ type: 'SETUP_SPECIAL', label: 'Adopt a religion (special)', fields: [{ key: 'adopt', label: 'Religion', kind: 'select', options: Object.values(ARTEFACT_BY_ID).filter((x) => x.kind === 'religion').map((x) => ({ value: x.id, label: x.name })) }, { key: 'fromEmpireId', label: 'From empire', kind: 'empire' }] })
        out.push({ type: 'END_ACTION', label: 'Done', fields: [] })
      } else {
        out.push({ type: 'BUILD', label: 'Build starting units', fields: [{ key: 'unitType', label: 'Unit', kind: 'unitType' }, { key: 'area', label: 'Start area', kind: 'area' }, { key: 'count', label: 'How many', kind: 'number', default: 1 }] })
        out.push({ type: 'SETUP_LEADER', label: 'Set up the named leader', fields: [{ key: 'name', label: 'Leader', kind: 'text' }, { key: 'area', label: 'Area', kind: 'area' }] })
        out.push({ type: 'END_ACTION', label: 'Done building', fields: [] })
      }
      break
    case 'maintain':
      out.push({ type: 'DISBAND', label: 'Disband units you can’t maintain', fields: [{ key: 'unitIds', label: 'Units', kind: 'units' }] })
      break
    case 'build':
      out.push({ type: 'BUILD', label: 'Build units', fields: [{ key: 'unitType', label: 'Unit', kind: 'unitType' }, { key: 'area', label: 'Area', kind: 'area' }, { key: 'count', label: 'How many', kind: 'number', default: 1 }] })
      out.push({ type: 'BUILD_FORT', label: 'Build a fort', fields: [{ key: 'area', label: 'Area', kind: 'area' }] })
      out.push({ type: 'BUILD_ELITE', label: 'Build an elite', fields: [] })
      out.push({ type: 'DISBAND', label: 'Disband units', fields: [{ key: 'unitIds', label: 'Units', kind: 'units' }] })
      out.push({ type: 'END_ACTION', label: 'End production', fields: [] })
      break
    case 'tradePartner':
      out.push({ type: 'TRADE_WITH', label: 'Choose a trade partner', fields: [{ key: 'partner', label: 'Partner', kind: 'select', options: [{ value: 'deck', label: 'the deck (distant lands)' }, ...Object.values(g.empires).filter((e) => e.id !== s.empireId).map((e) => ({ value: e.id, label: e.name }))] }] })
      break
    case 'trade': {
      const t = s.trade
      if (t.waiting.includes(me)) out.push({ type: 'TRADE_CARD', label: 'Play a trade card', fixed: { prompt: t.prompt }, fields: [{ key: 'cardId', label: 'Card', kind: 'select', options: [...(g.players[me]?.hand ?? []).map((c) => ({ value: String(c), label: cardLabel(c) })), { value: 'deck', label: 'top of the deck (Computing)' }, { value: 'none', label: 'no card (second round)' }] }] })
      if (t.settling.includes(me)) out.push({ type: 'TRADE_SETTLE', label: 'Settle the trade', fields: [{ key: 'gift', label: 'Gift money', kind: 'number', default: 0 }, { key: 'advance', label: 'Advance (levels)', kind: 'number', optional: true }, { key: 'keep', label: 'Keep card (Scientists)', kind: 'number', optional: true }] })
      break
    }
    case 'move':
      out.push({ type: 'MOVE', label: 'Move units', fields: [{ key: 'unitIds', label: 'Units', kind: 'units' }, { key: 'path', label: 'Path', kind: 'path' }] })
      out.push({ type: 'REMOVE_DISORDER', label: 'Remove disorder', fields: [{ key: 'area', label: 'Area', kind: 'area' }] })
      out.push({ type: 'END_MOVEMENT', label: 'End movement', fields: [] })
      break
    case 'conflicts': {
      const c = s.conflict
      if (!c) out.push({ type: 'RESOLVE_CONFLICT', label: 'Resolve a conflict', fields: [{ key: 'area', label: 'Area', kind: 'select', options: s.areas.map((a) => ({ value: a, label: g.map.areas.find((x) => x.id === a)?.name ?? a })) }] })
      // Only the side being asked sees each choice: a retreat is offered only to a side that may retreat (06.046).
      else if (c.sub === 'retreat' && c.bribe) {
        if (c[c.bribe].player === me) out.push({ type: 'BRIBE', label: 'Bribe them to retreat (Phoenicians)?', fields: [{ key: 'pay', label: 'Pay', kind: 'bool' }] })
      } else if (c.sub === 'retreat') {
        const which = pendingRetreatSide(c)
        if (which && c[which].player === me) out.push({ type: 'RETREAT', label: 'Retreat?', fields: [{ key: 'retreat', label: 'Retreat', kind: 'bool' }] })
      } else if (c.sub === 'redraw') {
        const which = pendingRedrawSide(c)
        if (which && c[which].player === me) out.push({ type: 'REDRAW', label: 'Pick again (Tactician)?', fields: [{ key: 'redraw', label: 'Pick again', kind: 'bool' }] })
      } else if (c.sub === 'commit' && [c.active, c.defender].some((side) => side.player === me && !side.ready)) out.push({ type: 'COMMIT', label: `Commit units to ${g.map.areas.find((x) => x.id === c.area)?.name}`, fixed: { prompt: c.prompt }, fields: [{ key: 'unitIds', label: 'Units', kind: 'units' }, { key: 'tactician', label: 'Use Tactician', kind: 'bool', default: false }, { key: 'destroyNuke', label: 'Destroy a nuke (Star Wars)', kind: 'bool', optional: true }] })
      break
    }
    case 'destiny':
      out.push({ type: 'DESTINY', label: 'Destiny: discard, then draw', fields: [{ key: 'discard', label: 'Discard', kind: 'cards' }] })
      if (g.players[me]?.hand.some((c) => c && cardById(c).event.timing.includes('destiny'))) out.push({ type: 'PLAY_EVENT', label: 'Play a Destiny event', fields: [{ key: 'cardId', label: 'Card', kind: 'card' }, { key: 'target', label: 'Target', kind: 'text', optional: true }] })
      break
    case 'destinyDiscard':
      out.push({ type: 'DESTINY_DISCARD', label: `Discard down to ${s.limit}`, fields: [{ key: 'discard', label: 'Discard', kind: 'cards' }] })
      break
    case 'civilise':
      if (s.assassination) {
        out.push({ type: 'ASSASSIN_PICK', label: 'Keep this assassination card (or discard it and pick another)', fields: [{ key: 'keep', label: 'Keep', kind: 'bool' }] })
        break
      }
      if (s.empireId && g.empires[s.empireId] && !s.used.includes('assassinate')) out.push({ type: 'ASSASSINATE', label: 'Attempt an assassination (Assassins)', fields: [{ key: 'leaderId', label: 'Leader', kind: 'leader' }] })
      out.push({ type: 'PLAY_ARTEFACT', label: 'Play an artefact', fields: [{ key: 'cardId', label: 'Card', kind: 'card' }, { key: 'empireId', label: 'On empire', kind: 'empire' }, { key: 'area', label: 'Area', kind: 'area', optional: true }, { key: 'secondEmpireId', label: 'Second empire (peace treaty)', kind: 'empire', optional: true }, { key: 'secondArea', label: 'Second area', kind: 'area', optional: true }] })
      out.push({ type: 'PLAY_EVENT', label: 'Play an event', fields: [{ key: 'cardId', label: 'Card', kind: 'card' }, { key: 'target', label: 'Target (empire, area or player id)', kind: 'text', optional: true }] })
      if (s.empireId) {
        out.push({ type: 'REMOVE_LEADER', label: 'Remove a leader', fields: [{ key: 'leaderId', label: 'Leader', kind: 'leader' }] })
        out.push({ type: 'PROMOTE_NAMED', label: 'Promote a named leader', fields: [{ key: 'name', label: 'Name', kind: 'text' }, { key: 'area', label: 'Area', kind: 'area' }] })
        out.push(s.drawnLeader ? { type: 'KEEP_LEADER', label: 'Keep the drawn leader?', fields: [{ key: 'keep', label: 'Keep', kind: 'bool' }, { key: 'area', label: 'Area', kind: 'area', optional: true }] } : { type: 'DRAW_LEADER', label: 'Draw a leader from the cup', fields: [] })
        out.push({ type: 'ADOPT', label: 'Adopt a religion or government', fields: [{ key: 'artefact', label: 'Artefact', kind: 'select', options: Object.values(ARTEFACT_BY_ID).filter((a) => a.kind).map((a) => ({ value: a.id, label: a.name })) }, { key: 'fromEmpireId', label: 'From empire', kind: 'empire' }] })
        out.push({ type: 'FOUND_RELIGION', label: 'Start a religion (Religious leader)', fields: [{ key: 'artefact', label: 'Religion', kind: 'select', options: Object.values(ARTEFACT_BY_ID).filter((a) => a.kind === 'religion').map((a) => ({ value: a.id, label: a.name })) }] })
        out.push({ type: 'PLACE_HOLY_WAR', label: 'Declare a holy war', fields: [{ key: 'area', label: 'Area', kind: 'area' }] })
        out.push({ type: 'DISCARD_FAITH', label: 'Discard a religion or government', fields: [{ key: 'artefact', label: 'Artefact', kind: 'select', options: Object.values(ARTEFACT_BY_ID).filter((a) => a.kind).map((a) => ({ value: a.id, label: a.name })) }, { key: 'cardId', label: 'With its card (no unrest)', kind: 'card', optional: true }] })
        out.push({ type: 'VOTE_DEFENDER', label: 'Call a vote against the Defender of the faith', fields: [] })
        out.push({ type: 'MODERNISE', label: 'Modernise units', fields: [{ key: 'unitIds', label: 'Units', kind: 'units' }, { key: 'toType', label: 'To', kind: 'unitType' }] })
        out.push({ type: 'PAY_DISORDER', label: 'Pay to remove disorder', fields: [{ key: 'areas', label: 'Areas (add in order)', kind: 'path' }] })
        out.push({ type: 'FREE_DISORDER', label: 'Great Pyramid / Summer Palace', fields: [{ key: 'via', label: 'Via', kind: 'select', options: [{ value: 'greatPyramid', label: 'Great Pyramid' }, { value: 'summerPalace', label: 'Summer Palace' }] }, { key: 'area', label: 'Area', kind: 'area' }] })
        out.push({ type: 'URBANISE', label: 'Urbanise', help: 'Build or improve cities: 2 fertile areas or 1 other.', fields: [{ key: 'areas', label: 'Areas', kind: 'path' }] })
        out.push({ type: 'BUILDER', label: 'Builder', fields: [{ key: 'area', label: 'Builder’s area', kind: 'area' }, { key: 'what', label: 'Build', kind: 'select', options: opt(['city', 'fort']) }] })
        out.push({ type: 'BUILD_TEMPLE', label: 'Build a temple (Option 12)', fields: [{ key: 'area', label: 'Area', kind: 'area' }, { key: 'religion', label: 'Religion', kind: 'religion' }] })
        out.push({ type: 'DESTROY_TEMPLE', label: 'Destroy a temple (Option 12)', fields: [{ key: 'area', label: 'Area', kind: 'area' }] })
        out.push({ type: 'SET_HOMELAND', label: 'Make the capital the homeland', fields: [] })
      }
      out.push({ type: 'END_ACTION', label: 'End Civilise', fields: [] })
      break
    case 'cadenceChoice':
      out.push({ type: 'CADENCE_BONUS', label: 'Choose the empire for the cadence bonus', fields: [{ key: 'empireId', label: 'Empire', kind: 'myEmpire' }] })
      break
    case 'buyGlory':
      out.push({ type: 'BUY_GLORY', label: 'Buy glory', help: '50 money each (30 with Renaissance).', fields: [{ key: 'purchases', label: 'Glory per empire', kind: 'numbers' }] })
      break
    case 'hocking':
      out.push({ type: 'HOCK', label: 'Hock the crown jewels', help: '5 money per glory, up to each empire’s undisordered cities.', fields: [{ key: 'sales', label: 'Glory per empire', kind: 'numbers' }] })
      break
    case 'gameOver':
      break
  }
  return out
}

export const RELIGION_OPTIONS = opt(RELIGIONS)
export const UNIT_TYPE_OPTIONS = UNIT_TYPES.map((t) => ({ value: t.id, label: `${t.name} (level ${t.level})` }))
export const FACE_OPTIONS = opt(FACES)
