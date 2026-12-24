# Release checks

## Local checks

- Run tests/price-db.mjs and tests/price.mjs. Check invalid input, five unique products, private guesses, ties, timeouts and rematches. Confirm that quantities and illustrations match and store links appear only after reveal.

- Run tests/local.mjs, tests/party.mjs, tests/blend.mjs and tests/rooms.mjs as described in the README. The test applies the schema twice and checks word scoring, player privacy, round resets, rejection of stale and unknown guesses, timeouts, typo matching, duplicate claims and the collapsed review.
- At phone, tablet and desktop widths switch through all twelve games. Check keyboard visibility, page width, theme switching and the help panel.
- In solo Wordle try ZZZZZ, then erase it and try CRANE. Only the valid word should use a row. Check motion with and without reduced motion enabled.

- Try Quick Blend and end the round early. Confirm the review stays folded until selected. Switch topics and confirm the second answer scores 2 points. Repeat a previous answer to check that duplicates score zero.
- Restart the browser offline after loading the HTTPS site. Confirm local play works. Check muted startup, volume persistence, countdown ticks and win feedback.
- In a room choose Blend, vote for Fruits, set Indian cities as the second topic and start. Apple and Mumbai should yield 3 points for the same player.

## After publishing

- Verify anonymous sign-in, room links and live updates with three real devices.
- Play all five party games to completion, start another round and reconnect with the original profile.
- Check the offline reload, host handoff, phone keyboard and countdown during a Name Them All round.
