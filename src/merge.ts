import type { Employee, Entry, Payment, State } from './store'

/**
 * Merging a backup into the phone's own data: everything the phone lacks is added, and wherever
 * the two disagree the person chooses. A choice changes which questions remain (two people who
 * stay apart have no days in common), so `mergeStates` is simply run again after every choice:
 * it returns the merged data for the choices so far and the questions those choices leave.
 */

/** 'mine' keeps this phone's version, 'theirs' takes the backup's. For a name match: same or separate. */
export type Choice = 'mine' | 'theirs' | 'same' | 'separate'
export type Choices = Record<string, Choice>

export type Conflict =
  /** someone with this name is on both phones but was added separately: one person or two? */
  | { id: string; kind: 'match'; name: string }
  /** one person whose name, phone or rate differs */
  | { id: string; kind: 'person'; mine: Employee; theirs: Employee }
  /** one person's day, logged differently on each phone (with each side's paid mark, if any) */
  | { id: string; kind: 'day'; name: string; date: string; mine: Entry[]; theirs: Entry[]; minePaid?: Payment; theirsPaid?: Payment }

export type MergeResult = {
  state: State
  conflicts: Conflict[]
  added: { people: number; days: number; paid: number }
}

/** The default for a question nobody has answered: same person, and this phone's version. */
export const choiceFor = (c: Conflict, choices: Choices): Choice => choices[c.id] ?? (c.kind === 'match' ? 'same' : 'mine')

const norm = (s: string) => s.trim().toLocaleLowerCase()
const dayKey = (empId: string, date: string) => `${empId} ${date}`
const sig = (list: Entry[]) => list.map((e) => `${e.start ?? ''}|${e.end ?? ''}|${e.hours ?? ''}`).sort().join(',')

function byDay(list: Entry[]) {
  const days = new Map<string, Entry[]>()
  for (const e of list) days.set(dayKey(e.empId, e.date), [...(days.get(dayKey(e.empId, e.date)) ?? []), e])
  return days
}

export function mergeStates(mine: State, theirs: State, choices: Choices = {}, newId = () => crypto.randomUUID()): MergeResult {
  const conflicts: Conflict[] = []
  const ask = <C extends Conflict>(c: C) => { conflicts.push(c); return choiceFor(c, choices) }

  // --- people: the same id is the same person; a same name added separately asks
  const people = [...mine.employees]
  const map = new Map<string, string>() // backup id -> id in the merged data
  const matched = new Set<string>()
  const theirIds = new Set(theirs.employees.map((e) => e.id))
  let addedPeople = 0
  for (const t of theirs.employees) {
    let m = mine.employees.find((e) => e.id === t.id)
    if (!m) {
      const twin = mine.employees.find((e) => !matched.has(e.id) && !theirIds.has(e.id) && norm(e.name) === norm(t.name))
      if (twin && ask({ id: `match:${t.id}`, kind: 'match', name: twin.name }) === 'same') m = twin
    }
    if (m) {
      matched.add(m.id)
      map.set(t.id, m.id)
      const differs = m.name !== t.name || (m.phone ?? '') !== (t.phone ?? '') || m.rate !== t.rate
      if (differs && ask({ id: `person:${m.id}`, kind: 'person', mine: m, theirs: t }) === 'theirs') {
        const at = people.findIndex((e) => e.id === m!.id)
        people[at] = { ...t, id: m.id }
      }
    } else {
      people.push(t)
      map.set(t.id, t.id)
      addedPeople++
    }
  }
  const nameOf = (id: string) => people.find((e) => e.id === id)?.name ?? ''

  // --- days: a day only in the backup is added; a day both have, logged differently, asks
  const theirEntries = theirs.entries.filter((e) => map.has(e.empId)).map((e) => ({ ...e, empId: map.get(e.empId)! }))
  const theirPaid = theirs.paid.filter((p) => map.has(p.empId)).map((p) => ({ ...p, empId: map.get(p.empId)! }))
  const minePaidAt = new Map(mine.paid.map((p) => [dayKey(p.empId, p.date), p]))
  const theirPaidAt = new Map(theirPaid.map((p) => [dayKey(p.empId, p.date), p]))
  const mineDays = byDay(mine.entries)
  let entries = [...mine.entries]
  const ids = new Set(entries.map((e) => e.id))
  // an entry keeps its id unless that id is already taken here (it was moved on one phone)
  const add = (list: Entry[]) => list.forEach((e) => {
    const id = ids.has(e.id) ? newId() : e.id
    ids.add(id)
    entries.push({ ...e, id })
  })
  // days where a question was answered: the chosen side's paid state comes with it, as it is
  const tookTheirs = new Set<string>()
  const keptMine = new Set<string>()
  let addedDays = 0
  for (const [key, list] of byDay(theirEntries)) {
    const here = mineDays.get(key)
    if (!here) {
      add(list)
      addedDays++
      continue
    }
    if (sig(here) === sig(list)) continue
    const { empId, date } = list[0]
    const pick = ask({
      id: `day:${key}`, kind: 'day', name: nameOf(empId), date, mine: here, theirs: list,
      minePaid: minePaidAt.get(key), theirsPaid: theirPaidAt.get(key),
    })
    if (pick === 'theirs') {
      const gone = new Set(here.map((e) => e.id))
      entries = entries.filter((e) => !gone.has(e.id))
      add(list)
      tookTheirs.add(key)
    } else keptMine.add(key)
  }

  // --- paid marks: paid on either phone means paid (the money changed hands), and where both
  // marked a day the later mark wins; a day someone chose a side for keeps that side's mark
  const paid = new Map(mine.paid.map((p) => [dayKey(p.empId, p.date), p]))
  for (const key of tookTheirs) paid.delete(key)
  for (const p of theirPaid) {
    const key = dayKey(p.empId, p.date)
    if (keptMine.has(key)) continue
    const here = paid.get(key)
    if (!here || p.at > here.at) paid.set(key, p)
  }
  // a mark for a day with no time left would sit unseen and mark the day paid if logged again
  const worked = new Set(entries.map((e) => dayKey(e.empId, e.date)))
  const marks = [...paid.entries()].filter(([key]) => worked.has(key)).map(([, p]) => p)

  return {
    state: { settings: mine.settings, employees: people, entries, paid: marks },
    conflicts,
    added: { people: addedPeople, days: addedDays, paid: marks.filter((p) => !minePaidAt.has(dayKey(p.empId, p.date))).length },
  }
}
