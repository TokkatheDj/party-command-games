# Amigo Arcade games

Game files for https://amigo-arcade.vercel.app that are too big to paste into a deploy.
The Arcade's games/<name>.html is a small loader that fetches the file from here
(GitHub Pages sends Access-Control-Allow-Origin: *). Same games, same public audience.

- squad-leader.html - Squad Leader, by Massey M. (from the desktop AppVerse,
  Shooting Games/2026-10-17-space-shooter-squad-leader.html, updated 4 Nov 2026)
  14 Dec 2026: the Rogue (Cards) button is off the menu; its slot is now EASY / NORMAL / HARD (7/5/4 hull,
  enemy toughness x0.7/x1/x1.35, fire rate x0.7/x1/x1.25, bullet speed x0.8/x1/x1.15; NORMAL = the old game).
  Each difficulty keeps its own best (NORMAL keeps the old keys). The desktop AppVerse copy does not have this yet.
- squad-leader-frontier.html - Squad Leader: Frontier, by Massey M. (from the desktop AppVerse,
  Shooting Games/2026-11-02-squad-leader-frontier-rpg.html, updated 6 Nov 2026: two-player co-pilot; P2 from a second device works only
  inside AppVerse at home, through its relay, so here the button stays hidden)
  29 Nov 2026: during a boss quest, 20 s at the base brings that boss to attack the base (turrets help; the lair still works).
  Built from the private squad-frontier source (commit 9bdf790); test35 + the full suite pass.
  6 Dec 2026: Story-mode polish by Gemini 4 (checked and fixed by Claude): next-level previews and blocked-spot reasons in the
  build bar, skill previews and a two-tap skill reset, gear and ship comparisons, Equip Best, two-tap salvage for Rare+, Trade
  restock (10 crystal), Dash (keyboard Q/F, DASH button, controller A), Overcharge shots and kill combos. Controller: A dashes,
  X is the laser, LT is the shield. The touch joystick lets go when no finger is down (a lost finger-lift had it stuck).
  This copy is now ahead of the private squad-frontier source and the desktop AppVerse copy.
  6 Dec 2026, later (Surface): Amigo talks is picked on the rank screen. Reflect window 130 ms (Cadet 160 ms), never
  more than 300 ms with upgrades. Shield heat: every raise costs a little energy and adds heat, so tapping faster than about
  twice a second shrinks the window and weakens the bounce (TOO FAST!); a tap that bounces nothing locks the shield for
  0.7 s, longer for each miss in a row. In bot fights, mashing now loses to the Mirror King and the Omega Core while timed
  reflects win; a heavily over-levelled ship can still scrape past an early boss. Gear: show or hide each part, and a
  two-tap Sell all for the parts shown. Story only: after the five bosses the Omega Core attacks the base; beating it wakes
  ten new bosses (two in every zone, levels 16-34) with three challenges between them (Mirror Master, Combo Ace, Nest
  Breaker). That chain is kept apart from the saved quest numbers, so every save keeps its place and gets it once the
  five are beaten. Rogue is unchanged.
  7 Dec 2026 (desktop, Lance's picks): Amigo talks by default on Cadet only again; the rank-screen button reads
  "Amigo talks: Cadet only", and a tap cycles ON (every rank) / OFF / back, remembered. The button has no emoji.
  The softer hit, drone-lost and game-over sounds stay. The private source and the desktop AppVerse copy match this file.
- jungle-jumpers.html - Jungle Jumpers: Monkey Mango Dash (Amigo App Builder, 24 Nov 2026). Changes: after a fall the
  monkey comes back on the last platform it stood on, clear of spikes; the green snakes walk back and forth and can be stomped.
  14 Dec 2026: 7 new levels (10 in all: River Run, Treetop Climb, Long Leaps, Stepping Stones, Spike Garden, Snake Valley,
  Mango King); every jump was checked with the game's own physics. Game Over's TRY AGAIN now replays the same level.
- robo-beat-galaxy.html - Robo-Beat Galaxy, a robot-band beat maker (Amigo App Builder, 24 Nov 2026), unchanged.
- deep-sea-dive-quiz.html - Deep Sea Dive Quiz, 10 ocean questions (Amigo App Builder, 24 Nov 2026). Blue whale fact
  corrected to about 30 m (2.5 school buses). 27 Nov 2026: a double-tap on START or PLAY AGAIN no longer
  answers question 1 (a guard ignores the second tap when the button under the finger has changed).
- covers/ - Arcade cover art for the three games above and Mini Golf: gameplay screenshots with Adobe contrast +15, vibrance +25, 480px WebP.
  28 Nov 2026: covers for Reef Rescue, Comet Courier and Star Catcher VR too (same look: contrast x1.15, saturation x1.25, 480px WebP, made with PIL).
- On the Arcade home page since 24 Nov 2026: adobe-test/marble-maze-3d-modes.html (the Marble Maze 3D card now opens the six-mode
  version) and adobe-test/mini-golf.html (its own Mini Golf card). Both stay on the test page too.
- adobe-test/ - four test games made with Adobe Stock art and Adobe Fonts (23 Nov 2026). 28 Nov 2026: Reef Rescue,
  Comet Courier and Star Catcher VR got play-through fixes (an end-screen button ignores taps for 0.7 s after it
  appears, so a tap meant for the game can't skip the score; Comet Courier's restart and crashes take back that
  level's star points, so stars can't be farmed; held buttons are let go) and are going onto the Arcade home page
  (a games/<name>.html loader + a games.js line, Vercel deploy). They stay on the test page too. The Arcade's test/<name>.html loaders fetch them from here.
  - reef-rescue.html - Basic (Amigo Build rules): catch game; Adobe Stock 478346529 vectorized to SVG
  - comet-courier.html - Advanced (Amigo Build rules): gravity flying; Adobe Stock 541053342, background removed
  - marble-maze-3d.html - 3D (three.js from jsDelivr): Adobe Stock 320483183 board texture, Adobe font Yerk
  - star-catcher-vr.html - VR (A-Frame from jsDelivr): Adobe Stock 919344524 360 sky, Adobe font Strelka
  - img/ - the two Stock images, as WebP. The Adobe font kit only allows amigo-arcade.vercel.app.
