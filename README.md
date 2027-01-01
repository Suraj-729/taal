# Taal

A running and health app that keeps everything on your phone. Android first, built with Expo SDK 58.

## Get the APK

**With GitHub (nothing to install)**

1. Push this folder to a GitHub repository, on the `main` branch.
2. The "Android APK" action runs by itself. You can also start it from the Actions tab.
3. When it finishes, open **Releases > Taal preview** on your phone and download `taal.apk`.
4. Open the file. Android will ask you to allow installs from your browser the first time.

The APK is for 64-bit ARM phones, which is almost every current one. It is signed with a shared
test key that anyone can find, so it is for testing only. For an app you hand to others, use your own
release below.

**On your computer** (needs Node 22.13+ or 24, JDK 17 and Android Studio)

```
npm install
npx expo run:android                      # development build, reloads as you edit
npx expo run:android --variant release    # standalone app
```

## Your own release

A phone only accepts an update signed with the same key, so this key is yours to keep. Nobody can make
it again: keep the file and its password somewhere safe, and never put either in this repository.

1. Make the key once, on a computer with Java. It asks for a password and a few names:

   ```
   keytool -genkeypair -keystore taal-release.jks -alias taal -keyalg RSA -keysize 4096 -validity 10000
   ```

2. Turn it into text:

   ```
   base64 -w0 taal-release.jks > key.txt                                                              # Linux
   base64 -i taal-release.jks -o key.txt                                                              # Mac
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("$PWD\taal-release.jks")) | Set-Content key.txt   # Windows PowerShell
   ```

3. On GitHub, open Settings > Secrets and variables > Actions and add two secrets:
   `RELEASE_KEYSTORE` with the text in `key.txt`, and `RELEASE_PASSWORD` with the password. Then
   delete `key.txt`.
4. Open Actions > Release > Run workflow. It builds the version in `app.json` and publishes it under
   Releases. For the next one, raise `version` and `android.versionCode` first.

**Moving from the test APK to your release:** the keys differ, so Android won't update one with the
other. In Taal, open Settings > Save a copy. Then remove the test app, install the release, and pick
"I have a copy from before" on the first screen.

## Check the code

```
npm run check    # type-check, lint, tests
```

## What works now (Phases 1 to 6)

- Onboarding: eight questions, then location, steps and reminders, each explained first
- Today: the blob, steps, calories burned, water, streak, and what you ate against your targets
- Food: 135 everyday foods with search, favourites, your own foods, and one tap to log a recent one
- Food from a photo, off until you add your own OpenRouter key: an AI names the food and guesses the
  amount, and you check it before it is added
- After a meal: the sugar its carbs turn into, when that often peaks, and a question: how awake are
  you? After ten answers Taal says whether bigger meals make you sleepier
- Run: live map, distance, time, pace and calories, with pause, auto-pause and a hold to finish.
  Then a summary with a time for each km and a card to share: with or without a background, and with
  an emoji that runs your route
- Body: your weight as a 7-day average line, BMI with Indian or WHO bands and other weights to try,
  a weight log (one entry per day), and body fat as a range when you ask for it
- Cycle diary, off until you turn it on: bleeding and symptoms by day, and a range of dates for the
  next period that gets wider when cycles are irregular. Encrypted, and locked with your fingerprint or PIN
- A page for your doctor: one PDF with the parts you pick, to send, print or save
- Progress: weeks and months of steps, running, calories, protein, fibre and water, how each
  compares with the stretch before, personal bests, and 13 badges
- Reminders: seven kinds, each with its own switch, plus quiet hours
- A copy of your data: one file to save, send, and bring back on another phone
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

## How reminders work

- They are made on the phone. Each time something changes, the app plans the next 7 days and hands
  that list to Android (`src/logic/reminders.ts`). After a week without opening Taal there are none left.
- At most 4 a day, never in quiet hours, and each one goes away when its goal is done, also from the
  list of notifications.
- Days ahead only get reminders that are true without knowing the day: a meal, water, tomorrow's streak
  and Sunday's recap. Steps and protein are only for today.
- Taal can't see steps while it is closed, so the steps reminder says "or less if you moved since".
- Android may bring one some minutes late. Exact alarms need a permission meant for clocks and
  calendars, so Taal doesn't ask for it. Some phones also stop alarms of apps they put to sleep; if
  none arrive, allow background use for Taal in the phone's battery settings.

## The copy of your data

Settings > Save a copy writes one JSON file to Downloads/Taal (Android 10 or newer). Send a copy opens
the share sheet. It holds every table except the phone's own step reading and the reminder plan, and it
isn't locked: anyone with the file can read it. Bringing one back replaces everything in the app, or
changes nothing if any part of the file is wrong (`src/db/backup.ts`).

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

## After a meal

Taal can't measure blood sugar or insulin, and it says so. What it shows is worked out from food
you logged (`src/logic/meal.ts`, `src/logic/bodyFat.ts`):

- **A meal** is everything logged within an hour of each other, from 150 kcal up.
- **Sugar** is the carbs without the fibre, because digestion turns carbs into sugar.
- **Per kg, not counting fat** divides that by your weight without its fat.
- **The time** runs from 32 to 78 minutes after eating. For 80 in 100 meals the peak came in that
  stretch, in [36 healthy young adults with a sensor](https://pmc.ncbi.nlm.nih.gov/articles/PMC10973852).
- **The 4 g in your blood** is for 70 kg, from [Wasserman 2009](https://pmc.ncbi.nlm.nih.gov/articles/PMC2636990/),
  scaled to your weight.
- **Your pattern** splits your answers of the last 90 days into bigger and smaller meals. It speaks
  of a difference only when chance alone would give one this large less than 5 times in 100
  (Fisher's exact test). Studies don't agree on what makes people sleepy after eating, so Taal goes
  by your own answers and doesn't name a cause.
- **Body fat** comes from weight, height, age and sex, with equation 1 of
  [Kulkarni 2013](https://pmc.ncbi.nlm.nih.gov/articles/PMC3798815/) (CC BY 3.0), made from scans of
  2,220 adults in India. The range is the paper's limits of agreement, about 4 kg each way. The paper
  doesn't say whether it counts bone as lean, so bone may be part of the number.

All of this is for adults. Body fat also stays away below a BMI of 18.5. The card never tells anyone
to skip food: for people who take insulin or some tablets, that can be dangerous.

## The cycle diary

Made for any cycle, steady or not. Everything about dates is in `src/logic/cycle.ts`.

- **Day 1** is the first day of bleeding. Spotting doesn't count. Bleeding again after more than ten
  days without any begins a new cycle.
- **The range** needs three finished cycles and uses the last twelve. Cycle lengths are treated as
  log-normal with an unknown middle and spread, which gives a Student's t distribution, and days that
  already passed are ruled out. It starts from [612,613 cycles](https://pmc.ncbi.nlm.nih.gov/articles/PMC6710244/)
  (29.3 days, varying by 2.6), with the weight of only half a cycle, so a person's own count soon.
- **How often it is right:** in simulation 75 to 98 times in 100, for bodies from steady to very
  irregular. When cycles are all over the place Taal mostly says it can't tell. If it does give
  dates then, they are right only about 6 times in 10.
- **It gives no dates** when the range would be wider than 45 days, or after 90 days without a period.
  Then it suggests a doctor, as the
  [2023 international guideline](https://pmc.ncbi.nlm.nih.gov/articles/PMC10505534/) and the
  [NHS](https://www.nhs.uk/conditions/periods/) do.
- **It says nothing about fertile days.** It isn't a way to avoid or plan a pregnancy.

**Who can read it.** Each month is sealed with AES-256-GCM before it reaches the database. The key is in
Android's key store and never leaves the phone. The lock asks for a fingerprint, a face or the phone's
PIN each time the diary opens. Without a screen lock on the phone there is nothing to ask for, so it
opens. While it is open, screenshots and the list of recent apps stay blank. It is never in a reminder
or the widget. A copy of your data leaves it out unless you put it in, and then it can be read by
anyone who has the file. Somebody who can unlock your phone can open the diary too.

**The page for a doctor** (`src/logic/doctor.ts`) holds what was written down and nothing about what it
might mean. Weight is off until you add it.

Taal names no disease here on purpose. Under India's medical device rules, an app meant to monitor or
manage a disease can count as a medical device. Ask a doctor and CDSCO before describing it that way.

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

Two things, and both can be off:

- **Street maps.** They come from [OpenFreeMap](https://openfreemap.org), free and without a key.
  Its servers can see which map area is asked for, never the route. Settings > Street map turns it
  off, and runs work the same without it.
- **Food photos.** Off until you add a key, and then only when you take or pick a photo. See below.

## Food from a photo

1. Make a free account on [OpenRouter](https://openrouter.ai) and create a key under Settings > Keys.
2. In Taal, open Food > Photo, paste the key and save. Never put a key in this repository.

What happens to a photo (`src/services/foodPhoto.ts`, `src/logic/photoFood.ts`):

- Taal makes a small new JPEG from it, which leaves out the place and time a camera stores in the file.
  Only that picture and a fixed question go to OpenRouter. Nothing about you does.
- The free model is NVIDIA Nemotron 3.5 Super VL, with Nemotron 3 Nano Omni as a spare. NVIDIA keeps
  what the free models get and uses it to improve its products. The model can be changed in
  Settings > Photo AI. A paid one usually has better privacy terms and costs money on your account.
- OpenRouter limits free models to 20 requests a minute and 50 a day, or 1,000 a day after buying
  10 dollars of credit (checked on 1 January 2027).
- The AI picks from Taal's own food list where it can. Then calories, protein and the rest come from
  that list, and only the amount is a guess. For other dishes it guesses the numbers too, and the app
  says so. Numbers that can't be right are thrown out (`readAnswer`).
- Nothing is saved until you tap Add. The photo is deleted from Taal when you leave the screen.
- The key sits in Android's key store, outside the database. It isn't in a copy of your data, and
  deleting all data removes it.

A photo can't show oil, ghee or the depth of a bowl, so treat the amounts as a start, not a measure.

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
| After a meal | Sugar in grams, a time and your own pattern. No number for blood sugar or insulin, because a phone can't measure them |
| Question after lunch | Off until you ask for it, once a day, and it counts towards the 4 |
| Lock | Your phone's own, for the diary only. Taal keeps no PIN of its own that could be forgotten |
| Cycle diary in a copy | Asked each time, left out otherwise |
| Backups | Off, so health data is not copied to Google Drive |
| Map | MapLibre with OpenFreeMap instead of Google Maps, so no key is needed |
| Walking inside a run | Under 7.2 km/h uses the walking calorie rule |
| Steps in a run | The phone's count, or a minimum worked out from distance if that is higher |
| Very short runs | Under 50 m, the app asks whether to save |
| Share card | Shape of the route only. No map, no place names |
| Emoji on the card | The phone's own, so it looks like the ones in your chats. It stands at the finish and faces the way you were going |
| Badges | For moving, drinking, logging and streaks. None for weight or for eating less. Once earned they stay |
| Camera | Asked for when you first tap Take a photo. Before Android 10 it needs a storage permission, so those phones can only pick from the gallery |
| Saving to the gallery | Android 10 or newer, where it needs no permission. Older phones can still share |

## Database

SQLite with versioned migrations. Each table arrives in the phase that uses it.

| Phase | Tables |
|---|---|
| 1 | `profile`, `settings`, `weight_log` |
| 2 | `daily_steps`, `water_log` |
| 3 | `runs`, `run_points` |
| 4 | `food_log` (with a source per entry), `my_foods`, `favourite_foods` |
| 5 | `fastest_km_ms` in `runs` |
| 6 | `reminders`, `reminder_plan`, `badges`; quiet hours and the card's look in `settings` |
| 0.8.0 | `meal_notes` |
| 0.9.0 | `private_log` (sealed); `cycle_diary` and `cycle_lock` in `settings` |
