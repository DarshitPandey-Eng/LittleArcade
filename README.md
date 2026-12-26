# Little Arcade 9.0

## Lantern flight

Open Name Them All, choose Fruits and select Free flight for an untimed round. Try Apple, Banana and Apricot. Each point adds 60 metres. Banana earns a length bonus. Apricot gets the length bonus and starts with the last letter of Banana. The round should show three lanterns and 360 metres. The optional initial is shown only if an unused match exists. Duplicates and misses cannot move the camera. The three long-answer bonuses and word links are solo rules. Blend still gives an extra point for changing topics.

Reach Moonrise at 240 m, Aurora at 480 m and Star sea at 840 m. End a round to scrub through the flight or replay it. Reduced motion uses a step-by-step review. The flight log contains every accepted word even when older lanterns move offscreen. In rooms everyone follows the same server-confirmed answers and altitude. Your own lanterns are orange and other players’ are blue. Shared altitude is separate from individual scores.

## Island interactions

- Number Guess moves the sub to the submitted depth and shades unexplored water. Sonar emits a pulse. The chest appears at the end.
- Guess the Price weighs a locked guess against the market value. The heavier side drops.
- Wordle collects correctly placed letters on signal flags. Quick Math loads answers on the train and marks missed deliveries.
- Memory Match releases pairs into the reef. In Drift, missed cards trade places.
- Tic-Tac-Toe sends a crab across winning squares. Rock Paper Scissors shows a different impact for each winning move.
- Reaction Test places your surfer according to reaction time. Arcade Rush charges three lighthouses.
- Complete a solo sketch to save a postcard as PNG. Replay a finished party drawing from its strokes.
- The solo Ghost Ship verdict explains why a wrong accusation fails. Party results reveal the imposter.

Deploy sky.webp, sky.js, tide.css and tide.js with all the other static assets. No database changes are needed from v8. Offline and room tests run against the local build. The standalone HTML bundles the images, scripts and styles for solo play. Rooms still require an internet connection and the existing backend.


## Island passport

Tap the star counter on the home screen to travel to an island. On a game screen, tap the three stars for its goals. You can earn all 36 stars playing solo. Best results are saved locally when browser storage is available. Opening a different file or changing browsers may start a separate passport.

Include all the static assets with the deployment, especially isles.webp, voyage.js, island.js, island.css and sw.js. No database migration is needed from v6 or v7. The source tests use a local database and mock the multiplayer transport. Verify your own Supabase deployment before inviting players.

## Island challenges

- Sunset Market gives you two merchant appraisals per solo shopping trip.
- Storm Beacon repairs a missing heart after every four successful challenges.
- Bottle Post has a Coastal word pool and optional bottle clues.
- Painter’s Cove has twelve solo pixel postcards. Copy the lit squares and tap again to erase.
- Ghost Ship generates three solo logic cases. Only the thief lies. Each case has one verified solution.
- Lantern Bay adds one solo point for each of the first three answers with at least six letters or digits.
- Raft Crossing includes a three-board puzzle run. Find an immediate winning move on each board.
- Shell Reef swaps the two missed cards in Drift.
- Breaker Beach adds a false orange signal in Double Wave. Wait for green.
- Crab Clash has Mirror mode. Byte starts with Rock and then counters your previous move.
- Sunken Vault offers one sonar scan per round. Only depths matching the scan are accepted.
- Coral Express carries the answer to the next station in Cargo mode.


Upgrading from v6 needs no database changes. Include coast.js, coast.css, art.webp and pier.webp in the deployment. Saved favourites are local to this browser when storage is available. The default theme is dusk. Use the sun to switch to daylight.

Open index.html to play locally. Choose All, Solo or Party. The logo returns to the library and the speaker opens sound and volume controls. The site uses plain HTML, CSS and JavaScript. On smaller screens, tap Games to switch games and How to play for the rules.

## Upgrading from v4 or v5

For existing v4 or v5 rooms, run UPDATE_PRICE.sql once in the Supabase SQL editor between matches. This installs all 224 product prices and the new room rotation without replacing topics. For a new setup use supabase.sql instead. Publish the static files together, including all 14 WebP image sheets, products.js, price.js, price.css and sw.js. Close old tabs and reload after deploying. Solo play works without SQL.

## Guess the Price

Guess five whole-rupee prices. The game rotates through 224 illustrated listings, favouring different categories within a match. Solo history stays in this browser when storage is enabled. Rooms track their own history while playing Guess the Price. Switching party games starts a fresh rotation. A new cycle begins once all items have been shown. Reference prices are fixed Indian store snapshots rounded to whole rupees. Each reveal links to the source. Photos are illustrative, so use the printed quantity. Prices vary by location and date.

Solo is untimed. In rooms, 2–8 friends have 20 seconds per item. Guesses stay private until everyone locks or the clock expires. The host advances. No response earns zero. Each guess earns 100 minus the rounded percentage error, with zero as the minimum and 100 reserved for exact matches. The match winner has the highest score out of 500. The top positive score per item also earns one shared arcade point, including ties.

This is a casual game. Solo answers ship in products.js and a determined player could look them up. The server calculates room scores and enforces one submission per person. The catalog uses a zero-based product ID. Each block of 16 maps to a 4 × 4 image sheet. Keep product positions, image cells, SQL price_items IDs and the rotation size aligned. Update both SQL files and bump the service worker cache version.

## Quick start

Choose Arcade Rush to race through twelve short puzzles. Choose Quick Blend on the home screen for an instant one-minute solo round with a pair of topics. Try alternating between them. For Fruits and Indian cities, Apple earns 1, Pune earns 2, Mumbai earns 2 including the solo lantern bonus and Mango earns 2.

Open Name Them All to pick the topics yourself, change the clock to 30, 60 or 90 seconds, or play Classic. Select Play with friends there for a shared room. No account or nickname is required. The default sound setting is off. The site honours the device’s reduced motion setting.

## Upgrade the online games

1. In the Supabase project used by this arcade, enable anonymous sign-ins if needed. Run all of supabase.sql in the SQL editor between matches. This file installs a fresh database or upgrades the Name Them All schema included in the original ZIP. It preserves room tables and updates the supplied topic lists by title. Back up any custom edits to those lists first.
2. The original URL and publishable key are still in supabase-config.js. If moving to a different project, change both values. Use only a publishable key in browser code.
3. Publish the static files together over HTTPS. Include all HTML, CSS, JS, SVG, PNG, WebP and webmanifest files plus DICTIONARY-LICENSE.txt and TOPIC-LICENSES.txt. Keep sw.js alongside index.html. Keep SQL, tests and project notes outside the public site. The included .vercelignore excludes them from Vercel CLI uploads.
4. Open the published URL in two separate browser profiles or devices. Choose Start a party or open a party game. Enter a nickname or leave it empty for a random guest name, then create a room. Share the invitation or eight-character code. Select a game in the host dropdown between rounds. The same code and scores work for all five games. The points are cumulative, so a strong Name Them All round may give more points than a win in another game.

The client loads Supabase JS from jsDelivr only for online play. It listens for room updates with a 2.5-second polling fallback. Disconnect leaves the browser session free to join another room. The original seat and score remain reserved for reconnecting with the same browser profile. To hand off before disconnecting, open Invite between rounds and select a player under New host, then Pass host. Refreshing the same tab attempts to restore the party. Disconnected players retain their seats, so start a new room if someone leaves permanently. New players joining Guess the Price, Imposter or Sketch Sprint should wait for the current round to finish.

## Offline and mobile

The HTTPS site registers a service worker for the static game files. After the first successful load, solo games work offline. A supported browser can install the app from its menu. On iOS use Add to Home Screen. The multiplayer games always require internet access.

## Games

- Sketch Sprint (2–8) gives one artist 90 seconds to illustrate a private word. Completed strokes sync to guessers. The first correct guess scores for both the artist and the guesser. The artist rotates each round.
- Imposter (3–8) privately gives everyone except one player the same word. Submit a clue and vote once all clues arrive or in the final 30 seconds. The unique highest vote must identify the imposter for the group to score. Otherwise the imposter scores, except when no votes were cast. Individual ballots appear after the round.
- Daily Wordle changes at midnight UTC (5:30 a.m. in India). The device saves daily guesses locally. Share grid copies a spoiler-free result. Restart returns to Free play and Daily puzzle resumes the saved game.

- Arcade Rush gives you 45 seconds and three hearts to answer twelve mixed challenges. Use the three choices or keys 1, 2 and 3. Leaving the game ends that run.
- Rock Paper Scissors is first to three against Byte. A draw gives no point. In Lockout, both players must change their last move, including after a tie.
- Tic-Tac-Toe supports two people sharing one device or a computer opponent. Fade gives each side three marks. Place a fourth on an empty square and the ringed mark disappears before checking the winning line. A 30-turn limit prevents endless games.
- Number Guess offers seven attempts. Use the narrowing range to choose the next midpoint.
- Memory Match offers four, six or eight illustrated pairs and tracks streaks.
- Reaction Test measures three green signals and reports the median. Early taps require a retry. The best time stays for the browser session.
- Quick Math adds an Expert mode, exact division, missing numbers, streaks and a review of mistakes.
- Sketch Sprint includes three line widths. Erasing always uses the widest stroke.
- Wordle uses a 6,515-word guess list including 882 possible solutions. Use the keyboard or tap letters. Invalid and repeat guesses cost no attempt. Green means correct position. Gold means the letter belongs elsewhere. Grey can also indicate an extra copy of a letter.
- Wordle races give 2–8 players six guesses each and three minutes to solve the same word. The first correct answer received by the server wins a point. Timeouts and rounds in which everyone runs out of attempts award no point. The room shares progress counts, while each player sees their own board.
- Name Them All supports solo play and rooms with 2–8 players. Its 107 packs contain 16,743 answer entries, with some overlap between topics. The 12 five-letter packs require exact spelling and the indicated initial. Other categories allow small typos. Topics are curated lists, so some valid real-world answers may be missing.
- The host can pick the first topic or let everyone vote. The leading eligible vote wins. Ties are random. With no eligible votes the server chooses. Blend excludes five-letter challenges. If both packs contain the same answer or alias, the first pack takes priority.
- Every new answer earns 1 point. Switching topics in Blend earns 2 instead. This is measured against your own last accepted answer. A duplicate or wrong guess leaves that chain intact. Each answer goes to its first claimant in multiplayer. Exact matches, aliases and simple plurals come first. A single added, missing, changed or swapped adjacent letter can count if one answer fits, both spellings have at least four characters and one has at least five. Short and ambiguous guesses require a closer match. Review missed answers is optional after each round.

## Development

The offline topic data in topics.js mirrors the SQL seed. Derived terms come from WordNet 3.1, country-json, city-timezones and the game dictionary. Keep TOPIC-LICENSES.txt and DICTIONARY-LICENSE.txt with copies. The server checks online answers, bonus scoring and timer expiry. Local packs are readable in the browser, so this is for friendly play. Custom server-only topics can be selected randomly but need corresponding client entries to appear in pickers.

The offline dictionary uses SCOWL data and additional game words. Keep DICTIONARY-LICENSE.txt with distributions. wordle-answers.txt lists the solution pool. Keep the browser constants and SQL seed in sync when editing it.

For the local database and three-browser test, install Node 22 or newer and run from the project directory with Chrome or Chromium available.

```sh
npm install --no-save @electric-sql/pglite@0.6.3 playwright-core@1.66.1
CHROME_PATH=/path/to/chromium node tests/lantern.mjs
CHROME_PATH=/path/to/chromium node tests/voyage.mjs
CHROME_PATH=/path/to/chromium node tests/local.mjs
node tests/party.mjs
node tests/blend.mjs
CHROME_PATH=/path/to/chromium node tests/rooms.mjs
CHROME_PATH=/path/to/chromium node tests/price.mjs
CHROME_PATH=/path/to/chromium node tests/price-solo.mjs
node tests/price-db.mjs
```

On Windows PowerShell set $env:CHROME_PATH to your browser executable path before running node tests/rooms.mjs. This test creates an in-memory PostgreSQL instance, simulates three authenticated users and routes browser RPC calls locally. It never modifies the hosted database.
