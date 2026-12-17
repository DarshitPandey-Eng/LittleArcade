# Little Arcade — test checklist

## Verified automatically in this build

**Database (`supabase.sql`) — run against a real PostgreSQL engine (PGlite) with Supabase's `auth.uid()`, roles and Realtime publication imitated: 57 checks passed**

- [x] The whole file runs, and runs a second time without errors (13 topics installed)
- [x] Room creation, joining by (lower-case) code, duplicate-name numbering, rejoin without duplicating, 8-player limit
- [x] Non-members cannot read a room or submit answers; unknown codes are rejected
- [x] Only the host can start a round; a round needs 2+ players; a running round cannot be started again
- [x] Answer checking: case, spaces, punctuation and accents ignored; plurals (`apples`, `peaches`, `strawberries`); alternative names; duplicates report who claimed the answer; unknown words, empty and over-long input rejected
- [x] Scores and the found list update correctly; the snapshot never contains the answer list
- [x] Round ends on the server clock, answers after the end are refused, the list of unfound answers is stored
- [x] Round ends early when every answer is found
- [x] Next round: new topic, round scores reset, totals kept, no topic repeats until all 13 have been used
- [x] Permissions: logged-in browsers cannot insert/update/delete rooms or read topics; the helper functions and the `anon` role cannot be called; members only see their own rooms
- [x] Rooms untouched for 2 days are cleaned up on room creation
- [x] The SQL text-normalizer matches the topic generator for all 900+ accepted spellings

**Browser (Chromium, two separate players against that database): 53 checks passed**

- [x] Eight games in the list, game 08 is Name Them All, no trace of Wavelength
- [x] No online bar on the seven solo games; Tic-Tac-Toe (local), Wordle-style and Quick Math still work
- [x] Name Them All without a room: intro screen; Restart opens the room dialog
- [x] Host creates a room, a guest joins from a second browser, both see each other live; Start is disabled until a friend joins; only the host sees Start / Next round
- [x] Same topic on both screens, countdown, answer box focused, input cleared and kept focused after Enter
- [x] Correct answer, duplicate ("already named by …"), unknown word, rapid-fire answers; live scoreboard and found list on both screens
- [x] Round ends: inputs lock, winner announced, unfound answers revealed; host starts the next round (Restart button works); guest Restart is refused politely
- [x] Leaving and rejoining with the code; `#room=CODE` invite link opens the dialog with the code filled in
- [x] No horizontal overflow at 320, 360, 390, 768, 1024 and 1440 px; light and dark themes
- [x] No JavaScript or console errors

## Still to confirm on your own Supabase project (cannot be tested from here)

The browser test used a stand-in for the Supabase JavaScript library, so these need one real run:

- [ ] Run `supabase.sql` in the SQL Editor and confirm it ends with `topics_installed = 13`
- [ ] Anonymous sign-ins enabled; URL and publishable key added to `supabase-config.js`
- [ ] Two real devices: create, join, play a full round, see updates within about a second
- [ ] Realtime working (if updates only arrive every few seconds, the fallback refresh is doing the work; check that Realtime is enabled for your project)
- [ ] Redeployed on Vercel and tested on a phone and a laptop

## Fixes in this build

- The decorative bar under the hero text overlapped "Eight games…" on desktop windows shorter than 950 px (most laptops).
- The arrow on the "Play with friends" button lost its styling after the first update.
- A room action could be silently dropped while another one was in flight; answers are now independent requests.
