import { useEffect, useRef, useState, type ReactNode } from 'react'
import { XIcon } from '@phosphor-icons/react'
import { useFmt } from './i18n'
import { isoDate, useStore } from './store'
import type { Period } from './export'
import { installUpdate, type UpdateState } from './update'

/* Android back button: open sheets register a closer here; App pops the newest first. */
export const backStack: (() => void)[] = []

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const { t } = useFmt()
  useEffect(() => {
    const d = ref.current!
    if (open && !d.open) {
      d.showModal()
      // showModal focuses the first focusable element, the close button, where a stray Space
      // would close the sheet. Focus the marked field instead, or the sheet itself.
      const target = d.querySelector<HTMLElement>('[data-autofocus]') ?? d.querySelector<HTMLElement>('.sheet-body')
      target?.focus()
    }
    if (!open && d.open) d.close()
    if (!open) return
    backStack.push(onClose)
    return () => {
      const i = backStack.indexOf(onClose)
      if (i >= 0) backStack.splice(i, 1)
    }
  }, [open, onClose])
  return (
    <dialog ref={ref} className="sheet" onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      <div className="sheet-body" tabIndex={-1}>
        <header className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label={t('common.close')}><XIcon size={20} /></button>
        </header>
        {open && children}
      </div>
    </dialog>
  )
}

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {error ? <span className="field-error">{error}</span> : hint && <span className="field-hint">{hint}</span>}
    </label>
  )
}

export function Segmented<V extends string>({ value, options, onChange, label }: { value: V; options: [V, string][]; onChange: (v: V) => void; label?: string }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)}>{text}</button>
      ))}
    </div>
  )
}

export function Empty({ title, hint, action }: { title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <p className="empty-title">{title}</p>
      {hint && <p className="empty-hint">{hint}</p>}
      {action}
    </div>
  )
}

type Preset = 'week' | 'month' | 'lastMonth' | 'custom'

function presetRange(p: Exclude<Preset, 'custom'>, weekStart: number): Period {
  const now = new Date()
  const y = now.getFullYear(), m = now.getMonth()
  if (p === 'month') return { from: isoDate(new Date(y, m, 1)), to: isoDate(new Date(y, m + 1, 0)) }
  if (p === 'lastMonth') return { from: isoDate(new Date(y, m - 1, 1)), to: isoDate(new Date(y, m, 0)) }
  const back = (now.getDay() - weekStart + 7) % 7
  const start = new Date(y, m, now.getDate() - back)
  return { from: isoDate(start), to: isoDate(new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6)) }
}

export function usePeriod() {
  const { weekStart } = useStore().settings
  const [preset, setPreset] = useState<Preset>('month')
  const [custom, setCustom] = useState<Period>(() => presetRange('month', weekStart))
  const period = preset === 'custom' ? custom : presetRange(preset, weekStart)
  return { period, preset, setPreset, custom, setCustom }
}

export function PeriodPicker({ state }: { state: ReturnType<typeof usePeriod> }) {
  const { t } = useFmt()
  const { preset, setPreset, period, setCustom } = state
  return (
    <div className="period">
      <Segmented
        label={t('x.period')}
        value={preset}
        onChange={(v) => { if (v === 'custom') setCustom(period); setPreset(v) }}
        options={[['week', t('period.week')], ['month', t('period.month')], ['lastMonth', t('period.lastMonth')], ['custom', t('period.custom')]]}
      />
      {preset === 'custom' && (
        <div className="row-2">
          <Field label={t('period.from')}>
            <input type="date" value={period.from} max={period.to} onChange={(e) => e.target.value && setCustom({ ...period, from: e.target.value })} />
          </Field>
          <Field label={t('period.to')}>
            <input type="date" value={period.to} min={period.from} onChange={(e) => e.target.value && setCustom({ ...period, to: e.target.value })} />
          </Field>
        </div>
      )}
    </div>
  )
}

/** Re-render on an interval, for live shift timers. */
export function useNow(ms: number) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), ms)
    return () => clearInterval(id)
  }, [ms])
  return now
}

/** Update button for an available release; turns into a progress readout while downloading. */
export function UpdateAction({ state }: { state: UpdateState }) {
  const { t } = useFmt()
  if (state.status === 'downloading') {
    const pct = Math.round(state.progress * 100)
    return (
      <span className="upd-progress num" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        {t('upd.downloading', { p: pct })}
      </span>
    )
  }
  if (state.status !== 'available') return null
  return <button className="btn btn-primary btn-small" onClick={() => void installUpdate()}>{t('upd.install')}</button>
}

export function updateError(state: UpdateState, t: ReturnType<typeof useFmt>['t']) {
  if (state.status !== 'available' || !state.error) return null
  return state.error === 'download' ? t('upd.downloadFailed') : t('upd.installFailed')
}
