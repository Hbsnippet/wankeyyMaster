# wankeyyMaster 🍆

A small React (Vite) toy. One giant brinjal fills the screen. There are no buttons or menus: you play with it by moving your phone.

## How it works

1. **Open the site on your phone and tap the brinjal once.** Phones require one tap before a page can vibrate (Android) or read the motion sensor (iPhone).
2. **Move the phone firmly to start.** After that, normal motion keeps it going. The brinjal follows your phone's real movement (left-right, up-down, and forward-back, where it grows and shrinks): fast moves move it a lot, slow moves a little, and tiny moves not at all. The phone buzzes in short pulses. Swiping the screen with a finger does nothing; only the phone's own motion counts.
3. **Keep it moving for 10 seconds.** A meter fills up, the brinjal swells, and the buzzes get longer.
4. **At 10 seconds it bursts.** The phone gives a big vibration and milky, see-through liquid spurts out of the brinjal's tip in arcs, nonstop for as long as the phone keeps moving.
   The liquid follows gravity up and down: held upright it falls down the screen and pools at the bottom; turned upside down it flies straight up and off the screen.
5. **Hold the phone still.** The spray trails off, the vibration stops and the meter drains back to zero. Start again whenever you like.

On a computer, wiggling the mouse fast over the page stands in for phone motion (there's no vibration there).

### Rounds

Each burst stops by itself. After that you can go again, but every round needs longer and gives less:

| Round | Motion needed | Burst lasts | What comes out |
|---|---|---|---|
| 1 | 10 s | 4 s | White |
| 2 | 15 s | 3 s | White |
| 3 | 20 s | 2 s | White, weaker |
| 4 | 25 s | 1.5 s | A little red 🩸 |

After round 4 it's game over; tap to play again from round 1.

### Colours

Swipe left or right anywhere on the screen to change the brinjal: **Purple**, **Yellow**, **Black** and **Veiny** (realistic raised veins). Your choice is remembered on that device.

### Visitor stats

The site includes Vercel Web Analytics. To see visitors, countries, devices and where they came from, open the project on Vercel, go to the **Analytics** tab and press **Enable**. It counts from the moment it's enabled.

### If the motion sensor is blocked

Some browsers (like Brave) block motion sensors. A line under the meter shows whether the sensor is working. If it's blocked, it tells you how to allow it for your browser. You can also tap the brinjal again to use the **front camera** instead: when the phone moves, the camera picture changes, and that counts as motion. The camera image is never shown, saved or sent anywhere.

### Phone support

| | Motion detection | Vibration |
|---|---|---|
| Android (Chrome) | ✅ | ✅ |
| iPhone (Safari) | ✅ (needs HTTPS) | ❌ Apple doesn't let websites vibrate the phone |
| Desktop | Mouse wiggle | ❌ |

## Run it

```bash
npm install
npm run dev      # open the "Network" address on your phone (same Wi-Fi)
npm run build    # builds a static site into dist/
npm run preview  # serves the built site
```

The phone motion sensor only works over **HTTPS** (or localhost). To use it on a real phone, deploy `dist/` to any static host such as GitHub Pages, Netlify or Vercel.

## File structure

```
wankeyyMaster/
├── index.html        # page shell + 🍆 favicon
├── package.json      # React 18 + Vite
├── vite.config.js    # Vite + React plugin
├── src/
│   ├── main.jsx      # mounts <App /> into the page
│   ├── App.jsx       # motion detection, vibration, rounds, liquid spray
│   ├── Brinjal.jsx   # the brinjal drawing and its colour skins
│   └── styles.css    # full-screen layout, meter bar
└── README.md
```

## Tuning

Change these at the top of `src/App.jsx`:

| Setting | Default | What it does |
|---|---|---|
| `ROUNDS` | see above | Motion needed, burst length and strength for each round |
| `START_THRESHOLD` | `0.6` | How firm a move is needed to start the timer (0 to 1) |
| `KEEP_THRESHOLD` | `0.38` | How much motion keeps the timer going once started (0 to 1) |
| `DEADZONE` | `1.5` | Movement (m/s²) ignored, so tiny moves don't move the brinjal |
| `STOP_GRACE_MS` | `350` | How long the phone can be still before it counts as stopping |
| `DRAIN_SECONDS` | `0.4` | How fast the bar empties after you stop |
