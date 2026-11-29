# wankeyyMaster 🍆

A small React (Vite) toy. One giant brinjal fills the screen. There are no buttons or menus: you play with it by shaking your phone.

## How it works

1. **Open the site on your phone and tap the brinjal once.** Phones require one tap before a page can vibrate (Android) or read the motion sensor (iPhone).
2. **Shake the phone.** The brinjal wobbles along with you and the phone buzzes in short pulses.
3. **Keep shaking hard for 10 seconds.** A meter fills up, the brinjal swells, and the buzzes get longer.
4. **At 10 seconds it bursts.** The phone gives a big vibration and white liquid sprays out of the tip nonstop for as long as you keep shaking.
5. **Stop shaking.** The spray and the vibration stop and the meter drains back to zero. Start again whenever you like.

On a computer, wiggling the mouse fast over the page counts as shaking (there's no vibration there).

### Phone support

| | Shake detection | Vibration |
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
│   ├── App.jsx       # everything: shake detection, vibration, burst timer, spray
│   └── styles.css    # full-screen layout, meter bar
└── README.md
```

## Tuning

Change these at the top of `src/App.jsx`:

| Setting | Default | What it does |
|---|---|---|
| `SHAKE_SECONDS` | `10` | Seconds of hard shaking needed before it bursts |
| `HARD_THRESHOLD` | `0.55` | How hard counts as "hard" (0 to 1) |
| `STOP_GRACE_MS` | `700` | How long a pause can last before it counts as stopping |
