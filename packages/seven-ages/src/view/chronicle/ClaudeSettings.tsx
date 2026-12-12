// The table's Claude settings, step by step (chronicleClaude.ts): for each
// kind of request the chronicle sends, its model, effort, reply budget, and
// whether it goes through the Message Batches API (half the price, the reply
// minutes later). Each change is one CHRONICLE_SETTINGS move, so anyone at
// the table can make it and Undo takes it back.
import { useState } from 'react'
import { CLAUDE_EFFORTS, CLAUDE_MODELS, CLAUDE_STEPS, claudeSettingsText, cleanClaudeSettings, MAX_MAX_TOKENS, MIN_MAX_TOKENS } from '../../chronicleClaude.ts'
import type { GameState } from '../../rules.ts'
import type { ClaudeStepSettings, GameAction, PlayerId } from '../../types.ts'

const cell = 'rounded border border-neutral-700 bg-neutral-900 px-1 py-0.5 text-xs text-neutral-200 disabled:opacity-40'

export function ClaudeSettings({ state, me, submitting, onAction }: { state: GameState; me: PlayerId; submitting: boolean; onAction: (a: GameAction) => void }) {
  const settings = cleanClaudeSettings(state.game.chronicleClaude)
  const [tokens, setTokens] = useState<Record<string, string>>({})
  const set = (kind: string, change: Partial<ClaudeStepSettings>) => {
    const next = { ...settings, [kind]: { ...settings[kind as keyof typeof settings], ...change } }
    onAction({ type: 'CHRONICLE_SETTINGS', playerId: me, claude: cleanClaudeSettings(next) })
  }
  const commitTokens = (kind: string) => {
    const text = tokens[kind]
    if (text === undefined) return
    setTokens(({ [kind]: _, ...rest }) => rest)
    const n = Number(text.replace(/\D/g, ''))
    const current = settings[kind as keyof typeof settings]?.maxTokens
    const value = text.trim() === '' ? undefined : Math.min(MAX_MAX_TOKENS, Math.max(MIN_MAX_TOKENS, n))
    if (value !== current) set(kind, { maxTokens: value })
  }
  const any = Object.keys(settings).length > 0
  return (
    <details className="w-full text-xs text-neutral-300">
      <summary className="cursor-pointer" title="How each step of the chronicle calls Claude. Anyone at the table can change it; Undo takes it back.">
        Claude settings: {claudeSettingsText(settings)}
      </summary>
      <table className="mt-1 border-separate border-spacing-x-2 border-spacing-y-1">
        <thead className="text-left text-neutral-500">
          <tr>
            <th className="font-normal">Step</th>
            <th className="font-normal">Model</th>
            <th className="font-normal">Effort</th>
            <th className="font-normal">Max tokens</th>
            <th className="font-normal" title="Through the Message Batches API: half the price; the reply comes minutes later (at most a day), and is kept when it does while anyone has the game open, else when someone next opens it.">
              Batch
            </th>
          </tr>
        </thead>
        <tbody>
          {CLAUDE_STEPS.map(({ kind, label }) => {
            const s: ClaudeStepSettings = settings[kind] ?? {}
            return (
              <tr key={kind}>
                <td>{label}</td>
                <td>
                  <select aria-label={`${label}: model`} className={cell} disabled={submitting} value={s.model ?? ''} onChange={(e) => set(kind, { model: e.target.value || undefined })}>
                    <option value="">default</option>
                    {CLAUDE_MODELS.map((m) => (
                      <option key={m} value={m}>
                        {m.replace(/^claude-/, '')}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <select aria-label={`${label}: effort`} className={cell} disabled={submitting} value={s.effort ?? ''} onChange={(e) => set(kind, { effort: (e.target.value || undefined) as ClaudeStepSettings['effort'] })}>
                    <option value="">default</option>
                    {CLAUDE_EFFORTS.map((x) => (
                      <option key={x} value={x}>
                        {x}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <input
                    aria-label={`${label}: max tokens`}
                    className={`${cell} w-20`}
                    disabled={submitting}
                    placeholder="default"
                    value={tokens[kind] ?? (s.maxTokens ? String(s.maxTokens) : '')}
                    onChange={(e) => setTokens((t) => ({ ...t, [kind]: e.target.value }))}
                    onBlur={() => commitTokens(kind)}
                    onKeyDown={(e) => e.key === 'Enter' && commitTokens(kind)}
                  />
                </td>
                <td className="text-center">
                  <input type="checkbox" aria-label={`${label}: batch`} disabled={submitting} checked={!!s.batch} onChange={(e) => set(kind, { batch: e.target.checked ? true : undefined })} />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="mt-1 text-neutral-500">
        Default: the game’s own setting for the step (Tell, arcs, questions to the chronicler and wiki articles at low effort, the rest at medium) on the server’s model. A batch costs half and answers within minutes, at most a day: a step the chronicle waits on (Frame, Tell, a critique) then waits that long too.
        {any && (
          <>
            {' '}
            <button type="button" className="underline disabled:opacity-40" disabled={submitting} onClick={() => onAction({ type: 'CHRONICLE_SETTINGS', playerId: me, claude: {} })}>
              Put every step back to the default
            </button>
          </>
        )}
      </p>
    </details>
  )
}
