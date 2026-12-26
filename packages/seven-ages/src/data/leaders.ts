// The Leader cup: unnamed leaders and 'no leader' markers (00.001, 08.027).
// Named leaders come from empire cards (EmpireSide.namedLeaders).
// The mix is the 7 Ages CE VASSAL module's Leader cup (v1.0.8): 25
// single-ability leaders, 8 dual-ability ones and 7 'no leader' markers.

import type { LeaderCounter, LeaderType } from '../types.ts'

const ABBR: Record<string, LeaderType> = {
  Ad: 'administrator',
  Ar: 'artist',
  Bu: 'builder',
  Ex: 'explorer',
  Ph: 'philosopher',
  Po: 'populist',
  Re: 'religious',
  Sc: 'scientist',
  St: 'strategist',
  Ta: 'tactician',
}

/** Counter names as in the module: 'Ad-1' is an Administrator, 'Ad-Bu' an Administrator-Builder. */
const CUP = [
  'Ad-1', 'Ad-2', 'Ad-3', 'Ar-1', 'Ar-2', 'Bu-1', 'Bu-2', 'Bu-3', 'Ex-1', 'Ex-2', 'Ex-3', 'Ph-1', 'Ph-2',
  'Po-1', 'Po-2', 'Re-1', 'Re-2', 'Sc-1', 'Sc-2', 'St-1', 'St-2', 'St-3', 'Ta-1', 'Ta-2', 'Ta-3',
  'Ad-Bu', 'Ad-Ta', 'Ar-Ph', 'Ar-Po', 'Ex-Sc', 'Ph-Sc', 'Po-Re', 'St-Ta',
]

function counter(code: string): LeaderCounter {
  const types = code.split('-').filter((part) => ABBR[part]).map((part) => ABBR[part])
  const name = types.map((t) => t[0].toUpperCase() + t.slice(1)).join('-')
  return { id: code.toLowerCase(), name, types, named: false }
}

export const LEADER_CUP: LeaderCounter[] = [
  ...CUP.map(counter),
  ...Array.from({ length: 7 }, (_, i): LeaderCounter => ({ id: `no${i + 1}`, name: 'No leader', types: [], named: false })),
]

export const LEADER_TYPE_LABEL: Record<LeaderType, string> = {
  administrator: 'Administrator (Ad)',
  artist: 'Artist (Ar)',
  builder: 'Builder (Bu)',
  explorer: 'Explorer (Ex)',
  philosopher: 'Philosopher (Ph)',
  populist: 'Populist (Po)',
  religious: 'Religious (Re)',
  scientist: 'Scientist (Sc)',
  strategist: 'Strategist (St)',
  tactician: 'Tactician (Ta)',
}

/**
 * Named leaders' abilities, read from the module's named-leader counters
 * (the ability letters top left). Keyed by the name on the counter; the
 * cards spell a few differently (`NAMED_LEADER_ALIASES`). The leaders of
 * `TYPED_LATER` have no counter there.
 */
const NAMED: Record<string, string> = {
  Adern: 'Ad Po', Akbar: 'Ad Bu', Alaric: 'St', Alexander: 'Bu St Ta', Alfred: 'Ad Ta', Alhazen: 'Sc',
  Archimedes: 'Sc', Aristotle: 'Ph Sc', Ashurbanipal: 'Ad Ar St', Asoka: 'Ad Ta', Attila: 'St', Baibars: 'St Ta',
  Beethoven: 'Ar', 'Ben Gurion': 'Ad', Blackbeard: 'Po Ta', Bohemond: 'St Ta', Boudica: 'Ta', Buddha: 'Ph Re',
  Caesar: 'Po St Ta', 'Cai Lun': 'Sc', Casimir: 'Ad Ta', Catherine: 'Bu Po', Charlemagne: 'Ad St', 'Charles V': 'Ad',
  'Charles XII': 'St', 'Cheng Ho': 'Ex', 'Chu Hsi': 'Ar Ph Re', Cixi: 'Ad Po', Cleomenes: 'Ta', Cleopatra: 'Ad Po',
  Columbus: 'Ex', Confucius: 'Ad Ph Re', Copernicus: 'Sc', Croesus: 'Ad Po', Curie: 'Sc', Cyrus: 'St',
  'Da Gama': 'Ex', 'Dalai Lama': 'Re', Darwin: 'Sc', David: 'Ta', 'Du Fu': 'Ar', Edison: 'Sc',
  Einstein: 'Sc', Elizabeth: 'Ad St', Eriksson: 'Ex', Frederick: 'St Ta', Gaiseric: 'Ta', Galileo: 'Sc',
  Gandhi: 'Ph Po', Genghis: 'St Ta', Gilgamesh: 'Ex Re', Goliath: 'Ta', Gustavus: 'Ad Ta', Hammurabi: 'Ad Ta',
  Hannibal: 'St Ta', Henry: 'Ad Ex', Hiawatha: 'Po', Ho: 'Po', Hokusai: 'Ar', Homer: 'Ar',
  'Il Papa': 'Re', Indravarman: 'Bu', Isabella: 'Ta', Itzcoatl: 'Ad Bu', Jeanne: 'Po Ta', Jefferson: 'Ph Po',
  Jesus: 'Ph Re', Joyce: 'Ar', Justinian: 'Ad Bu', Kahlo: 'Ar', Kemal: 'Ad Ta', Kublai: 'Ad St',
  'Lao Tzu': 'Ph', Lincoln: 'Ad St', Linnaeus: 'Sc', Luther: 'Re', Magellan: 'Ex', Mahdi: 'Po Re', Mandela: 'Po',
  Mao: 'Po St', Marx: 'Ph', Michelangelo: 'Ar', Modu: 'Ta', Moses: 'Re', Mozart: 'Ar',
  Muhammad: 'Ph Re', Musa: 'Re', 'Nader Shah': 'St Ta', Napoleon: 'Ad Po St Ta', Nebuchadnezzar: 'Bu Ta', Nevsky: 'Po',
  Newton: 'Sc', Nurhaci: 'Ta', 'Omar K': 'Ar Sc', Orpheus: 'Ar', Pachacuti: 'Ad Bu', Peter: 'Ad Bu',
  Picasso: 'Ar', Polo: 'Ex', Pythagoras: 'Sc', Ragnar: 'Ta', 'Rama V': 'Ad', Rembrandt: 'Ar',
  Roosevelt: 'Ad Po', Rumi: 'Ar Ph', Saladin: 'Ad St Ta', Sargon: 'St Ta', Sejong: 'Ad', Selassie: 'Po Re',
  Shaka: 'Ta', Shakespeare: 'Ar', Shi: 'Ad Bu', 'Sitting Bull': 'Ta', Spartacus: 'Ta', Stalin: 'Ad Po',
  Subutai: 'St Ta', Suharto: 'Po', Suleiman: 'Ad Bu St', 'Sun Tzu': 'Ph St', Theodoric: 'Po Ta', Tuthmosis: 'Bu St',
  Timur: 'Ad St', Tokugawa: 'Ad Ta', Tolstoy: 'Ar', Tomyris: 'St Ta', Voltaire: 'Ar Ph', Whitlam: 'Bu', William: 'Ad',
  'Yong Le': 'Ad Bu', Zapata: 'Ta', Zelensky: 'Ad Ta', Zena: 'Ph Ta', Zoroaster: 'Re', 'da Vinci': 'Ar Sc', 'the Bruce': 'Ta',
}

/** Named leaders the module has no counter for, whose types Lior gave (2026-12-26): they have them from rules version 56 (`typesOfNamed`, engine/query.ts). */
export const TYPED_LATER = ['Lincoln', 'Whitlam', 'Zelensky']

/** Card spellings → counter names. */
const NAMED_LEADER_ALIASES: Record<string, string> = {
  'Tuthmosis III': 'Tuthmosis',
  Thutmosis: 'Tuthmosis',
  Muhamed: 'Muhammad',
  Archemedes: 'Archimedes',
  Michaelangelo: 'Michelangelo',
  Shih: 'Shi',
  'Ben-Gurion': 'Ben Gurion',
}

/** A named leader's abilities by the name printed on a card or counter; [] if unknown. */
export function namedLeaderTypes(name: string): LeaderType[] {
  const code = NAMED[NAMED_LEADER_ALIASES[name] ?? name]
  return code ? code.split(' ').map((part) => ABBR[part]) : []
}
