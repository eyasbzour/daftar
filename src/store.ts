import { useSyncExternalStore } from 'react'
import { isLive } from './pay'

export type Lang = 'en' | 'ar'
export type Theme = 'system' | 'light' | 'dark'

export type Settings = {
  dayHours: number
  rate: number
  otMult: number
  currency: string
  lang: Lang
  theme: Theme
  weekStart: number // 0 = Sunday ... 6 = Saturday, as Date.getDay()
}

export type Employee = { id: string; name: string; phone?: string; rate?: number }

/** One stretch of work. Either start+end (end missing = still clocked in) or a plain hours figure. */
export type Entry = { id: string; empId: string; date: string; start?: string; end?: string; hours?: number }

/**
 * One day of one person's pay, settled. Kept apart from the entries, which stay editable.
 * `amount` is the day's pay when it was marked; marks from 1.1.5 to 1.1.7 have none.
 */
export type Payment = { empId: string; date: string; at: string; amount?: number }

export type State = { settings: Settings; employees: Employee[]; entries: Entry[]; paid: Payment[] }

const KEY = 'daftar.v1'

const defaults: State = {
  settings: {
    dayHours: 8,
    rate: 0,
    otMult: 1.5,
    currency: 'ILS',
    lang: navigator.language.startsWith('ar') ? 'ar' : 'en',
    theme: 'system',
    weekStart: 0,
  },
  employees: [],
  entries: [],
  paid: [],
}

/** Fills in what older saves (or backups) lack: settings added since, the paid list. */
const complete = (saved: Partial<State>): State => ({ ...defaults, ...saved, settings: { ...defaults.settings, ...saved.settings } })

function load(): State {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (saved) return complete(saved)
  } catch { /* corrupt storage falls back to defaults */ }
  return defaults
}

let state = load()
const subs = new Set<() => void>()

function update(fn: (s: State) => State) {
  state = fn(state)
  localStorage.setItem(KEY, JSON.stringify(state))
  subs.forEach((f) => f())
}

export function useStore() {
  return useSyncExternalStore((cb) => (subs.add(cb), () => subs.delete(cb)), () => state)
}

export const getState = () => state

/** Replaces the whole notebook (restoring a backup). Returns what was there, for Undo. */
export function replaceState(next: Partial<State>): State {
  const before = state
  update(() => complete(next))
  return before
}

/** Search by name, or by phone digits ignoring spaces and dashes. */
export function matchesSearch(emp: Employee, query: string) {
  const needle = query.trim().toLowerCase()
  if (!needle) return true
  const digits = needle.replace(/\D/g, '')
  return emp.name.toLowerCase().includes(needle) || (!!digits && !!emp.phone?.replace(/\D/g, '').includes(digits))
}

/** Strict number parse that also accepts a decimal comma. Empty or junk gives NaN. */
export const parseNum = (s: string) => (s.trim() ? Number(s.trim().replace(',', '.')) : NaN)

export const sortByName = (list: Employee[], locale: string) =>
  [...list].sort((a, b) => a.name.localeCompare(b.name, locale))

/* ---------- dates ---------- */

const pad = (n: number) => String(n).padStart(2, '0')
export const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const nowHM = (d = new Date()) => `${pad(d.getHours())}:${pad(d.getMinutes())}`
export const parseDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/* ---------- actions ---------- */

export function saveSettings(patch: Partial<Settings>) {
  update((s) => ({ ...s, settings: { ...s.settings, ...patch } }))
}

export function saveEmployee(emp: Omit<Employee, 'id'> & { id?: string }): string {
  const id = emp.id ?? crypto.randomUUID()
  update((s) => ({
    ...s,
    employees: emp.id
      ? s.employees.map((e) => (e.id === id ? { ...emp, id } : e))
      : [...s.employees, { ...emp, id }],
  }))
  return id
}

export function deleteEmployee(id: string) {
  update((s) => ({
    ...s,
    employees: s.employees.filter((e) => e.id !== id),
    entries: s.entries.filter((e) => e.empId !== id),
    paid: s.paid.filter((p) => p.empId !== id),
  }))
}

export function saveEntry(entry: Omit<Entry, 'id'> & { id?: string }) {
  const id = entry.id ?? crypto.randomUUID()
  // an entry moved to another day or person can leave its old day empty
  update((s) => prunePaid({
    ...s,
    entries: entry.id
      ? s.entries.map((e) => (e.id === id ? { ...entry, id } : e))
      : [...s.entries, { ...entry, id }],
  })[0])
}

/**
 * Drops the paid marks of days that no longer have any time, so a day logged again later starts
 * unpaid. Returns the marks it dropped, for an undo to put back.
 */
function prunePaid(s: State): [State, Payment[]] {
  const worked = new Set(s.entries.map((e) => `${e.empId} ${e.date}`))
  const gone = s.paid.filter((p) => !worked.has(`${p.empId} ${p.date}`))
  return gone.length ? [{ ...s, paid: s.paid.filter((p) => !gone.includes(p)) }, gone] : [s, []]
}

/** Deletes an entry. Returns the paid marks that went with it (its day had no other time). */
export function deleteEntry(id: string): Payment[] {
  let gone: Payment[] = []
  update((s) => {
    const [next, dropped] = prunePaid({ ...s, entries: s.entries.filter((e) => e.id !== id) })
    gone = dropped
    return next
  })
  return gone
}

/**
 * Settles one person's day at `amount`, or clears the mark with null. Marking a day again
 * replaces its record, so re-marking a changed day settles it at its new pay.
 */
export function markPaid(empId: string, date: string, amount: number | null) {
  update((s) => {
    const others = s.paid.filter((p) => !(p.empId === empId && p.date === date))
    return { ...s, paid: amount == null ? others : [...others, { empId, date, at: new Date().toISOString(), amount }] }
  })
}

export const openEntry = (entries: Entry[], empId: string) =>
  entries.find((e) => e.empId === empId && e.start && !e.end && e.hours == null)

export function clockIn(empId: string) {
  const now = new Date()
  saveEntry({ empId, date: isoDate(now), start: nowHM(now) })
}

/** Continue a shift that was clocked out: the entry is open again from its original start. */
export function resumeEntry(entry: Entry) {
  saveEntry({ ...entry, end: undefined })
}

/**
 * Clocks out everyone on the clock (shifts open for over a day are left for someone to fix) and
 * returns the entries as they were, for Undo.
 */
export function clockOutAll(now = new Date()): Entry[] {
  const live = state.entries.filter((e) => isLive(e, now.getTime()))
  const end = nowHM(now), today = isoDate(now)
  const ids = new Set(live.map((e) => e.id))
  update((s) => ({
    ...s,
    // like clockOut: a shift clocked out in the same minute it began is dropped
    entries: s.entries.flatMap((e) => (!ids.has(e.id) ? [e] : e.date === today && e.start === end ? [] : [{ ...e, end }])),
  }))
  return live
}

/** Puts entries back exactly as given (Undo): replaces ones that still exist, re-adds deleted ones. */
export function restoreEntries(list: Entry[], payments: Payment[] = []) {
  const ids = new Set(list.map((e) => e.id))
  update((s) => ({ ...s, entries: [...s.entries.filter((e) => !ids.has(e.id)), ...list], paid: [...s.paid, ...payments] }))
}

/** Clocking out in the same minute as clocking in is treated as a mis-tap: the empty entry is dropped. */
export function clockOut(entry: Entry) {
  const end = nowHM()
  if (entry.date === isoDate(new Date()) && end === entry.start) deleteEntry(entry.id)
  else saveEntry({ ...entry, end })
}
