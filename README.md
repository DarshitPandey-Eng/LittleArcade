# Little Arcade 2.0

Open index.html to play locally. Choose All, Solo or Party. The logo returns to the library and the speaker toggles optional click sounds. The site uses plain HTML, CSS and JavaScript. On smaller screens, tap Games to switch games and How to play for the rules.

## Upgrade the online games

1. In the Supabase project used by this arcade, enable anonymous sign-ins if needed. Run all of supabase.sql in the SQL editor between matches. This file installs a fresh database or upgrades the Name Them All schema included in the original ZIP. It preserves room tables and updates the supplied topic lists by title. Back up any custom edits to those lists first.
2. The original URL and publishable key are still in supabase-config.js. If moving to a different project, change both values. Use only a publishable key in browser code.
3. Publish the static files together over HTTPS. Include all HTML, CSS, JS, SVG, PNG and webmanifest files plus DICTIONARY-LICENSE.txt. Keep sw.js alongside index.html. Keep SQL, tests and project notes outside the public site. The included .vercelignore excludes them from Vercel CLI uploads.
4. Open the published URL in two separate browser profiles or devices. Choose Start a party or open a party game. Enter a name and create a room. Share the invitation or eight-character code. Select a game in the host dropdown between rounds. The same code and scores work for all four games. The points are cumulative, so a strong Name Them All round may give more points than a win in another game.

The client loads Supabase JS from jsDelivr only for online play. It listens for room updates with a 2.5-second polling fallback. Disconnect leaves the browser session free to join another room. The original seat and score remain reserved for reconnecting with the same browser profile. To hand off before disconnecting, open Invite between rounds and select a player under New host, then Pass host. Refreshing the same tab attempts to restore the party. Disconnected players retain their seats, so start a new room if someone leaves permanently. New players joining Imposter or Sketch Sprint should wait for the current round to finish.

## Offline and mobile

The HTTPS site registers a service worker for the static game files. After the first successful load, solo games work offline. A supported browser can install the app from its menu. On iOS use Add to Home Screen. The multiplayer games always require internet access.

## Games

- Sketch Sprint (2–8) gives one artist 90 seconds to illustrate a private word. Completed strokes sync to guessers. The first correct guess scores for both the artist and the guesser. The artist rotates each round.
- Imposter (3–8) privately gives everyone except one player the same word. Submit a clue and vote once all clues arrive or in the final 30 seconds. The unique highest vote must identify the imposter for the group to score. Otherwise the imposter scores, except when no votes were cast. Individual ballots appear after the round.
- Daily Wordle changes at midnight UTC (5:30 a.m. in India). The device saves daily guesses locally. Share grid copies a spoiler-free result. Restart returns to Free play and Daily puzzle resumes the saved game.

- Tic-Tac-Toe, Rock Paper Scissors, Number Guess, Memory Match, Reaction Test and Quick Math retain their original local modes.
- Wordle uses a 6,515-word guess list including 882 possible solutions. Use the keyboard or tap letters. Invalid and repeat guesses cost no attempt. Green means correct position. Gold means the letter belongs elsewhere. Grey can also indicate an extra copy of a letter.
- Wordle races give 2–8 players six guesses each and three minutes to solve the same word. The first correct answer received by the server wins a point. Timeouts and rounds in which everyone runs out of attempts award no point. The room shares progress counts, while each player sees their own board.
- Name Them All gives 2–8 players a minute to claim answers across 22 rotating topics. One answer earns one point for its first claimant. Exact matches, aliases and simple plurals come first. A single added, missing, changed or swapped adjacent letter can count if one answer fits, both spellings have at least four characters and one has at least five. Short and ambiguous guesses require a closer match. Review missed answers is optional after each round.

## Development

The offline dictionary uses SCOWL data and additional game words. Keep DICTIONARY-LICENSE.txt with distributions. wordle-answers.txt lists the solution pool. Keep the browser constants and SQL seed in sync when editing it.

For the local database and three-browser test, install Node 22 or newer and run from the project directory with Chrome or Chromium available.

```sh
npm install --no-save @electric-sql/pglite@0.6.3 playwright-core@1.66.1
node tests/party.mjs
CHROME_PATH=/path/to/chromium node tests/rooms.mjs
```

On Windows PowerShell set $env:CHROME_PATH to your browser executable path before running node tests/rooms.mjs. This test creates an in-memory PostgreSQL instance, simulates three authenticated users and routes browser RPC calls locally. It never modifies the hosted database.
