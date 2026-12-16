# wankeyyMaster 🍆

A small React (Vite) toy. One giant brinjal fills the screen. There are no buttons or menus: you play with it by moving your phone.

## How it works

1. **Open the site on your phone and tap the brinjal once.** Phones require one tap before a page can vibrate (Android) or read the motion sensor (iPhone).
2. **Move the phone firmly to start.** After that, normal motion keeps it going. The brinjal follows your phone's real movement (left-right, up-down, and forward-back, where it grows and shrinks): fast moves move it a lot, slow moves a little, and tiny moves not at all. The phone buzzes in short pulses. Swiping the screen with a finger does nothing; only the phone's own motion counts.
3. **Keep it moving for 10 seconds.** A meter fills up, the brinjal swells, and the buzzes get longer.
4. **At 10 seconds it bursts.** The phone gives a big vibration and milky, see-through liquid spurts out of the brinjal's tip in arcs, nonstop for as long as the phone keeps moving.
   The liquid always falls down the screen and pools at the bottom, whichever way you hold the phone.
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

### It gets tired

Round 1 it stands up firm. After each round it goes a bit more limp: the body droops over to the side, the colour fades, the shine goes and wrinkles appear. By the blood round it's hanging over, old and saggy. The spray always comes out of the drooping tip. Tap to play again and it perks back up.

### Skins

Tap a dot at the top, or swipe left or right anywhere on the screen, to change it. Your choice is remembered on that device.

- **Veiny**, in six colours: **Purple**, **Brown**, **Pink**, **Tan**, **Black** and **Blue**. Each has raised, realistic veins tinted to suit the skin tone.
**Locked until 10 rounds:** Rainbow Glitter, Rose, Purple Rose and Wand show a padlock until you've finished 10 rounds (counted on that phone, or on your leaderboard account, whichever is more). The line under the dots says how many rounds are left.

- **Rainbow Glitter ✨**: a veiny brinjal with flowing rainbow colours, a holographic sheen and twinkling sparkles in the skin. When it bursts, a shower of glitter in every colour sprays out with the liquid, flutters down and keeps sparkling where it lands.
- **Rose** and **Purple Rose**: a rose-bud toy with flared petals, a tongue on top, glowing buttons, a gold collar and a curly stem.
- **Wand**: a pink massage wand with a round head, grip ribs, buttons and a gold end cap.

The veiny brinjals droop and age through the 4 rounds and spray from the tip.

The toys (Rose, Purple Rose, Wand) never droop or tire: every round is 10 seconds of motion, with no limit on rounds. They gush clear water in a heavy, uneven flow with sudden surges and splashes. Each toy round counts as one round on the leaderboard.

### Sharing and challenges

The pink share button at the top opens a share sheet: the phone's own share menu, **X**, **WhatsApp**, **Telegram**, **Facebook**, **Reddit** or copy link. After you finish a round a **Challenge a friend** button appears. It shares a link like `wankerrr.vercel.app/?c=YourName&r=3`, and whoever opens it sees "YourName challenged you: last 3 rounds!". Once they beat it, it says so and offers to send it back.

Links show a preview card (picture, title and description) in WhatsApp, X, Telegram, Facebook and Discord. The picture is [`public/og.png`](public/og.png) (1200 × 630). Apps cache previews, so after changing it, X's and Facebook's card checkers can refresh them.

### Sound

All sounds are made live in the browser with the Web Audio API (no sound files):

- **Shaking:** a soft, quiet squish that only comes in when you shake hard.
- **Bursting:** a soft, gloopy "doo-whaa" glug on every spurt with little bubbles in between. The blood round sounds lower and thinner.
- **Landing:** soft, low plops as drops hit the bottom of the screen.

The round speaker button at the top right mutes and unmutes. The choice is remembered on that device. Phones only play sound after the first tap, and an iPhone on silent mode stays silent.

### Leaderboard

Players log in (Google, and optionally X), pick a name, and every round they finish adds to their score. The leaderboard has two tabs: **This week** (rounds finished since Monday midnight, India time; it starts fresh every week by itself) and **All time**. Only the chosen name is shown, never an email.

The database refuses rounds that arrive faster than the game allows, so scores can't be pumped by calling the API in a loop. Nobody can edit scores directly.

The leaderboard button only appears once it's set up. Setup takes about 15 minutes:

1. **Create a Supabase project.** Sign up at [supabase.com](https://supabase.com) and create a new project (the free plan is fine).
2. **Create the leaderboard tables.** In the project, open **SQL Editor**, paste the whole of [`supabase/schema.sql`](supabase/schema.sql), and press **Run**.
3. **Turn on Google login.**
   - In Supabase, open **Authentication → Sign In / Providers → Google** and copy the **Callback URL** shown there.
   - In [Google Cloud Console](https://console.cloud.google.com/apis/credentials), create an **OAuth client ID** of type **Web application**. Paste the callback URL under **Authorized redirect URIs**.
   - Copy the **Client ID** and **Client secret** back into the Supabase Google provider and enable it.
4. **Optional: X login.** Create an app at [developer.x.com](https://developer.x.com) with the same callback URL, then enable **Twitter** in Supabase with its API key and secret.
5. **Allow your site.** In Supabase, open **Authentication → URL Configuration**. Set **Site URL** to `https://wankerrr.vercel.app` and add `https://wankerrr.vercel.app/**` under **Redirect URLs**.
6. **Connect the site.** In Supabase **Project Settings → API**, copy the **Project URL** and the **anon public** key. In Vercel, open **Project → Settings → Environment Variables** and add:

   | Name | Value |
   |---|---|
   | `VITE_SUPABASE_URL` | the Project URL |
   | `VITE_SUPABASE_ANON_KEY` | the anon public key |
   | `VITE_AUTH_PROVIDERS` | `google`, or `google,twitter` if you set up X |

   Then redeploy (Deployments → ⋯ → Redeploy).

The anon key is meant to be public; the rules in `schema.sql` are what protect the data. Never put the `service_role` key in Vercel.

**Updating an existing setup:** when `schema.sql` changes (for example, the weekly board), paste the whole file into the Supabase SQL Editor again and press **Run**. It keeps everyone's scores. Until it's run, the site just shows the all-time board.

To try the leaderboard locally without Supabase: `VITE_LEADERBOARD_DEMO=1 npm run dev` (uses made-up players, stored in your browser).

**Staying logged in:** the login is saved in the browser and renews itself. The browser also remembers which Google account was used (on that device only), so the next login skips Google's account picker. If the site is opened inside the X, Instagram or Facebook app, the login sheet suggests opening it in the phone's normal browser, because those app browsers forget logins when closed and Google often blocks sign-in there.

### Visitor stats

The site includes Vercel Web Analytics. To see visitors, countries, devices and where they came from, open the project on Vercel, go to the **Analytics** tab and press **Enable**. It counts from the moment it's enabled.

### If the motion sensor is blocked

Some browsers (like Brave) block motion sensors. A line under the meter shows whether the sensor is working. If it's blocked, it tells you how to allow it for your browser. The site never asks for the camera or microphone. On a computer, wiggle the mouse fast instead.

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
├── public/
│   ├── privacy.html  # privacy policy (needed for Google login)
│   └── terms.html    # terms of use
├── src/
│   ├── main.jsx      # mounts <App /> into the page
│   ├── App.jsx       # motion detection, vibration, rounds, liquid spray
│   ├── Brinjal.jsx   # the drawings (brinjal, rose, wand) and their skins
│   ├── styles.css    # notebook doodle look, layout, meter bar
│   ├── ui/           # leaderboard sheet, hand-drawn icons
│   └── lib/
│       ├── sound.js          # slosh, squirt and drip sounds (made live, no files)
│       ├── backend.js        # picks Supabase or the demo leaderboard
│       ├── supabaseBackend.js
│       └── demoBackend.js
├── supabase/
│   └── schema.sql    # leaderboard tables and rules, run once in Supabase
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
