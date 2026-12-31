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

## What works now (Phases 1 to 5)

- Onboarding: eight questions, then location, steps and reminders, each explained first
- Today: the blob, steps, calories burned, water, streak, and what you ate against your targets
- Food: 135 everyday foods with search, favourites, your own foods, and one tap to log a recent one
- Run: live map, distance, time, pace and calories, with pause, auto-pause and a hold to finish.
  Then a summary with a time for each km and a card to share
- Body: your weight as a 7-day average line, BMI with Indian or WHO bands and other weights to try,
  and a weight log (one entry per day)
- Progress: weeks and months of steps, running, calories, protein, fibre and water, how each
  compares with the stretch before, and personal bests
- Home screen widget: the blob, steps, food, water and streak, without opening the app
- Settings: edit any answer, daily goals, protein and fibre, street map, permissions, delete all data

## How steps are counted

No watch is needed. Taal picks the best source the phone has:

1. **Android 14 or newer:** Health Connect counts the phone's own steps. If a watch or another app
   also writes steps there, Health Connect removes the overlap. Counting starts when steps are
   first allowed.
2. **Older phones:** the phone's step sensor. It counts since the last restart, so if the app is not
   opened for a while, steps that crossed midnight are shared between the days by time.

Android 8 is the oldest version supported. Steps on iPhone are not built yet.

## How a run is measured

1. The phone gives a GPS reading every second. Readings worse than 25 m, or that would need more
   than 10 m/s, are dropped.
2. A Kalman filter (`src/logic/smooth.ts`) takes out the side-to-side wobble. Without it, adding up
   the wobble made a simulated walk about 10% too long.
3. A move counts once it is over 3 m, or half the reading's uncertainty if that is more.
4. Each counted point is written to the database before the next reading arrives. If the app is
   killed, it offers the run back the next time it opens.
5. Under 0.5 m/s for 10 seconds pauses the clock. Moving again restarts it.

In simulation this stays within 5% on an ordinary signal and drifts to around 10% on a poor one.
Real phones and streets still have to confirm that.

Tracking uses `expo-location/next`, which is in beta in SDK 58. It hands readings straight to the
app while a notification keeps it running. The older `startLocationUpdatesAsync` sends each one
through Android's job queue, which can hold them back and drops the oldest when it fills up. Read
the changelog before upgrading Expo.

## How averages work

- **Weight:** each point is the mean of the weigh-ins in the 7 days up to it, because water and food
  move weight every day.
- **Everything else:** days with nothing logged are left out, never counted as zero. So is today,
  until it is over.
- **Comparisons** use the average day, or total distance for runs, and need 3 days on each side.
  Anything within 3% reads as "about the same".
- **Fastest km** is the best full km in a run's own list, so it always matches the run page.
- The calorie line is the target of a day without activity. The real one rose on active days.

## Where food numbers come from

The list is in `src/data/foods.ts`. Every food carries its source, the app shows it, and each logged
entry keeps a copy.

| Source | Used for | Licence |
|---|---|---|
| [USDA FoodData Central](https://fdc.nal.usda.gov) (SR Legacy, FNDDS 2021-2023) | Almost everything, including dal, idli, dosa, sambar and biryani | Public domain (CC0) |
| [UK CoFID 2021](https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid) | Paneer. USDA's entry has 22 g of carbs, which real paneer doesn't | Open Government Licence v3.0 |
| A simple recipe, with USDA numbers for each part | 16 home dishes USDA lacks or makes differently, such as roti, poha, rajma and pakhala | |

- **IFCT 2017 is not used.** Its imprint doesn't allow storing it in a product without written
  permission from the National Institute of Nutrition, and this repository is public.
- The recipes are this app's own choice of amounts, not measurements. Each food page lists them.
- The paneer row was read from a page that quotes CoFID, not from the CoFID spreadsheet itself.
- Pieces use USDA's portion weights where it has them (roti 40 g, idli 38 g). A katori holds 150 ml.
  Other sizes are round everyday amounts, and grams always show.
- Not in the list because no open source was found: jalebi, gulab jamun, rasgulla, pav bhaji and
  many others. People can add their own from a packet.

## The home screen widget

Add it from Settings > Home screen widget, or hold an empty spot on the home screen, tap Widgets and
find Taal. It can be resized, and shows fewer lines when it is small.

- It updates at once when you log something, and by itself about every half hour.
- After midnight it starts the new day at zero, even if the app stays closed.
- Steps while the app is closed need Android 14 or newer and one more permission, which Settings
  offers. Without it, the widget says what time its steps are from.
- Tapping the calories opens Food. Tapping anything else opens the app.

It is drawn in Kotlin (`modules/taal-steps/.../widget`), not with `expo-widgets`: on Android that has
no timeline, so it couldn't start a new day or count steps with the app closed. The app still does
all the maths (`src/logic/widget.ts`) and hands over finished numbers.

## What uses the internet

Only street maps. They come from [OpenFreeMap](https://openfreemap.org), free and without a key.
Its servers can see which map area is asked for, never the route. Settings > Street map turns it
off, and runs work the same without it.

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
| Streak | A day counts when you reach steps or water. A day in progress never breaks it |
| Blob | Four equal goals: steps, water, protein and fibre. Calories are a guide, not a goal to fill |
| Over the calorie target | Said in the same calm words and colours as under it |
| Fibre a packet doesn't list | Shown as a dash and left out of the day's total |
| Water colour | Ice blue `#A8E4FF`, since the spec gives none |
| Trying a weight | Adults only, like the BMI bands. Nothing is saved |
| Fast weight loss | Above 1 kg a week over two weeks or more, a calm line suggests a doctor |
| Backups | Off, so health data is not copied to Google Drive |
| Map | MapLibre with OpenFreeMap instead of Google Maps, so no key is needed |
| Walking inside a run | Under 7.2 km/h uses the walking calorie rule |
| Steps in a run | The phone's count, or a minimum worked out from distance if that is higher |
| Very short runs | Under 50 m, the app asks whether to save |
| Share card | Shape of the route only. No map, no place names |

## Database

SQLite with versioned migrations. Each table arrives in the phase that uses it.

| Phase | Tables |
|---|---|
| 1 | `profile`, `settings`, `weight_log` |
| 2 | `daily_steps`, `water_log` |
| 3 | `runs`, `run_points` |
| 4 | `food_log` (with a source per entry), `my_foods`, `favourite_foods` |
| 5 | `fastest_km_ms` in `runs` |
| 6 | `reminders`, `badges` |
