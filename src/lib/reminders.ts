import { Capacitor } from '@capacitor/core'
import { LocalNotifications } from '@capacitor/local-notifications'
import { syncBackground } from './background'
import { translator } from './i18n'
import type { State } from './types'

/**
 * Keeps the still-on-the-clock reminder working. The posting itself is the Android background
 * worker's job (it runs whether the app is open or not, and catches up the same evening);
 * the web's part is making sure notifications are allowed, and that the snapshot the worker
 * reads is fresh. On the web version there are no notifications.
 */
export async function syncReminders(state: State) {
  if (Capacitor.getPlatform() !== 'android') return
  try {
    if (state.settings.remindAt) {
      let perm = await LocalNotifications.checkPermissions()
      if (perm.display === 'prompt') perm = await LocalNotifications.requestPermissions()
    }
  } catch { /* denied or unavailable: the worker simply posts nothing */ }
  await syncBackground(state, translator(state.settings.lang)('remind.title'))
}
