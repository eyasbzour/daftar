import { useState } from 'react'
import { PlusIcon } from '@phosphor-icons/react'
import { useFmt } from '../lib/i18n'
import { entryMinutes, isOpen, summarize } from '../lib/pay'
import { isoDate } from '../lib/dates'
import { useStore } from '../lib/store'
import { sortByName } from '../lib/names'
import { type Entry } from '../lib/types'
import { EntryForm } from '../components/EntryForm'
import { Sheet } from '../components/Sheet'
import { useNow } from '../components/hooks'

export function DaySheet({ date, empId, onClose }: { date: string | null; empId?: string; onClose: () => void }) {
  const f = useFmt()
  return (
    <Sheet open={!!date} onClose={onClose} title={date ? f.date(date) : ''}>
      {date && <DayBody key={date} date={date} empId={empId} onSaved={onClose} />}
    </Sheet>
  )
}

/**
 * Adding time for one person from their page: the entry form with a date on top. It starts on the
 * latest day up to today that has nothing logged for them, which is usually the day being caught up on.
 */
export function AddEntrySheet({ empId, open, onClose }: { empId: string; open: boolean; onClose: () => void }) {
  const { entries } = useStore()
  const { t } = useFmt()
  const logged = new Set(entries.filter((e) => e.empId === empId).map((e) => e.date))
  const day = new Date()
  for (let i = 0; i < 60 && logged.has(isoDate(day)); i++) day.setDate(day.getDate() - 1)
  return (
    <Sheet open={open} onClose={onClose} title={t('day.add')}>
      {open && <EntryForm date={isoDate(day)} empId={empId} pickDate onDone={onClose} onCancel={onClose} />}
    </Sheet>
  )
}

/** Clocking out a shift open for over a day: only the person at the phone can say when it ended. */
export function ForgottenSheet({ entry, onDone, onClose }: { entry?: Entry; onDone: () => void; onClose: () => void }) {
  const { employees } = useStore()
  const f = useFmt()
  const { t } = f
  const name = employees.find((e) => e.id === entry?.empId)?.name ?? ''
  return (
    <Sheet open={!!entry} onClose={onClose} title={t('clock.whenOut', { name })}>
      {entry && (
        <div className="stack" key={entry.id}>
          <p className="muted">{t('clock.whenOutHint', { date: f.day(entry.date), time: f.time(entry.start!) })}</p>
          <EntryForm entry={entry} date={entry.date} empId={entry.empId} titled onDone={onDone} onCancel={onClose} />
        </div>
      )}
    </Sheet>
  )
}

/** One day: everyone's time on it, and adding or changing any. */
export function DayBody({ date, empId, onSaved }: { date: string; empId?: string; onSaved?: () => void }) {
  const { employees, entries, settings } = useStore()
  const f = useFmt()
  const { t } = f
  const [editing, setEditing] = useState<Entry | 'new' | null>(null)
  useNow(60_000) // a shift on the clock keeps counting

  if (editing) {
    // saving or deleting settles that entry, so the sheet closes instead of sitting on the old
    // list; Cancel changed nothing and goes back to the day's list
    return (
      <EntryForm
        entry={editing === 'new' ? undefined : editing} date={date} empId={empId}
        onDone={() => { setEditing(null); onSaved?.() }}
        onCancel={() => setEditing(null)}
      />
    )
  }

  // one entry per employee per day from here: only people without an entry can be added
  const isFuture = date > isoDate(new Date()) // time can't be logged before the day comes
  const canAdd = !isFuture && employees.some((e) => (!empId || e.id === empId) && !entries.some((x) => x.empId === e.id && x.date === date))
  const groups = sortByName(employees, f.locale)
    .filter((emp) => !empId || emp.id === empId)
    .flatMap((emp) => summarize(emp, entries, settings, date, date).days.map((day) => ({ emp, day })))

  return (
    <div className="stack">
      {isFuture && <p className="notice-plain">{t('day.future')}</p>}
      {groups.length === 0 && !isFuture && <p className="muted">{t('day.empty')}</p>}
      {groups.map(({ emp, day }) => (
        <section key={emp.id} className="day-group">
          <div className="day-group-head">
            <span dir="auto">{emp.name}</span>
            <span className="num">{f.hm(day.minutes)}{day.overtime > 0 && <span className="ot">+{f.hm(day.overtime)}</span>}</span>
          </div>
          {day.entries.map((e) => (
            <button key={e.id} className="entry-row" onClick={() => setEditing(e)}>
              <bdi className="num" dir={f.dir}>{e.hours != null ? f.hm(entryMinutes(e)) : e.end ? f.range(e.start!, e.end) : f.time(e.start!)}</bdi>
              {isOpen(e)
                ? <span className="live">{t('entry.open')}</span>
                : day.entries.length > 1 && <span className="num muted">{f.hm(entryMinutes(e))}</span>}
            </button>
          ))}
        </section>
      ))}
      {canAdd && (
        <button className="btn btn-secondary" onClick={() => setEditing('new')}><PlusIcon size={18} />{t('day.add')}</button>
      )}
    </div>
  )
}
