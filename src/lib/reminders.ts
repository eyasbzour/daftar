import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { translator } from './i18n'
import { isLive } from './pay'
import type { State } from './types'

const IDS = [7717, 7718]
let lastKey = ''

/**
 * (Re)schedules the still-on-the-clock reminder for today and tomorrow at the chosen time.
 * Only the Android app has notifications; on the web this does nothing. Scheduling is inexact
 * (no exact-alarm permission needed): a few minutes late still reminds. A reminder is a nudge,
 * so any failure here is swallowed rather than shown.
 */
export async function syncReminders(state: State, now = new Date()) {
  if (!Capacitor.isNativePlatform()) return
  const at = state.settings.remindAt
  const t = now.getTime()
  const names = state.employees
    .filter((e) => state.entries.some((x) => x.empId === e.id && isLive(x, t)))
    .map((e) => e.name)
  const key = `${at}|${names.join(',')}|${now.toDateString()}`
  if (key === lastKey) return
  lastKey = key
  try {
    await LocalNotifications.cancel({ notifications: IDS.map((id) => ({ id })) })
    if (!at || !names.length) return
    let perm = await LocalNotifications.checkPermissions()
    if (perm.display === 'prompt') perm = await LocalNotifications.requestPermissions()
    if (perm.display !== 'granted') return
    const [h, m] = at.split(':').map(Number)
    const shown = names.length > 3 ? `${names.slice(0, 3).join(', ')} +${names.length - 3}` : names.join(', ')
    const tr = translator(state.settings.lang)
    const mk = (id: number, day: Date) => {
      const when = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m)
      return {
        id,
        title: tr('remind.title'),
        body: tr('remind.body', { names: shown }),
        schedule: { at: when },
        smallIcon: 'ic_stat_daftar',
        iconColor: '#1d6b43',
      }
    }
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
    const list = [mk(IDS[0], now), mk(IDS[1], tomorrow)].filter((n) => n.schedule.at.getTime() > t)
    if (list.length) await LocalNotifications.schedule({ notifications: list })
  } catch { /* a missed reminder must never break the app */ }
}
