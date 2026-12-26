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
  // Sprite paths use a 16-pixel grid. Each icon is also used by Rush and the reef deck.
  function sprite(layers) {
    return (
      '<svg viewBox="-1 -1 18 18" aria-hidden="true" shape-rendering="crispEdges">' +
      layers
        .map(
          ([color, d], i) =>
            '<path fill="' +
            color +
            '" ' +
            (i ? "" : 'stroke="#10162e" stroke-width="1" stroke-linejoin="round" ') +
            'd="' +
            d +
            '"/>',
        )
        .join("") +
      "</svg>"
    );
  }
  const icons = {
    Byte: sprite([
      [
        "#ff725c",
        "M0 3h2v2h1V3h2v5h1V5h4v3h1V3h2v2h1V3h2v6h-2v1h-1v1h2v3h-2v-2h-2v2H9v-2H7v2H5v-2H3v2H1v-3h2v-1H2V9H0Z",
      ],
      ["#ffcb8e", "M4 7h8v2H4Z"],
      ["#121532", "M5 7h2v2H5zm4 0h2v2H9z"],
    ]),
    Rock: sprite([
      ["#8f91b1", "M1 7h2V4h2V2h6v2h2v2h2v7h-2v1H3v-1H1Z"],
      ["#cddef5", "M3 6h2V4h6v2h2v5H3Z"],
      ["white", "M5 5h3v1H6v2H5Z"],
      ["#252942", "M5 9h1v2H5zm5 0h1v2h-1z"],
    ]),
    Paper: sprite([
      ["#fff6da", "M3 1h7v2h2v2h2v10H3Z"],
      ["#69cbdd", "M10 1v5h4v1h-5V1ZM4 7h4v1H4zm0 3h8v1H4zm0 3h6v1H4Z"],
    ]),
    Scissors: sprite([
      ["#cbe8ff", "M1 1h2v2h2v2h2v2h2V5h2V3h2V1h2v4h-2v2h-2v2h2v3H9v-2H7v2H3V9h2V7H3V5H1Z"],
      ["#ff6249", "M1 10h6v5H1zm8 0h6v5H9Z"],
      ["#242644", "M3 11h2v2H3zm8 0h2v2h-2zM7 7h2v2H7z"],
    ]),
    Heart: sprite([
      ["#ff5680", "M1 4h2V2h4v2h2V2h4v2h2v5h-2v2h-2v2H9v2H7v-2H5v-2H3V9H1Z"],
      ["#ffe0d8", "M3 4h3v1H4v2H3Z"],
    ]),
    Star: sprite([
      ["#ffcf49", "M7 1h2v3h2v2h5v2h-2v2h-2v3h1v2h-3v-2H6v2H3v-2h1v-3H2V8H0V6h5V4h2Z"],
      ["#3b2241", "M5 7h2v3H5zm4 0h2v3H9Z"],
    ]),
    Crown: sprite([
      ["#ffdc5e", "M1 3h2v2h2v2h1V5h1V2h2v3h1v2h1V5h2V3h2v6h-1v5H2V9H1Z"],
      ["#ff6d59", "M2 12h12v2H2zm5-4h2v3H7Z"],
    ]),
    Bolt: sprite([
      ["#ffd44a", "M7 0h6L9 6h5L5 16l2-7H2Z"],
      ["#fff7be", "M8 1h2L6 7H4Z"],
    ]),
    Scope: sprite([
      ["#acebff", "M2 3h2V1h6v2h2v6h-2v1h2v1h2v2h2v2h-4v-2h-2v-2H4V9H2Z"],
      ["#4267ac", "M4 4h6v5H4Z"],
      ["white", "M5 4h3v1H6v2H5Z"],
    ]),
    Fish: sprite([
      ["#ffa53b", "M1 4h2v2h2V4h2V2h4v2h2v2h2v5h-2v2H5v-2H3v2H1Z"],
      ["white", "M6 5h2v7H6Z"],
      ["#192442", "M11 6h2v2h-2Z"],
    ]),
    Anchor: sprite([
      ["#60bbf0", "M6 1h4v4H9v1h4v2H9v5h2v-2h2V9h2v4h-2v1h-3v1H6v-1H3v-1H1V9h2v2h2v2h2V8H3V6h4V5H6Z"],
      ["white", "M7 2h2v2H7Z"],
    ]),
    Shell: sprite([
      ["#f8a1be", "M1 5h2V3h2V2h6v1h2v2h2v6h-2v2h-2v2H5v-2H3v-2H1Z"],
      ["#fff1d7", "M3 5h2v5h1v2H5v-2H3zm4-2h2v9H7zm4 2h2v5h-2v2h-1v-2h1Z"],
    ]),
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
    voyage.track(id, 0, 1);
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
      const b =
        mode === 2
          ? history.length
            ? (last().a + 1) % 3
            : 0
          : pick([0, 1, 2].filter((n) => !mode || last()?.b !== n));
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
          voyage.track(id, points[0], 3, "Crab clash • " + points.join(" – "));
          if (points.includes(3))
            voyage.finish(id, win ? (points[1] === 0 ? 3 : 2) : Number(points[0] > 0), points.join(" – "));
          busy = false;
          const verb = ["crushes", "covers", "cuts"];
          const winner = win ? a : b;
          arena.className = "arena " + (tie ? "tie" : win ? "left" : "right") + " hit-" + winner;
          $("your-pick").innerHTML = icons[moves[a]];
          $("bot-pick").innerHTML = icons[moves[b]];
          $("duel-vs").textContent = tie ? "=" : "VS";
          tide.impact(win,tie,winner);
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
          if (mode === 2 && !points.includes(3))
            $("rps-detail").textContent += " Byte counters your last move.";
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
      $("rps-detail").textContent =
        mode === 2
          ? "Byte opens with Rock, then counters your previous move."
          : mode
            ? "Neither player can repeat their last move."
            : "First to three points wins the match.";
      buttons.forEach((b) => b.classList.remove("chosen"));
      controls();
    }
    tabs("rps-mode", ["Classic", "Mirror", "Lockout"], 0, (n) => {
      mode = [0, 2, 1][n];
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
    let puzzle = false,
      step = 0,
      correct = 0,
      waitingPuzzle = false,
      challenge = [];
    function loadPuzzle() {
      waitingPuzzle = false;
      one("#ttt-board .runner")?.remove();
      cells.forEach((c) => c.classList.remove("winning-cell"));
      const line = challenge[step];
      const transforms = [
        (i) => i,
        (i) => 8 - i,
        (i) => (i % 3) * 3 + Math.floor(i / 3),
        (i) => Math.floor(i / 3) * 3 + 2 - (i % 3),
      ];
      const transform = pick(transforms);
      marks = Array(9).fill(0);
      line.forEach((v, i) => (marks[transform(i)] = v));
      turn = 1;
      over = false;
      draw();
      $("ttt-tally").textContent = "Raft " + (step + 1) + " / 3";
      status.textContent = "Place X to win in one move";
      $("raft").textContent = "Exit puzzles";
      voyage.track(id, step, 3, "Rafts saved • " + correct + "/3");
    }
    $("raft").onclick = () => {
      if (puzzle && waitingPuzzle && step < 3) {
        loadPuzzle();
        return;
      }
      if (puzzle) {
        reset();
        return;
      }
      reset();
      challenge = [
        [1, 1, 0, 2, 0, 0, 0, 2, 0],
        [1, 2, 0, 0, 1, 0, 0, 2, 0],
        [0, 2, 1, 2, 1, 0, 0, 0, 0],
        [1, 2, 2, 0, 1, 0, 1, 2, 0],
        [2, 1, 0, 0, 1, 2, 0, 0, 0],
      ];
      for (let k = challenge.length - 1; k > 0; k--) {
        const j = Math.floor(Math.random() * (k + 1));
        [challenge[k], challenge[j]] = [challenge[j], challenge[k]];
      }
      puzzle = true;
      step = correct = 0;
      loadPuzzle();
    };
    function move(i) {
      if (over || marks[i]) return;
      if (puzzle) {
        marks[i] = 1;
        const hit = !!win(marks, 1);
        if (hit) { correct++; tide.bridge(win(marks,1)); }
        over = waitingPuzzle = true;
        draw();
        const answer = marks.slice();
        answer[i] = 0;
        const best = answer.findIndex(
          (n, k) =>
            !n &&
            win(
              answer.map((x, j) => (j === k ? 1 : x)),
              1,
            ),
        );
        cells[hit ? i : best].classList.add("winning-cell");
        step++;
        status.textContent = hit ? "Raft secured!" : "Winning square • " + (best + 1);
        $("raft").textContent = step === 3 ? "Exit puzzles" : "Next raft →";
        if (step === 3) {
          voyage.finish(id, correct, correct + " rafts saved");
          result(id, "Crossing complete", correct + " of 3 rafts", correct === 3, () => {
            reset();
            $("raft").click();
          });
        } else {
          cue(hit ? "right" : "miss");
          voyage.track(id, step, 3, correct + " rafts saved");
        }
        return;
      }
      [marks, queues] = next(marks, queues, turn, i);
      turns++;
      voyage.track(id, turns, mode === 2 ? 30 : 9, "Move " + turns);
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
        voyage.finish(id, !line ? 1 : mode === 1 || turn === 1 ? (mode === 2 ? 3 : 2) : 0, title);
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
          $("ttt-board").append(bar); tide.bridge(line);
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
      puzzle = false;
      $("raft").textContent = "Raft puzzles";
      clearTimeout(botTimer);
      clearResult(id);
      $("strike")?.remove(); one("#ttt-board .runner")?.remove();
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
    $("scan").onclick = () => {
      $("scan").disabled = true; tide.scan();
      $("scan").textContent = "Sonar • " + (secret % 2 ? "Odd" : "Even") + " depth";
      cue("bonus");
      paint();
    };
    function paint() {
      $("floor").textContent = lo;
      $("ceiling").textContent = hi;
      one("#range i").style.cssText = "left:" + (lo - 1) + "%;width:" + (hi - lo + 1) + "%";
      $("guess-attempts").textContent = 7 - used;
      input.placeholder = lo + " – " + hi;
      $("depth-map").innerHTML = Array.from({ length: 100 }, (_, i) => {
        const n = i + 1,
          possible = n >= lo && n <= hi && (!$("scan").disabled || n % 2 === secret % 2);
        return "<i class='" + (possible ? "live" : "deep") + "'></i>";
      }).join("");
      if (!form.hidden)
        voyage.track(
          id,
          100 - $("depth-map").querySelectorAll(".live").length,
          99,
          $("depth-map").querySelectorAll(".live").length + " possible depths",
        );
    }
    function reset() {
      clearResult(id);
      $("scan").hidden = $("scan").disabled = false;
      $("scan").textContent = "Sonar scan · 1";
      secret = Math.floor(Math.random() * 100) + 1;
      lo = 1;
      hi = 100;
      used = 0;
      tide.depth(0,lo,hi,false); $("scope").innerHTML = icons.Scope;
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
      if (
        !/^\d+$/.test(input.value.trim()) ||
        n < lo ||
        n > hi ||
        ($("scan").disabled && n % 2 !== secret % 2)
      ) {
        shake(form);
        cue("miss");
        hint.textContent =
          "Try " +
          ($("scan").disabled ? (secret % 2 ? "an odd number from " : "an even number from ") : "") +
          lo +
          " to " +
          hi +
          ". No guess used.";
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
        $("scan").hidden = true;
        voyage.finish(id, solved ? Math.min(3, 8 - used) : 0, secret + " m • " + used + " dives");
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
        hint.textContent = (n < secret ? "Dive deeper ↓" : "Swim up ↑") + " · " + lo + "–" + hi + " m";
        motion($("scope"), [
          { transform: "translateY(0)" },
          { transform: "translateY(" + (n < secret ? -14 : 14) + "px)" },
          { transform: "none" },
        ]);
        input.value = "";
        input.focus();
        cue(n < secret ? "right" : "key");
      }
      tide.depth(n,lo,hi,form.hidden);
      paint();
    };
    resets[id] = reset;
    reset();
  }
  {
    const id = "memory",
      grid = $("memory-grid"),
      status = $("memory-status");
    let drift = false;
    $("drift").onclick = () => {
      drift = !drift;
      $("drift").setAttribute("aria-pressed", drift);
      $("drift").textContent = drift ? "Drift on · Misses swap cards" : "Drift off";
      reset();
    };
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
        found++; tide.rescue(a,b,found);
        voyage.track(id, found, pairs, "Shells • " + found + " / " + pairs);
        streak++;
        best = Math.max(best, streak);
        for (const el of [a, b]) {
          el.classList.add("matched");
          el.disabled = true;
          pop(el);
        }
        status.textContent = streak > 1 ? streak + " matches in a row!" : "Pair found!";
        if (found === pairs) {
          voyage.finish(id, moves <= pairs * 2 ? (drift ? 3 : 2) : 1, moves + " moves");
          status.textContent = "All pairs found!";
          result(id, "Board cleared!", moves + " moves · Best streak " + best);
        } else cue(streak > 1 ? "bonus" : "right");
      } else {
        busy = true;
        streak = 0;
        if(drift)tide.drift(a,b); status.textContent = "Remember those two";
        cue("miss");
        wait = setTimeout(() => {
          if (drift) {
            const tmp = a.dataset.face;
            a.dataset.face = b.dataset.face;
            b.dataset.face = tmp;
            for (const tile of [a, b])
              tile.querySelector("i:last-child").innerHTML = icons[tile.dataset.face];
            status.textContent = "Current swapped those two!";
          }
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
      grid.replaceChildren(); tide.reef.replaceChildren();
      first = null;
      busy = false;
      found = moves = streak = best = 0;
      count();
      grid.dataset.size = pairs;
      status.textContent = "Flip two cards";
      const bag = shuffle(["Fish", "Anchor", "Shell", "Byte", "Star", "Heart", "Crown", "Scope"]).slice(
        0,
        pairs,
      );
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
      pad.classList.remove("decoy");
      state = pad.dataset.state = next; tide.ride(next,times.at(-1)||0);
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
    let surf = false;
    $("surf").onclick = () => {
      surf = !surf;
      $("surf").setAttribute("aria-pressed", surf);
      $("surf").textContent = surf ? "Double wave on · Ignore orange" : "Double wave off";
      reset();
    };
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
        voyage.track(id, times.length, 3, "Waves • " + times.length + " / 3");
        best = best === null ? ms : Math.min(best, ms);
        show("result", ms + " ms", times.length < 3 ? "Tap for the next run" : "Set complete");
        draw();
        if (times.length === 3) {
          pad.disabled = true;
          const mid = times.slice().sort((a, b) => a - b)[1];
          voyage.finish(id, 1 + Number(mid < 400) + Number(mid < 280), mid + " ms median");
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
          const signal = () => {
            if (!shown(id)) return cancel();
            pad.classList.remove("decoy");
            show("go", "Ride!", "Tap now");
            start = performance.now();
          };
          if (surf) {
            show("waiting", "Foam!", "Wait for green");
            pad.classList.add("decoy");
            timer = setTimeout(signal, 420 + Math.random() * 1300);
          } else signal();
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
    let cargo = false,
      load = 0;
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
      if (cargo) {
        const change = rand(15);
        const take = load >= change && (load > 50 || Math.random() < 0.5);
        text = load + (take ? " − " : " + ") + change + " = ?";
        answer = load + (take ? -change : change);
      }
      seen.add(text);
      equation.textContent = text;
      pop(equation);
      $("math-progress").textContent = total + 1 + " / 10";
    }
    function reset() {
      clearResult(id);
      tide.train(); $("review-math")?.remove();
      load = rand(20);
      total = score = combo = best = 0;
      errors = [];
      seen = new Set();
      $("math-meter").value = 0;
      $("train-line").style.setProperty("--station", "0%");
      $("math-score").textContent = 0;
      $("combo").textContent = "Build a streak";
      form.hidden = false;
      input.value = "";
      status.textContent = cargo
        ? "Carry the correct load to the next station"
        : expert
          ? "Find the missing number"
          : "Solve ten questions";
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
      const hit = Number(entry) === answer; tide.loadCar(Number(entry),hit,answer);
      total++;
      if (cargo) load = answer;
      voyage.track(id, total, 10, "Station " + total + "/10 • " + (score + Number(hit)) + " right");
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
      $("train-line").style.setProperty("--station", total * 10 + "%");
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
      voyage.finish(id, +(score >= 5) + (score >= 8) + (score === 10), score + " / 10");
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
    tabs("math-mode", ["Classic", "Cargo", "Expert"], 0, (n) => {
      cargo = n === 1;
      expert = n === 2;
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
    let misses = 0,
      phase,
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
      tide.light(points); $("rush-life").innerHTML = icons.Heart.repeat(3 - strikes);
      $("rush-life").setAttribute("aria-label", 3 - strikes + " lives remaining");
      $("rush-score").textContent = points + " / 12";
      $("beacons").innerHTML = Array.from({ length: 12 }, (_, i) =>
        i < points ? "<i class='lit'></i>" : "<i></i>",
      ).join("");
    }
    function reset() {
      clear();
      clearResult(id);
      phase = "ready";
      points = strikes = misses = 0;
      task = -1;
      paint();
      row.hidden = true;
      go.hidden = false;
      $("rush-clock").textContent = "45s";
      $("rush-meter").value = 45;
      art.innerHTML = icons.Bolt + icons.Byte + icons.Star;
      prompt.textContent = "Beat 12 challenges";
      note.textContent =
        "Counter a move, solve a sum or spot the missing icon. Each fourth light repairs a heart.";
    }
    function finish(won) {
      clear();
      phase = "done";
      row.hidden = true;
      best = Math.max(best, points);
      voyage.finish(id, Math.floor(points / 4), points + " lights");
      prompt.textContent = won ? "Arcade cleared!" : strikes === 3 ? "Out of lives" : "Time’s up!";
      art.innerHTML = won ? icons.Crown : icons.Byte;
      note.textContent = "Best this session · " + best + " / 12";
      result(
        id,
        won ? "Rush champion!" : "Try another run",
        points + " solved · " + misses + " missed",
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
        points++; tide.bolt(row.children[i],points);
        if (points % 4 === 0 && strikes > 0) strikes--;
        voyage.track(
          id,
          points,
          12,
          "Beacon " + Math.min(3, Math.floor(points / 4) + 1) + " • " + points + "/12",
        );
        cue("right");
      } else {
        strikes++;
        misses++;
        cue("miss");
        shake(row);
      }
      row.children[key].classList.add("yes");
      if (!correct) row.children[i].classList.add("no");
      note.textContent = correct
        ? points % 4 === 0
          ? "Beacon lit!"
          : "Nice!"
        : "Answer · " + row.children[key].textContent;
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
