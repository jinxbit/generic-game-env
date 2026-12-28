// The addresses of a training game's two pages, each linking to the other at the same empire and turn.
const enc = encodeURIComponent

/** An empire's name as an address has it: "Zhou (Chou)" is `zhou`, "Celts, Gauls" `celts-gauls`. */
export const slug = (name: string) => name.replace(/ \((Hsia|Chou)\)$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** The game on its board, or one empire's history in it from a turn on (packages/seven-ages/src/view/table/historyLink.tsx). */
export const watchPage = (round: string, game: number, empire?: string, turn?: number) => `/watch.html?round=${enc(round)}&game=${game}${empire ? `&empire=${enc(empire)}` : ''}${turn ? `&turn=${turn}` : ''}`

/** What each action did to the glory (./GloryScreen.tsx), at an empire and a turn of it. */
export const gloryPage = (round: string, game: number, empire?: string | null, turn?: number | string | null) => `/#/training/${enc(round)}/${game}${empire ? `/${slug(empire)}${turn ? `/${turn}` : ''}` : ''}`
