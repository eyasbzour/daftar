import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { MagnifyingGlassIcon, XIcon } from '@phosphor-icons/react'
import { useFmt } from '../lib/i18n'
import { isoDate, useStore } from '../lib/store'
import type { Period } from '../lib/export'
import { installUpdate, type UpdateState } from '../lib/update'
import { DateField } from './pickers/DateField'

/* Android back button: open sheets and select modes register a closer here; App pops the newest first. */
export const backStack: (() => void)[] = []

/** While `on`, Android back calls `close` instead of leaving the page. */
export function useBack(on: boolean, close: () => void) {
  const ref = useRef(close)
  useEffect(() => { ref.current = close })
  useEffect(() => {
    if (!on) return
    const fn = () => ref.current()
    backStack.push(fn)
    return () => {
      const i = backStack.indexOf(fn)
      if (i >= 0) backStack.splice(i, 1)
    }
  }, [on])
}

const DRAWER_EASE = 'cubic-bezier(0.32, 0.72, 0, 1)' // iOS-like drawer curve
const OPEN_MS = 500
const CLOSE_MS = 280

/** Moves the sheet and fades its backdrop with it (the backdrop reads --fade). */
function place(d: HTMLDialogElement, y: string, fade: number, ms = 0) {
  d.style.transition = ms ? `transform ${ms}ms ${DRAWER_EASE}` : 'none'
  d.style.setProperty('--fade-ms', `${ms}ms`)
  d.style.transform = `translateY(${y})`
  d.style.setProperty('--fade', String(fade))
}

/**
 * Bottom sheet on a native <dialog>. Closes with its X, the backdrop, Esc, Android back, or by
 * dragging down: from the grab bar at any time, from anywhere once its content is scrolled to the
 * top. `toolbar` stays pinned under the title (a picker's search box).
 */
export function Sheet({ open, onClose, title, toolbar, children }: {
  open: boolean
  onClose: () => void
  title: string
  toolbar?: ReactNode
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const closeRef = useRef(onClose)
  const [closing, setClosing] = useState(false)
  const { t } = useFmt()
  useEffect(() => { closeRef.current = onClose }, [onClose])

  // open and close, animated
  useEffect(() => {
    const d = ref.current!
    if (open && !d.open) {
      d.showModal()
      place(d, '100%', 0)
      void d.offsetHeight // commit the start position so the slide-in transitions
      place(d, '0px', 1, OPEN_MS)
      // showModal focuses the first focusable element, the close button, where a stray Space
      // would close the sheet. Focus the marked field instead, or the sheet itself. A phone held
      // sideways has too little height for a keyboard that opens by itself, so there the field
      // waits for a tap.
      const field = d.querySelector<HTMLElement>('[data-autofocus]')
      const target = field && window.innerHeight >= 480 ? field : d.querySelector<HTMLElement>('.sheet-body')
      target?.focus({ preventScroll: true })
    } else if (open && d.open) {
      place(d, '0px', 1, OPEN_MS) // reopened while it was still sliding out
      setClosing(false)
    }
    if (!open && d.open) {
      setClosing(true)
      place(d, '100%', 0, CLOSE_MS)
      const id = setTimeout(() => {
        d.close()
        d.removeAttribute('style')
        setClosing(false)
      }, CLOSE_MS)
      return () => clearTimeout(id)
    }
  }, [open])

  // Android back closes the newest sheet first
  useBack(open, () => closeRef.current())

  // drag down to close (touch)
  useEffect(() => {
    const d = ref.current!
    let phase: 'idle' | 'maybe' | 'drag' = 'idle'
    let fromGrab = false, slop = 6, startY = 0, lastY = 0, lastT = 0, dy = 0, velocity = 0
    let scroller: Element = d // what the finger scrolls: the sheet, or a list inside it with its own scroll
    const scrollerOf = (el: Element | null): Element => {
      for (; el && el !== d; el = el.parentElement) {
        const y = getComputedStyle(el).overflowY
        if ((y === 'auto' || y === 'scroll') && el.scrollHeight > el.clientHeight) return el
      }
      return d
    }

    const onStart = (e: TouchEvent) => {
      if (e.touches.length > 1 || !d.open) return
      const target = e.target as Element
      if (target.closest('dialog') !== d) return // a sheet opened from inside this one
      if (target.closest('[data-no-drag]')) return // e.g. a time wheel, which scrolls itself
      fromGrab = !!target.closest('.sheet-grab')
      // a finger tapping a button drifts a little: only a clear pull drags, or the tap is lost
      // (on iPhone a dragged touch never clicks), as Done in the time picker was
      slop = !fromGrab && target.closest('button, a, input, select, textarea, label') ? 18 : 6
      scroller = scrollerOf(target)
      if (!fromGrab && scroller.scrollTop > 0) return // content is scrolled: let it scroll
      phase = 'maybe'
      startY = lastY = e.touches[0].clientY
      lastT = performance.now()
      dy = velocity = 0
    }
    const onMove = (e: TouchEvent) => {
      if (phase === 'idle') return
      const y = e.touches[0].clientY
      dy = y - startY
      if (phase === 'maybe') {
        // the grab bar drags both ways (upwards with resistance); content only downwards from its top
        if ((dy > slop && (fromGrab || scroller.scrollTop <= 0)) || (dy < -slop && fromGrab)) phase = 'drag'
        else if (dy < -slop && !fromGrab) { phase = 'idle'; return } // scrolling the content up
        else return
      }
      e.preventDefault()
      const now = performance.now()
      velocity = (y - lastY) / Math.max(1, now - lastT)
      lastY = y
      lastT = now
      // follow the finger downwards; upwards meets growing resistance
      const shown = dy >= 0 ? dy : -Math.sqrt(-dy) * 3
      place(d, `${shown}px`, Math.max(0, 1 - shown / d.offsetHeight))
    }
    const onEnd = () => {
      if (phase !== 'drag') { phase = 'idle'; return }
      phase = 'idle'
      if (dy > d.offsetHeight * 0.35 || (velocity > 0.5 && dy > 24)) closeRef.current()
      else place(d, '0px', 1, OPEN_MS)
    }
    d.addEventListener('touchstart', onStart, { passive: true })
    d.addEventListener('touchmove', onMove, { passive: false })
    d.addEventListener('touchend', onEnd)
    d.addEventListener('touchcancel', onEnd)
    return () => {
      d.removeEventListener('touchstart', onStart)
      d.removeEventListener('touchmove', onMove)
      d.removeEventListener('touchend', onEnd)
      d.removeEventListener('touchcancel', onEnd)
    }
  }, [])

  // Rendered at the end of <body>, not where it is used: a sheet opened from inside a form field's
  // <label> would otherwise pass every tap on it (the dimmed area, the readout) on to the label's
  // button, which opened it again; a time picker then never closed on a tap away.
  return createPortal(
    <dialog
      ref={ref}
      className="sheet"
      onCancel={(e) => {
        // React passes a nested sheet's cancel up the component tree: only handle our own
        if (e.target !== ref.current) return
        e.preventDefault()
        closeRef.current()
      }}
      onClick={(e) => e.target === ref.current && closeRef.current()}
    >
      <div className="sheet-body" tabIndex={-1}>
        <div className="sheet-grab">
          <div className="sheet-handle" aria-hidden />
          <header className="sheet-head">
            <h2>{title}</h2>
            <button className="icon-btn" onClick={() => closeRef.current()} aria-label={t('common.close')}><XIcon size={20} /></button>
          </header>
          {(open || closing) && toolbar}
        </div>
        {(open || closing) && children}
      </div>
    </dialog>,
    document.body,
  )
}

/**
 * A yes/no question in a sheet. The phone's WebView does not show the browser's own confirm()
 * window, so anything that must ask before it acts asks here.
 */
export function ConfirmSheet({ open, title, message, confirmLabel, danger, onConfirm, onClose }: {
  open: boolean
  title: string
  message: string
  confirmLabel: string
  /** the answer destroys something (deleting a person): its button is red, not the app's green */
  danger?: boolean
  onConfirm: () => void
  onClose: () => void
}) {
  const { t } = useFmt()
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="stack">
        <p className="confirm-text">{message}</p>
        <div className="actions">
          <span className="spacer" />
          <button type="button" className="btn btn-ghost" onClick={onClose}>{t('common.cancel')}</button>
          <button type="button" className={`btn ${danger ? 'btn-destructive' : 'btn-primary'}`} onClick={() => { onConfirm(); onClose() }}>{confirmLabel}</button>
        </div>
      </div>
    </Sheet>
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

export type Preset = 'today' | 'week' | 'month' | 'lastMonth' | 'custom'
const PRESETS: Preset[] = ['today', 'week', 'month', 'lastMonth', 'custom']

function presetRange(p: Exclude<Preset, 'custom'>, weekStart: number): Period {
  const now = new Date()
  const y = now.getFullYear(), m = now.getMonth()
  if (p === 'today') return { from: isoDate(now), to: isoDate(now) }
  if (p === 'month') return { from: isoDate(new Date(y, m, 1)), to: isoDate(new Date(y, m + 1, 0)) }
  if (p === 'lastMonth') return { from: isoDate(new Date(y, m - 1, 1)), to: isoDate(new Date(y, m, 0)) }
  const back = (now.getDay() - weekStart + 7) % 7
  const start = new Date(y, m, now.getDate() - back)
  return { from: isoDate(start), to: isoDate(new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6)) }
}

/*
 * The period Employees shows: the list's figures, a person's page, Export all and bulk Pay all
 * read this one choice, kept on this phone (not in backups) so it stays as last picked.
 */
const PERIOD_KEY = 'daftar.period'
type PeriodChoice = { preset: Preset; custom: Period | null }
let periodChoice: PeriodChoice = (() => {
  try {
    const c = JSON.parse(localStorage.getItem(PERIOD_KEY) ?? 'null')
    if (PRESETS.includes(c?.preset)) return { preset: c.preset, custom: typeof c.custom?.from === 'string' && typeof c.custom?.to === 'string' ? c.custom : null }
  } catch { /* unreadable: start from the default */ }
  return { preset: 'month', custom: null }
})()
const periodListeners = new Set<() => void>()
function choosePeriod(c: PeriodChoice) {
  periodChoice = c
  localStorage.setItem(PERIOD_KEY, JSON.stringify(c))
  periodListeners.forEach((fn) => fn())
}
const watchPeriod = (fn: () => void) => { periodListeners.add(fn); return () => { periodListeners.delete(fn) } }

export function usePeriod() {
  const { weekStart } = useStore().settings
  const { preset, custom } = useSyncExternalStore(watchPeriod, () => periodChoice)
  const period = preset === 'custom' && custom ? custom : presetRange(preset === 'custom' ? 'month' : preset, weekStart)
  return {
    period,
    preset,
    /** Custom starts from the dates on show, to be adjusted from there */
    setPreset: (p: Preset) => choosePeriod({ preset: p, custom: p === 'custom' && preset !== 'custom' ? period : custom }),
    setCustom: (c: Period) => choosePeriod({ preset: 'custom', custom: c }),
  }
}

/** The period in words, after a figure: "today", "this week", or its dates when custom. */
export function periodWords(state: ReturnType<typeof usePeriod>, f: ReturnType<typeof useFmt>) {
  return state.preset === 'custom' ? f.span(state.period.from, state.period.to) : f.t(`when.${state.preset}`)
}

export function PeriodPicker({ state }: { state: ReturnType<typeof usePeriod> }) {
  const f = useFmt()
  const { t } = f
  const { preset, setPreset, period, setCustom } = state
  return (
    <div className="period">
      <Segmented
        label={t('x.period')}
        value={preset}
        onChange={setPreset}
        options={PRESETS.map((p) => [p, t(`period.${p}`)])}
      />
      {preset === 'custom' ? (
        // the date picked always stands: one past the other end brings that end along to the same day
        <div className="row-2">
          <Field label={t('period.from')}>
            <DateField
              value={period.from} title={t('period.from')}
              onChange={(from) => setCustom({ from, to: from > period.to ? from : period.to })}
              note={(d) => (d > period.to ? { text: t('period.movesTo') } : undefined)}
            />
          </Field>
          <Field label={t('period.to')}>
            <DateField
              value={period.to} title={t('period.to')}
              onChange={(to) => setCustom({ from: to < period.from ? to : period.from, to })}
              note={(d) => (d < period.from ? { text: t('period.movesFrom') } : undefined)}
            />
          </Field>
        </div>
      ) : (
        // "Week" is short for this week: the dates say which
        <p className="period-dates muted num">{f.span(period.from, period.to)}</p>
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

/** What went wrong with an update, with the phone's own words after it. */
export function updateError(state: UpdateState, t: ReturnType<typeof useFmt>['t']) {
  if (state.status !== 'available' || !state.error) return null
  const text = state.error === 'download' ? t('upd.downloadFailed') : t('upd.installFailed')
  return state.detail ? `${text} (${state.detail})` : text
}

/** Once the installer has the file: Android may first ask to allow installs from Daftar. */
export function updateHint(state: UpdateState, t: ReturnType<typeof useFmt>['t']) {
  return state.status === 'available' && !state.error && state.opened ? t('upd.installHint') : null
}

/** Search box with its icon and one clear button (the browser's own clear button is hidden in CSS). */
export function SearchField({ value, onChange, placeholder, autoFocus }: {
  value: string
  onChange: (q: string) => void
  placeholder: string
  autoFocus?: boolean
}) {
  const { t } = useFmt()
  return (
    <div className="search">
      <MagnifyingGlassIcon size={18} aria-hidden />
      <input
        type="search"
        enterKeyHint="search"
        placeholder={placeholder}
        aria-label={placeholder}
        value={value}
        data-autofocus={autoFocus ? '' : undefined}
        onChange={(e) => onChange(e.target.value)}
      />
      {value && (
        <button type="button" className="search-clear" aria-label={t('common.clear')} onClick={() => onChange('')}>
          <XIcon size={16} weight="bold" />
        </button>
      )}
    </div>
  )
}
