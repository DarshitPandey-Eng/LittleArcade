"use strict";
const localGames = (() => {
  const $ = byId,
    one = (s) => document.querySelector(s),
    pick = (items) => items[Math.floor(Math.random() * items.length)];
  const resets = {},
    leaves = {};
  function shown(id) {
    return selectedGame === id && !document.body.classList.contains("browse") && !document.hidden;
  }
  function motion(node, frames, ms = 260, delay = 0) {
    if (!reducedMotion.matches && node) node.animate(frames, { duration: ms, delay, easing: "ease-out" });
  }
  function pop(node) {
    motion(node, [{ transform: "scale(.78)" }, { transform: "scale(1.12)" }, { transform: "scale(1)" }]);
  }
  function shake(node) {
    motion(
      node,
      [0, -6, 5, -4, 3, 0].map((x) => ({ transform: "translateX(" + x + "px)" })),
    );
  }
  function svg(body, view = "0 0 100 100") {
    return (
      '<svg aria-hidden="true" viewBox="' +
      view +
      '" stroke="#22213c" fill="none" stroke-linejoin="round" stroke-linecap="round" stroke-width="4">' +
      body +
      "</svg>"
    );
  }
  const face =
    '<path d="M39 50v5m22-5v5m-17 5q6 7 12 0"/><path d="M30 59h5m30 0h5" stroke="#ee849e" stroke-width="5"/>';
  const icons = {
    Rock: svg(
      '<path fill="#9296bb" d="M7 61 18 31 40 14 67 17 85 36 94 64 79 83 27 87 9 73Z"/><path fill="#c6ccea" d="M8 62 18 31 40 14 67 17 85 36 68 73 27 77Z" stroke="none"/><path d="M21 42l5-9 15-11m9 0 8 1" stroke="white" stroke-width="6"/><path d="M78 41l7-5m-6 32 5 5M28 77l-1 9" stroke-width="3"/>' +
        face,
    ),
    Paper: svg(
      '<path fill="#7bd4cd" d="M17 23 70 9 92 80 34 94Z"/><path fill="#fffaf1" d="M16 8h47l19 19v60H16Z"/><path fill="#8ae4e3" d="M63 8v20h19Z"/><path d="M27 23h21M27 33h34m-33 42h39" stroke="#72a6ca" stroke-width="3"/>' +
        face,
    ),
    Scissors: svg(
      '<g class="blade"><path d="M40 70 76 8Q88 22 60 50L43 74Z" fill="#d6f1ff"/><circle cx="29" cy="74" r="17" fill="#ff7559"/><circle cx="29" cy="74" r="7" fill="white"/></g><g class="blade"><path d="M60 70 24 8Q12 22 40 50L57 74Z" fill="#fff"/><circle cx="71" cy="74" r="17" fill="#ff9c5a"/><circle cx="71" cy="74" r="7" fill="white"/></g><circle cx="50" cy="49" r="7" fill="#ffd958"/>',
    ),
    Byte: svg(
      '<path d="M50 14v16"/><circle cx="50" cy="12" r="7" fill="#ff9672"/><rect x="5" y="43" width="90" height="26" rx="8" fill="#937cf5"/><rect x="13" y="25" width="74" height="60" rx="18" fill="#fcfaff"/><rect x="22" y="36" width="56" height="35" rx="12" fill="#282547"/><path stroke="#87ffcf" stroke-width="5" d="M35 48v7m30-7v7m-20 3q5 6 10 0"/>',
    ),
    Star: svg(
      '<path fill="#ffcf43" d="M50 5 64 34 95 39 72 61 78 92 50 77 22 92 28 61 5 39 36 34Z"/>' + face,
    ),
    Crown: svg(
      '<path d="M20 78 8 24 34 45 50 13 67 45 92 24 80 78Z" fill="#ffcd46"/><path d="M20 73h60v13H20Z" fill="#ff985e"/><path d="M50 47l8 10-8 9-8-9Z" fill="#ff7085"/><path d="M9 24h.1M50 13h.1M92 24h.1" stroke-width="10"/>',
    ),
    Bolt: svg(
      '<path d="M53 5 13 60h32L37 95l50-59H55L67 5Z" fill="#ffdb51"/><path d="M27 53 49 23" stroke="#fff"/>',
    ),
    Scope: svg(
      '<circle cx="42" cy="41" r="34" fill="#fff"/><path d="m68 68 20 20" stroke-width="17"/><path d="m68 68 20 20" stroke-width="9" stroke="#ff9768"/><circle cx="42" cy="41" r="26" fill="#99dffd"/><path d="M26 35q4-10 15-10" stroke="white"/><path d="M36 43v3m14-3v3m-10 5q3 4 7 0"/>',
    ),
    Heart: svg('<path d="M50 89Q-6 48 10 24 27 3 50 29 74 3 90 24 105 49 50 89Z" fill="#ff91b1"/>' + face),
  };
  const covers = {};
  for (const [id, , paint, art] of catalogue) {
    covers[id] = svg(art, "0 0 90 76");
    const badge = one('[data-game="' + id + '"] .nav-number');
    if (badge) {
      badge.innerHTML = covers[id];
      badge.style.background = paint;
    }
  }
  one('[data-id="rps"] .cover').innerHTML = icons.Scissors;
  function tabs(id, names, initial, change) {
    const row = $(id);
    row.className = "switches";
    const buttons = names.map((text, n) => {
      const b = document.createElement("button");
      b.textContent = text;
      b.type = "button";
      b.setAttribute("aria-pressed", n === initial);
      b.onclick = () => {
        if (b.getAttribute("aria-pressed") === "true") return;
        buttons.forEach((other) => other.setAttribute("aria-pressed", other === b));
        change(n);
      };
      row.append(b);
      return b;
    });
  }
  function clearResult(id) {
    $(id).querySelector(".prize")?.remove();
  }
  function result(id, title, line, won = true, replay = resets[id]) {
    clearResult(id);
    const box = document.createElement("div");
    box.className = "prize " + (won ? "gold" : "silver");
    box.setAttribute("role", "status");
    box.innerHTML =
      (won ? icons.Crown : icons.Byte) +
      "<div><strong></strong><small></small></div><button>Play again</button>";
    box.querySelector("strong").textContent = title;
    box.querySelector("small").textContent = line;
    box.querySelector("button").onclick = replay;
    $(id).append(box);
    if (shown(id)) {
      if (won) celebrate();
      else cue("end");
    }
  }
  // A first-to-three duel. Byte commits to a legal move before the reveal.
  {
    const id = "rps",
      moves = ["Rock", "Paper", "Scissors"],
      arena = one(".arena");
    let mode = 0,
      points,
      history,
      busy,
      timer;
    const buttons = moves.map((name, i) => {
      const b = document.createElement("button");
      b.className = "rps-choice";
      b.dataset.move = name;
      b.innerHTML = icons[name] + "<strong>" + name + "</strong>";
      b.onclick = () => play(i);
      $("moves").append(b);
      return b;
    });
    const last = () => history.at(-1);
    function controls() {
      buttons.forEach((b, i) => {
        const locked = mode === 1 && last()?.a === i;
        b.disabled = busy || locked || points.includes(3);
        b.classList.toggle("locked", locked);
        b.title = locked ? "On cooldown" : "";
      });
    }
    function play(a) {
      if (buttons[a].disabled || busy) return;
      const b = pick([0, 1, 2].filter((n) => !mode || last()?.b !== n));
      busy = true;
      controls();
      arena.className = "arena winding";
      $("duel-vs").textContent = "…";
      $("your-pick").innerHTML = icons.Star;
      $("bot-pick").innerHTML = icons.Byte;
      $("rps-status").textContent = "Ready…";
      $("rps-detail").textContent = "Round " + (history.length + 1);
      buttons.forEach((btn, n) => btn.classList.toggle("chosen", n === a));
      timer = setTimeout(
        () => {
          const d = (a - b + 3) % 3,
            win = d === 1,
            tie = d === 0;
          if (!tie) points[win ? 0 : 1]++;
          history.push({ a, b, d });
          busy = false;
          const verb = ["crushes", "covers", "cuts"];
          const winner = win ? a : b;
          arena.className = "arena " + (tie ? "tie" : win ? "left" : "right") + " hit-" + winner;
          $("your-pick").innerHTML = icons[moves[a]];
          $("bot-pick").innerHTML = icons[moves[b]];
          $("duel-vs").textContent = tie ? "=" : "VS";
          $("rps-you").textContent = points[0];
          $("rps-computer").textContent = points[1];
          $("rps-status").textContent = tie ? "A tie!" : win ? "Your point!" : "Byte scores!";
          $("rps-detail").textContent = tie
            ? "Both picked " + moves[a].toLowerCase() + "."
            : moves[winner] + " " + verb[winner] + " " + moves[win ? b : a].toLowerCase() + ".";
          $("rps-history").innerHTML = history
            .slice(-7)
            .map((r) => '<span class="outcome-' + r.d + '">' + ["Tie", "You", "Byte"][r.d] + "</span>")
            .join("");
          controls();
          if (!tie) pop($(win ? "rps-you" : "rps-computer"));
          if (points.includes(3)) {
            $("moves").hidden = true;
            result(
              id,
              win ? "Match won!" : "Byte takes it",
              points.join(" – ") + " · " + history.length + " rounds",
              win,
            );
          } else if (shown(id)) cue(tie ? "tap" : win ? "right" : "miss");
        },
        reducedMotion.matches ? 0 : 520,
      );
    }
    function reset() {
      clearTimeout(timer);
      clearResult(id);
      busy = false;
      points = [0, 0];
      history = [];
      arena.className = "arena";
      $("moves").hidden = false;
      $("your-pick").innerHTML = icons.Star;
      $("bot-pick").innerHTML = icons.Byte;
      $("rps-history").textContent = "";
      $("duel-vs").textContent = "VS";
      $("rps-you").textContent = $("rps-computer").textContent = "0";
      $("rps-status").textContent = "Pick your move";
      $("rps-detail").textContent = mode
        ? "Neither player can repeat their last move."
        : "First to three points wins the match.";
      buttons.forEach((b) => b.classList.remove("chosen"));
      controls();
    }
    tabs("rps-mode", ["Classic", "Lockout"], 0, (n) => {
      mode = n;
      reset();
    });
    resets[id] = reset;
    reset();
  }
  // In Fade, each player's queue holds their three most recent marks.
  {
    const id = "ttt",
      cells = [...one("#ttt-board").children],
      status = $("ttt-status");
    const lines = [
      [0, 1, 2],
      [3, 4, 5],
      [6, 7, 8],
      [0, 3, 6],
      [1, 4, 7],
      [2, 5, 8],
      [0, 4, 8],
      [2, 4, 6],
    ];
    let mode = 0,
      turn,
      marks,
      queues,
      over,
      turns,
      botTimer,
      scores = [0, 0];
    const symbol = (n) => (n === 1 ? "X" : "O");
    const win = (grid, n) => lines.find((line) => line.every((i) => grid[i] === n));
    function next(grid, order, n, i) {
      const g = grid.slice(),
        q = order.map((a) => a.slice());
      if (mode === 2 && q[n].length === 3) g[q[n].shift()] = 0;
      g[i] = n;
      q[n].push(i);
      return [g, q];
    }
    // Negamax with a limited horizon for the cyclic board.
    function search(grid, order, n, depth, alpha, beta) {
      if (win(grid, 3 - n)) return -100 - depth;
      if (!depth || !grid.includes(0)) return 0;
      let best = -Infinity;
      for (const i of [4, 0, 2, 6, 8, 1, 3, 5, 7]) {
        if (grid[i]) continue;
        const [g, q] = next(grid, order, n, i);
        best = Math.max(best, -search(g, q, 3 - n, depth - 1, -beta, -alpha));
        alpha = Math.max(alpha, best);
        if (alpha >= beta) break;
      }
      return best;
    }
    function bot() {
      const choices = marks.flatMap((n, i) => (n ? [] : [i]));
      const values = choices.map((i) => {
        const [g, q] = next(marks, queues, 2, i);
        return -search(g, q, 1, mode === 2 ? 5 : 8, -Infinity, Infinity);
      });
      move(pick(choices.filter((_, i) => values[i] === Math.max(...values))));
    }
    function draw() {
      const waiting = mode !== 1 && turn === 2;
      cells.forEach((cell, i) => {
        const n = marks[i],
          fading = mode === 2 && n === turn && queues[turn].length === 3 && queues[turn][0] === i && !over;
        cell.disabled = over || !!n || waiting;
        cell.classList.toggle("fades", fading);
        cell.classList.toggle("player-o", n === 2);
        cell.setAttribute(
          "aria-label",
          "Square " + (i + 1) + (n ? ", " + symbol(n) : ", empty") + (fading ? ", vanishes next" : ""),
        );
        if (Number(cell.dataset.n) !== n) {
          cell.dataset.n = n;
          cell.innerHTML = n
            ? svg(
                n === 1
                  ? '<path pathLength="1" d="M23 23L77 77M77 23L23 77"/>'
                  : '<circle pathLength="1" cx="50" cy="50" r="31"/>',
              )
            : "";
        }
      });
      if (!over)
        status.textContent = waiting
          ? "Byte is thinking…"
          : mode === 1
            ? symbol(turn) + " to play"
            : mode === 2 && queues[turn].length === 3
              ? "Your ringed X will vanish"
              : "Your turn · X";
      $("ttt-tally").textContent =
        (mode === 1 ? "X" : "You") +
        "   " +
        scores[0] +
        "  —  " +
        scores[1] +
        "   " +
        (mode === 1 ? "O" : "Byte");
    }
    function move(i) {
      if (over || marks[i]) return;
      [marks, queues] = next(marks, queues, turn, i);
      turns++;
      const line = win(marks, turn);
      over = !!line || !marks.includes(0) || turns >= 30;
      if (!over) turn = 3 - turn;
      if (line) scores[turn - 1]++;
      draw();
      if (over) {
        const title = line
          ? mode === 1
            ? symbol(turn) + " wins!"
            : turn === 1
              ? "You win!"
              : "Byte wins!"
          : "Draw!";
        status.textContent = title;
        line?.forEach((j, k) => {
          cells[j].classList.add("winning-cell");
          motion(
            cells[j],
            [{ transform: "scale(1)" }, { transform: "scale(1.1)" }, { transform: "scale(1)" }],
            360,
            k * 95,
          );
        });
        if (line) {
          const bar = document.createElement("i");
          bar.id = "strike";
          const angle =
            line[0] === 2 && line[2] === 6
              ? -45
              : line[0] % 3 === line[2] % 3
                ? 90
                : line[2] - line[0] === 8
                  ? 45
                  : 0;
          bar.style.cssText =
            "top:" +
            ((Math.floor(line[1] / 3) + 0.5) * 100) / 3 +
            "%;left:" +
            (((line[1] % 3) + 0.5) * 100) / 3 +
            "%;width:" +
            (Math.abs(angle) === 45 ? 106 : 81) +
            "%;rotate:" +
            angle +
            "deg";
          $("ttt-board").append(bar);
        }
        result(
          id,
          title,
          turns + " turns · " + (mode === 2 ? "Fade" : "Classic"),
          !!line && (mode === 1 || turn === 1),
          reset,
        );
      } else if (mode !== 1 && turn === 2) botTimer = setTimeout(bot, 370);
      else if (shown(id)) cue("key");
    }
    function reset() {
      clearTimeout(botTimer);
      clearResult(id);
      $("strike")?.remove();
      cells.forEach((c) => c.classList.remove("winning-cell"));
      turn = 1;
      queues = [[], [], []];
      marks = Array(9).fill(0);
      over = false;
      turns = 0;
      draw();
    }
    cells.forEach(
      (c, i) =>
        (c.onclick = () => {
          if (!c.disabled) move(i);
        }),
    );
    tabs("ttt-mode", ["Vs Byte", "2 players", "Fade"], 0, (n) => {
      mode = n;
      scores = [0, 0];
      reset();
    });
    resets[id] = () => {
      scores = [0, 0];
      reset();
    };
    reset();
  }
  // Seven steps are sufficient with binary search.
  {
    const id = "guess",
      input = $("guess-input"),
      form = $("guess-form"),
      hint = $("guess-status");
    let secret, lo, hi, used;
    function paint() {
      $("floor").textContent = lo;
      $("ceiling").textContent = hi;
      one("#range i").style.cssText = "left:" + (lo - 1) + "%;width:" + (hi - lo + 1) + "%";
      $("guess-attempts").textContent = 7 - used;
      input.placeholder = lo + " – " + hi;
    }
    function reset() {
      clearResult(id);
      secret = Math.floor(Math.random() * 100) + 1;
      lo = 1;
      hi = 100;
      used = 0;
      $("scope").innerHTML = icons.Scope;
      $("trail").replaceChildren();
      form.hidden = false;
      input.value = "";
      hint.textContent = "Take your first guess";
      paint();
    }
    form.onsubmit = (e) => {
      e.preventDefault();
      if (form.hidden) return;
      const n = Number(input.value);
      if (!/^\d+$/.test(input.value.trim()) || n < lo || n > hi) {
        shake(form);
        cue("miss");
        hint.textContent = "Try " + lo + " to " + hi + ". No guess used.";
        input.select();
        return;
      }
      const chip = document.createElement("b");
      chip.textContent = n + (n === secret ? " ✓" : n < secret ? " ↑" : " ↓");
      $("trail").append(chip);
      pop(chip);
      used++;
      if (n === secret || used === 7) {
        const solved = n === secret;
        lo = hi = secret;
        form.hidden = true;
        hint.textContent = "Hidden number · " + secret;
        $("scope").innerHTML = solved ? icons.Crown : icons.Byte;
        result(
          id,
          solved ? "Cracked it!" : "Out of guesses",
          solved ? "Solved in " + used + " of 7" : "The number was " + secret,
          solved,
        );
      } else {
        if (n < secret) lo = n + 1;
        else hi = n - 1;
        hint.textContent = (n < secret ? "Go higher" : "Go lower") + " · " + (hi - lo + 1) + " left";
        motion($("scope"), [
          { transform: "translateY(0)" },
          { transform: "translateY(" + (n < secret ? -14 : 14) + "px)" },
          { transform: "none" },
        ]);
        input.value = "";
        input.focus();
        cue(n < secret ? "right" : "key");
      }
      paint();
    };
    resets[id] = reset;
    reset();
  }
  {
    const id = "memory",
      grid = $("memory-grid"),
      status = $("memory-status");
    let pairs = 6,
      first,
      busy,
      found,
      moves,
      streak,
      best,
      wait;
    function shuffle(arr) {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    }
    function count() {
      $("memory-pairs").textContent = found + " / " + pairs;
      $("memory-moves").textContent = moves;
    }
    function hide(b) {
      b.classList.remove("revealed");
      b.setAttribute("aria-label", "Hidden card " + (+b.dataset.index + 1));
    }
    function flip(b) {
      if (busy || b === first || b.disabled) return;
      b.classList.add("revealed");
      b.setAttribute("aria-label", b.dataset.face);
      if (!first) {
        first = b;
        return;
      }
      const a = first;
      first = null;
      moves++;
      if (a.dataset.face === b.dataset.face) {
        found++;
        streak++;
        best = Math.max(best, streak);
        for (const el of [a, b]) {
          el.classList.add("matched");
          el.disabled = true;
          pop(el);
        }
        status.textContent = streak > 1 ? streak + " matches in a row!" : "Pair found!";
        if (found === pairs) {
          status.textContent = "All pairs found!";
          result(id, "Board cleared!", moves + " moves · Best streak " + best);
        } else cue(streak > 1 ? "bonus" : "right");
      } else {
        busy = true;
        streak = 0;
        status.textContent = "Remember those two";
        cue("miss");
        wait = setTimeout(() => {
          hide(a);
          hide(b);
          busy = false;
        }, 720);
      }
      count();
    }
    function reset() {
      clearTimeout(wait);
      clearResult(id);
      grid.replaceChildren();
      first = null;
      busy = false;
      found = moves = streak = best = 0;
      count();
      grid.dataset.size = pairs;
      status.textContent = "Flip two cards";
      const bag = shuffle(Object.keys(icons)).slice(0, pairs);
      shuffle([...bag, ...bag]).forEach((name, i) => {
        const b = document.createElement("button");
        b.className = "memory-tile";
        b.dataset.index = i;
        b.dataset.face = name;
        b.innerHTML = "<span><i></i><i>" + icons[name] + "</i></span>";
        hide(b);
        b.onclick = () => flip(b);
        grid.append(b);
      });
    }
    tabs("memory-mode", ["4 pairs", "6 pairs", "8 pairs"], 1, (n) => {
      pairs = 4 + 2 * n;
      reset();
    });
    resets[id] = reset;
    reset();
  }
  {
    const id = "reaction",
      pad = $("reaction-pad"),
      status = $("reaction-status");
    let state,
      timer,
      start,
      times = [],
      best = null;
    function show(next, title, caption) {
      state = pad.dataset.state = next;
      one(".reaction-symbol").innerHTML =
        icons[next === "early" ? "Byte" : next === "result" ? "Star" : "Bolt"];
      $("reaction-pad-heading").textContent = title;
      $("reaction-pad-caption").textContent = caption;
    }
    function draw() {
      $("times").replaceChildren();
      for (let i = 0; i < 3; i++) {
        const chip = document.createElement("b");
        chip.textContent = times[i] !== undefined ? times[i] + " ms" : "Run " + (i + 1);
        chip.classList.toggle("ready", i === times.length);
        $("times").append(chip);
      }
      $("reaction-best").textContent = best === null ? "—" : best + " ms";
    }
    function cancel() {
      if (state !== "waiting" && state !== "go") return;
      clearTimeout(timer);
      show("idle", "Ready?", "Tap to start");
      status.textContent = "Paused. Try this run again.";
    }
    const reset = () => {
      clearTimeout(timer);
      clearResult(id);
      times = [];
      draw();
      pad.disabled = false;
      show("idle", "Ready?", "Tap to start");
      status.textContent = "Wait for green before tapping.";
    };
    function tap() {
      if (pad.disabled) return;
      if (state === "waiting") {
        clearTimeout(timer);
        show("early", "Too early", "Tap to retry");
        status.textContent = "False start · No time recorded";
        cue("miss");
        shake(pad);
        return;
      }
      if (state === "go") {
        const ms = Math.max(1, Math.round(performance.now() - start));
        times.push(ms);
        best = best === null ? ms : Math.min(best, ms);
        show("result", ms + " ms", times.length < 3 ? "Tap for the next run" : "Set complete");
        draw();
        if (times.length === 3) {
          pad.disabled = true;
          const mid = times.slice().sort((a, b) => a - b)[1];
          status.textContent = "Median · " + mid + " ms";
          result(id, "Three clean starts", "Fastest · " + Math.min(...times) + " ms");
        } else {
          cue("right");
          status.textContent = ms === best ? "Session best!" : "Run " + times.length + " complete";
        }
        return;
      }
      show("waiting", "Hold…", "Wait for green");
      status.textContent = "Run " + (times.length + 1) + " of 3";
      timer = setTimeout(
        () => {
          if (!shown(id)) {
            cancel();
            return;
          }
          show("go", "Tap!", "Now");
          start = performance.now();
        },
        1250 + Math.random() * 2550,
      );
    }
    // Measure the press, so holding a finger through the signal cannot win.
    pad.onpointerdown = (e) => {
      if (e.isPrimary && e.button === 0) tap();
    };
    pad.onkeydown = (e) => {
      if ([" ", "Enter"].includes(e.key)) {
        e.preventDefault();
        if (!e.repeat) tap();
      }
    };
    pad.onclick = (e) => {
      if (!e.detail) tap();
    };
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) cancel();
    });
    leaves[id] = cancel;
    resets[id] = reset;
    reset();
  }
  {
    const id = "math",
      form = $("math-form"),
      input = $("math-input"),
      status = $("math-status"),
      equation = $("math-equation");
    let expert = false,
      total,
      score,
      combo,
      best,
      errors,
      answer,
      seen;
    const rand = (n) => 1 + Math.floor(Math.random() * n);
    function next() {
      let text;
      do {
        let op = pick(expert ? ["+", "−", "×", "÷"] : ["+", "−", "×"]),
          a = rand(expert ? 70 : 20),
          b = rand(expert ? 55 : 16);
        if (op === "×" || op === "÷") {
          a = rand(expert ? 16 : 10) + 1;
          b = rand(11) + 1;
        }
        if (op === "−" && a < b) [a, b] = [b, a];
        if (op === "÷") a *= b;
        const val = op === "+" ? a + b : op === "−" ? a - b : op === "×" ? a * b : a / b;
        const missing = expert && total % 2 === 1;
        text = (missing ? "?" : a) + " " + op + " " + b + " = " + (missing ? val : "?");
        answer = missing ? a : val;
      } while (seen.has(text));
      seen.add(text);
      equation.textContent = text;
      pop(equation);
      $("math-progress").textContent = total + 1 + " / 10";
    }
    function reset() {
      clearResult(id);
      $("review-math")?.remove();
      total = score = combo = best = 0;
      errors = [];
      seen = new Set();
      $("math-meter").value = 0;
      $("math-score").textContent = 0;
      $("combo").textContent = "Build a streak";
      form.hidden = false;
      input.value = "";
      status.textContent = expert ? "Find the missing number" : "Solve ten questions";
      next();
    }
    form.onsubmit = (e) => {
      e.preventDefault();
      if (total >= 10) return;
      const entry = input.value.trim();
      if (!/^\d+$/.test(entry)) {
        shake(form);
        status.textContent = "Use a whole number";
        return;
      }
      const hit = Number(entry) === answer;
      total++;
      if (hit) {
        score++;
        combo++;
        best = Math.max(best, combo);
        if (total !== 10) cue(combo >= 3 ? "bonus" : "right");
      } else {
        combo = 0;
        errors.push(equation.textContent.replace("?", answer));
        shake(form);
        cue("miss");
      }
      $("math-meter").value = total;
      $("math-score").textContent = score;
      $("combo").textContent = combo + " in a row";
      $("combo").classList.toggle("hot", combo >= 3);
      status.textContent = hit ? "Correct!" : errors.at(-1);
      input.value = "";
      if (total < 10) {
        next();
        input.focus();
        return;
      }
      form.hidden = true;
      equation.textContent = score + " / 10";
      if (errors.length) {
        const review = document.createElement("details");
        review.id = "review-math";
        const title = document.createElement("summary");
        title.textContent = "Review mistakes (" + errors.length + ")";
        review.append(title);
        for (const text of errors) {
          const line = document.createElement("p");
          line.textContent = text;
          review.append(line);
        }
        form.after(review);
      }
      result(
        id,
        score === 10 ? "Perfect ten!" : score >= 7 ? "Nicely solved!" : "Round complete",
        "Best streak · " + best,
        score >= 7,
      );
    };
    tabs("math-mode", ["Classic", "Expert"], 0, (n) => {
      expert = !!n;
      reset();
    });
    resets[id] = reset;
    reset();
  }
  // Arcade Rush shares one clock across three rotating rules.
  {
    const id = "rush",
      prompt = $("rush-prompt"),
      art = $("rush-art"),
      row = $("rush-choices"),
      note = $("rush-note"),
      go = $("rush-go");
    const shapes = ["Rock", "Paper", "Scissors"];
    let phase,
      points,
      strikes,
      deadline,
      key,
      task,
      best = 0,
      clock,
      transition;
    function clear() {
      clearInterval(clock);
      clearTimeout(transition);
    }
    function paint() {
      $("rush-life").innerHTML = icons.Heart.repeat(3 - strikes);
      $("rush-life").setAttribute("aria-label", 3 - strikes + " lives remaining");
      $("rush-score").textContent = points + " / 12";
    }
    function reset() {
      clear();
      clearResult(id);
      phase = "ready";
      points = strikes = 0;
      task = -1;
      paint();
      row.hidden = true;
      go.hidden = false;
      $("rush-clock").textContent = "45s";
      $("rush-meter").value = 45;
      art.innerHTML = icons.Bolt + icons.Byte + icons.Star;
      prompt.textContent = "Beat 12 challenges";
      note.textContent = "Counter a move, solve a sum or spot the missing icon. Three lives. One clock.";
    }
    function finish(won) {
      clear();
      phase = "done";
      row.hidden = true;
      best = Math.max(best, points);
      prompt.textContent = won ? "Arcade cleared!" : strikes === 3 ? "Out of lives" : "Time’s up!";
      art.innerHTML = won ? icons.Crown : icons.Byte;
      note.textContent = "Best this session · " + best + " / 12";
      result(
        id,
        won ? "Rush champion!" : "Try another run",
        points + " solved · " + strikes + " missed",
        won,
        start,
      );
    }
    function tick() {
      const left = Math.max(0, deadline - performance.now());
      $("rush-clock").textContent = Math.ceil(left / 1000) + "s";
      $("rush-meter").value = left / 1000;
      if (!left) finish(false);
    }
    function ask() {
      task = pick([0, 1, 2].filter((n) => n !== task));
      let options, answer;
      if (task === 0) {
        const i = Math.floor(Math.random() * 3);
        art.innerHTML = icons[shapes[i]];
        options = shapes;
        answer = shapes[(i + 1) % 3];
        prompt.textContent = "What beats " + shapes[i].toLowerCase() + "?";
      } else if (task === 1) {
        const a = 3 + Math.floor(Math.random() * 15),
          b = 2 + Math.floor(Math.random() * 7),
          mult = points > 5;
        answer = mult ? a * b : a + b;
        art.textContent = a + (mult ? " × " : " + ") + b;
        options = [answer - 1, answer, answer + pick([1, 2, 3])];
        const j = Math.floor(Math.random() * 3);
        [options[1], options[j]] = [options[j], options[1]];
        prompt.textContent = "Solve it";
      } else {
        options = [];
        while (options.length < 3) options.push(pick(Object.keys(icons).filter((x) => !options.includes(x))));
        answer = pick(options);
        art.innerHTML = options
          .filter((x) => x !== answer)
          .reverse()
          .map((x) => icons[x])
          .join("");
        prompt.textContent = "Which icon is missing?";
      }
      key = options.indexOf(answer);
      row.replaceChildren(
        ...options.map((v, i) => {
          const b = document.createElement("button");
          b.innerHTML = (icons[v] || "") + "<span>" + v + "</span>";
          b.onclick = () => select(i);
          return b;
        }),
      );
      note.textContent = "Tap a choice or press 1, 2 or 3";
      phase = "asking";
      pop(art);
    }
    function select(i) {
      if (phase !== "asking") return;
      if (performance.now() >= deadline) return finish(false);
      phase = "revealing";
      const correct = i === key;
      if (correct) {
        points++;
        cue("right");
      } else {
        strikes++;
        cue("miss");
        shake(row);
      }
      row.children[key].classList.add("yes");
      if (!correct) row.children[i].classList.add("no");
      note.textContent = correct ? "Nice!" : "Answer · " + row.children[key].textContent;
      paint();
      if (strikes === 3 || points === 12) clearInterval(clock);
      transition = setTimeout(
        () => (points === 12 || strikes === 3 ? finish(points === 12) : ask()),
        correct ? 310 : 660,
      );
    }
    function start() {
      reset();
      go.hidden = true;
      row.hidden = false;
      deadline = performance.now() + 45000;
      ask();
      clock = setInterval(tick, 100);
      cue("start");
    }
    go.onclick = start;
    document.addEventListener("keydown", (e) => {
      if (
        shown(id) &&
        !e.repeat &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        /^[123]$/.test(e.key) &&
        $("online-dialog").hidden
      )
        select(Number(e.key) - 1);
    });
    leaves[id] = () => {
      if (phase === "asking" || phase === "revealing") reset();
    };
    resets[id] = reset;
    reset();
  }
  return { reset: (id) => resets[id]?.(), leave: (id) => leaves[id]?.() };
})();
