# Taal

A running and health app that keeps everything on your phone. Android first, built with Expo SDK 58.

## Get the APK

**With GitHub (nothing to install)**

1. Push this folder to a GitHub repository, on the `main` branch.
2. The "Android APK" action runs by itself. You can also start it from the Actions tab.
3. When it finishes, open **Releases > Taal preview** on your phone and download `taal.apk`.
4. Open the file. Android will ask you to allow installs from your browser the first time.

The APK is for 64-bit ARM phones, which is almost every current one. It is signed with a shared
test key, so it is for testing only. Phase 6 sets up your own release key.

**On your computer** (needs Node 22.13+ or 24, JDK 17 and Android Studio)

```
npm install
npx expo run:android                      # development build, reloads as you edit
npx expo run:android --variant release    # standalone app
```

## Check the code

```
npm run check    # type-check, lint, tests
```

## What works now (Phases 1 and 2)

- Onboarding: eight questions, then location, steps and reminders, each explained first
- Today: the blob, steps, calories burned walking, water, streak, and your eating targets
- Body: BMI with Indian or WHO bands, and a weight log (one entry per day)
- Settings: edit any answer, daily goals, protein and fibre, permissions, delete all data

Tabs for Run, Food and Progress appear when those screens are built.

## How steps are counted

No watch is needed. Taal picks the best source the phone has:

1. **Android 14 or newer:** Health Connect counts the phone's own steps. If a watch or another app
   also writes steps there, Health Connect removes the overlap. Counting starts when steps are
   first allowed.
2. **Older phones:** the phone's step sensor. It counts since the last restart, so if the app is not
   opened for a while, steps that crossed midnight are shared between the days by time.

Android 8 is the oldest version supported. Steps on iPhone are not built yet.

## Choices the spec left open

| Topic | Choice |
|---|---|
| Gaining weight | About 0.25 kg a week (+275 kcal a day) |
| Energy in 1 kg | 7,700 kcal, the usual approximation |
| Activity level | Sets protein only. Calories use BMR × 1.2 plus tracked activity |
| Under 18 | No weight-loss goal and no adult BMI band. The youngest age is 13 |
| Unsafe goal later | If a new weight takes BMI under 18.5, a loss goal pauses by itself |
| Step goal | 7,000 a day, editable |
| Water goal | 8 glasses of 250 ml, editable |
| Streak | A day counts when you reach either goal. A day in progress never breaks it |
| Water colour | Ice blue `#A8E4FF`, since the spec gives none |
| Backups | Off, so health data is not copied to Google Drive |

## Database

SQLite with versioned migrations. Each table arrives in the phase that uses it.

| Phase | Tables |
|---|---|
| 1 | `profile`, `settings`, `weight_log` |
| 2 | `daily_steps`, `water_log` |
| 3 | `runs`, `run_points` |
| 4 | `foods` (with a source per item), `food_log` |
| 6 | `reminders`, `badges` |
