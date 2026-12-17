# Little Arcade

A clean, responsive mini-game site built with HTML, CSS, and vanilla JavaScript. Seven games are solo or local and work completely offline. One game, **Name Them All**, is played online with friends in a private room (it needs a free Supabase project).

## Games

| # | Game | How it is played |
| --- | --- | --- |
| 01 | Tic-Tac-Toe | Two players on one screen |
| 02 | Rock Paper Scissors | Against the computer |
| 03 | Number Guess | Guess 1–100 |
| 04 | Memory Match | Match 6 pairs |
| 05 | Reaction Test | Reaction speed in milliseconds |
| 06 | Quick Math | 10 arithmetic questions |
| 07 | Wordle-style | 5-letter word, 6 guesses (solo) |
| 08 | **Name Them All** | **Online, 2–8 players** |

### Name Them All

Everyone in a room sees the same topic ("Fruits", "Car brands", "Indian states and union territories"...). The host starts a round and each player has **60 seconds** to type as many answers as they can. Each answer can be claimed **once**: the first player to type it gets the point, and anyone else who types it sees who got there first. When time runs out (or every answer has been found) the winner is announced and the answers nobody found are revealed. The host then starts the next round with a new topic. Scores add up across rounds.

- 2 to 8 players per room; the host needs at least one friend before starting.
- Capital letters, spaces, punctuation, accents and simple plurals do not matter (`strawberries` = `Strawberry`), and common alternative names are accepted (`Aubergine` = `Eggplant`, `Orissa` = `Odisha`).
- The answer lists live only in the database. The browser never receives them, so they cannot be read from the page source. Every answer and the 60-second clock are checked on the server.
- 13 topics are included (fruits, animals, European and Asian countries, vegetables, sports, colors, car brands, body parts, musical instruments, kitchen items, programming languages, Indian states). Each round uses a topic that has not been used yet in that room.
- An original game inspired by "name them all" style games; not affiliated with Roblox.

## Run offline

Open `index.html` in Chrome, Edge, or Firefox. No build tools are needed. All games except Name Them All work this way.

## Set up Name Them All (Supabase) and deploy (Vercel)

You must do these steps before online rooms work. The ZIP contains no database credentials.

1. **Create a Supabase project** at <https://supabase.com/dashboard> and wait until it is ready.
2. **Turn on anonymous sign-ins:** *Authentication → Sign In / Providers → Anonymous sign-ins → enable*. (The label may vary slightly.) Players are signed in automatically and never need an account.
3. **Run the SQL:** open *SQL Editor → New query*, paste the **entire** [`supabase.sql`](supabase.sql) file and press **Run**. The editor may warn about "destructive operations"; that is the `DROP` lines that remove the old Tic-Tac-Toe / Wordle / Wavelength room tables. Confirm and run. The last line of the file shows `topics_installed = 13` when everything worked. The file can be re-run at any time (it rebuilds everything and deletes any open rooms).
4. **Copy your keys:** *Project Settings → API Keys* (or *API*). Copy the **Project URL** and the **publishable key** (a legacy `anon public` key also works). Put them in `supabase-config.js`:

   ```js
   window.LITTLE_ARCADE_SUPABASE = {
       url: "https://YOUR-PROJECT.supabase.co",
       publishableKey: "YOUR_PUBLIC_KEY"
   };
   ```

   The publishable/anon key is meant to be public. **Never** put the `service_role` / secret key or your database password in any file of this site.
5. **Deploy to Vercel:** push the folder to GitHub (or drag it into a new Vercel project). Framework preset: **Other**; no build command and no output directory are needed, because `index.html` is served from the root. There are no environment variables to set. Redeploy after editing `supabase-config.js`.
6. **Test with two devices** (or two different browsers; a normal window and a private window also work). Open Name Them All → **Play with friends → Create room**. On the second device use **Join room** with the 8-character code, or open the **Copy invite** link. Then press **Start round**.

### How online rooms work (technical)

- Browsers can only **read** rooms they belong to (row-level security). They cannot insert, update or delete anything directly, and they have no access to the `arcade_topics` table where the answers live.
- Everything else goes through five database functions: `create_arcade_room`, `join_arcade_room`, `arcade_snapshot`, `arcade_start` and `arcade_submit`. They check membership, host rights, the clock and the answer.
- Live updates use Supabase Realtime (*Postgres Changes*) on the `arcade_rooms` table; `supabase.sql` adds the table to the publication. As a safety net the page also refreshes every few seconds, so the game still works if Realtime is switched off.
- Rooms that nobody has touched for two days are deleted automatically whenever someone creates a new room.
- Leaving a room only disconnects you. You can rejoin with the same code from the same browser.

### Add your own topics

In *SQL Editor* run an `INSERT` (do not re-run the whole file just for this). Each answer is a list: the first text is shown to players, the others are alternative spellings that are also accepted.

```sql
insert into public.arcade_topics (title, prompt, answers) values
  ('Ice cream flavors', 'Name every ice cream flavor',
   $topic$[["Vanilla"],["Chocolate"],["Strawberry"],["Mint chocolate chip","Mint choc chip"],["Pistachio"],["Mango"]]$topic$::jsonb);
```

A topic needs at least 5 answers. To remove one: `delete from public.arcade_topics where title = 'Ice cream flavors';`

To change the round length (60 seconds), edit the two `60` values for `round_seconds` and `v_secs` in `supabase.sql` (`create_arcade_room` / `arcade_start`) and run the file again. The text "60 seconds" in `script.js` and `index.html` should then be changed too.

### Security notes

This is a solid hobby/prototype setup, not an audited production service. Before it gets very popular consider CAPTCHA or rate limits for anonymous sign-ins (Supabase *Authentication → Attack Protection*), and keep an eye on your Supabase usage quotas.

## Project structure

```
index.html            Page structure and the eight game sections
style.css             Responsive layout, theme and components
script.js             The seven solo/local games and shared navigation
multiplayer.js        Name Them All: rooms, live updates, timer, scoreboard
supabase-config.js    Your public Supabase URL and key
supabase.sql          Complete database setup, functions and the 13 topics
wordle-answers.txt    The 882 five-letter answers used by the Wordle-style game
favicon.svg           Little Arcade mark
preview-*.png         Screenshots
TEST_CHECKLIST.md     What was tested, and what still needs a live check
```

## Editing and debugging

- Press **F12 → Console** to see JavaScript errors.
- Game rules and restart functions are in `script.js`; keep the `gameDetails` instructions aligned with any change.
- Adjust the CSS variables at the top of `style.css` for colors, then check layouts at 375px and 1440px.
- If "Create room" says *function ... not found* or *permission denied*, `supabase.sql` was not run completely: open a new SQL Editor tab, paste the whole file and run it again.
- If it says *Anonymous sign-ins are disabled*, enable them (step 2).
- If it says *Room not found*, check the 8-character code (letters A–F and digits 0–9 only).
- Hard-refresh after deploying (**Ctrl + Shift + R**).
