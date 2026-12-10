import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mergeStates } from './merge.ts'

const settings = { dayHours: 8, rate: 20, otMult: 1.5, currency: 'ILS', lang: 'en', theme: 'system', weekStart: 0 } as const
const at = (d: string) => `${d}T12:00:00.000Z`
let n = 0
const fresh = () => `new-${++n}`

const phone = {
  settings,
  employees: [{ id: 'r', name: 'Rami', phone: '0599' }, { id: 'h1', name: 'Huda' }],
  entries: [
    { id: 'e1', empId: 'r', date: '2026-12-01', hours: 8 },
    { id: 'e2', empId: 'r', date: '2026-12-02', start: '08:00', end: '16:00' },
    { id: 'e3', empId: 'h1', date: '2026-12-01', hours: 5 },
  ],
  paid: [{ empId: 'r', date: '2026-12-01', at: at('2026-12-03'), amount: 160 }],
}

test('a backup identical to the phone adds nothing and asks nothing', () => {
  const r = mergeStates(phone, structuredClone(phone))
  assert.deepEqual(r.conflicts, [])
  assert.deepEqual(r.added, { people: 0, days: 0, paid: 0 })
  assert.deepEqual(r.state, phone)
})

test('new people, their days and paid marks are added; this phone keeps its settings', () => {
  const backup = {
    settings: { ...settings, lang: 'ar' },
    employees: [...phone.employees, { id: 's', name: 'Sami' }],
    entries: [...phone.entries, { id: 'e9', empId: 's', date: '2026-12-05', hours: 4 }, { id: 'e10', empId: 'r', date: '2026-12-06', hours: 2 }],
    paid: [...phone.paid, { empId: 's', date: '2026-12-05', at: at('2026-12-06'), amount: 80 }],
  }
  const r = mergeStates(phone, backup)
  assert.deepEqual(r.conflicts, [])
  assert.deepEqual(r.added, { people: 1, days: 2, paid: 1 })
  assert.equal(r.state.settings.lang, 'en')
  assert.ok(r.state.entries.some((e) => e.id === 'e9') && r.state.entries.some((e) => e.id === 'e10'))
})

test('one person with different details asks; the backup side replaces them, keeping the id', () => {
  const backup = { ...phone, employees: [{ id: 'r', name: 'Rami', phone: '0598', rate: 30 }, phone.employees[1]] }
  const r = mergeStates(phone, backup)
  assert.deepEqual(r.conflicts.map((c) => c.id), ['person:r'])
  assert.equal(r.state.employees[0].phone, '0599') // default: this phone
  const t = mergeStates(phone, backup, { 'person:r': 'theirs' })
  assert.deepEqual(t.state.employees[0], { id: 'r', name: 'Rami', phone: '0598', rate: 30 })
})

test('the same name added on each phone asks: same person merges their days, two people stay apart', () => {
  const backup = {
    settings,
    employees: [{ id: 'h2', name: ' huda ' }],
    entries: [{ id: 'x1', empId: 'h2', date: '2026-12-01', hours: 6 }, { id: 'x2', empId: 'h2', date: '2026-12-04', hours: 3 }],
    paid: [],
  }
  const same = mergeStates(phone, backup)
  assert.deepEqual(same.conflicts.map((c) => c.id), ['match:h2', 'person:h1', 'day:h1 2026-12-01'])
  assert.equal(same.added.people, 0)
  assert.ok(same.state.entries.some((e) => e.id === 'x2' && e.empId === 'h1')) // their new day joins Huda here
  const apart = mergeStates(phone, backup, { 'match:h2': 'separate' })
  assert.deepEqual(apart.conflicts.map((c) => c.id), ['match:h2']) // nothing in common left to ask
  assert.equal(apart.added.people, 1)
  assert.equal(apart.state.employees.length, 3)
})

test('a day logged differently asks; the chosen side brings its paid state with it', () => {
  const backup = {
    ...structuredClone(phone),
    entries: [
      { id: 'e1', empId: 'r', date: '2026-12-01', hours: 9 }, // edited after this phone marked it paid
      phone.entries[1], phone.entries[2],
    ],
    paid: [],
  }
  const r = mergeStates(phone, backup)
  assert.deepEqual(r.conflicts.map((c) => c.id), ['day:r 2026-12-01'])
  assert.equal(r.state.entries.find((e) => e.id === 'e1')?.hours, 8) // default: this phone
  assert.equal(r.state.paid.length, 1)
  const t = mergeStates(phone, backup, { 'day:r 2026-12-01': 'theirs' })
  assert.equal(t.state.entries.filter((e) => e.empId === 'r' && e.date === '2026-12-01').map((e) => e.hours).join(), '9')
  assert.equal(t.state.paid.length, 0) // the backup's version of the day was not paid
})

test('paid on either phone stays paid; where both marked a day, the later mark wins', () => {
  const backup = {
    ...structuredClone(phone),
    paid: [
      { empId: 'r', date: '2026-12-01', at: at('2026-12-09'), amount: 160 },
      { empId: 'r', date: '2026-12-02', at: at('2026-12-09'), amount: 160 },
      { empId: 'r', date: '2026-12-07', at: at('2026-12-09'), amount: 50 }, // a day with no time: dropped
    ],
  }
  const r = mergeStates(phone, backup)
  assert.deepEqual(r.state.paid.map((p) => `${p.date} ${p.at}`).sort(), [`2026-12-01 ${at('2026-12-09')}`, `2026-12-02 ${at('2026-12-09')}`])
  assert.equal(r.added.paid, 1)
})

test('an entry whose id is already used here, on another day, gets a new id instead of clashing', () => {
  const backup = { ...structuredClone(phone), entries: [...phone.entries.slice(1), { id: 'e1', empId: 'r', date: '2026-12-08', hours: 8 }] }
  const r = mergeStates(phone, backup, {}, fresh)
  const ids = r.state.entries.map((e) => e.id)
  assert.equal(new Set(ids).size, ids.length)
  assert.ok(r.state.entries.some((e) => e.date === '2026-12-08' && e.id.startsWith('new-')))
})
