import { useEffect, useRef, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { App as CapApp } from '@capacitor/app'
import { CalendarBlankIcon, ClockIcon, GearSixIcon, UsersIcon } from '@phosphor-icons/react'
import { translator, useFmt, type Key } from './i18n'
import { useStore } from './store'
import { backStack } from './ui'
import { Today } from './screens/Today'
import { Calendar } from './screens/Calendar'
import { Employees } from './screens/Employees'
import { Settings } from './screens/Settings'

type Tab = 'today' | 'calendar' | 'employees' | 'settings'

const TABS: [Tab, Key, typeof ClockIcon][] = [
  ['today', 'nav.today', ClockIcon],
  ['calendar', 'nav.calendar', CalendarBlankIcon],
  ['employees', 'nav.employees', UsersIcon],
  ['settings', 'nav.settings', GearSixIcon],
]

export default function App() {
  const { settings } = useStore()
  const { t } = useFmt()
  const [tab, setTab] = useState<Tab>('today')
  const [empId, setEmpId] = useState<string | null>(null)

  useEffect(() => {
    const html = document.documentElement
    html.lang = settings.lang
    html.dir = settings.lang === 'ar' ? 'rtl' : 'ltr'
    html.dataset.theme = settings.theme
    document.title = translator(settings.lang)('app.name')
  }, [settings.lang, settings.theme])

  // hardware back: close sheet, then leave employee detail, then go to Today, then exit
  const onBack = useRef(() => {})
  useEffect(() => {
    onBack.current = () => {
      if (backStack.length) backStack[backStack.length - 1]()
      else if (tab === 'employees' && empId) setEmpId(null)
      else if (tab !== 'today') setTab('today')
      else CapApp.exitApp()
    }
  }, [tab, empId])
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    const sub = CapApp.addListener('backButton', () => onBack.current())
    return () => void sub.then((s) => s.remove())
  }, [])

  return (
    <div className="app">
      <main className="screen" key={tab}>
        {tab === 'today' && <Today goSettings={() => setTab('settings')} />}
        {tab === 'calendar' && <Calendar />}
        {tab === 'employees' && <Employees openId={empId} setOpenId={setEmpId} />}
        {tab === 'settings' && <Settings />}
      </main>
      <nav className="tabs">
        {TABS.map(([id, label, Icon]) => (
          <button
            key={id}
            className="tab"
            aria-current={tab === id ? 'page' : undefined}
            onClick={() => (tab === id && id === 'employees' ? setEmpId(null) : setTab(id))}
          >
            <Icon size={24} weight={tab === id ? 'fill' : 'regular'} />
            <span>{t(label)}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}
