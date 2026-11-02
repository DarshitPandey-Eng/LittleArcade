# Little Arcade — test checklist

## Automated checks (local browser)

Tested with Chromium via Playwright using the provided HTML/CSS/JS injected in a sandboxed page. The environment blocks opening localhost pages normally; tests were run against the complete source content, not a public deployment.

- [x] All 8 game views and navigation buttons initialize
- [x] Dark mode changes the document theme
- [x] Tic-Tac-Toe win, locked board and restart
- [x] Rock Paper Scissors score and restart
- [x] Number Guess invalid input, correct answer
- [x] Memory Match matching pair and restart
- [x] Reaction Test early click and restart
- [x] Quick Math 10/10 correct answers and restart
- [x] Five-letter game creates 30 tiles, validates input, handles duplicate letters and correctly ends a winning round
- [x] Wavelength clue, target concealment, guess and result reveal
- [x] Online dialog opens, shows missing-config message, and closes on Escape
- [x] No horizontal overflow at 320, 360, 375, 430, 590, 740, 768, 1024, 1280, 1440 and 1920px viewports
- [x] No page JavaScript errors in the offline UI checks

## Required after connecting Supabase (NOT YET VERIFIED against a live database)

- [ ] Run `supabase.sql` and confirm SQL Editor reports success
- [ ] Enable anonymous sign-ins and add project URL + public key
- [ ] Player A creates a Tic-Tac-Toe room; Player B joins using a separate browser/device
- [ ] Moves alternate X/O with invalid/duplicate moves rejected
- [ ] Win, draw and restart appear on both browsers
- [ ] Both players see the same word challenge; first correct guess wins; answer is hidden until round ends
- [ ] Guesser cannot see the secret Wavelength target before guessing
- [ ] Host clue and guest guess synchronize and show the correct score on both devices
- [ ] Reload during a room, reconnect using the code, and check both views synchronize
- [ ] Check Supabase Realtime publication and row-level security if events fail
- [ ] Re-deploy and test your Vercel domain on a phone and laptop

**Note:** A successful local browser test does not prove that a fresh Supabase project has been configured or that every network edge case works. Confirm all live online tests before calling multiplayer production-ready.

### Mocked two-browser multiplayer UI checks (NOT a live Supabase test)

- [x] One browser creates a room and sees its share code
- [x] A second browser joins and both players see each other's names
- [x] Host and guest Tic-Tac-Toe turns synchronize after simulated database notifications
- [x] Room creator can reset the online Tic-Tac-Toe board
- [x] Word-race correct answers update the win/loss display on both clients
- [x] Wavelength guest cannot see the target before guessing; both clients see the result afterward
- [x] No JavaScript exceptions in the mocked online UI checks

The mocked test substitutes the network layer; it **does not** execute `supabase.sql` or prove the deployed database works. Live setup must still be checked by the owner.

## Word list and SQL patch (this update)

- [x] Word list expanded from 130 to **882** distinct uppercase five-letter answers.
- [x] Offline JavaScript answer pool and online SQL answer pool are identical.
- [x] SQL dollar-quoted blocks checked for balanced opening and closing tags.
- [x] `arcade_word_feedback` uses the named `$word_feedback$` delimiter and has a complete `end;`.
- [x] Browser: Wordle can be won with a newly generated secret; restart and invalid input tested.
- [x] Browser: repeated-letter feedback checked.
- [x] Browser: game selection/restart for all eight games, theme toggle, and nine viewports from 320 to 1920 px.
- [ ] Execute the full SQL against a real Supabase project to confirm function compilation/permissions.
- [ ] Test Wordle online from two separate browser sessions after deploying.
