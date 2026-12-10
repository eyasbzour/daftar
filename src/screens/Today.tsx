import { useState } from 'react'
import { PlusIcon, XIcon } from '@phosphor-icons/react'
import { useFmt } from '../i18n'
import { entryMinutes, toMin } from '../pay'
import { clockIn, clockOut, isoDate, openEntry, parseDate, resumeEntry, sortByName, useStore, type Entry } from '../store'
import { Empty, useNow } from '../ui'
import { EmployeeForm } from './Employees'

/** Minutes since an open entry started, crossing midnight if needed. */
const liveMinutes = (e: Entry, now: Date) =>
  Math.max(0, Math.floor((now.getTime() - parseDate(e.date).getTime()) / 60000) - toMin(e.start!))

export function Today({ goSettings }: { goSettings: () => void }) {
  const { employees, entries, settings } = useStore()
  const f = useFmt()
  const { t } = f
  const now = useNow(20_000)
  const today = isoDate(now)
  const [adding, setAdding] = useState(false)
  const [choosing, setChoosing] = useState<string | null>(null)

  const people = sortByName(employees, f.locale)
  const onShift = people.filter((e) => openEntry(entries, e.id)).length
  const longDate = new Intl.DateTimeFormat(f.locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(now)

  return (
    <>
      <header className="top">
        <div>
          <h1>{t('nav.today')}</h1>
          <p className="muted">{longDate}{onShift > 0 && <> · <span className="live">{t('today.onShift', { n: onShift })}</span></>}</p>
        </div>
      </header>

      {settings.rate === 0 && people.some((e) => e.rate == null) && (
        <div className="notice">
          <span>{t('rate.missing')}</span>
          <button className="btn btn-small" onClick={goSettings}>{t('rate.fix')}</button>
        </div>
      )}

      {people.length === 0 ? (
        <Empty
          title={t('today.empty')}
          hint={t('today.emptyHint')}
          action={<button className="btn btn-primary" onClick={() => setAdding(true)}><PlusIcon size={18} />{t('emp.add')}</button>}
        />
      ) : (
        <ul className="list">
          {people.map((emp) => {
            const open = openEntry(entries, emp.id)
            const done = entries.filter((e) => e.empId === emp.id && e.date === today && e !== open).reduce((n, e) => n + entryMinutes(e), 0)
            const worked = done + (open ? liveMinutes(open, now) : 0)
            // the latest timed shift already clocked out today, which "Resume" reopens
            const last = entries
              .filter((e) => e.empId === emp.id && e.date === today && e.start && e.end)
              .sort((a, b) => b.start!.localeCompare(a.start!))[0]
            const onClockIn = () => (last ? setChoosing(emp.id) : clockIn(emp.id))
            return (
              <li key={emp.id} className={`clock-row${open ? ' is-in' : ''}`}>
                <div className="clock-who">
                  <span className="clock-name">{emp.name}</span>
                  <span className="clock-sub num">
                    {open ? t('clock.since', { time: open.start! }) : worked ? t('clock.today', { h: f.hm(worked) }) : t('clock.idle')}
                  </span>
                </div>
                {open && <span className="clock-timer num">{f.hm(worked)}</span>}
                {choosing !== emp.id && (
                  <button className={`btn ${open ? 'btn-ink' : 'btn-primary'}`} onClick={() => (open ? clockOut(open) : onClockIn())}>
                    {open ? t('clock.out') : t('clock.in')}
                  </button>
                )}
                {choosing === emp.id && last && (
                  <div className="clock-choice">
                    <button className="btn btn-secondary btn-small" onClick={() => { resumeEntry(last); setChoosing(null) }}>
                      {t('clock.resume', { time: last.start! })}
                    </button>
                    <button className="btn btn-primary btn-small" onClick={() => { clockIn(emp.id); setChoosing(null) }}>
                      {t('clock.newShift')}
                    </button>
                    <button className="icon-btn" aria-label={t('common.cancel')} onClick={() => setChoosing(null)}><XIcon size={18} /></button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      <EmployeeForm open={adding} onClose={() => setAdding(false)} />
    </>
  )
}
