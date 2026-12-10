import * as XLSX from 'xlsx'
import { Capacitor } from '@capacitor/core'
import { Filesystem, Directory } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { formatters } from './i18n'
import { summarize, entryMinutes } from './pay'
import type { Employee, State } from './store'

export type Period = { from: string; to: string }

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

async function shareFile(name: string, base64: string) {
  if (Capacitor.isNativePlatform()) {
    const { uri } = await Filesystem.writeFile({ path: name, data: base64, directory: Directory.Cache })
    await Share.share({ title: name, files: [uri] })
    return
  }
  const a = document.createElement('a')
  a.href = `data:${XLSX_MIME};base64,${base64}`
  a.download = name
  a.click()
}

const sheetName = (name: string, used: Set<string>) => {
  const base = name.replace(/[[\]:*?/\\]/g, '').slice(0, 28) || 'Sheet'
  let n = base
  for (let i = 2; used.has(n.toLowerCase()); i++) n = `${base} ${i}`
  used.add(n.toLowerCase())
  return n
}

const fileSafe = (s: string) => s.replace(/[^\p{L}\p{N}_-]+/gu, '_')

export async function exportExcel(emps: Employee[], state: State, p: Period) {
  const f = formatters(state.settings)
  const { t } = f
  const s = state.settings
  const h = f.decimalHours
  const wb = XLSX.utils.book_new()
  const used = new Set<string>()
  const periodRow = [t('x.period'), `${f.date(p.from)} - ${f.date(p.to)}`]

  const sums = emps.map((e) => ({ e, r: summarize(e, state.entries, s, p.from, p.to) }))

  const summary = [
    periodRow,
    [],
    [t('x.employee'), t('sum.days'), t('sum.hours'), t('sum.regular'), t('sum.overtime'), t('sum.rate'), t('sum.otRate'), `${t('sum.pay')} (${s.currency})`],
    ...sums.map(({ e, r }) => [e.name, r.days.length, h(r.minutes), h(r.regular), h(r.overtime), r.rate, r.rate * s.otMult, r.pay]),
    [t('sum.total'), '', h(sums.reduce((n, x) => n + x.r.minutes, 0)), h(sums.reduce((n, x) => n + x.r.regular, 0)), h(sums.reduce((n, x) => n + x.r.overtime, 0)), '', '', Math.round(sums.reduce((n, x) => n + x.r.pay, 0) * 100) / 100],
  ]
  const ws = XLSX.utils.aoa_to_sheet(summary)
  ws['!cols'] = [{ wch: 24 }, { wch: 8 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 10 }, { wch: 12 }, { wch: 14 }]
  XLSX.utils.book_append_sheet(wb, ws, sheetName(t('x.summary'), used))

  for (const { e, r } of sums) {
    const rows = [
      [e.name, ...(e.phone ? [e.phone] : [])],
      periodRow,
      [],
      [t('x.date'), t('x.times'), t('sum.hours'), t('sum.regular'), t('sum.overtime'), `${t('sum.pay')} (${s.currency})`],
      ...r.days.map((d) => [
        d.date,
        d.entries.map((x) => (x.hours != null ? `${x.hours}${t('unit.h')}` : x.end ? `${x.start}-${x.end}` : `${x.start} (${t('entry.open')})`)).join(', '),
        h(d.minutes), h(d.regular), h(d.overtime), d.pay,
      ]),
      [t('sum.total'), '', h(r.minutes), h(r.regular), h(r.overtime), r.pay],
    ]
    const sh = XLSX.utils.aoa_to_sheet(rows)
    sh['!cols'] = [{ wch: 12 }, { wch: 28 }, { wch: 9 }, { wch: 9 }, { wch: 9 }, { wch: 12 }]
    XLSX.utils.book_append_sheet(wb, sh, sheetName(e.name, used))
  }

  if (s.lang === 'ar') wb.Workbook = { Views: [{ RTL: true }] }
  const who = emps.length === 1 ? fileSafe(emps[0].name) : 'all'
  await shareFile(`daftar_${who}_${p.from}_${p.to}.xlsx`, XLSX.write(wb, { type: 'base64', bookType: 'xlsx' }))
}

export async function shareText(emps: Employee[], state: State, p: Period) {
  const f = formatters(state.settings)
  const { t } = f
  const lines = [`${t('app.name')}: ${f.date(p.from)} - ${f.date(p.to)}`, '']
  let total = 0
  for (const e of emps) {
    const r = summarize(e, state.entries, state.settings, p.from, p.to)
    total += r.pay
    lines.push(`${e.name}`)
    lines.push(`  ${t('sum.hours')}: ${f.hm(r.minutes)}  ${t('sum.overtime')}: ${f.hm(r.overtime)}`)
    if (emps.length === 1) {
      for (const d of r.days) {
        const times = d.entries.map((x) => (x.hours != null ? f.hm(entryMinutes(x)) : x.end ? `${x.start}-${x.end}` : `${x.start} (${t('entry.open')})`)).join(', ')
        lines.push(`  ${f.day(d.date)}: ${times} = ${f.hm(d.minutes)}`)
      }
    }
    lines.push(`  ${t('sum.pay')}: ${f.money(r.pay)}`, '')
  }
  if (emps.length > 1) lines.push(`${t('sum.total')}: ${f.money(total)}`)
  const text = lines.join('\n').trim()

  if (Capacitor.isNativePlatform()) await Share.share({ text })
  else if (navigator.share) await navigator.share({ text })
  else await navigator.clipboard.writeText(text)
}
