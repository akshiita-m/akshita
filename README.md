# Plant Doctor AR

A browser-based AR activity. Students point a phone at the Plant Doctor card and watch a farm robot notice a drooping plant, test the soil, and decide what to do. They answer a question at each step before the robot acts. The soil readings are random on every run, so a replay gives new values to reason about.

## Files

Keep this folder structure exactly; the files find each other by these paths.

```
plant-doctor/
  index.html         the page: start screen, question panel, 3D scene
  config.js          the Google Sheet link (empty = answers stay on the phone)
  sw.js              saves the app on the phone so it works without internet
  lib/               A-Frame and MindAR, stored here so no internet is needed
  fonts/             Noto Sans (English, Hindi, Punjabi) and Roboto Mono
  google-sheet/      Code.gs, the free Google Apps Script that collects answers
  style.css          colours, fonts and layout of the panel
  app.js             the logic: random readings, the five stages, answer checking, the finale
  assets/
    marker.png       the Plant Doctor card. Print it (best), or show it on another screen
    marker.mind      the card compiled for MindAR (tracking data)
    photo-texture.jpg, height.png       the photo and its height map, which raise the photo into 3D
    plant-a.png, plant-b.png, plant-sick.png, plant-sick-healed.png   real plants cut out of the photo
  make3d.py          rebuilds the height map and cut-out plants from marker.png (Python, needs numpy and Pillow)
  README.md          this file
```

Yes, this is the whole app. There is no server, database or app store. That is a strength: it is free and runs on any phone with a browser.

## Run it on your laptop

The camera only works on `localhost` or an `https://` page.

1. Open a terminal in the `plant-doctor` folder.
2. Run `python -m http.server 8000`.
3. In Chrome, open `http://localhost:8000`, press **Start** and allow the camera.
4. Open `assets/marker.png` on your phone (or print it) and hold it in front of the webcam.

After any change to a file, save it and refresh the browser.

## Run it on your phone

1. Create a public GitHub repository called `plant-doctor`.
2. Upload all the files, keeping the `assets` folder (drag the whole folder onto the upload page).
3. Settings > Pages > Source: "Deploy from a branch", branch `main`, folder `/ (root)`, Save.
4. After a minute or two, open `https://<your-username>.github.io/plant-doctor/` on your phone.
5. Print `marker.png` in portrait (A4 works well) and point the phone at it. Start almost straight above the card, wait until the robot appears, then tilt for a better 3D view.

## The marker card

`marker.png` and `marker.mind` are a pair. If you change the picture, you must recompile the `.mind` file (MindAR's online compiler: https://hiukim.github.io/mind-ar-js-doc/tools/compile), or the card will never be found.

The card is now a **real photo of a soybean field** (portrait, 1000 x 1334), as the professor suggested. On the phone the photo itself becomes 3D: the same picture is laid over the card and pushed up wherever there are leaves (`height.png`), so the crop rows stand out of the paper. Three real plants are cut out of the photo and stand up from where they grow; the middle one is the sick plant, shown yellow and drooping, and it stands up green again if the robot waters it. The robot starts at the bottom of the furrow to the right of the middle row and drives up to stop beside the sick plant. All positions are in `index.html`, and the sick plant and robot path are also at the top of `app.js` (`SICK_AT`, `ROBOT_START`, `ROBOT_STOP`). If you change the photo, run `python make3d.py` to rebuild the 3D layers (change the crop boxes in it to pick other plants), and update those numbers.

In simulated camera shots (4 sizes, 3 tilts, with and without blur) the photo was found in 23 of 24, against 20 of 24 for the previous field map card. The field map card is saved in `plant-doctor-previews/field-map-card/` if you ever want it back.

For reliable tracking:
- **Print it** on matte paper, at least A5 (A4 is better). A laptop or phone screen works, but its glare and moiré make it much harder.
- **Fill about half the screen** with the card, about 25 to 40 cm away. The whole card must be in view.
- **Tilt no more than about 45 degrees.** Past about 60 degrees it is not found at all.
- **Good, even light**, no shadow of the phone across the card. Hold still for 2 seconds.
- Keep the card in the **top half of the screen**: the question panel covers the bottom.

## How the code is organised

| File | Part | What it does |
| --- | --- | --- |
| `index.html` | `#intro` | Start screen |
| `index.html` | `#topbar`, `#panel` | Progress dots, question panel, sensor bars |
| `index.html` | `<a-entity id="target">` | The 3D objects on the card: the raised photo (`#relief`), soil patch, 3 cut-out plants, robot, reading label, water, flag |
| `app.js` | `newReadings()` | Picks a random moisture (8 to 30% when dry, 45 to 90% when wet) and pH (4.8 to 8.6) |
| `app.js` | `TEXT` | Every word students see, in English (`en`) and Hindi (`hi`). Fix a translation here |
| `app.js` | `stages` | The five stages: the correct answer and what moves in 3D |
| `app.js` | `render()` | Shows a stage and checks answers. Each first answer is saved in the browser under `plantDoctorAnswers`, with the language used |
| `index.html` | `[data-lang]` | The English / हिंदी / ਪੰਜਾਬੀ switch, on the start screen and in the top bar. The choice is remembered |
| `index.html` | `#finale` | The ending: a plain run summary |
| `app.js` | `showFinale()` | Shows what happened to the plant, the first-try score and what the student did |
| `style.css` | | Look of everything outside the 3D scene |

**Coordinates on the card:** `x` runs left to right, `y` runs up the card, `z` comes out of the card towards you. The card is 1 unit wide and 1.334 units tall, with (0, 0) at its centre.

## The five stages

Each question is at Bloom's apply, analyse or evaluate level (week 2 feedback). The full table and the thinking-process chart are in the "Plant Doctor: thinking process and higher-order questions" doc.

1. **Notice** (analyse): the robot drives to the drooping plant; its neighbours look healthy. *What does this tell the robot?* (Something about this plant or its soil is different.)
2. **Gather information** (evaluate): the probe goes in; moisture and pH appear as bars and above the robot. *A second reading 10 cm away disagrees. What should the robot do?* (Take a third reading, not trust one or average.)
3. **Predict** (apply): *How should the robot decide what to do?* (Compare moisture with the 35% line: water if below, flag if above.)
4. **See the decision** (evaluate): the robot waters the plant or plants a flag. *Plants often droop on hot afternoons and recover. Best change to the rule?* (Recheck next morning, flag only those still drooping.)
5. **Apply it elsewhere** (evaluate): *Moisture 70%, three plants side by side drooping. What should the robot do?* (Flag them: possible spreading disease.) Then replay with the opposite soil and new random readings.

## What I tested

I ran it in a headless Chrome with a simulated camera showing the card. The card was found, the robot and plants appeared on it, all five stages worked, random readings changed the correct answers, and answers were saved. Tracking on a real phone, in real light, still needs your test.

## Doc, the robot

The robot is called **Doc** (डॉक in Hindi). Doc asks each question in a speech bubble, in its own voice ("What should I do?"). Doc's face in the panel matches the 3D robot. It smiles and the 3D robot hops when an answer is right, and it looks puzzled when an answer is wrong. The face is drawn in `DOC_SVG` in `app.js`.

Sounds play when Doc finds the card, drives, reads the sensors, waters or flags the plant, and when an answer is right or wrong. They are made in the browser (Web Audio), so there are no sound files. The speaker button in the top bar turns sound off, and the phone remembers the choice. Change a sound in `sfx` in `app.js`.

## The ending

After stage 5, **See summary** opens a plain run summary: what happened to the sick plant (watered, or flagged for the farmer), how many questions were right on the first try, and the three things the student did. If the soil was dry, the watered plant stands up again on the card. **Try again** starts a new run with the opposite soil and new random readings.

## Languages and voice

The switch is **English | हिंदी | ਪੰਜਾਬੀ** on the start screen and **EN | हि | ਪੰ** in the top bar. All words are in `TEXT` in `app.js` (`en`, `hi`, `pa`). The Hindi was rewritten (12 Nov) in plain spoken Hindi with NCERT science words; the Punjabi is new. **Both still need a native speaker to check them** with a Class 6 to 8 student in mind.

**Doc reads aloud** each step, question and hint, using the phone's own text-to-speech (free, no sound files). The person-with-sound-waves button in the top bar turns it off; tapping Doc's speech bubble repeats the question. Most Android phones with Google's speech engine have English (India) and Hindi voices; Punjabi depends on the phone. If a phone has no voice for the chosen language, the button shows as off and a short note says so.

## Wrong answers and what they tell us

Every wrong option is tagged with the misunderstanding it shows (`MISTAKES` in `app.js`), for example "Uses pH to decide about water" or "Assumes drooping always means thirst". A wrong answer now gets a **hint aimed at that idea** (in `hints` in `TEXT`) instead of a general "try again", and the summary lists those hints under "Something to think about". The same mistake code appears in more than one question (`droop-thirst` in questions 3 and 5), so you can see whether a student carries an idea into a new situation.

## In your own words, before and after (open question)

Right after Start, before Doc appears, the student is asked: "Before you meet Doc: how do you think a farm robot could decide whether to water a plant or put a flag for the farmer?" After question 5 they get the same idea again: "Explain to a friend: how does Doc decide whether to water a plant or put a flag?" There is no right answer. They can type, press **Speak** (the mic button; needs internet and Chrome on Android, otherwise it is hidden and the keyboard's own mic still works), or press Skip. The "before" question comes only on the first run after Start; "Try again" goes straight to Doc.

Saved as question 0 (before) and 6 (after), attempt 0, with the words in the `text` column, so they never count in the first-try score. The Results screen and the Sheet's Summary tab show each student's before and after answers side by side, ready to score 0 to 2 by hand.

## Works without internet

Everything the app needs is in the folder: A-Frame and MindAR in `lib/`, the fonts in `fonts/`. The label above the robot is drawn on a canvas, so it needs no internet font either. `sw.js` (a service worker) saves all files on the phone on the first visit with internet; the start screen then says "Saved on this phone: works without internet now". After that the page opens and runs with no signal, and answers wait on the phone until the internet is back. Open the link once on each phone while you still have Wi-Fi. If you change files and want phones to update at once, change `VERSION` in `sw.js`.

## Collect answers in a Google Sheet (free, about 10 minutes)

Every answer is saved on the phone. **Results on this phone (for teachers)** on the start screen shows, for each question, how many got it right first try and the most common misunderstandings, and can download everything as a CSV. To collect answers from all phones in one place:

1. Make a new Google Sheet. Extensions > Apps Script. Delete what is there and paste `google-sheet/Code.gs`. Save.
2. In the toolbar pick the function `setup` and press Run. Allow the permissions. This makes an **Answers** tab and a **Summary** tab.
3. Deploy > New deployment > type **Web app**. Execute as: **Me**. Who has access: **Anyone**. Deploy and copy the URL (ends in `/exec`).
4. Paste that URL into `config.js` and upload `config.js` to GitHub with the other files.

Each row is one answer: question, attempt number, the option picked, right or wrong, the mistake code, seconds taken, soil readings and language. No names are collected. If the phone is offline, answers wait and are sent when the internet comes back. To label a class, add a code to the link: `https://<you>.github.io/plant-doctor/?class=GSSS-Mohali-7B`.

## Week 3 tasks (about 2 hours): show the prototype

| # | Task | Time |
| --- | --- | --- |
| 1 | Upload the latest `index.html`, `style.css` and `app.js` to GitHub, and open the page on your phone | 20 min |
| 2 | Print the card (A4) and play through all five stages twice, once with dry soil and once with wet | 20 min |
| 3 | Practise a 3-minute demo: the problem, the five stages live on your phone, and how SoW will measure it | 40 min |
| 4 | Take 2 screenshots or a short screen recording as a backup in case the camera fails in the meeting | 20 min |
| 5 | Write down what your mentors say and send it to me | 20 min |

## Week 4 tasks (about 2 hours): Hindi and first users

| # | Task | Time |
| --- | --- | --- |
| 1 | Replace `index.html`, `style.css` and `app.js` in your GitHub repository with these. Wait a minute, then refresh the page on your phone | 15 min |
| 2 | Play through all five stages once in English and once in Hindi, on two different phones if you can | 30 min |
| 3 | Ask a Hindi speaker to read every Hindi screen and mark any word a Class 6 to 8 student might not know | 30 min |
| 4 | Show it to 2 or 3 people who have not seen it. Do not explain; watch where they get stuck | 30 min |
| 5 | Send me the list of problems and word changes | 15 min |

## If the 3D photo floats above the card

A-Frame lifts a displaced surface by half a unit unless told not to, which hides the plants and robot under the photo. Keep `displacementBias: 0` in the `#relief` material in `index.html`.
