# Little Arcade

A clean, responsive mini-game site built with HTML, CSS, and vanilla JavaScript. Play eight games locally, or connect a free Supabase project to challenge a friend in a private online room.

## Games

| Game | Offline | Online room |
| --- | --- | --- |
| Tic-Tac-Toe | Two players on one screen | Two players take turns |
| Rock Paper Scissors | Against the computer | — |
| Number Guess | Guess 1–100 | — |
| Memory Match | Match 6 pairs | — |
| Reaction Test | Reaction speed in milliseconds | — |
| Quick Math | 10 arithmetic questions | — |
| Wordle-style | 5-letter word, 6 guesses | Two players race on the same hidden word |
| Wavelength-style | Pass-and-play clue + slider | Host gives the clue; guest guesses |

The new word and spectrum games are original lightweight adaptations of familiar game mechanics, not official versions or affiliated with those commercial games. The word game now draws from **882 common five-letter answers**, using the same list for offline and online rounds. It accepts **any five-letter A–Z input**, rather than checking a full dictionary. The spectrum game uses its own prompts and 0–4 points scoring system.

## Run offline

Open `index.html` in Chrome, Edge, or Firefox. It loads entirely offline for solo/local games. No build tools are needed. The optional online mode needs internet, a configured Supabase project, and two different signed-in browser sessions.

## Connect Supabase multiplayer

**You must do these steps before online multiplayer works.** The ZIP contains no user-specific database credentials and cannot create a Supabase project for you.

1. Create a Supabase project at <https://supabase.com/dashboard>. Choose a strong database password. Wait for the project to be ready.
2. In Supabase **Authentication → Providers → Anonymous** (label may vary), enable **Anonymous sign-ins**. The JavaScript client will create a temporary account automatically when a user creates or joins a room.
3. Open **SQL Editor**, paste the **entire** [`supabase.sql`](supabase.sql) file, make sure no partial text is selected, and click **Run**. The full functions must include their closing `end;` and dollar-quote terminators (`$word_feedback$;`, `$$;`, etc.). This can be rerun if a previous attempt stopped with a syntax error. This creates room and secret tables, read-only row-level security policies, server-side move-validation RPC functions, and a Realtime publication entry.
4. In **Project Settings → API Keys**, copy the project's **publishable key** (or legacy anon/public key) and Project URL. Edit only `supabase-config.js`:

   ```js
   window.LITTLE_ARCADE_SUPABASE = {
       url: "https://YOUR-PROJECT.supabase.co",
       publishableKey: "YOUR_PUBLIC_KEY"
   };
   ```

5. **Never put a service-role/secret key, database password, or user token into browser files.** The public key is intended for frontend use only when your database uses proper row-level security policies.
6. Deploy the complete folder to Vercel, replacing the files in your existing project. The website is static; `index.html` must be served at the root. You may alternatively upload the files to GitHub and let Vercel deploy them.
7. Test in **two separate browsers or different devices**. Open Tic-Tac-Toe, Wordle-style, or Wavelength-style. Player A selects **Play with friends → Create room**. Player B uses **Play with friends → Join room** with the 8-character code. The button **Copy invite** also shares a direct `#room=` link.

### How the online games work

- Only room members may read a room. No client may directly update the room table.
- User moves go to server-side PostgreSQL functions (`arcade_action`) that validate room membership, turns, and game rules.
- Wordle secret words and Wavelength targets are stored in a separate table with no client read permission. The target is shown to the Wavelength clue giver only, and appears in the public state only after a guess.
- Supabase Realtime **Postgres Changes** updates both browsers when a room changes. For a small hobby app this is easy to maintain; for production scale, evaluate Broadcast and rate limiting.
- Host is X in Tic-Tac-Toe and clue giver in Wavelength. Guest is O/guesser. Only host can restart the *online* round. In Wordle-style, each player has six private guess attempts and the first correct player wins.
- Room membership is attached to the anonymous Supabase session. Clearing browser storage or using a different device creates a different session. A disconnected room remains until manually deleted/cleaned up; there is no automated expiration or kick system yet.

### Security and deployment notes

The SQL uses Postgres RLS, restricts table writes, and validates game actions inside `SECURITY DEFINER` functions with membership checks. This is a solid **prototype**, not an audited production multiplayer service. Before public scaling add abuse protection (anonymous-auth rate limits/CAPTCHA), room cleanup, room reporting/moderation as appropriate, and monitor Supabase quotas. Avoid putting secrets in client-side JS, GitHub commits, or screenshots.

## Project structure

```
index.html          Page structure and eight game sections
style.css           Responsive layout, theme and components
script.js           Eight local games and shared navigation
multiplayer.js      Supabase room UI, subscriptions and multiplayer rendering
supabase-config.js  Your public Supabase URL/key configuration
supabase.sql        Full database setup (use if your first run failed)
UPDATE_WORDS_ONLY.sql  Word-pool update for an existing working database
wordle-answers.txt   882 five-letter answers (identical in JS and SQL)
favicon.svg         Simple four-dot Little Arcade mark
README.md           These instructions
TEST_CHECKLIST.md   Testing and deployment checks
```

## Editing and debugging

- Use **F12 → Console** to find JavaScript exceptions.
- Edit game rules and restart functions in `script.js`; keep `gameDetails` instructions aligned with any changes.
- The public room state and allowed actions are managed in `supabase.sql`; changes to online rules may require editing both SQL and `multiplayer.js`.
- Adjust CSS variables near the top of `style.css` for color themes, then check layouts at 375px and 1440px.
- The dark/light preference uses localStorage where available.

## Testing status

Local/browser tests are documented in `TEST_CHECKLIST.md`. **Live Supabase two-device testing has not been performed**, because no Supabase project credentials were provided. You should perform the two-browser tests after configuration before announcing the multiplayer feature as live.

## Planned improvements

Optional future ideas: daily word puzzle, opt-in room leaderboards, one-click rematches, player avatars, spectator mode, and a Wavelength party mode for 4–8 players.

## SQL error: unterminated dollar-quoted string

If Supabase reports a syntax error near `arcade_word_feedback`, it usually means the pasted selection ended before the function's final `end;` and `$word_feedback$;`. The supplied `supabase.sql` includes both. Open a **new SQL Editor tab**, paste the **whole file**, remove any selection, and run it as one script. Do not paste the error message or `-- source: dashboard` lines inside a function.

To verify the larger dictionary after SQL succeeds, run this in a **separate SQL Editor query**:

```sql
select cardinality(public.arcade_words()) as available_wordle_answers;
```

For an existing **working** installation, run `UPDATE_WORDS_ONLY.sql` instead of the full setup to expand the online pool. `CREATE OR REPLACE FUNCTION public.arcade_words()` updates the pool for newly created/restarted online Wordle rounds. A room currently in progress keeps its existing secret until restarted. See also `wordle-answers.txt` for the offline/online shared list.

### After updating the word list

- Replace your deployed `script.js` with the updated file from the ZIP; offline Wordle uses this list.
- Run `supabase.sql` if your first database setup failed, or `UPDATE_WORDS_ONLY.sql` if multiplayer was already working; online Wordle uses the SQL list.
- Redeploy Vercel and hard-refresh the page (**Ctrl + Shift + R**). An existing online room retains its current secret word until the room is restarted.
- 882 answers were checked for length, uniqueness, and identical ordering in JavaScript and SQL. SQL delimiters were structurally checked, but executing against your actual Supabase database remains unverified.
