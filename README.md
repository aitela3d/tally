<p align="center">
  <img src="docs/icon.png" width="128" height="128" alt="Tally app icon: four strokes crossed by a fifth on a green background">
</p>

<h1 align="center">Tally</h1>

<p align="center">
  <b>Habits, to-dos and goals in one calm app for the Mac and the iPhone.</b><br>
  Streaks that do not let you edit the past, goals for a year, a month and a week, notes, sleep and a jar of achievements.<br>
  Works offline, no account, no notifications. English and Russian.<br>
  <sub>Designed by me, built with Claude Code · <a href="#how-it-was-made">how it was made</a> · <a href="docs/SPEC.md">product spec</a><br>
  Tally in 9 pages (PDF): <a href="docs/tally-en.pdf">English</a>, <a href="docs/tally-ru.pdf">Russian</a></sub>
</p>

<p align="center">
  <img alt="macOS 27+" src="https://img.shields.io/badge/macOS-27%2B-111827?logo=apple&logoColor=white">
  <img alt="Apple silicon" src="https://img.shields.io/badge/Apple%20silicon-arm64-111827">
  <img alt="TypeScript and React" src="https://img.shields.io/badge/TypeScript-React-3178C6?logo=typescript&logoColor=white">
  <img alt="Swift 6" src="https://img.shields.io/badge/Swift-6-F05138?logo=swift&logoColor=white">
  <img alt="Works offline" src="https://img.shields.io/badge/works-offline-0B5C40">
  <img alt="Tests" src="https://img.shields.io/badge/tests-84%20passing-2EA043">
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/code-MIT-blue"></a>
</p>

<p align="center">
  <a href="https://github.com/aitela3d/tally/releases/latest/download/Tally.dmg"><img alt="Download Tally for Mac" src="https://img.shields.io/badge/Download-Tally%20for%20Mac-0B5C40?style=for-the-badge&logo=apple&logoColor=white"></a>
  <a href="https://aitela3d.github.io/tally/"><img alt="Open Tally on a phone" src="https://img.shields.io/badge/Open-Tally%20on%20a%20phone-22408F?style=for-the-badge&logo=safari&logoColor=white"></a><br>
  <sub>Free · 1.2 MB · macOS 27+ on Apple silicon · <a href="#install">first launch steps</a></sub>
</p>

<p align="center">
  <img src="docs/screenshots/hero.png" alt="Tally on the Mac and the iPhone: a list of habits with their streaks and a full year of one habit">
</p>

---

## Why Tally

Most habit apps are generous: you can mark yesterday, pause a streak or buy it back. After a while the number means nothing.
Tally is a tally: strokes on a wall that nobody can add later.

- **An honest streak.** Only today can be marked, and only until midnight. No pauses, no freezes, no marks for the past.
  Even changing the time zone cannot stretch the day.
- **One place instead of five.** Habits, the plan for the day, goals, notes and sleep live side by side and look the same.
- **Quiet.** No notifications, no confetti, no motivational quotes. It shows what is done and what is not.
- **Achievements stay.** A finished goal or a long streak goes to the cookie jar and remains there even if the goal or the habit is deleted.
- **Yours.** Entries stay on your devices. Sync is optional and goes through your own private GitHub repository.

## Features

| | |
|---|---|
| **Habits**: every day, every other day, 1 to 6 times a week or N times a month, with or without an end. Each one has its streak, its record and a calendar for the month and the year. | **Day**: to-dos and plain text together. Whatever is not done by midnight turns red and stays in its day. To-dos can repeat every week or month. |
| <img src="docs/screenshots/light.png" alt="Habits in the light theme with the calendar of one habit"> | <img src="docs/screenshots/day.png" alt="The day screen with a month calendar and to-dos"> |
| **Goals**: for a year, a month and a week. A year goal goes into the month with one button and stays the same goal. Inside: a feed of notes with photos and links, and steps. | **Cookie jar**: the longest streaks, the goals of the year and everything achieved so far. |
| <img src="docs/screenshots/goal.png" alt="Goals of the year and one goal with its notes and a photo"> | <img src="docs/screenshots/jar.png" alt="The cookie jar with the longest streaks and completed year goals"> |
| **Sleep**: bedtime and wake-up time, with charts and averages for a week, a month and a year. | **Notes**: thoughts, quotes, ideas and sections of your own. |
| <img src="docs/screenshots/sleep.png" alt="The sleep chart for a month"> | <img src="docs/screenshots/notes.png" alt="Notes"> |

Also inside: a trash for everything that was deleted, a section for money that is hidden until you turn it on, dark and light themes,
six accent colors and a custom one, two sets of soft sounds, a copy of everything in one file.

The badge next to a habit is a tally as well. It grows with the streak: one stroke in the first week, four after a hundred days,
and after a year it turns gold and the fifth stroke crosses the other four.

<p align="center">
  <img src="docs/screenshots/russian.png" width="70%" alt="Habits in Russian"><br>
  <sub>The whole app is available in Russian and English.</sub>
</p>

## On the iPhone

**[aitela3d.github.io/tally](https://aitela3d.github.io/tally/)** is the same app with a layout made for one hand.

| | | | |
|---|---|---|---|
| <img src="docs/screenshots/phone-habit.png" alt="A habit on the iPhone"> | <img src="docs/screenshots/phone-day.png" alt="The day on the iPhone"> | <img src="docs/screenshots/phone-goal.png" alt="A goal on the iPhone"> | <img src="docs/screenshots/phone-jar.png" alt="The cookie jar on the iPhone"> |

Open the link in Safari and tap **Share → Add to Home Screen**. It then opens like an app and works without the internet.

> Removing the icon from the Home Screen erases the entries stored on that phone. Turn on sync or save a copy to a file first.

## Sync

Sync is optional. It connects the Mac and the phone through **your own private GitHub repository**, with no server in between.

1. Create a **private** repository named `tally-data` in your GitHub account, with a README.
2. In Tally open **Settings → Sync → Create a key**. Choose **Only select repositories → tally-data** and generate the key.
3. Paste the key in the settings on the Mac and on the phone.

Every device writes only its own files and reads the files of the others, so two devices never overwrite each other. Both work offline
and catch up later. If they disagree about one entry, the later edit wins. Tally refuses to sync with a repository that is not private.

## Privacy

- No account, no analytics, no ads.
- On the Mac entries are kept in the sandbox container of the app, with copies of the last 14 days. On the phone they are in the storage of the browser.
- The app talks to nobody except GitHub, and only if you turn on sync.
- The key is kept in the Keychain on the Mac and in the storage of the browser on the phone. It is never written to files, copies or logs.
  Give it access to `tally-data` only.

## Install

You need a Mac with Apple silicon and macOS 27 or later.

1. Download **[Tally.dmg](https://github.com/aitela3d/tally/releases/latest/download/Tally.dmg)**, open it and drag **Tally** into **Applications**.
2. Open Tally. The first time, macOS says it could not verify the app, because Tally is free and not notarized by Apple.
   Click **Done**, then go to **System Settings → Privacy & Security**, scroll down and click **Open Anyway**.

This is needed only once. To update, replace the app with the new version. Your entries stay.

### Build from source

**Requirements:** [Node.js](https://nodejs.org) 22 or later. For the Mac app also Xcode 27 and
[XcodeGen](https://github.com/yonaskolb/XcodeGen) (`brew install xcodegen`).

```bash
git clone https://github.com/aitela3d/tally.git
cd tally
npm install
npm run dev            # http://localhost:5175/tally/
```

`http://localhost:5175/tally/example/?lang=en` opens Tally with an invented year inside. It is kept in memory only.

For the Mac app set `DEVELOPMENT_TEAM` in `project.yml` to your own team ID (any free Apple ID works), then run `scripts/install.sh`.

| Script | What it does |
|---|---|
| `scripts/check.sh` | Types, rules, storage, sync, both screens in the Safari engine and the Mac database |
| `scripts/install.sh` | Builds the Mac app and installs it to Applications |
| `scripts/release.sh` | An ad-hoc signed `Tally.dmg` for a release |
| `scripts/publish_web.sh` | Builds the phone version and publishes it to GitHub Pages |
| `scripts/readme-shots.mjs` | The pictures on this page, taken from the example |

## How it works

- **One set of rules.** Streaks, deadlines and screens are written once in TypeScript and React and run on both devices, so the Mac and the phone can never count differently.
- **The Mac app** is a small Swift shell around these screens: SQLite, daily copies, Keychain, menu, no network of its own. The phone version is an installable web app with IndexedDB.
- **Nothing is stored that can be computed.** Streaks, records and missed days are always read from the marks themselves. There is no number to edit.
- **Time comes from outside.** The rules never look at the clock, so the tests can live through any date.

| Folder | What is there |
|---|---|
| `src/rules` | Days, streaks, deadlines, repeats |
| `src/store`, `src/data` | Records, storage, actions |
| `src/sync` | Exchange through GitHub |
| `src/screens`, `src/ui` | Screens, components, styles |
| `mac` | The Mac app |
| `tests`, `e2e` | Tests |

### Tests

A habit app is useless if it loses a streak in March, so most of the work went into checking it. The tests live through 60 years of calendar,
ten years of one habit across two leap years, and 300 random histories counted in two independent ways. Two simulated devices go offline, drop
connections in the middle and must end up equal. The app is closed in the middle of writing, the database is damaged on purpose, and the browser
tests run in the engine of Safari in both layouts.

## How it was made

I designed Tally: the idea, the [rules](docs/SPEC.md) and the decisions along the way. I chose the look out of three mock-ups and the sounds after
several rounds of listening. Claude Code (Claude Opus 5.6) wrote the code and the tests.
The same story with pictures, in 9 pages: [English](docs/tally-en.pdf), [Russian](docs/tally-ru.pdf).

## License

The code is [MIT](LICENSE). Sounds and other materials are listed in [CREDITS](CREDITS.md).
