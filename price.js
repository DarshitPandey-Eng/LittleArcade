"use strict";
const priceGame = (() => {
  const root = byId("price-content"),
    error = byId("price-error");
  const money = (n) => "₹" + n.toLocaleString("en-IN");
  const points = (g, t) =>
    g === t ? 100 : Math.max(0, 100 - Math.max(1, Math.round((100 * Math.abs(g - t)) / t)));
  let local,
    viewKey = "";
  function reset() {
    const pool = products.map((_, i) => i);
    const deck = [];
    for (const [min, max] of [
      [0, 16],
      [16, 24],
      [24, 32],
      [0, 32],
      [0, 32],
    ]) {
      const choices = pool.filter((i) => i >= min && i < max && !deck.includes(i));
      deck.push(choices[Math.floor(Math.random() * choices.length)]);
    }
    local = { deck, index: 0, bill: [] };
    viewKey = "";
    solo();
  }
  function solo() {
    if (!local) return reset();
    const { deck, index, bill } = local;
    const key = "solo-" + index + "-" + bill.length;
    if (viewKey === key) return;
    viewKey = key;
    const item = products[deck[index]],
      entry = bill[index];
    const total = bill.reduce((sum, b) => sum + b.pts, 0);
    render(deck[index], index + 1, total, entry?.guess, entry && item.price, entry?.pts);
    if (!entry) {
      form((guess) => {
        const pts = points(guess, item.price);
        bill.push({ guess, pts });
        solo();
        if (pts === 100 || (index === 4 && total + pts >= 350)) celebrate();
      });
    } else {
      if (index === 4) {
        heading("Your receipt · " + total + " / 500");
        bill.forEach((e, i) =>
          row(products[deck[i]].name, money(e.guess) + " → " + money(products[deck[i]].price), "+" + e.pts),
        );
      }
      advance(index === 4, () => {
        if (index === 4) reset();
        else {
          local.index++;
          solo();
        }
      });
    }
  }
  function heading(title) {
    const h = document.createElement("h4");
    h.textContent = title;
    root.append(h);
  }
  function row(...values) {
    const line = document.createElement("div");
    line.className = "receipt-line";
    for (const value of values) {
      const span = document.createElement("span");
      span.textContent = value;
      line.append(span);
    }
    root.append(line);
  }
  function advance(done, go, disabled = false) {
    if (!go) {
      heading("Waiting for the host…");
      return;
    }
    const b = document.createElement("button");
    b.id = "price-next";
    b.className = "primary-button";
    b.textContent = disabled
      ? "Waiting for a friend…"
      : done
        ? "Play again"
        : done === null
          ? "Start match"
          : "Next item →";
    b.disabled = disabled;
    b.onclick = async () => {
      b.disabled = true;
      try {
        await go();
      } finally {
        b.disabled = false;
      }
    };
    root.append(b);
  }
  function render(id, step, total, guess, target, pts, online = false) {
    const { name, qty, url } = products[id],
      store = id < 16 ? "BigBasket" : id < 24 ? "IKEA India" : "Apple India";
    const diff = guess - target;
    const note =
      guess === null
        ? "Joining next item"
        : !guess
          ? "Time’s up"
          : !diff
            ? "Spot on!"
            : money(Math.abs(diff)) + (diff > 0 ? " too high" : " too low");
    error.textContent = "";
    root.innerHTML = `
    <div class="price-top"><span>Item ${step} / 5</span><span id="price-clock"></span><span>${total} pts</span></div>
    <div class="price-track">${Array.from({ length: 5 }, (_, i) => '<i class="' + (i < step ? "filled" : "") + '"></i>').join("")}</div>
    <div class="price-ticket ${target ? "opened" : ""}">
     <div class="price-picture" style="background-image:url(${id < 16 ? "market" : "goods"}.webp);background-position:${((id % 4) * 100) / 3}% ${(Math.floor((id % 16) / 4) * 100) / 3}%"></div>
     <small>${store}</small><h3>${name}</h3><b>${qty}</b>
    </div>
    ${
      target
        ? `<div class="price-stamp" role="status"><strong>${money(target)}</strong>
    <span>${note}<br><b>${guess === null ? "" : "+" + pts + " pts"}</b></span></div>
    <div class="price-source">${guess ? "You guessed " + money(guess) + " · " : ""}<a href="${url}" target="_blank" rel="noopener noreferrer">View listing</a><br>Rounded snapshot · Prices can vary</div>`
        : ""
    }
    ${online && !target ? '<div id="price-count"></div>' : ""}`;
  }
  function form(send) {
    const f = document.createElement("form");
    f.id = "price-form";
    f.innerHTML =
      '<label>₹<input id="price-input" aria-label="Price in whole rupees" inputmode="numeric" placeholder="Your guess" autocomplete="off" required></label><button class="primary-button">Lock in</button>';
    root.append(f);
    f.onsubmit = async (e) => {
      e.preventDefault();
      const input = f.querySelector("input"),
        button = f.querySelector("button");
      if (button.disabled) return;
      if (!/^[1-9][0-9]{0,5}$/.test(input.value.trim())) {
        error.textContent = "Enter ₹1 to ₹9,99,999 in whole rupees.";
        return;
      }
      error.textContent = "";
      button.disabled = true;
      input.disabled = true;
      try {
        await send(Number(input.value));
      } catch (err) {
        if (f.isConnected) error.textContent = err.message;
      } finally {
        button.disabled = false;
        input.disabled = false;
      }
    };
  }
  function online(snap, send, start) {
    const { state: s, me, is_host } = snap;
    const players = s.players,
      player = players.find((p) => p.id === me);
    const locked = s.locked?.includes(me);
    // Other players locking in must never replace a focused input.
    const key = [snap.id, s.round, s.phase, is_host, players.length, locked].join("/");
    if (key !== viewKey) {
      viewKey = key;
      error.textContent = "";
      if (s.phase === "lobby") {
        root.innerHTML =
          '<div class="price-ticket"><strong class="price-tag">₹?</strong><h3>Five price tags</h3><b>20 seconds each · Closest wins more points</b></div>';
        players.forEach((p) => row(p.name, p.id === me ? "You" : "Ready"));
        advance(null, is_host && start, players.length < 2);
        return;
      }
      const step = s.seen.length;
      render(
        s.seen[step - 1],
        step,
        player.match_points ?? 0,
        player.match_points === undefined ? null : s.guesses?.[me],
        s.target,
        player.round_score,
        true,
      );
      if (s.phase === "playing") {
        if (locked) heading("Guess locked ✓");
        else form(send);
      } else {
        const final = step === 5,
          rank = final ? "match_points" : "round_score";
        const sorted = players.filter((p) => p.match_points !== undefined).sort((a, b) => b[rank] - a[rank]);
        const best = sorted[0][rank];
        const winners = sorted.filter((p) => p[rank] === best).map((p) => (p.id === me ? "You" : p.name));
        heading(
          (final ? "Final standings" : "This item") +
            " · " +
            (best ? (winners.length > 1 ? "Tie · " : "Winner · ") + winners.join(" & ") : "No points"),
        );
        for (const p of sorted)
          row(
            p.id === me ? "You" : p.name,
            s.guesses[p.id] ? money(s.guesses[p.id]) : "—",
            "+" + p.round_score + " · " + p.match_points + " pts",
          );
        advance(final, is_host && start, players.length < 2);
      }
    }
    if (s.phase === "playing")
      byId("price-count").textContent = s.locked.length + " / " + players.length + " locked in";
  }
  function clock(sec) {
    const t = byId("price-clock");
    if (!t) return;
    t.textContent = Math.max(0, sec) + "s";
    t.classList.toggle("urgent", sec <= 5);
  }
  return { reset, solo, online, clock };
})();
