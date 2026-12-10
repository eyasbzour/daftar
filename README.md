# Daftar

Daftar is a small Android app for tracking employee hours and working out what each person is owed. All data stays on the phone. There is no server and no account.

## What it does

- Today: every employee has a Clock in / Clock out button, and anyone on shift shows a live timer.
- Calendar: a month view with the hours logged each day. Tap a day to add, edit or delete entries, either as start and end times or as a plain number of hours. You can filter it to one employee.
- Employees: search by name or phone, add and edit people, and give someone their own hourly rate. Each person's page shows hours, overtime and pay for this week, this month, last month or any date range you pick.
- Export: an Excel file with a summary sheet and one sheet per employee, or a plain-text summary to send on WhatsApp or keep in notes. You can export one employee or everyone.
- Settings: length of the working day, hourly rate, overtime multiplier, currency, language (English, or Arabic laid out right to left), theme and the first day of the week.

## How pay is calculated

Pay is worked out one day at a time. Hours up to the length of the working day are paid at the hourly rate. Anything past that on the same day is overtime, paid at the rate times the overtime multiplier. If a shift's end time is earlier than its start time, the shift ran past midnight. An employee's own rate, when set, replaces the default.

## Build

You need Node 20 or later, JDK 21, and the Android SDK with platform 37. The `apk` script calls `gradlew.bat`, so it runs on Windows; on macOS or Linux run `./gradlew assembleDebug` inside `android/` instead.

```
npm install
npm test
npm run apk
```

The debug APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`. Copy it to a phone and install it (you'll need to allow installs from unknown sources).

To work on the UI in a browser:

```
npm run dev
```

## Stack

React, TypeScript and Vite, wrapped with Capacitor for Android. SheetJS writes the Excel files. Translations are in `src/i18n.ts`, with one key-to-text map per language.
