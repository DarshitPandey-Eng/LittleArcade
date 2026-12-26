// Each island has a finite three-star challenge. Only the best clear is kept.
const voyage = (() => {
  const routes = {
    price: [
      "Sunset Market",
      "Price five deliveries",
      "Reach 150 / 300 / 420 points. Two appraisals reveal a price range.",
    ],
    rush: [
      "Storm Beacon",
      "Light the lighthouse",
      "Solve 4 / 8 / 12 tasks. Every fourth light repairs one lost heart.",
    ],
    wordle: [
      "Bottle Post",
      "Decode a message",
      "Solve in 6 / 5 / 4 guesses. Coastal mode uses sea words and offers a clue.",
    ],
    draw: [
      "Painter’s Cove",
      "Restore a postcard",
      "Copy a pixel design with 3 / 1 / 0 corrections. In parties, finish for one star or score for three.",
    ],
    spy: [
      "Ghost Ship",
      "Find the stowaway",
      "Solve 1 / 2 / 3 cases in one voyage. In parties, finish for one star or score for three.",
    ],
    nta: [
      "Lantern Bay",
      "Light the festival",
      "Earn 4 / 8 / 14 points. In solo, your first three answers of six or more letters get +1.",
    ],
    ttt: [
      "Raft Crossing",
      "Take the docks",
      "Draw for one star. Win for two. Win in Fade or solve three raft puzzles for three.",
    ],
    memory: [
      "Shell Reef",
      "Recover the pairs",
      "Clear the reef, finish in twice the pair count, or do it in Drift for three stars.",
    ],
    reaction: [
      "Breaker Beach",
      "Catch three waves",
      "Finish a set. Beat a median of 400 / 280 ms for two / three stars.",
    ],
    rps: ["Crab Clash", "Outsmart the crab", "Score a point, win a match, or win without conceding a point."],
    guess: [
      "Sunken Vault",
      "Locate the wreck",
      "Find its depth in 7 / 6 / 5 guesses. One sonar scan reveals whether it’s odd or even.",
    ],
    math: [
      "Coral Express",
      "Power the train",
      "Get 5 / 8 / 10 right. In Cargo, each correct answer becomes the next load.",
    ],
  };
  const $ = (id) => document.getElementById(id);
  const key = "little-coast-passport-1";
  let best = {},
    ready = false;
  try {
    best = JSON.parse(localStorage.getItem(key)) || {};
  } catch {}
  const stars = (n) => "★".repeat(n) + "☆".repeat(3 - n);
  const rating = (id) => ([1, 2, 3].includes(best[id]) ? best[id] : 0);
  const rounds = {};
  function show() {
    if (!ready) return;
    const id = selectedGame,
      [place, goal, tip] = routes[id],
      r = rounds[id];
    const total = Object.keys(routes).reduce((a, k) => a + rating(k), 0);
    $("pass-open").textContent = "★ " + total + " / 36";
    $("stamp").textContent = stars(rating(id));
    $("island-name").textContent = place;
    $("island-info").textContent = tip;
    $("voyage-label").textContent = r?.label || goal;
    $("voyage").style.setProperty("--progress", (r?.progress || 0) * 100 + "%");
    $("voyage").classList.toggle("landed", !!r?.done);
    for (const item of document.querySelectorAll("[data-stars]")) {
      item.textContent = stars(rating(item.dataset.stars));
      item.setAttribute("aria-label", rating(item.dataset.stars) + " of 3 stars");
    }
  }
  function track(id, n, max, label) {
    rounds[id] = { progress: Math.min(1, Math.max(0, n / max)), label };
    if (ready && id === selectedGame) show();
  }
  function finish(id, n, label) {
    const improved = n > rating(id);
    if (improved) {
      if (
        ready &&
        id === selectedGame &&
        !document.body.classList.contains("browse") &&
        !reducedMotion.matches
      )
        $("stamp").animate(
          [
            { transform: "scale(.9)" },
            { transform: "scale(1.15)", background: "#965022" },
            { transform: "scale(1)" },
          ],
          { duration: 560 },
        );
      best[id] = n;
      try {
        localStorage.setItem(key, JSON.stringify(best));
      } catch {}
    }
    rounds[id] = {
      progress: n / 3,
      label: (improved ? "Best! " : "") + stars(n) + " · " + label,
      done: true,
    };
    if (ready) show();
  }
  function init() {
    ready = true;
    const map = $("passport");
    catalogue.forEach(([id], i) => {
      const button = document.createElement("button");
      button.innerHTML =
        '<i class="port"></i><span><strong>' +
        routes[id][0] +
        "</strong><small>" +
        gameDetails[id].title +
        '</small></span><b data-stars="' +
        id +
        '"></b>';
      button.style.setProperty("--x", ((i % 4) * 100) / 3 + "%");
      button.style.setProperty("--y", Math.floor(i / 4) * 50 + "%");
      button.onclick = () => {
        map.close();
        choose(id);
      };
      $("ports").append(button);
      const card = document.querySelector('[data-id="' + id + '"]');
      card.querySelector(".cover").innerHTML = '<div class="port"></div><b data-stars="' + id + '"></b>';
      card.querySelector("small").textContent =
        routes[id][0] + " · " + (i < 6 && i !== 1 ? "Party + solo" : "Solo");
      document.querySelector('[data-game="' + id + '"]').addEventListener("click", show);
    });
    $("pass-open").onclick = () => map.showModal();
    $("pass-close").onclick = () => map.close();
    $("stamp").onclick = () => {
      $("help").open = true;
      $("help").scrollIntoView({ block: "nearest" });
    };
    show();
  }
  return { init, track, finish, show };
})();
