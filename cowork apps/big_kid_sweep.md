# Big-kid sweep of the older Arcade kids games

Started 17 Dec 2026. The owner's rule: every kids game ends with a big-kid level (ages 9-11) that is a
real challenge, and its Hint nudges the thinking instead of giving the move. `big_kid_check.js`
enforces it and the nightly gate (`new_app_check.py`) blocks a kids game that fails, so an older
game without a big-kid level can't get any fix onto the Arcade until it has one.

On 17 Dec, 42 of the 78 kids games on the Arcade had no big-kid level (all made June-October,
before the rule). Finish line: all 78 pass `big_kid_check.js`.
(The `s/#.*//` strips the Carnival's seven `#game=` deep links - without it the check crashes on a file name with `#` in it.)

17 Dec 14:35 recount: 68 of 78 pass (10 of them exempt toys). Left: the 9 action games and Candy Math (ask the owner first).

Check the whole Arcade (from `cowork apps`):

```
grep -o "src: 'kids_apps/[^']*'" ../index.html | sed "s/src: '//;s/'//;s/#.*//" | sort -u > /tmp/k.txt
node big_kid_check.js $(cat /tmp/k.txt)
```

## Creative toys - exempt (10, done 17 Dec)

Nothing to win or solve, so a big-kid level makes no sense. Each says
`No big-kid level: <reason>` in its CONCEPT line, and the check reports that reason.
Only add that marker to a toy a person has reviewed; never to a game with a goal.

- Monster Maker Lab, Monster Maker Lab 3D, Make-It Lab - dress-up / builder toys
- Cartoon Coach - voice-led movement games played with the body
- Songbox Studio - music-making studio
- Splashy Bubbles - water physics toybox. Its source is on the DESKTOP
  (`D:\Documents\Claude Local\splashy-bubbles`); add the same CONCEPT marker there before the next
  `npm run build:single`, or the rebuild drops it.
- Bounce Beat - metronome tool
- Sticker Scene Studio - decorating toy (its stars reward decorating)
- Sparkle Kaleido - symmetry doodle toy
- Carl's Sandcastle - sandbox building toy

## Thinking and learning games - need a real big-kid level (23)

Puzzle games first (the owner's favourites are Juno / Dilly / Hazel-style thinking puzzles):

- [x] Donut Tower - 17 Dec: Big kids button deals a mixed-up 5-donut tower; par = true fewest moves (BFS), limit par + 3, Undo doesn't give moves back, nudge hint
- [x] Lantern Lights - 17 Dec: levels 7-8 (5x5, 6x6), tap limit = true fewest taps + 2, nudge hint; also fixed lanterns hidden under the buttons on small and sideways phones
- [x] Critter Cubbies - 17 Dec: Big kids 6x6 (six animals, 2x3 boxes, 22 to fill), one answer and solvable with the two kid rules; wrong animals cost stars; nudge hint names a row/column/box, never fills
- [x] Tilly's Whirly Gears - 17 Dec: world 4 Big kids, 3 levels with a gear budget, arrows, spare pegs and a wrong-way short cut; each has one fewest-gears answer (checked by trying every placement); nudge hint
- [x] Ollie's Secret Critter - 17 Dec: Big kids mode (12 critters vs wide-awake Ollie), no flip glow, slips cost stars, detective rating, rule-explaining hint
- [x] Butterfly Mirror Wings - 17 Dec: levels 9-10 upside-down mirror (flip both ways), no per-cell sparkle/wiggle, row-partner hint; also fixed levels 7-8 running off phones / under the colours
- [x] Wiggle's Pattern Garden - 17 Dec: 6th garden Big Kids Thicket (AABC/ABCB/AABBC/ABACD, 5 choices), no glow/shimmer, wrong taps cost stars, nudge hint; old progress kept
- [x] Picture Puzzle Pals - 17 Dec: Big kids 16 pieces, no green ticks / placed count, swap limit = true fewest + 2, same scramble comes back
- [x] Memory Zoo / Ranked Memory / Card Match - 17 Dec: Memory Zoo got a 20-card Big kids size (stricter stars) + a double-tap fix; Ranked Memory and Card Match labelled honestly: ranks 11+ (Stroop, maths, opposites, geography, up to 24 pairs) already are the big-kid level
- [x] Bunny's Carrot Maze - 17 Dec: Big kids 9x9 with 11 carrots and a hop limit = exact shortest route + 6 (tree formula, checked by a subset DP); out of hops = same maze again
- [ ] Amigo's Candy Math - student-built game (a student's Builder game); ask the owner before changing its play

Learning games:

- [x] Cookie Cafe - 17 Dec: Big kids thinking orders (3 addends, doubles, groups, take-away, missing number), wrong serve gives no more/fewer clue, first-try pill; fixed "1 cookies"
- [x] Coin Corner - 17 Dec: Tricky Till street - lopsided purses where biggest-first gets stuck (checked by search), first-try stars, question hints. (US coins: when biggest-first works it is already fewest, so a coin-count goal was dropped)
- [x] Paint Pot - 17 Dec: Big kids 3-scoop mode, 8 orders from 16 three-scoop colours (doubles allowed), names never name a paint, wrong mix shows its colour, compare-hint
- [x] Lulu's Measuring Meadow - 17 Dec: fifth meadow Think First - things hidden, numbers only (swap Gus/Lulu hops incl. halves, compare and join mixed hops), a hopper checks after the answer; wrong = nudge, no glow, no recount
- [x] Otto's Sink or Float - 17 Dec: fifth tub Why? - guess AND reason (air / heavy for size / light stuff / shape) before the drop, star needs both; pumpkin, ring, ice, pencil, clay ball + clay boat
- [x] Rio's Rhyme Island - 17 Dec: fifth island Sound, Not Spelling - tap every rhyme of 6 (rhymes spelled differently, look-alikes ending in the same letters), Check gives counts only
- [x] Toby's Weather Wardrobe - 17 Dec: 8th tile Mystery Days - fogged sky + clue riddle, dress from 9 things, 3 in a row; wrong picks name no weather, nothing glows
- [x] Weather Bear Dress-Up - 17 Dec: Big kids clue weather - fog + clue strip, all 12 clothes, wrong picks name no weather; also fixed the start card running off a sideways phone
- [x] Benny's Fix-It Garage - 17 Dec: Detective Day - customers describe symptoms one clue at a time, car hides the problem until the right tool; wrong tool names nothing
- [x] Find It - 17 Dec: Riddle Hunt switch on the map - 5 riddles per world one at a time, hint names an area (no glow), no time penalty, map stars untouched. ARCADE COPY ONLY: the Netlify twin does not have it yet

## Action and reflex games - need a faster, trickier big-kid level (9)

Several already have hard top levels; check them first, and label the hardest honestly if it is
already a 9-11 challenge rather than adding another.

- [x] Star Catcher, Beat Buddy Boogie, Garden Pop Pals, Dodge & Freeze, Pup Dash,
      Woolly Round-Up (six fields), Lumi's Lighthouse (six nights), Firefly Friends (five nights), Boo Tag

18 Dec recount: 77 of 78 pass. Action games done (Woolly In Order, Lumi Captain's Call, Firefly
Blink Code, Boo Tag Dark Night, Garden Pop Rule Garden, Pup Dash Number Trail, Beat Buddy Echo
Beat, Dodge & Freeze Opposite Day, Star Catcher Star Sums). Only Amigo's Candy Math is left - a
student's game, waiting for the owner's OK.

18 Dec, later: 78 of 78. The owner OK'd all three Candy Math ideas: 🧠 Big-kid questions (a switch),
🎯 Target mode, 🧩 Puzzles (10 computer-checked boards). Tests in candy_math_big_kids/.
Amigo lines to record at the desktop (device voice until then): "What number is missing?",
"Can you add these up?", "Double it! What do you get?", "Count the groups! How many in all?"
