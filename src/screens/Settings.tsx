import { useRef, useState } from 'react'
import { DownloadSimpleIcon, UploadSimpleIcon } from '@phosphor-icons/react'
import { Capacitor } from '@capacitor/core'
import { CURRENCIES, useFmt } from '../i18n'
import { getState, isoDate, parseNum, replaceState, saveSettings, useStore, type Lang, type Theme } from '../store'
import { ConfirmSheet, Field, Segmented, UpdateAction, updateError, updateHint } from '../ui'
import { Picker } from '../Picker'
import { backupJson, backupName, readBackup, type ReadBackup } from '../backup'
import { shareFile, textToBase64 } from '../files'
import { showToast } from '../toast'
import { APP_VERSION, checkForUpdate, DEVELOPER_HANDLE, DEVELOPER_PHONE, DEVELOPER_URL, useUpdate } from '../update'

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
  const update = useUpdate()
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
          <Picker value={settings.currency} onChange={(currency) => saveSettings({ currency })} title={t('set.currency')} options={CURRENCIES.map((c) => ({ value: c, label: c }))} />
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
          <Picker
            value={String(settings.weekStart)}
            onChange={(d) => saveSettings({ weekStart: Number(d) })}
            title={t('set.weekStart')}
            options={[0, 1, 2, 3, 4, 5, 6].map((d) => ({ value: String(d), label: dayName(d) }))}
          />
        </Field>
      </section>

      <BackupSection />

      <section className="group">
        <div className="version-row">
          <div className="version-text">
            <span className="field-label">{t('upd.version')} <span className="num">{APP_VERSION}</span></span>
            <span className="field-hint" aria-live="polite">
              {update.status === 'checking' && t('upd.checking')}
              {update.status === 'latest' && t('upd.latest')}
              {update.status === 'checkFailed' && <span className="field-error">{t('upd.checkFailed')}</span>}
              {(update.status === 'available' || update.status === 'downloading') && t('upd.available', { v: update.version })}
            </span>
            {updateError(update, t) && <span className="field-error">{updateError(update, t)}</span>}
            {updateHint(update, t) && <span className="field-hint">{updateHint(update, t)}</span>}
          </div>
          {/* the web version has nothing to install: it is the latest every time it loads */}
          {!Capacitor.isNativePlatform() ? null : update.status === 'available' || update.status === 'downloading'
            ? <UpdateAction state={update} />
            : (
              <button className="btn btn-secondary btn-small" disabled={update.status === 'checking'} onClick={() => void checkForUpdate()}>
                {t('upd.check')}
              </button>
            )}
        </div>
        <dl className="about">
          <div>
            <dt>{t('about.developedBy')}</dt>
            <dd><a href={DEVELOPER_URL} target="_blank" rel="noreferrer">{DEVELOPER_HANDLE}</a></dd>
          </div>
          <div>
            <dt>{t('about.contact')}</dt>
            <dd><a className="ltr num" href={`tel:${DEVELOPER_PHONE}`}>{DEVELOPER_PHONE.replace(/^(\+\d{3})(\d{2})(\d{3})(\d{4})$/, '$1 $2 $3 $4')}</a></dd>
          </div>
        </dl>
      </section>
    </>
  )
}

/**
 * Backup and restore: the whole notebook to one file and back. All data lives on the phone, so
 * this is how it is kept safe or moved to another phone. Restoring replaces everything, asks
 * first, and can be undone from the toast.
 */
function BackupSection() {
  const f = useFmt()
  const { t } = f
  const picker = useRef<HTMLInputElement>(null)
  const [error, setError] = useState('')
  // the backup waiting for a yes, kept apart from whether the sheet is open so its text stays put
  const [pending, setPending] = useState<Extract<ReadBackup, { ok: true }> | null>(null)
  const [asking, setAsking] = useState(false)

  const save = async () => {
    setError('')
    try {
      const json = backupJson(getState(), APP_VERSION)
      await shareFile(backupName(isoDate(new Date())), textToBase64(json), 'application/json')
    } catch (e) {
      if (!/cancel|abort/i.test(String(e))) setError(t('data.saveFailed'))
    }
  }

  const chosen = async (file: File | undefined) => {
    setError('')
    if (!file) return
    let text: string
    try { text = await file.text() } catch { return setError(t('data.readFailed')) }
    const read = readBackup(text)
    if (!read.ok) return setError(t(`data.${read.error}`))
    setPending(read)
    setAsking(true)
  }

  const restore = () => {
    if (!pending) return
    const before = replaceState(pending.data)
    showToast(t('data.restored'), () => replaceState(before))
  }

  return (
    <section className="group">
      <h2 className="group-title">{t('data.title')}</h2>
      <p className="field-hint">{t('data.hint')}</p>
      <div className="backup-actions">
        <button className="btn btn-secondary" onClick={() => void save()}>
          <DownloadSimpleIcon size={18} aria-hidden />{t('data.save')}
        </button>
        <button className="btn btn-secondary" onClick={() => picker.current?.click()}>
          <UploadSimpleIcon size={18} aria-hidden />{t('data.restore')}
        </button>
      </div>
      {/* no accept filter: Android file pickers often report .json as a generic file and grey it out */}
      <input
        ref={picker} type="file" hidden
        onChange={(e) => { void chosen(e.target.files?.[0]); e.target.value = '' }}
      />
      {error && <span className="field-error" role="alert">{error}</span>}
      <ConfirmSheet
        open={asking}
        title={t('data.restore')}
        message={pending ? `${t('data.restoreConfirm', { date: pending.savedAt ? f.date(isoDate(new Date(pending.savedAt))) : '?' })}\n${t('data.counts', { emps: pending.employees, entries: pending.entries })}` : ''}
        confirmLabel={t('data.restore')}
        danger
        onConfirm={restore}
        onClose={() => setAsking(false)}
      />
    </section>
  )
}
