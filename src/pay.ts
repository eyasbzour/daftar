import type { Employee, Entry, Settings } from './store'

export const toMin = (hm: string) => {
  const [h, m] = hm.split(':').map(Number)
  return h * 60 + m
}

/** Worked minutes of one entry. An end before the start means the shift ran past midnight. */
export function entryMinutes(e: Entry): number {
  if (e.hours != null) return Math.round(e.hours * 60)
  if (!e.start || !e.end) return 0
  const m = toMin(e.end) - toMin(e.start)
  return m < 0 ? m + 1440 : m
}

export const rateOf = (emp: Employee, s: Settings) => emp.rate ?? s.rate

const money = (n: number) => Math.round(n * 100) / 100

export type DayRow = { date: string; entries: Entry[]; minutes: number; regular: number; overtime: number; pay: number }
export type Summary = { days: DayRow[]; minutes: number; regular: number; overtime: number; pay: number; rate: number }

/** Per-day split: minutes up to the working day are regular, the rest is overtime at rate x multiplier. */
export function summarize(emp: Employee, entries: Entry[], s: Settings, from: string, to: string): Summary {
  const rate = rateOf(emp, s)
  const dayCap = Math.round(s.dayHours * 60)
  const byDay = new Map<string, Entry[]>()
  for (const e of entries) {
    if (e.empId !== emp.id || e.date < from || e.date > to) continue
    byDay.set(e.date, [...(byDay.get(e.date) ?? []), e])
  }
  const days = [...byDay]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, es]): DayRow => {
      const minutes = es.reduce((n, e) => n + entryMinutes(e), 0)
      const regular = Math.min(minutes, dayCap)
      const overtime = minutes - regular
      const pay = money((regular / 60) * rate + (overtime / 60) * rate * s.otMult)
      return { date, entries: es.sort((a, b) => (a.start ?? '').localeCompare(b.start ?? '')), minutes, regular, overtime, pay }
    })
  const total = (k: 'minutes' | 'regular' | 'overtime' | 'pay') => days.reduce((n, d) => n + d[k], 0)
  return { days, minutes: total('minutes'), regular: total('regular'), overtime: total('overtime'), pay: money(total('pay')), rate }
}
