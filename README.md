# wankeyyMaster 🍆

A small React (Vite) toy. One giant brinjal fills the screen. There are no buttons or menus: you play with it by moving your phone.

## How it works

1. **Open the site on your phone and tap the brinjal once.** Phones require one tap before a page can vibrate (Android) or read the motion sensor (iPhone).
2. **Move the phone.** A proper back-and-forth motion is needed; tiny bumps and small tilts are ignored. The brinjal wobbles along with you and the phone buzzes in short pulses. Swiping the screen with a finger does nothing; only the phone's own motion counts.
3. **Keep it moving for 10 seconds.** A meter fills up, the brinjal swells, and the buzzes get longer.
4. **At 10 seconds it bursts.** The phone gives a big vibration and milky, see-through liquid spurts out of the brinjal's tip in arcs, nonstop for as long as the phone keeps moving.
5. **Hold the phone still.** The spray trails off, the vibration stops and the meter drains back to zero. Start again whenever you like.

On a computer, wiggling the mouse fast over the page stands in for phone motion (there's no vibration there).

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
│   ├── App.jsx       # everything: motion detection, vibration, burst timer, spray
│   └── styles.css    # full-screen layout, meter bar
└── README.md
```

## Tuning

Change these at the top of `src/App.jsx`:

| Setting | Default | What it does |
|---|---|---|
| `SHAKE_SECONDS` | `10` | Seconds of motion needed before it bursts |
| `HARD_THRESHOLD` | `0.4` | How much motion counts (0 to 1). Lower means gentler motion is enough |
| `STOP_GRACE_MS` | `900` | How long the phone can be still before it counts as stopping |
