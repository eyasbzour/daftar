import { useStore, parseDate, type Lang, type Settings } from './store'

const en = {
  'app.name': 'Daftar',
  'nav.today': 'Today',
  'nav.calendar': 'Calendar',
  'nav.employees': 'Employees',
  'nav.settings': 'Settings',

  'today.empty': 'No employees yet',
  'today.emptyHint': 'Add your team, then clock them in and out from here.',
  'today.onShift': '{n} on shift',
  'rate.missing': 'Hourly rate is 0, so pay shows as 0.',
  'rate.fix': 'Set rate',

  'clock.in': 'Clock in',
  'clock.out': 'Clock out',
  'clock.since': 'In since {time}',
  'clock.idle': 'Not clocked in',
  'clock.today': '{h} today',

  'cal.all': 'All employees',
  'day.empty': 'Nothing logged on this day.',
  'day.add': 'Add entry',
  'day.total': 'Total',

  'entry.new': 'New entry',
  'entry.edit': 'Edit entry',
  'entry.employee': 'Employee',
  'entry.times': 'Start and end',
  'entry.hoursOnly': 'Hours only',
  'entry.start': 'Start',
  'entry.end': 'End',
  'entry.endHint': 'Leave empty while still on shift.',
  'entry.hours': 'Hours',
  'entry.open': 'On shift',
  'entry.invalid': 'Enter a start time, or a number of hours.',
  'entry.overnight': 'Ends next day',
  'entry.endRequired': 'Enter an end time. Only today\'s shift can stay open.',
  'entry.alreadyOpen': 'Already on shift. Enter an end time.',
  'entry.sameTime': 'End must be different from start.',

  'emp.search': 'Search employees',
  'emp.add': 'Add employee',
  'emp.edit': 'Edit employee',
  'emp.name': 'Name',
  'emp.nameRequired': 'Name is required.',
  'emp.phone': 'Phone',
  'emp.optional': 'Optional',
  'emp.rate': 'Own hourly rate',
  'emp.rateHint': 'Leave empty to use the default rate ({rate}).',
  'emp.ownRate': 'own rate',
  'emp.rateInvalid': 'Enter a number, or leave it empty.',
  'emp.delete': 'Delete employee',
  'emp.deleteConfirm': 'Delete {name} and all of their logged time? This cannot be undone.',
  'emp.none': 'No employees yet',
  'emp.noneHint': 'Add the people you pay by the hour.',
  'emp.noMatch': 'No one matches "{q}".',
  'emp.exportAll': 'Export all',
  'emp.thisMonth': 'this month',
  'emp.perHour': '{rate}/h',

  'period.week': 'This week',
  'period.month': 'This month',
  'period.lastMonth': 'Last month',
  'period.custom': 'Custom',
  'period.from': 'From',
  'period.to': 'To',

  'sum.days': 'Days',
  'sum.hours': 'Hours',
  'sum.regular': 'Regular',
  'sum.overtime': 'Overtime',
  'sum.pay': 'Pay',
  'sum.rate': 'Rate',
  'sum.otRate': 'Overtime rate',
  'sum.noDays': 'No time logged in this period.',
  'sum.total': 'Total',

  'export.title': 'Export',
  'export.allTitle': 'Export all employees',
  'export.excel': 'Excel',
  'export.text': 'Share as text',
  'export.failed': 'Export failed. Try again.',
  'x.summary': 'Summary',
  'x.employee': 'Employee',
  'x.date': 'Date',
  'x.times': 'Times',
  'x.period': 'Period',

  'set.pay': 'Pay',
  'set.dayHours': 'Working day',
  'set.dayHoursHint': 'Hours past this in one day count as overtime.',
  'set.rate': 'Hourly rate',
  'set.otMult': 'Overtime multiplier',
  'set.otHint': 'One overtime hour pays {amount}.',
  'set.currency': 'Currency',
  'set.app': 'App',
  'set.lang': 'Language',
  'set.theme': 'Theme',
  'set.weekStart': 'Week starts on',
  'theme.system': 'System',
  'theme.light': 'Light',
  'theme.dark': 'Dark',

  'unit.h': 'h',
  'unit.m': 'm',
  'common.save': 'Save',
  'common.cancel': 'Cancel',
  'common.delete': 'Delete',
  'common.close': 'Close',
  'common.back': 'Back',
  'common.edit': 'Edit',
  'common.prev': 'Previous',
  'common.next': 'Next',
}

export type Key = keyof typeof en

const ar: Record<Key, string> = {
  'app.name': 'دفتر',
  'nav.today': 'اليوم',
  'nav.calendar': 'التقويم',
  'nav.employees': 'الموظفون',
  'nav.settings': 'الإعدادات',

  'today.empty': 'لا يوجد موظفون بعد',
  'today.emptyHint': 'أضف فريقك، ثم سجّل دخولهم وخروجهم من هنا.',
  'today.onShift': '{n} في الدوام',
  'rate.missing': 'أجر الساعة 0، لذلك يظهر الأجر 0.',
  'rate.fix': 'حدّد الأجر',

  'clock.in': 'تسجيل دخول',
  'clock.out': 'تسجيل خروج',
  'clock.since': 'داخل منذ {time}',
  'clock.idle': 'لم يسجّل دخولًا',
  'clock.today': '{h} اليوم',

  'cal.all': 'كل الموظفين',
  'day.empty': 'لا شيء مسجّل في هذا اليوم.',
  'day.add': 'إضافة سجل',
  'day.total': 'المجموع',

  'entry.new': 'سجل جديد',
  'entry.edit': 'تعديل السجل',
  'entry.employee': 'الموظف',
  'entry.times': 'بداية ونهاية',
  'entry.hoursOnly': 'عدد ساعات فقط',
  'entry.start': 'البداية',
  'entry.end': 'النهاية',
  'entry.endHint': 'اتركه فارغًا إن كان لا يزال في الدوام.',
  'entry.hours': 'الساعات',
  'entry.open': 'في الدوام',
  'entry.invalid': 'أدخل وقت البداية، أو عدد الساعات.',
  'entry.overnight': 'ينتهي في اليوم التالي',
  'entry.endRequired': 'أدخل وقت النهاية. دوام اليوم فقط يمكن أن يبقى مفتوحًا.',
  'entry.alreadyOpen': 'في الدوام حاليًا. أدخل وقت النهاية.',
  'entry.sameTime': 'يجب أن تختلف النهاية عن البداية.',

  'emp.search': 'ابحث عن موظف',
  'emp.add': 'إضافة موظف',
  'emp.edit': 'تعديل الموظف',
  'emp.name': 'الاسم',
  'emp.nameRequired': 'الاسم مطلوب.',
  'emp.phone': 'الهاتف',
  'emp.optional': 'اختياري',
  'emp.rate': 'أجر ساعة خاص',
  'emp.rateHint': 'اتركه فارغًا لاستخدام الأجر الافتراضي ({rate}).',
  'emp.ownRate': 'أجر خاص',
  'emp.rateInvalid': 'أدخل رقمًا، أو اتركه فارغًا.',
  'emp.delete': 'حذف الموظف',
  'emp.deleteConfirm': 'حذف {name} وكل الوقت المسجّل له؟ لا يمكن التراجع.',
  'emp.none': 'لا يوجد موظفون بعد',
  'emp.noneHint': 'أضف الأشخاص الذين تدفع لهم بالساعة.',
  'emp.noMatch': 'لا أحد يطابق "{q}".',
  'emp.exportAll': 'تصدير الكل',
  'emp.thisMonth': 'هذا الشهر',
  'emp.perHour': '{rate}/ساعة',

  'period.week': 'هذا الأسبوع',
  'period.month': 'هذا الشهر',
  'period.lastMonth': 'الشهر الماضي',
  'period.custom': 'مخصص',
  'period.from': 'من',
  'period.to': 'إلى',

  'sum.days': 'الأيام',
  'sum.hours': 'الساعات',
  'sum.regular': 'عادي',
  'sum.overtime': 'إضافي',
  'sum.pay': 'الأجر',
  'sum.rate': 'الأجر بالساعة',
  'sum.otRate': 'أجر الساعة الإضافية',
  'sum.noDays': 'لا يوجد وقت مسجّل في هذه الفترة.',
  'sum.total': 'المجموع',

  'export.title': 'تصدير',
  'export.allTitle': 'تصدير كل الموظفين',
  'export.excel': 'Excel',
  'export.text': 'مشاركة كنص',
  'export.failed': 'فشل التصدير. حاول مرة أخرى.',
  'x.summary': 'الملخص',
  'x.employee': 'الموظف',
  'x.date': 'التاريخ',
  'x.times': 'الأوقات',
  'x.period': 'الفترة',

  'set.pay': 'الأجر',
  'set.dayHours': 'يوم العمل',
  'set.dayHoursHint': 'الساعات التي تتجاوز هذا في اليوم تُحسب إضافية.',
  'set.rate': 'أجر الساعة',
  'set.otMult': 'مضاعف الساعة الإضافية',
  'set.otHint': 'الساعة الإضافية الواحدة تساوي {amount}.',
  'set.currency': 'العملة',
  'set.app': 'التطبيق',
  'set.lang': 'اللغة',
  'set.theme': 'المظهر',
  'set.weekStart': 'بداية الأسبوع',
  'theme.system': 'حسب النظام',
  'theme.light': 'فاتح',
  'theme.dark': 'داكن',

  'unit.h': 'س',
  'unit.m': 'د',
  'common.save': 'حفظ',
  'common.cancel': 'إلغاء',
  'common.delete': 'حذف',
  'common.close': 'إغلاق',
  'common.back': 'رجوع',
  'common.edit': 'تعديل',
  'common.prev': 'السابق',
  'common.next': 'التالي',
}

const dicts: Record<Lang, Record<Key, string>> = { en, ar }

export type T = (key: Key, vars?: Record<string, string | number>) => string

export const translator = (lang: Lang): T => (key, vars) =>
  dicts[lang][key].replace(/\{(\w+)\}/g, (_, v) => String(vars?.[v] ?? ''))

export const CURRENCIES = ['ILS', 'JOD', 'USD', 'EUR', 'SAR', 'AED', 'EGP', 'GBP']

/** Formatters for one settings snapshot. Arabic keeps Latin digits so numbers match time inputs. */
export function formatters(s: Settings) {
  const locale = s.lang === 'ar' ? 'ar-u-nu-latn' : 'en-GB'
  const t = translator(s.lang)
  const cur = new Intl.NumberFormat(locale, { style: 'currency', currency: s.currency })
  const dateFmt = new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short' })
  const longDate = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' })
  return {
    t,
    locale,
    money: (n: number) => cur.format(n),
    hm: (mins: number) => {
      const h = Math.floor(mins / 60)
      const m = Math.round(mins % 60)
      if (!h) return `${m}${t('unit.m')}`
      return m ? `${h}${t('unit.h')} ${m}${t('unit.m')}` : `${h}${t('unit.h')}`
    },
    decimalHours: (mins: number) => Math.round((mins / 60) * 100) / 100,
    day: (iso: string) => dateFmt.format(parseDate(iso)),
    date: (iso: string) => longDate.format(parseDate(iso)),
  }
}

export type Fmt = ReturnType<typeof formatters>

export function useFmt(): Fmt {
  return formatters(useStore().settings)
}
