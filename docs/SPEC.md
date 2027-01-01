Build a production-quality mobile health and running app. Working name: "Taal" (rhythm).

ROLE
Act as a senior React Native engineer and a motion-focused product designer. Build in phases. After each phase, run type-check, lint and tests, tell me what to check on my phone, then wait for my OK.

STACK
- Expo (latest stable SDK, 58 or newer), TypeScript strict, Expo Router
- Android first; keep the code iOS-ready
- Development build, not Expo Go, because native modules are needed
- Motion: Reanimated, Gesture Handler, Skia, expo-haptics
- GPS: the phone's built-in location through expo-location. No API key.
- Map: MapLibre React Native with free OpenStreetMap-based tiles (OpenFreeMap). No Google Maps key. If tiles don't load or there is no internet, keep tracking and draw the route line on a plain dark background.
- Steps: Health Connect. Do NOT use Google Fit APIs. Fall back to the phone's step sensor
- Data: expo-sqlite, offline-first, no login. State: Zustand
- Notifications: expo-notifications, local only
- Check each library's current docs before using it.

SCREENS
1. Onboarding: name, age, sex, height, weight, activity level, goal (lose / maintain / gain), veg or non-veg. One question per screen. Explain each permission before asking for it.
2. Home: today's steps, calories eaten and burned, protein, fibre, water, streak.
3. Run: live map, route line, distance, time, current and average pace, calories, pause / resume, hold to finish, then a summary with km splits and a shareable card: with or without a background, and with a running emoji to pick.
4. Food: search, recents, favourites, custom food, portion stepper. Show calories, protein, carbs, fat and fibre. Include common Indian foods (roti, rice, dal, paneer, egg, chicken, curd, poha, idli, dosa, chana, soya, whey).
   After a meal (added in 0.8.0): the sugar its carbs turn into, its size for this body, when blood sugar often peaks, and how awake the person is. Learns their own pattern. No number for blood sugar or insulin.
5. Body: BMI calculator with animated gauge, weight log, 7-day average trend line.
   Cycle diary (added in 0.9.0): bleeding and symptoms, a date range for irregular cycles, encrypted and locked. A page for the doctor as a PDF.
6. Progress: weekly and monthly charts, personal bests, badges.
7. Settings: goals, units, reminders, quiet hours, export data and bring it back, delete all data.
8. Home screen widget (added later): everything on Home at a glance, kept fresh while the app is closed.

LOGIC (pure functions with unit tests)
- BMI = kg / m². Default bands for Indian adults: under 18.5 underweight, 18.5-22.9 normal, 23-24.9 overweight, 25+ obese. Add a WHO bands toggle (25 / 30).
- BMR (Mifflin-St Jeor) = 10*kg + 6.25*cm - 5*age, then +5 male or -161 female.
- Daily burn = BMR * 1.2 + tracked activity. Never also apply a higher activity multiplier.
- Run calories = 1.0 * kg * km. Walk calories = 0.5 * kg * km. Steps taken during a recorded run must not be counted twice.
- Protein target: 0.83 g/kg baseline, 1.2 g/kg for regular runners, 1.6 g/kg for strength training. Editable.
- Fibre target: 15 g per 1000 kcal. Editable.
- Safety: never set calories below BMR, never target more than 0.5 kg loss per week, and offer no weight-loss goal if BMI is under 18.5 or age is under 18.
- Label calories as estimates. State that the app is not medical advice.
- Take food values from a named source: USDA FoodData Central first. IFCT 2017 needs written permission from NIN before it can be stored in an app. Store the source per item. Never invent values. Dishes an AI guessed from a photo are marked as guesses.

GPS RULES
- Start only when the user taps Start. Use a foreground service with a visible notification so tracking continues with the screen locked.
- Drop points with accuracy worse than 25 m or implied speed above 10 m/s. Ignore movement under 3 m.
- Auto-pause below 0.5 m/s for 10 s. Smooth pace over the last 20-30 s.
- Save every point to SQLite immediately so a crash never loses a run. Offer to recover an unfinished run on launch.
- Handle GPS off, permission denied, no internet and battery saver with clear messages.

NOTIFICATIONS
- Meal log, water, protein gap in the evening, step goal nearly done, streak at risk, weekly recap.
- Each has its own toggle and time. Maximum 4 per day. Quiet hours 22:00-07:00.
- Cancel a reminder if the task is already done.
- Friendly, short, a bit funny. Never shame food, weight or missed days.
- Tapping one opens the exact screen needed.

DESIGN: GEN Z, BOLD, NOT A TEMPLATE
- Dark base #0E0F12, off-white text #F4F1EA. One colour per metric everywhere: move lime #C8FF2E, food coral #FF5C4D, protein blue #5B8CFF, fibre mint #4FE0B0.
- Bricolage Grotesque for headings and huge numbers, Inter for body text.
- Signature element: a living Skia blob on Home. It is slow and flat in the morning, grows and pulses as goals fill, and bursts when all goals are done. Design it as an original character.
- Big numbers, chunky rounded shapes, one main action per screen, thumb-reachable controls.
- Avoid purple gradients, glass cards everywhere, stock icons in circles and generic dashboard grids.

MOTION
- Springs for anything touched (damping 15-18, stiffness 150-200). 150-250 ms for simple fades.
- Numbers roll, rings fill from their previous value, the food card flies into the calorie total, tabs morph, the route draws itself on the run summary.
- 3-2-1 run countdown with haptics. Light haptic on log, strong haptic on goal complete.
- Animate on the UI thread at 60 fps on a mid-range Android phone. Respect the system reduce-motion setting.
- Motion must explain a change. Nothing loops except the blob.

QUALITY
- Every screen needs loading, empty, error and permission-denied states.
- Text contrast 4.5:1, touch targets 48 dp, screen-reader labels, large-font support.
- Location and health data stay on the device. No analytics.
- Food photos are optional and off at first: with the person's own OpenRouter key, a photo goes to an AI that names the food and guesses the amount. Say plainly who gets the photo. Nothing else is sent, and nothing is saved before the person checks it. Adding by hand always works.
- No placeholder buttons, fake data or TODOs in finished phases.

PHASES
1. Setup, theme, navigation, database, onboarding, calculations with tests
2. Home, blob, steps from Health Connect
3. Run tracking with background GPS and summary
4. Food, protein and fibre
5. Body, BMI and progress charts
6. Notifications, badges, polish, release APK

DONE MEANS
- A 1 km walk with the screen locked records within about 5% of the real distance.
- Killing the app mid-run loses no saved points.
- All formula tests pass, and logging a recent food takes 3 taps or fewer.

Start by showing me the folder structure, database schema and a short Phase 1 plan. Then build Phase 1.