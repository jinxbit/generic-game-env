// The Romans' elite marker while it is on its way (Lior, 31 Dec 2026: having
// won Cis-Alpine, "Rome should have received +1 elite"). Their card gives it
// at the end of the Manoeuvre in which they liberated land from another
// player, and until then nothing showed it had been earned. Said in two
// places: the result of the battle that earned it (./CombatBoard.tsx), and the
// empire's card and tooltip (./EmpiresPanel.tsx, ./EmpireTip.tsx).
//
// The engine notes the claim on the empire (`specialsUsed`, engine/conflict.ts
// liberationSpecials) and pays it as the action ends (engine/manoeuvre.ts
// eliteForLiberation). The note stays afterwards, so what is still to come is
// told by the action under way, and by no payment since its last battle.

import type { ChronicleEvent, Empire, GameData } from '../../types.ts'

const MOST = 3

const isPaid = (x: ChronicleEvent, e: Empire) => x.kind === 'power' && x.data?.power === 'eliteFromLiberation' && Boolean(x.empires?.includes(e.id))

/** The empire has earned an elite marker in the Manoeuvre under way, and gets it as that ends. */
export function eliteComing(g: GameData, e: Empire): boolean {
  const { step } = g
  if ((step.kind !== 'move' && step.kind !== 'conflicts') || e.elites >= MOST || !e.specialsUsed?.includes(`eliteFromLiberation:${step.marker}`)) return false
  // The marker is given before the action's last questions and cards, while the step still stands.
  return g.chronicle.findLast((x) => isPaid(x, e) || (x.kind === 'battle' && Boolean(x.empires?.includes(e.id))))?.kind !== 'power'
}

/**
 * What a battle brought its winner: an elite marker still to come, one it has
 * got since, or none. The chronicle doesn't say which battle earned it: it is
 * one the empire won as the attacker against another player's empire, on land
 * it had marched into (in a set-up nobody marches, and it doesn't count).
 */
export function eliteFromBattle(g: GameData, event: ChronicleEvent): { e: Empire; coming: boolean } | null {
  const [winner, loser] = event.empires ?? []
  const area = event.areas?.[0]
  const e = g.empires[winner]
  const other = g.empires[loser] ?? g.fallen.find((x) => x.id === loser)
  if (event.data?.winner !== 'active' || !e || !other || other.owner === e.owner || g.map.areas.find((a) => a.id === area)?.kind !== 'land') return null
  const marched = g.chronicle.some((x) => x.kind === 'movement' && x.turn === event.turn && x.seq < event.seq && x.empires?.[0] === e.id && (x.data?.moves as { to: string }[] | undefined)?.some((m) => m.to === area))
  if (!marched) return null
  if (g.chronicle.some((x) => x.turn === event.turn && x.seq > event.seq && isPaid(x, e))) return { e, coming: false }
  return event.turn === g.turn && eliteComing(g, e) ? { e, coming: true } : null
}

/** In a battle's result: the elite marker the victory earned. */
export function BattleElite({ g, event }: { g: GameData; event: ChronicleEvent }) {
  const won = eliteFromBattle(g, event)
  if (!won) return null
  return (
    <p aria-label="Elite marker earned" className="mb-2 rounded border-l-2 border-emerald-500 bg-emerald-950/40 px-2 py-1 text-neutral-200">
      <strong className="text-emerald-300">+1 elite marker{won.coming ? ' coming' : ''}: </strong>
      the {won.e.name} liberated land from another player. {won.coming ? 'It arrives when this Manoeuvre ends' : 'It arrived when that Manoeuvre ended'} (1 in all, however many areas they take).
    </p>
  )
}

/** The elite markers in an empire's line of figures, the one on its way apart. */
export function EliteFigure({ g, e, short = false }: { g: GameData; e: Empire; short?: boolean }) {
  const coming = eliteComing(g, e)
  if (!e.elites && !coming) return null
  return (
    <>
      {` · ${e.elites}${short ? 'E' : ' elite'}`}
      {coming && <strong className="text-emerald-300">{' +1'}</strong>}
    </>
  )
}

/** When the marker on its way arrives, and why: a line of its own, for there is no hover on a phone. */
export function EliteComingLine({ g, e, className = '' }: { g: GameData; e: Empire; className?: string }) {
  if (!eliteComing(g, e)) return null
  return (
    <div aria-label="Elite marker coming" className={`text-emerald-300 ${className}`}>
      +1 elite marker when this Manoeuvre ends, for land liberated from another player
    </div>
  )
}
