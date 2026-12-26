"use strict";
const mix = (() => {
  const titles = Object.keys(topicPacks);
  const puzzle = (t) => topicPacks[t]?.group === "Word play";
  const el = byId;
  function fill(select, first, allowWords = true) {
    select.add(new Option(first, ""));
    for (const group of new Set(titles.map((t) => topicPacks[t].group))) {
      if (!allowWords && group === "Word play") continue;
      const g = document.createElement("optgroup");
      g.label = group;
      for (const t of titles.filter((t) => topicPacks[t].group === group).sort()) g.append(new Option(t, t));
      select.append(g);
    }
  }
  fill(el("vote-topic"), "Choose a topic");
  function settings(target, party) {
    const panel = el(target);
    panel.className = "mix-panel";
    panel.innerHTML =
      '<div class="mix-mode"><button aria-pressed="true">Classic</button><button aria-pressed="false">Blend</button></div><p class="tip"></p><div class="mix-row"><label>Topic<select class="first"></select></label><label>Round<select class="length"><option value="30">30s</option><option selected value="60">60s</option><option value="90">90s</option></select></label></div><label hidden>Second topic<select class="second"></select></label>';
    const first = panel.querySelector(".first"),
      second = panel.querySelector(".second"),
      length = panel.querySelector(".length");
    fill(first, party ? "Vote winner or random" : "Surprise me");
    fill(second, "Surprise me", false);
    if(!party)length.add(new Option("Free flight","0"));
    const modes = panel.querySelectorAll("button");
    let blend = false;
    function update() {
      modes.forEach((b, i) => b.setAttribute("aria-pressed", blend === (i === 1)));
      second.parentNode.hidden = !blend;
      for (const opt of first.querySelectorAll("optgroup")) opt.disabled = blend && opt.label === "Word play";
      if (blend && puzzle(first.value)) first.value = "";
      for (const opt of second.options) opt.disabled = !!opt.value && opt.value === first.value;
      if (first.value === second.value) second.value = "";
      panel.querySelector(".tip").textContent = blend
        ? "Two topics. Earn 1 point per answer or 2 when you switch topics."
        : puzzle(first.value)
          ? "Use five letters and a matching initial. Exact spelling only."
          : "One topic. Score a point for every new answer.";
    }
    modes.forEach(
      (b, i) =>
        (b.onclick = () => {
          blend = i === 1;
          update();
        }),
    );
    first.onchange = update;
    update();
    return {
      read: () => ({ first: first.value, second: blend ? second.value || "*" : "", seconds: +length.value }),
    };
  }
  const local = settings("solo-settings", false),
    party = settings("party-settings", true);
  const norm = (s) =>
    s
      .toLowerCase()
      .normalize("NFD")
      .replace(/[^a-z0-9+#]/g, "");
  function near(a, b) {
    if (
      Math.min(a.length, b.length) < 4 ||
      Math.max(a.length, b.length) < 5 ||
      Math.abs(a.length - b.length) > 1
    )
      return false;
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    if (a.length > b.length) return a.slice(i + 1) === b.slice(i);
    if (b.length > a.length) return a.slice(i) === b.slice(i + 1);
    return (
      a.slice(i + 1) === b.slice(i + 1) ||
      (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
    );
  }
  const answer = el("solo-answer"),
    board = el("solo-board"),
    setup = el("solo-setup"),
    form = el("solo-form"),
    feedback = el("solo-status"),
    list = el("solo-list"),
    missed = el("solo-missed");
  let interval, game, previous;
  function cancel() {
    clearInterval(interval); sky.solo.stop();
    game = null;
    board.hidden = el("stop-solo").hidden = true;
    setup.hidden = false;
  }
  function stats() {
    el("solo-score").textContent = game.points + (game.points===1?" pt":" pts");
    el("solo-count").textContent =
      game.found.size + " found" + (game.second ? " · " + game.switches + " switches" : "");
  }
  function finish() {
    if (!game?.active) return;
    game.active = false; sky.solo.end();
    voyage.finish("nta",+(game.points>=4)+(game.points>=8)+(game.points>=14),game.points+" points");
    el("lantern").textContent=game.found.size+" lanterns · "+game.links+" word links";
    clearInterval(interval);
    answer.blur();
    el("solo-time").textContent = "Done";
    el("solo-progress").value = 0;
    form.hidden = el("stop-solo").hidden = true;
    setup.hidden = false;
    el("solo-start").textContent = "Play again";
    const left = game.rows.filter((row) => !game.found.has(row));
    missed.hidden = !left.length;
    missed.open = false;
    missed.querySelector("summary").textContent = "Review " + left.length + " missed answers";
    missed.querySelector("ul").replaceChildren(
      ...left.map(({ name }) => {
        const li = document.createElement("li");
        li.textContent = name;
        return li;
      }),
    );
    feedback.textContent = game.points
      ? game.found.size + " answers · " + game.points + " points"
      : "Try another topic!";
    if (selectedGame === "nta" && game.points) celebrate();
  }
  function tick() {
    if (!game?.active) return;
    if(!Number.isFinite(game.deadline))return;
    const remain = game.deadline - performance.now(),
      sec = Math.ceil(remain / 1000);
    if (sec <= 0) return finish();
    if (
      sec <= 3 &&
      sec !== game.lastSec &&
      selectedGame === "nta" &&
      !document.body.classList.contains("browse")
    )
      cue("tick");
    game.lastSec = sec;
    el("solo-time").textContent = Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
    el("solo-time").classList.toggle("is-low", sec <= 10);
    el("solo-progress").value = remain;
  }
  function start() {
    cancel();
    const { first, second, seconds } = local.read();
    const pick = (a) => a[Math.floor(Math.random() * a.length)];
    const a = first || pick(titles.filter((t) => t !== previous && t !== second && (!second || !puzzle(t))));
    previous = a;
    const b = second === "*" ? pick(titles.filter((t) => t !== a && !puzzle(t))) : second;
    const rows = [],
      lookup = new Map();
    [a, b].forEach((t, side) => {
      if (!t) return;
      for (const aliases of topicPacks[t].rows) {
        const keys = aliases.map(norm);
        if (keys.some((k) => lookup.has(k))) continue;
        const row = { name: aliases[0], side, keys };
        rows.push(row);
        keys.forEach((k) => lookup.set(k, row));
      }
    });
    voyage.track("nta",0,14,"Light the festival");
    el("lantern").textContent="Bonus lantern · 6+ letters for +1";
    game = {
      lights:0,links:0,wind:"",
      first: a,
      second: b,
      rows,
      lookup,
      found: new Set(),
      points: 0,
      switches: 0,
      deadline: seconds ? performance.now() + seconds * 1000 : Infinity,
      active: true,
    };
    el("solo-topic").textContent = [a, b].filter(Boolean).join(" + ");
    el("solo-label").textContent = b ? "SOLO · BLEND" : "SOLO · CLASSIC";
    sky.solo.reset();
    el("logbook").open=false;
    el("solo-progress").hidden=!seconds;
    el("solo-time").classList.remove("is-low");
    if(!seconds)el("solo-time").textContent="Free flight";
    el("solo-progress").max = seconds * 1000||1;
    board.hidden = form.hidden = el("stop-solo").hidden = false;
    missed.hidden = setup.hidden = true;
    feedback.textContent = b ? "Switch topics for +2" : "Ready when you are!";
    answer.value = "";
    list.replaceChildren();
    stats();
    tick();
    answer.focus({preventScroll:true});
    el("solo-form").scrollIntoView({block:"nearest",behavior:"instant"});
    cue("start");
    if(seconds)interval = setInterval(tick, 150);
  }
  function find(text) {
    const k = norm(text);
    if (!k) return;
    if (puzzle(game.first)) return /^[a-z]{5}$/i.test(text) && game.lookup.get(k);
    const variants = [k];
    if (k.length > 3) {
      if (k.endsWith("ies")) variants.push(k.slice(0, -3) + "y");
      if (k.endsWith("es")) variants.push(k.slice(0, -2));
      if (k.endsWith("s")) variants.push(k.slice(0, -1));
    }
    for (const v of variants) if (game.lookup.has(v)) return game.lookup.get(v);
    const matches = game.rows.filter((r) => r.keys.some((alias) => near(k, alias)));
    if (matches.length === 1) return matches[0];
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    if (!game?.active) return;
    if (performance.now() >= game.deadline) return finish();
    const text = answer.value.trim();
    answer.value = "";
    answer.focus();
    if (!text) return;
    const row = find(text);
    if (!row || game.found.has(row)) {
      sky.solo.reject(text,!!row);
      feedback.textContent = row ? row.name + " already counted" : "Try another answer";
      cue("miss");
      return;
    }
    const bonus = game.last !== undefined && row.side !== game.last;
    game.last = row.side;
    game.found.add(row);
    const light=norm(row.name).length>=6 && game.lights<3;
    const word=norm(row.name),link=!!game.wind&&word[0]===game.wind;
    if(link)game.links++;
    const gain=(bonus?2:1)+Number(light)+Number(link);
    const last=word.at(-1);
    game.wind=last&&game.rows.some(r=>!game.found.has(r)&&norm(r.name)[0]===last)?last:"";
    const reasons=[light?"Long word":"",bonus?"Topic switch":"",link?"Word link":""].filter(Boolean);
    sky.solo.add(row.name,gain,(reasons.join(" + ")||"New answer")+" · ↑ "+gain*60+" m");
    if(light) game.lights++;
    game.points+=gain;
    el("lantern").textContent=(game.wind?"Start with "+game.wind.toUpperCase()+" for +1":"Any initial")+(game.lights<3?" · 6+ letters +1 ("+(3-game.lights)+" left)":"");
    voyage.track("nta",game.points,14,game.points+" points • "+game.found.size+(game.found.size===1?" lantern":" lanterns"));
    if (bonus) game.switches++;
    const li = document.createElement("li"),
      label = document.createElement("span"),
      pts = document.createElement("b");
    label.textContent = row.name;
    pts.textContent = "+"+gain;
    li.append(label, pts);
    list.prepend(li);
    list.scrollTop = 0;
    feedback.textContent = row.name+" · +"+gain+(link?" link!":bonus?" switch!":light?" long word!":"");
    stats();
    cue(bonus ? "bonus" : "right");
    if (game.rows.length === game.found.size) finish();
  };
  el("solo-start").onclick = start;
  el("stop-solo").onclick = finish;
  const featured = [
    ["Fruits", "Indian cities"],
    ["Animals", "Sports"],
    ["Indian food", "Colors"],
    ["Birds", "Car brands"],
    ["School supplies", "Vegetables"],
    ["Jobs", "Flowers"],
    ["Transport", "Musical instruments"],
  ];
  let lastPair;
  el("quick-mix").onclick = () => {
    choose("nta");
    if (game?.active) return;
    const choices = featured.filter((pair) => pair !== lastPair);
    lastPair = choices[Math.floor(Math.random() * choices.length)];
    const panel = el("solo-settings");
    panel.querySelector(".mix-mode button:last-child").click();
    panel.querySelector(".first").value = lastPair[0];
    panel.querySelector(".first").onchange();
    panel.querySelector(".second").value = lastPair[1];
    panel.querySelector(".length").value = "60";
    start();
  };
  return { party, cancel };
})();
