# Release checks

## Local checks

- Run tests/rooms.mjs as described in the README. The test applies the schema twice and checks word scoring, player privacy, round resets, rejection of stale and unknown guesses, timeouts, typo matching, duplicate claims and the collapsed review.
- At phone, tablet and desktop widths switch through all eight games. Check keyboard visibility, page width, theme switching and the help panel.
- In solo Wordle try ZZZZZ, then erase it and try CRANE. Only the valid word should use a row. Check motion with and without reduced motion enabled.

## After publishing

- Verify anonymous sign-in, room links and live updates with two real devices.
- Play both games to completion, start another round and reconnect with the original profile.
- Check the phone keyboard and countdown during a Name Them All round.
