import { useState } from 'react'
import { CURRENCIES, useFmt } from '../i18n'
import { parseNum, saveSettings, useStore, type Lang, type Theme } from '../store'
import { Field, Segmented } from '../ui'

/** Keeps the typed text locally and stores the number only once it parses. */
function NumberInput({ value, onCommit, min = 0, max = Infinity, suffix }: { value: number; onCommit: (n: number) => void; min?: number; max?: number; suffix?: string }) {
  const [text, setText] = useState(String(value))
  const n = parseNum(text)
  const valid = n >= min && n <= max
  return (
    <span className="input-suffix">
      <input
        type="text"
        inputMode="decimal"
        value={text}
        aria-invalid={!valid}
        onChange={(e) => {
          setText(e.target.value)
          const v = parseNum(e.target.value)
          if (v >= min && v <= max) onCommit(v)
        }}
        onBlur={() => !valid && setText(String(value))}
      />
      {suffix && <span className="suffix">{suffix}</span>}
    </span>
  )
}

export function Settings() {
  const { settings } = useStore()
  const f = useFmt()
  const { t } = f
  const weekday = new Intl.DateTimeFormat(f.locale, { weekday: 'long' })
  const dayName = (d: number) => weekday.format(new Date(2026, 0, 4 + d)) // 4 Jan 2026 is a Sunday

  return (
    <>
      <header className="top"><h1>{t('nav.settings')}</h1></header>

      <section className="group">
        <h2 className="group-title">{t('set.pay')}</h2>
        <Field label={t('set.dayHours')} hint={t('set.dayHoursHint')}>
          <NumberInput value={settings.dayHours} min={0.5} max={24} suffix={t('unit.h')} onCommit={(dayHours) => saveSettings({ dayHours })} />
        </Field>
        <Field label={t('set.rate')}>
          <NumberInput value={settings.rate} suffix={settings.currency} onCommit={(rate) => saveSettings({ rate })} />
        </Field>
        <Field label={t('set.otMult')} hint={t('set.otHint', { amount: f.money(settings.rate * settings.otMult) })}>
          <NumberInput value={settings.otMult} min={1} max={10} suffix="×" onCommit={(otMult) => saveSettings({ otMult })} />
        </Field>
        <Field label={t('set.currency')}>
          <select value={settings.currency} onChange={(e) => saveSettings({ currency: e.target.value })}>
            {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </Field>
      </section>

      <section className="group">
        <h2 className="group-title">{t('set.app')}</h2>
        <Field label={t('set.lang')}>
          <Segmented<Lang> value={settings.lang} onChange={(lang) => saveSettings({ lang })} options={[['en', 'English'], ['ar', 'العربية']]} />
        </Field>
        <Field label={t('set.theme')}>
          <Segmented<Theme> value={settings.theme} onChange={(theme) => saveSettings({ theme })} options={[['system', t('theme.system')], ['light', t('theme.light')], ['dark', t('theme.dark')]]} />
        </Field>
        <Field label={t('set.weekStart')}>
          <select value={settings.weekStart} onChange={(e) => saveSettings({ weekStart: Number(e.target.value) })}>
            {[0, 1, 2, 3, 4, 5, 6].map((d) => <option key={d} value={d}>{dayName(d)}</option>)}
          </select>
        </Field>
      </section>
    </>
  )
}
