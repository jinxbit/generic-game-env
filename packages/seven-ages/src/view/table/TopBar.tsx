// The map table's top bar: the platform's menu, the turn and age, the
// action track (done actions ticked, the current one lit with who is acting
// or how many markers are left), every player's glory in their colour with the
// glory each gained last turn while markers are placed, the first-player flag, who the game is waiting for, and the platform's
// undo / redo / history buttons — and the table's keyboard shortcuts
// (../hotkeys.tsx), with a "? Shortcuts" hint: hold ? to list them. The
// Harvest pill opens the Harvest report (HarvestReport.tsx) at any time. The
// ⌨ switch (or K) turns the Orders key badges on and off (../keyHints.tsx);
// the $ button (or M) floats the Treasury window over the map and puts it
// back (./Treasury.tsx).
//
// On a narrow screen everything after the menu scrolls sideways (Lior, 13 Dec
// 2026: on a phone the undo / redo buttons at the end were out of reach); the
// popovers sit outside the scroller so it doesn't clip them. When another player
// becomes the active one, it scrolls to put their chip in the middle (Lior, 25
// Dec 2026); until the next change it stays wherever it is dragged.

import { PlayerHover } from './PlayerTip.tsx'
import type { PlatformSlots } from '@game-platform/sdk/ui'
import { gameAge, startsOf } from '../../engine/query.ts'
import type { AreaId } from '../../types.ts'
import { HotkeyOverlay, useHotkeys, type Hotkey } from '../hotkeys.tsx'
import { keyHintsOn, setKeyHintsOn, useKeyHintsSetting } from '../keyHints.tsx'
import { currentAction, TRACK, type Table } from './context.ts'
import { actingEmpire } from './EmpiresPanel.tsx'
import { ProductionHover } from './ProductionTip.tsx'
import { HarvestPopover, lastTurnGain } from './HarvestReport.tsx'
import { useLayoutEffect, useRef, useState } from 'react'

/** H: the empire acting now if it is yours, else your first; its homeland, or its card's start areas while it has none. */
function homelandAreas(t: Table): AreaId[] {
  const acting = actingEmpire(t)
  const mine = Object.values(t.g.empires).filter((e) => e.owner === t.me)
  const e = mine.find((x) => x.id === acting) ?? mine[0]
  if (!e) return []
  if (e.homeland) return [e.homeland]
  const starts = startsOf(e)
  return starts.length ? starts : e.capital ? [e.capital] : []
}

/** The table's shortcuts, one registry the ? overlay is drawn from. */
function tableHotkeys(t: Table, treasury?: () => void): Hotkey[] {
  return [
    { key: '1-0, letters', keyLabel: '1… Q… A… Z…', label: 'Press the button wearing that key badge: the keys follow the rows of buttons, like the keyboard (Orders panel; not while typing)', scope: 'Orders' },
    { key: 'info keys', keyLabel: '[ ] ; \' , .', label: 'Dimmer badges: buttons that only show something (the Harvest standings, tabs)', scope: 'Orders' },
    { key: 'Enter (plan)', keyLabel: 'Enter', label: 'Send the plan: the button wearing ↵ (Finish building, Lock in markers, Submit…)', scope: 'Orders' },
    { key: 'Shift+key', keyLabel: 'Shift+key', label: 'Show that button’s tooltip instead of pressing it, while Shift is held', scope: 'Orders' },
    { key: 'k', label: 'Turn the key badges and their keys on or off (remembered in this browser)', scope: 'Orders', run: () => setKeyHintsOn(!keyHintsOn()) },
    ...(treasury ? [{ key: 'm', label: 'Show or hide the Treasury window: every empire’s money (floats it over the map, then puts it back)', scope: 'Map', run: treasury }] : []),
    { key: '~ (area search)', keyLabel: '~', label: 'Find an area by name: type part of it (or its grid square), ↑↓ to choose, Enter picks it as a click on the map would, Esc closes (the key left of 1; ^ on a German keyboard)', scope: 'Map' },
    { key: 'h', label: 'Go to your empire’s homeland (the one acting)', scope: 'Map', run: () => t.showAreas(homelandAreas(t)) },
    { key: 'Wheel', keyLabel: 'Wheel', label: 'Zoom the map', scope: 'Map' },
    { key: 'Drag', keyLabel: 'Drag', label: 'Pan the map', scope: 'Map' },
    { key: 'Arrows', keyLabel: '← ↑ → ↓', label: 'Pan the map (hold to keep moving; two at once go diagonally)', scope: 'Map' },
    { key: '+ -', keyLabel: '+ −', label: 'Zoom the map in or out', scope: 'Map' },
    { key: 'Right-click', keyLabel: 'Right-click', label: 'On a button naming an area: centre the map on it', scope: 'Map' },
    { key: 'Right-click empire', keyLabel: 'Right-click', label: 'On an empire card or chip: centre the map on its oldest area', scope: 'Map' },
    { key: 'Escape', keyLabel: 'Esc', label: 'Minimise the battle board (close a finished battle’s result)', scope: 'Battle', run: () => (t.battleResult !== null ? t.setBattleResult(null) : t.setCombatOpen(false)) },
    { key: '0-5', keyLabel: '0–5', label: 'In the stance window (after an empire’s last move): set the highlighted empire’s stance (0 none, 1 threat, 2 existential threat, 3 shared interests, 4 shared + threat, 5 shared + existential) and go to the next', scope: 'Stances' },
    { key: 'Tab', keyLabel: 'Tab', label: 'Skip to the next empire unchanged (Shift+Tab back)', scope: 'Stances' },
    { key: 'B', keyLabel: 'B', label: 'Write the belief behind the stance', scope: 'Stances' },
    { key: 'Enter', keyLabel: 'Enter', label: 'Send the stances and the move (Esc: back to the plan)', scope: 'Stances' },
    { key: 'Shift', keyLabel: 'Shift', label: 'Hold to keep tooltips closed', scope: 'Tooltips' },
    { key: '?', keyLabel: '?', label: 'Hold to show this list', scope: 'Help' },
  ]
}

/** The player to show as active: the one whose step it is, unless the game waits for others (a card window); of several, you first. */
export function activePlayer(t: Table): string | null {
  const waiting = t.state.pendingPlayerIds
  const s = t.g.step
  if ('player' in s && typeof s.player === 'string' && waiting.includes(s.player)) return s.player
  if (t.me && waiting.includes(t.me)) return t.me
  return waiting[0] ?? null
}

/** Keeps the active player's chip in the middle of the sideways-scrolling bar: at once on opening, gliding when the player changes. */
function useActiveInView(active: string | null) {
  const scroller = useRef<HTMLDivElement>(null)
  const chip = useRef<HTMLLIElement>(null)
  const opened = useRef(false)
  useLayoutEffect(() => {
    const box = scroller.current
    const li = chip.current
    if (!box || !li) return
    // Not scrollIntoView: that could also move the page around the table.
    const b = box.getBoundingClientRect()
    const c = li.getBoundingClientRect()
    const left = box.scrollLeft + c.left + c.width / 2 - (b.left + b.width / 2)
    box.scrollTo?.({ left, behavior: opened.current ? 'smooth' : 'instant' })
    opened.current = true
  }, [active])
  return { scroller, chip }
}

/** `treasury`: float the Treasury window over the map, or put it back (M); absent, no button and no key. */
export function TopBar({ t, platform, treasury }: { t: Table; platform?: PlatformSlots; treasury?: { open: boolean; toggle: () => void } }) {
  const { g, state } = t
  const now = currentAction(g)
  const at = TRACK.findIndex((x) => x.key === now)
  const s = g.step
  const markersLeft = g.markers.filter((m) => !m.flipped).length
  const waiting = state.pendingPlayerIds
  const active = activePlayer(t)
  const { scroller, chip } = useActiveInView(active)
  const over = state.status === 'completed' || s.kind === 'gameOver'
  const gained = s.kind === 'markers' ? lastTurnGain(t) : null
  const keys = tableHotkeys(t, treasury?.toggle)
  const mine = Object.values(g.empires).filter((e) => e.owner === t.me)
  const helpHeld = useHotkeys(keys)
  const [harvestOpen, setHarvestOpen] = useState(false)
  const [keysOn, setKeysOn] = useKeyHintsSetting()
  return (
    <header className="relative z-40 flex h-12 shrink-0 items-center gap-3 border-b border-neutral-800 bg-neutral-900 px-2 text-sm">
      {platform?.menu}
      <div ref={scroller} className="flex min-w-0 flex-1 items-center gap-3 overflow-x-auto overscroll-x-contain [scrollbar-width:none]">
        <div className="flex shrink-0 flex-col leading-tight">
          <span className="font-semibold text-neutral-100">
            Turn {g.turn} · Age {gameAge(t.ctx)}
          </span>
          {platform?.title && <span className="max-w-40 truncate text-[10px] text-neutral-500">{platform.title}</span>}
        </div>
        <ol className="flex min-w-0 items-center gap-1 overflow-x-auto max-[899px]:shrink-0" aria-label="Action track">
          {now === 'setup' && <li className="rounded-full bg-amber-700 px-2 py-0.5 text-xs font-semibold text-white">Setting up</li>}
          {TRACK.map((x, i) => {
            const done = at >= 0 && i < at
            const current = i === at && !over
            const who = current && 'player' in s && typeof s.player === 'string' ? t.name(s.player) : null
            const cls = `flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs whitespace-nowrap ${current ? 'bg-amber-600 font-semibold text-white ring-2 ring-amber-300/60' : done ? 'bg-neutral-800 text-neutral-500' : 'bg-neutral-800/60 text-neutral-300'}`
            const content = (
              <>
                {done && <span aria-hidden="true">✓</span>}
                {x.label}
                {current && x.key === 'markers' && s.kind === 'markers' && <span className="font-normal">· {s.waiting.length} placing</span>}
                {current && x.key !== 'markers' && who && <span className="font-normal">· {who}</span>}
                {current && x.key !== 'markers' && x.key !== 'harvest' && <span className="font-normal opacity-80">· {markersLeft} left</span>}
              </>
            )
            const pill = (
              <li key={x.key} className={cls} title={x.key === 'production' ? undefined : x.label}>
                {content}
              </li>
            )
            // Harvest: a click opens the Harvest report.
            if (x.key === 'harvest')
              return (
                <li key={x.key} className="shrink-0">
                  <button type="button" className={`${cls} cursor-pointer underline decoration-dotted underline-offset-2 hover:ring-1 hover:ring-amber-300/60`} title="Harvest report: what each empire scored" aria-expanded={harvestOpen} onClick={() => setHarvestOpen(!harvestOpen)}>
                    {content}
                  </button>
                </li>
              )
            // Production: hovering shows what it would bring each of your empires.
            return x.key === 'production' ? (
              <ProductionHover key={x.key} t={t} empires={mine}>
                {pill}
              </ProductionHover>
            ) : (
              pill
            )
          })}
        </ol>
        <div className="ml-auto flex shrink-0 items-center gap-2">
          <ul className="flex items-center gap-1" aria-label="Glory">
            {state.turnOrder.map((p) => {
              // While markers are placed, each player's glory gained last turn beside the total (Lior, 20 Dec 2026).
              const gain = gained?.byPlayer.get(p)
              const seat = t.players.find((x) => x.id === p)
              const glory = g.players[p]?.glory ?? 0
              return (
                <li key={p} ref={p === active ? chip : undefined} data-active-player={p === active || undefined} className={`rounded-full border px-2 py-0.5 text-xs ${p === active ? 'border-amber-400 bg-amber-950 ring-1 ring-amber-400' : waiting.includes(p) ? 'border-amber-400' : 'border-neutral-700'}`}>
                  <PlayerHover t={t} p={p}>
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: seat?.color ?? '#888' }} />
                    <span className="max-w-20 truncate">{t.name(p)}</span>
                    <strong className="text-amber-200">{glory < 0 ? '?' : glory}</strong>
                    {gain !== undefined && glory >= 0 && (
                      <span className={`tabular-nums ${gain > 0 ? 'text-emerald-300' : gain < 0 ? 'text-rose-300' : 'text-neutral-500'}`} title={`Glory gained in turn ${gained!.turn}`} aria-label={`gained ${gain} last turn`}>
                        ({gain < 0 ? `−${-gain}` : `+${gain}`})
                      </span>
                    )}
                    {g.firstPlayer === p && <span aria-label="first player">⚑</span>}
                  </PlayerHover>
                </li>
              )
            })}
          </ul>
          {!over && waiting.length > 0 && (
            <span className={`rounded px-2 py-0.5 text-xs ${t.myTurn ? 'bg-emerald-700 text-white' : 'bg-neutral-800 text-neutral-300'}`}>
              {t.myTurn ? (waiting.length > 1 ? `You and ${waiting.length - 1} more` : 'Your move') : `Waiting for ${waiting.map(t.name).join(', ')}`}
            </span>
          )}
          {over && <span className="rounded bg-yellow-800 px-2 py-0.5 text-xs text-yellow-100">Game over</span>}
          <span className="hidden rounded border border-neutral-700 px-1.5 py-0.5 text-[11px] text-neutral-400 lg:inline" title="Hold ? to see every shortcut">
            <kbd className="font-mono text-neutral-200">?</kbd> Shortcuts
          </span>
          <button type="button" className={`hidden rounded border px-1.5 py-0.5 text-[11px] lg:inline ${keysOn ? 'border-amber-700 text-amber-200' : 'border-neutral-700 text-neutral-500'}`} aria-pressed={keysOn} title={`Key badges on the Orders buttons: ${keysOn ? 'on' : 'off'} (K)`} onClick={() => setKeysOn(!keysOn)}>
            ⌨ Keys {keysOn ? 'on' : 'off'}
          </button>
          {treasury && (
            <button type="button" className={`hidden rounded border px-1.5 py-0.5 text-[11px] lg:inline ${treasury.open ? 'border-amber-700 text-amber-200' : 'border-neutral-700 text-neutral-400'}`} aria-pressed={treasury.open} title="Every empire’s money, in a window over the map (M)" onClick={treasury.toggle}>
              $ Treasury
            </button>
          )}
          {helpHeld && <HotkeyOverlay keys={keys} />}
          {platform?.nextGame}
          <div className="shrink-0 [&>div]:flex-nowrap">{platform?.history}</div>
        </div>
      </div>
      {harvestOpen && <HarvestPopover t={t} onClose={() => setHarvestOpen(false)} />}
    </header>
  )
}
