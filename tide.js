"use strict";
const tide = (() => {
  const $ = (id) => document.getElementById(id);
  const node = (tag, cls, text) => {
    const el = document.createElement(tag);
    el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  };
  const quiet = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const svg = (body, w = 32, h = 20) =>
    '<svg aria-hidden="true" viewBox="0 0 ' +
    w +
    " " +
    h +
    '" shape-rendering="crispEdges">' +
    body +
    "</svg>";
  function animate(el, frames, ms, delay = 0, permanent = false) {
    if (quiet() || !el.getClientRects().length) return;
    return el.animate(frames, {
      duration: ms,
      delay,
      easing: "ease-in-out",
      fill: permanent ? "forwards" : "none",
    });
  }
  function fly(source, target, piece, delay = 0, ms = 630) {
    if (quiet() || !source?.getClientRects().length || !target?.getClientRects().length) return;
    const a = source.getBoundingClientRect(),
      b = target.getBoundingClientRect();
    const el = node("div", "traveller");
    el.setAttribute("aria-hidden", "true");
    el.append(piece);
    document.body.append(el);
    const x = a.left + a.width / 2,
      y = a.top + a.height / 2,
      dx = b.left + b.width / 2 - x,
      dy = b.top + b.height / 2 - y;
    el.style.left = x + "px";
    el.style.top = y + "px";
    const anim = el.animate(
      [
        { opacity: 0, transform: "translate(-50%,-50%) scale(.7)" },
        { opacity: 1, offset: 0.14 },
        {
          transform:
            "translate(-50%,-50%) translate(" + dx * 0.5 + "px," + (dy * 0.5 - 32) + "px) scale(1.1)",
          offset: 0.5,
        },
        { opacity: 1, transform: "translate(-50%,-50%) translate(" + dx + "px," + dy + "px) scale(.55)" },
      ],
      { delay, duration: ms, easing: "ease-in-out", fill: "both" },
    );
    anim.onfinish = anim.oncancel = () => el.remove();
  }
  document.addEventListener(
    "click",
    (e) => {
      if (e.target.closest(".wordmark,.game-nav-item,#restart-button"))
        document.querySelectorAll(".traveller").forEach((el) => el.remove());
    },
    true,
  );

  // Dive to an actual submitted depth. The unsearched band never exposes the target.
  const dive = node("div", "deep-sea");
  dive.innerHTML =
    '<div class="zone"></div><div class="depth-lines"></div><div class="air"></div><div class="sub">' +
    svg(
      '<path fill="#ffc54f" stroke="#14162d" stroke-width="1.5" d="M2 7h3v2h3V6h4V4h3V1h6v3h-3v2h6v2h4v2h2v5h-3v2H9v-2H6v-2H5v2H2z"/><path fill="#db663e" d="M9 14h18v2H9z"/><path fill="#173452" d="M12 9h4v4h-4zm7 0h4v4h-4Z"/><path fill="#9af8ff" d="M12 9h3v2h-3zm7 0h3v2h-3Z"/>',
    ) +
    '<span></span></div><div class="treasure">' +
    svg(
      '<path fill="#813522" stroke="#150d29" d="M3 7h2V4h22v3h2v11H3Z"/><path fill="#ffc954" d="M3 9h26v2H3zm4-5h3v14H7zm15 0h3v14h-3zm-8 4h4v6h-4Z"/>',
    ) +
    "</div>";
  $("depth-map").before(dive);
  for (let i = 0; i <= 4; i++) {
    const tick = node("b", "", i * 25 + " m");
    tick.style.top = i * 25 + "%";
    dive.querySelector(".depth-lines").append(tick);
  }
  function depth(n, lo, hi, reveal) {
    const sub = dive.querySelector(".sub"),
      zone = dive.querySelector(".zone");
    sub.style.top = 10 + 0.8 * n + "%";
    sub.querySelector("span").textContent = n + " m";
    zone.style.top = 10 + 0.8 * (lo - 1) + "%";
    zone.style.height = 0.8 * (hi - lo + 1) + "%";
    const treasure = dive.querySelector(".treasure");
    treasure.hidden = !reveal;
    if (reveal) treasure.style.top = 10 + 0.8 * lo + "%";
    if (n)
      animate(sub.querySelector("svg"), [{ rotate: "0deg" }, { rotate: "9deg" }, { rotate: "0deg" }], 650);
  }
  function scan() {
    const ring = node("i", "scan-wave");
    dive.querySelector(".sub").append(ring);
    ring.animate(
      [
        { opacity: 1, scale: ".1" },
        { opacity: 0, scale: "8" },
      ],
      { duration: quiet() ? 1 : 900 },
    ).onfinish = () => ring.remove();
  }
  // A tilting beam compares the two prices. Heavier values go down.
  function weigh(root, guess, target, format) {
    if (!target || !guess) return;
    const scale = node("div", "market-scale"),
      tilt = Math.atan((target - guess) / target) * 12;
    scale.style.setProperty("--tilt", tilt + "deg");
    scale.innerHTML =
      '<i></i><div class="balance"><b><small>You</small>' +
      format(guess) +
      "</b><b><small>Market</small>" +
      format(target) +
      "</b></div>";
    scale.classList.toggle("level", guess === target);
    root.querySelector(".price-ticket").after(scale);
    animate(
      scale.lastChild,
      [
        { rotate: "0deg" },
        { rotate: tilt * 1.3 + "deg" },
        { rotate: tilt * 0.8 + "deg" },
        { rotate: tilt + "deg" },
      ],
      850,
    );
  }
  // Salvaged letters hang above the board and preserve every exact position.
  const flags = node("div", "flags");
  $("wordle-board").before(flags);
  function signal(rows, moving) {
    flags.hidden = !rows.length;
    flags.replaceChildren();
    for (let i = 0; i < 5; i++) {
      const index = rows.findIndex((r) => r.hints[i] === "correct"),
        slot = node("b", index >= 0 ? "known" : "", index < 0 ? "·" : rows[index].word[i]);
      flags.append(slot);
      if (moving && index >= 0 && index === rows.length - 1) {
        const tile = $("wordle-board").children[index * 5 + i];
        fly(tile, slot, node("b", "signal-letter", slot.textContent), 290 + i * 90, 430);
        animate(slot, [{ opacity: 0 }, { opacity: 1 }], 140, 650 + i * 90);
      }
    }
    flags.classList.toggle("delivered", flags.children.length === flags.querySelectorAll(".known").length);
  }
  // The cab pulls each submitted number. Incorrect loads leave an empty red car.
  window.tideSignal = signal;
  const rail = node("div", "rail-yard");
  $("train-line").before(rail);
  const engine = svg(
    '<path fill="#f47a58" d="M1 3h12v6h7V5h-2V2h8v3h-2v4h4v5h3v2H1Z"/><path fill="#fff5bc" d="M4 5h6v5H4zm22 5h3v3h-3z"/><path fill="#141931" d="M2 15h26v3H2Z"/><path fill="#a7cfea" d="M4 15h4v4H4zm9 0h4v4h-4zm9 0h4v4h-4z"/>',
  );
  function train() {
    rail.replaceChildren();
    const cab = node("div", "engine");
    cab.innerHTML = engine;
    rail.append(cab);
  }
  function loadCar(value, hit, actual) {
    const car = node("b", "freight " + (hit ? "" : "empty-load"), hit ? value : "×");
    car.title = hit ? "Delivered " + value : "You entered " + value + ". Correct load " + actual;
    rail.lastChild.before(car);
    fly($("math-input"), car, node("b", "cargo-no", value));
    animate(car, [{ opacity: 0.2 }, { opacity: 1 }], 200, 420);
    animate(rail.lastChild, [{ transform: "translateX(-18px)" }, { transform: "translateX(0)" }], 470);
  }
  // Each discovered pair swims off the board and into a separate reef.
  const reef = node("div", "aquarium");
  $("memory-grid").before(reef);
  function rescue(a, b, count) {
    const fish = node("div", "reef-friend");
    fish.innerHTML = a.querySelector("i:last-child").innerHTML;
    fish.style.setProperty("--swim", 3.2 + count * 0.37 + "s");
    reef.append(fish);
    for (const card of [a, b]) fly(card, fish, fish.cloneNode(true), 150);
    animate(fish, [{ opacity: 0 }, { opacity: 1 }], 330, 600);
  }
  function drift(a, b) {
    const x = a.getBoundingClientRect(),
      y = b.getBoundingClientRect();
    for (const [card, k] of [
      [a, 1],
      [b, -1],
    ])
      animate(
        card,
        [
          { transform: "none" },
          { transform: "translate(" + (y.x - x.x) * k + "px," + (y.y - x.y) * k + "px)" },
        ],
        450,
        250,
      );
  }
  // Crossing a line launches a crab across the actual winning rafts.
  function bridge(line) {
    if (!line) return;
    const board = $("ttt-board"),
      crab = node("div", "runner");
    crab.innerHTML = svg(
      '<path fill="#ff7950" stroke="#351835" d="M1 3h3v3h3V3h3v8h2V7h8v4h2V3h3v3h3V3h3v10h-5v2h3v4h-4v-2h-3v2h-4v-2h-4v2h-4v-2H7v2H3v-4h3v-2H1Z"/><path fill="white" d="M10 9h4v4h-4zm8 0h4v4h-4Z"/><path d="M11 10h2v3h-2zm8 0h2v3h-2Z"/>',
    );
    const pos = (i) => ({
      left: (((i % 3) + 0.5) / 3) * 100 + "%",
      top: ((Math.floor(i / 3) + 0.5) / 3) * 100 + "%",
    });
    Object.assign(crab.style, pos(line[2]));
    board.append(crab);
    animate(
      crab,
      line.map((n, k) => ({ ...pos(n), rotate: (k % 2 ? -9 : 9) + "deg" })),
      1250,
    );
  }
  function impact(win, tie, winner) {
    const left = $("your-pick"),
      right = $("bot-pick");
    if (tie) {
      [left, right].forEach((el, i) =>
        animate(el, [{ translate: "0" }, { translate: (i ? -22 : 22) + "px" }, { translate: "0" }], 420),
      );
      return;
    }
    const a = win ? left : right,
      b = win ? right : left;
    animate(
      a,
      [
        { translate: "0", rotate: "0deg" },
        { translate: (win ? 55 : -55) + "% -8%", rotate: (win ? 22 : -22) + "deg" },
        { translate: "0", rotate: "0deg" },
      ],
      480,
    );
    const loser = b.querySelector("svg");
    if (winner === 0)
      animate(loser, [{ scale: "1" }, { scale: "1.3 .15", translate: "0 30%" }, { scale: "1" }], 650, 190);
    if (winner === 1)
      animate(
        loser,
        [
          { rotate: "0deg", scale: "1" },
          { rotate: "160deg", scale: ".05" },
          { rotate: "360deg", scale: "1" },
        ],
        790,
        160,
      );
    if (winner === 2) {
      const cut = loser.cloneNode(true);
      cut.classList.add("half-paper");
      b.append(cut);
      const clip = "inset(0 50% 0 0)";
      animate(
        loser,
        [{ clipPath: clip }, { clipPath: clip, translate: "-25% 10%", rotate: "-16deg" }, { clipPath: clip }],
        640,
        160,
      );
      const motion = animate(
        cut,
        [{ translate: "0" }, { translate: "25% 10%", rotate: "16deg" }, { translate: "0" }],
        640,
        160,
      );
      if (motion) motion.onfinish = () => cut.remove();
      else cut.remove();
    }
  }
  // A passing crest records the actual tap. Movement begins only after the signal.
  const surf = node("div", "surf-break");
  $("reaction-pad").prepend(surf);
  surf.innerHTML =
    '<div class="swell"></div><div class="rider">' +
    svg(
      '<path fill="#fff9c4" d="M1 15h30v2h-4v2H5v-2H1Z"/><path fill="#ef604f" d="M12 6h7v5h-3v2h-4z"/><path fill="#251732" d="M15 1h6v5h-6zm-4 10h4v2h-3v2H7v-2h4zm6 0h3v2h4v2h-6v-2h-1Z"/><path fill="#ffc578" d="M6 7h6v2H6zm13 0h8v2h-8z"/>',
    ) +
    "</div>";
  function ride(state, ms) {
    surf.dataset.step = state;
    const rider = surf.lastChild;
    rider.getAnimations().forEach((a) => a.cancel());
    rider.style.left = state === "result" ? Math.min(88, 6 + ms * 0.14) + "%" : "6%";
    if (state === "go" && !quiet())
      rider.animate([{ left: "6%" }, { left: "88%" }], { duration: 585, easing: "linear", fill: "forwards" });
    if (state === "early")
      animate(
        rider,
        [
          { translate: "0", rotate: "0deg" },
          { translate: "0 25px", rotate: "160deg" },
        ],
        500,
        0,
        true,
      );
    if (state === "result")
      animate(
        rider,
        [{ translate: "0" }, { translate: "0 -17px", rotate: "-15deg" }, { translate: "0" }],
        460,
      );
  }
  const towers = node("div", "towers");
  $("beacons").before(towers);
  function light(n) {
    if (!n || !towers.childElementCount) {
      towers.replaceChildren();
      for (let i = 0; i < 3; i++) {
        const tower = node("div", "watchtower");
        tower.innerHTML =
          "<i></i>" +
          svg(
            '<path fill="#ff795b" d="M7 7h8l3 22H4Z"/><path fill="#fff2ca" d="M6 11h10v4H6zm-1 8h12v4H5z"/><path fill="#263153" d="M4 5h14v3H4zm5 19h4v5H9zM3 29h16v2H3Z"/><path fill="#ee6842" d="M3 5 11 0l8 5Z"/><path fill="currentColor" d="M7 5h8v4H7Z"/>',
            22,
            32,
          );
        towers.append(tower);
      }
    }
    [...towers.children].forEach((t, i) => {
      t.classList.toggle("lit", n >= 4 * (i + 1));
      t.style.setProperty("--charge", Math.min(1, Math.max(0, n / 4 - i)));
    });
  }
  function bolt(source, n) {
    fly(source, towers.children[Math.floor((n - 1) / 4)], node("b", "charge", "✦"), 0, 260);
  }
  return {
    fly,
    depth,
    scan,
    weigh,
    signal,
    train,
    loadCar,
    rescue,
    drift,
    reef,
    bridge,
    impact,
    ride,
    light,
    bolt,
  };
})();
