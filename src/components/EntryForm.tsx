import { useState, type ReactNode } from 'react'
import { ClockCounterClockwiseIcon } from '@phosphor-icons/react'
import { useFmt } from '../lib/i18n'
import { LONG_SHIFT, minutesBetween } from '../lib/pay'
import { addHours, isoDate, nowHM } from '../lib/dates'
import { checkEntry, latestEntry, notYet, type Problem } from '../lib/entryRules'
import { deleteEntry, parseNum, saveEntries, useStore } from '../lib/store'
import { matchesSearch, sortByName } from '../lib/names'
import { type Employee, type Entry } from '../lib/types'
import { Field, SearchField, Segmented } from './ui'
import { EmployeePicker } from './pickers/EmployeePicker'
import { DaysPicker } from './pickers/DaysPicker'
import { TimeField, type PickNote } from './pickers/TimeField'
import { showToast } from './toast'

/** What has been filled in: who, which days, and the time, as a start and an end or as plain hours. */
type Filled = { empIds: string[]; dates: string[]; mode: 'times' | 'hours'; start: string; end: string; hours: string }
/** One part of the form: what is filled in, how to change it, and what is wrong at a place in it ('' when nothing is). */
type Part = { value: Filled; change: (v: Partial<Filled>) => void; said: (at: Problem['at']) => string }

/**
 * A new entry, or an edit of one. A new entry from a day can go to several people at once (ticked
 * in a list), and one from a person's page (`pickDate`) on several days at once, all with the same
 * times. "Same as last time" fills in the chosen people's latest finished entry. `titled` when the
 * sheet around it already says what it is for.
 */
export function EntryForm({ entry, date, empId, pickDate, titled = pickDate, onDone, onCancel }: { entry?: Entry; date: string; empId?: string; pickDate?: boolean; titled?: boolean; onDone: () => void; onCancel: () => void }) {
  const { entries } = useStore()
  const f = useFmt()
  const { t } = f
  const [value, setValue] = useState<Filled>({
    empIds: entry ? [entry.empId] : empId ? [empId] : [], dates: [date],
    mode: entry?.hours != null ? 'hours' : 'times', start: entry?.start ?? '', end: entry?.end ?? '', hours: entry?.hours?.toString() ?? '',
  })
  const [problem, setProblem] = useState<Problem | null>(null) // from the last try to save; any change clears it
  const part: Part = {
    value,
    change: (v) => { setValue((old) => ({ ...old, ...v })); setProblem(null) },
    said: (at) => (problem?.at === at ? t(problem.text) : ''),
  }
  const count = value.empIds.length * value.dates.length
  const last = entry ? undefined : latestEntry(entries, value.empIds)

  const save = () => {
    const checked = checkEntry({ ...value, hours: value.mode === 'hours' ? parseNum(value.hours) : undefined }, entries, entry)
    if (!Array.isArray(checked)) return setProblem(checked)
    saveEntries(checked.map((e) => ({ ...e, id: entry?.id })))
    onDone()
  }

  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); save() }}>
      {!titled && <h3 className="form-title">{entry ? t('entry.edit') : t('entry.new')}</h3>}
      {pickDate && <WhichDays {...part} empId={empId} />}
      {!empId && <Who {...part} entry={entry} date={date} />}
      <Segmented value={value.mode} onChange={(mode) => part.change({ mode })} options={[['times', t('entry.times')], ['hours', t('entry.hoursOnly')]]} />
      {last && (
        <button type="button" className="btn btn-secondary same-last" onClick={() => part.change(last.hours != null ? { mode: 'hours', hours: String(last.hours) } : { mode: 'times', start: last.start!, end: last.end! })}>
          <ClockCounterClockwiseIcon size={18} />{t('entry.sameAsLast')}<bdi className="num muted" dir={f.dir}>{f.entry(last)}</bdi>
        </button>
      )}
      {value.mode === 'times' ? <Times {...part} /> : (
        <Field label={t('entry.hours')} error={part.said('start')}>
          <input type="text" inputMode="decimal" value={value.hours} placeholder="8" onChange={(e) => part.change({ hours: e.target.value })} />
        </Field>
      )}
      <div className="actions">
        {entry && (
          <button type="button" className="btn btn-danger" onClick={() => {
            showToast(t('toast.entryDeleted'), deleteEntry(entry.id))
            onDone()
          }}>{t('common.delete')}</button>
        )}
        <span className="spacer" />
        <button type="button" className="btn btn-ghost" onClick={onCancel}>{t('common.cancel')}</button>
        <button type="submit" className="btn btn-primary">{count > 1 ? t('entry.saveN', { n: count }) : t('common.save')}</button>
      </div>
    </form>
  )
}

/** The days a new entry is for; the ones this person already has time on can't be picked. */
function WhichDays({ value: { dates }, change, said, empId }: Part & { empId?: string }) {
  const { entries } = useStore()
  const { t } = useFmt()
  const logged = new Set(entries.filter((e) => e.empId === empId).map((e) => e.date))
  return (
    <Group label={t('pick.days')} error={said('who')} hint={dates.length > 1 ? t('pick.daysCount', { n: dates.length }) : undefined}>
      <DaysPicker value={dates} onChange={(d) => change({ dates: d })} blocked={logged} max={isoDate(new Date())} />
    </Group>
  )
}

/** Who the time is for: everyone ticked for a new entry, the one person of an entry being edited. */
function Who({ value: { empIds }, change, said, entry, date }: Part & { entry?: Entry; date: string }) {
  const { employees, entries } = useStore()
  const { t, locale } = useFmt()
  // employees who already have an entry on this day (other than the one being edited)
  const taken = new Set(entries.filter((x) => x.date === date && x.id !== entry?.id).map((x) => x.empId))
  const people = sortByName(employees, locale).filter((e) => !taken.has(e.id) || e.id === entry?.empId)
  if (entry) {
    return (
      <Field label={t('entry.employee')}>
        <EmployeePicker value={empIds[0]} onChange={(id) => change({ empIds: [id] })} people={people} title={t('entry.employee')} />
      </Field>
    )
  }
  return (
    <Group label={t('pick.people')} error={said('who')} hint={empIds.length > 0 ? t('bulk.picked', { n: empIds.length }) : undefined}>
      <PeopleChecklist people={people} value={empIds} onChange={(ids) => change({ empIds: ids })} />
    </Group>
  )
}

/** The start and the end, with what they come to said in the pickers as they turn and under the fields. */
function Times({ value: { dates, start, end }, change, said }: Part) {
  const { dayStart, dayHours } = useStore().settings
  const f = useFmt()
  const { t } = f
  const onlyToday = dates.length === 1 && dates[0] === isoDate(new Date())
  const spanNote = (a: string, b: string): PickNote | undefined => {
    if (!a) return
    if (!b) return notYet(dates, a) ? { text: t('entry.notYet'), warn: true } : undefined
    if (a === b) return { text: t('entry.sameTime'), warn: true }
    const mins = minutesBetween(a, b)
    const text = t(b < a ? 'entry.overnight' : 'entry.length', { len: f.hm(mins) })
    return mins >= LONG_SHIFT ? { text: t('entry.checkTimes', { note: text }), warn: true } : { text }
  }
  const span = end ? spanNote(start, end) : undefined
  return (
    <div className="row-2">
      <Field label={t('entry.start')} error={said('start')}>
        <TimeField value={start} onChange={(v) => change({ start: v })} title={t('entry.start')} note={(v) => spanNote(v, end)} suggest={!dayStart || (onlyToday && nowHM() < dayStart) ? undefined : dayStart} />
      </Field>
      <Field label={t('entry.end')} error={said('end') || (span?.warn ? span.text : undefined)} hint={span?.text ?? (onlyToday && !end ? t('entry.endHint') : undefined)}>
        <TimeField value={end} onChange={(v) => change({ end: v })} title={t('entry.end')} clearable note={(v) => spanNote(start, v)} suggest={onlyToday || !(start || dayStart) ? undefined : addHours(start || dayStart, dayHours)} />
      </Field>
    </div>
  )
}

/** Tick everyone a new entry is for, found by name or phone; "All" ticks everyone shown. */
function PeopleChecklist({ people, value, onChange }: { people: Employee[]; value: string[]; onChange: (ids: string[]) => void }) {
  const { t } = useFmt()
  const [q, setQ] = useState('')
  const shown = q ? people.filter((e) => matchesSearch(e, q)) : people
  const allOn = shown.length > 0 && shown.every((e) => value.includes(e.id))
  const set = (ids: string[], on: boolean) => onChange(on ? [...new Set([...value, ...ids])] : value.filter((id) => !ids.includes(id)))
  return (
    <div className="people-pick">
      {people.length > 1 && <SearchField value={q} onChange={setQ} placeholder={t('emp.search')} />}
      <ul className="list">
        {shown.length > 1 && (
          <li className="check-all-row"><label className="check-row check-all"><input type="checkbox" checked={allOn} onChange={(e) => set(shown.map((x) => x.id), e.target.checked)} />{t('cal.all')}</label></li>
        )}
        {shown.map((e) => (
          <li key={e.id}>
            <label className="check-row"><input type="checkbox" checked={value.includes(e.id)} onChange={(x) => set([e.id], x.target.checked)} /><span dir="auto">{e.name}</span></label>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** A label, the control and its error, for a group of buttons or boxes (a <label> would click the first one). */
function Group({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <div className="field" role="group" aria-label={label}>
      <span className="field-label">{label}</span>
      {children}
      {error ? <span className="field-error" role="alert">{error}</span> : hint && <span className="field-hint">{hint}</span>}
    </div>
  )
}
