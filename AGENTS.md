# Taal

A private, offline running and health app. Android first.

- Full spec: `docs/SPEC.md`. It is built in phases; stop after each phase for the owner's OK.
- Done: all six phases and the home screen widget. Raise `version` and `android.versionCode` in
  `app.json` (and the version in `package.json`) for every build that goes out.
- `npm run check` must pass before anything is called done.
- Formulas live in `src/logic` as pure functions with tests. Screens never do their own maths.
- Safety rules live in `src/logic/safety.ts` and `targets.ts`. Never loosen them.
- Database changes are new entries in `src/db/migrations.ts`. Never edit one that has shipped.
- Metric colours (move, food, protein, fibre, water) mean that metric only. Buttons are
  off-white, or ink when they sit on a coloured slab.
- Steps come through `modules/taal-steps`, a small native module. Nothing else reads them.
- The blob is the only thing that loops, and only while Home is on screen.
- Nothing leaves the phone by itself: no analytics, `allowBackup` stays false. There are two kinds of
  network calls: street-map tiles from OpenFreeMap, which Settings can turn off, and food photos to
  OpenRouter, which are off until the person adds their own key. Never send a route anywhere.
- A food photo is sent only after the person takes or picks it: a re-encoded picture and the fixed
  question in `src/logic/photoFood.ts`, nothing about them. Never take a photo's address from a route
  parameter, because other apps can open those. The OpenRouter key stays in `expo-secure-store`:
  never in the database, a copy, a log or this public repository.
- A run lives in `src/store/run.ts`, outside React, because it goes on with the screen locked. It
  must never depend on a JS timer: Android stops those in the background.
- GPS goes through `src/services/gps.ts` only. Every rule about readings is in `src/logic/run.ts`.
- Steps taken in a run are never also counted as walking (`stepsDuringRun`, `walkingKcal`).
- Food numbers live in `src/data/foods.ts`, each with a source. Never type one in from memory, and
  never copy from IFCT 2017: its licence forbids it. No source means it stays out.
  The one exception is a dish an AI guessed from a photo: its key starts with `ai:`, the app says it
  is a guess, and it never joins the list. The AI's answer is checked by `readAnswer`, never trusted.
- A logged entry keeps its own copy of the numbers. Past days never change.
- After a meal (`src/logic/meal.ts`): never show a number for blood sugar or insulin, never name a
  cause for sleepiness, never tell anyone to skip food or carbs, and never name a disease. People on
  insulin can be harmed by skipping food, and in India an app that monitors a disease is a medical
  device. Every constant there has its source next to it.
- The cycle diary is private. It is sealed in `src/services/diary.ts` before it reaches the database and
  opened only by `src/store/cycle.ts`, after the lock. Never log it, never put it in a reminder, the
  widget, a badge or a route parameter, and call `useDiaryScreen` on every screen that shows it. Its key
  stays in `expo-secure-store`, without `requireAuthentication`: Android throws such keys away when a
  fingerprint is added.
- The diary gives a range of dates, never one date, never fertile days, and never the name of a disease.
  Symptom keys are saved on phones: never change or reuse one.
- The page for a doctor says what was written down, never what it means. Everything typed goes through
  `escapeHtml`.
- Body fat is a range, for adults with a BMI from 18.5, and stays closed until it is tapped.
- Food and weight words stay neutral: no praise for less, no alarm for more.
- A day without data is empty, never zero, and averages leave it out (`buildSeries`).
- Charts are read by touch through `useScrub`. Don't make single bars or dots tappable.
- The home screen widget is Kotlin, in `modules/taal-steps`, because it works while the app is
  closed. `src/logic/widget.ts` does its maths and `WidgetDay.kt` reads the result: change both
  together. Its blob (`BlobArt.kt`) copies `blobShader.ts`.
- Reminders: every rule is in `src/logic/reminders.ts`, and `src/store/reminders.ts` keeps the phone's
  list in line with it. At most 4 a day, none in quiet hours, no exact alarms.
  `awake` follows lunch instead of the clock and is off until asked for. A reminder for a day
  ahead may only say what is true without knowing that day.
- Badge ids and sticker keys are saved on phones: never change or reuse one. No badge for weight or
  for eating less.
- A new table goes in `BACKUP_TABLES` in `src/db/backup.ts`, or in the skip list of its test with a
  reason.
- Files leave the app only through `src/services/files.ts`, and only when the person taps.
- No tab appears until its screen really works.

This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo SDK, Expo Services, or React Native API:

1. Run `npx @expo/agent-cli docs:search <query>`.
2. If the CLI can't find docs for this SDK, use the major version of `expo` in `package.json` to fetch `https://docs.expo.dev/versions/v<major>.0.0/`.
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Expo Services

- Use Expo Build (`eas build`, formerly EAS Build) to build and sign the app in the cloud without local Xcode or Android Studio.
- Use Expo Submit (`eas submit`, formerly EAS Submit) to submit builds to the app stores.
- Use Expo Update (`eas update`, formerly EAS Update) to ship over-the-air updates.

Run EAS CLI as `bunx eas-cli <command>` in Bun projects or `npx eas-cli@latest <command>` otherwise. Use that form wherever the docs show `eas <command>`.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library, run `npx @expo/agent-cli status` to learn whether the app is compatible with Expo Go or needs a development build.
- Install packages with `npx @expo/agent-cli install <package>`, never with npm, yarn, pnpm, or bun add. It resolves SDK-compatible versions.
- Before you declare a task done, run `npx @expo/agent-cli typecheck` and `npx @expo/agent-cli lint`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies.

<!-- BEGIN EXPO AGENT CLI MANAGED BLOCK -->
<!-- Generated by `npx @expo/agent-cli agents:setup`. Everything inside the markers is overwritten on the next run. -->

## Commands

For the operations listed below, use `@expo/agent-cli` in place of the equivalent commands elsewhere in this file or in loaded skills. Use `bunx` instead of `npx` when `bun.lock` is present.

- `npx @expo/agent-cli status` — the SDK version, the native directories, whether Expo Go can run the app, and suggested next steps
- `npx @expo/agent-cli install <pkg>` — install a package at the version this SDK wants, and report what it changes natively. `install --fix` repairs incompatible versions.
- `npx @expo/agent-cli dev --ios` (or `--android` or `--web`) — get the app onto a device: it prints the plan, then runs it, and builds only when the project needs a build. Add `--plan` to print the steps without running them.
- If Metro is running when you add a platform-specific file (such as `*.web.ts`) or add, edit, or remove Metro config, run `npx @expo/agent-cli dev:stop` and repeat the original dev or start command before checking the app.
- `npx @expo/agent-cli smoke --ios` (or `--android`) — the gate before you are done: the dev server bundles, the app is up, and nothing threw. It also saves a screenshot of the app and prints its path; open it to check what the screen shows.

For everything else, run `npx @expo/agent-cli help workflow`: the other commands in order, the exit codes, and the `--json` contract. `npx @expo/agent-cli help <command>` gives the options and examples of one command.

## Expo docs

- `npx @expo/agent-cli docs:search <query>` detects the project’s SDK, downloads missing docs, and returns ranked matches with local file paths and line numbers.
- `npx @expo/agent-cli docs:sync` downloads or refreshes the docs without a search.

Both commands print the docs root and the selected SDK’s API reference directory. Skip other SDKs under `versions/`. Prefer local files over web requests. For `https://docs.expo.dev/<path>.md`, open `<path>.md` under the docs root.

## Devices

Each worktree gets its own device: `dev` and `smoke` create or reuse a simulator or emulator bound to this worktree, and `navigate` and the `runtime:*` commands use that device. Agents in parallel worktrees do not share one.
Run `npx @expo/agent-cli dev --ios` (or `--android`) before `navigate`, `runtime:reload` or `runtime:stop`, or they refuse with `NO_BOUND_DEVICE` and name the command. Never boot, shut down or delete a simulator named `agent-cli …` yourself, and never kill an emulator instance started with `-read-only`; it may be bound to another worktree.

## Expo skills

For work on Expo apps or Expo Services, start with the `expo-overview` skill. If unavailable, ask the user whether to run `npx @expo/agent-cli agents:setup` to install Expo skills for their user account. Then read any relevant package skills listed below.

<!-- BEGIN EXPO PACKAGE SKILLS -->

## Package skills

Before using or modifying a package listed below, read its relevant skill for package-specific guidance.

| Package | Skill | Read |
| --- | --- | --- |
| expo-sqlite | expo-sqlite | [node_modules/expo-sqlite/skills/expo-sqlite/SKILL.md](node_modules/expo-sqlite/skills/expo-sqlite/SKILL.md) |

Run `npx @expo/agent-cli skills:sync` after changing dependencies to refresh this index. Run `npx @expo/agent-cli skills:list` to see available package skills.

<!-- END EXPO PACKAGE SKILLS -->

Commands end with a `Suggested next:` section — suggested follow-up commands, not required steps. Run one only when it serves your current goal.

## Feedback

If an Expo tool, skill, or doc leaves you guessing, forces a workaround, or gives incorrect guidance, offer to send feedback with `npx @expo/agent-cli feedback`.

Never include secrets or personal data. Show the user the message and get their consent before sending. If they decline, do not ask again this session.

<!-- END EXPO AGENT CLI MANAGED BLOCK -->
