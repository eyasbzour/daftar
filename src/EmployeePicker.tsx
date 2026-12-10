import { useState } from 'react'
import { CaretDownIcon, CheckIcon } from '@phosphor-icons/react'
import { useFmt } from './i18n'
import { matchesSearch, sortByName, type Employee } from './store'
import { SearchField, Sheet } from './ui'

/**
 * Replaces a <select> of employees: a button that opens a bottom sheet with a pinned search box
 * and the matching people scrolling under it. value '' means "all employees" when allowAll is set.
 */
export function EmployeePicker({ value, onChange, people, allowAll = false, title }: {
  value: string
  onChange: (id: string) => void
  people: Employee[]
  allowAll?: boolean
  title: string
}) {
  const { t, locale } = useFmt()
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const sorted = sortByName(people, locale)
  const shown = sorted.filter((e) => matchesSearch(e, q))
  const selected = people.find((e) => e.id === value)
  const pick = (id: string) => {
    onChange(id)
    setOpen(false)
  }

  const search = (
    <div className="picker-search">
      {/* a long list opens with the keyboard ready; a short one stays fully visible */}
      <SearchField value={q} onChange={setQ} placeholder={t('emp.search')} autoFocus={sorted.length > 8} />
    </div>
  )

  return (
    <>
      <button type="button" className="picker" aria-haspopup="dialog" onClick={() => { setQ(''); setOpen(true) }}>
        <span>{selected?.name ?? (allowAll ? t('cal.all') : '')}</span>
        <CaretDownIcon size={18} aria-hidden />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={title} toolbar={search}>
        <ul className="picker-list" role="listbox" aria-label={title}>
          {allowAll && !q.trim() && (
            <li>
              <button type="button" role="option" aria-selected={value === ''} onClick={() => pick('')}>
                <span>{t('cal.all')}</span>
                {value === '' && <CheckIcon size={20} weight="bold" />}
              </button>
            </li>
          )}
          {shown.map((e) => (
            <li key={e.id}>
              <button type="button" role="option" aria-selected={e.id === value} onClick={() => pick(e.id)}>
                <span>{e.name}</span>
                {e.id === value && <CheckIcon size={20} weight="bold" />}
              </button>
            </li>
          ))}
        </ul>
        {shown.length === 0 && <p className="muted pad">{t('emp.noMatch', { q: q.trim() })}</p>}
      </Sheet>
    </>
  )
}
