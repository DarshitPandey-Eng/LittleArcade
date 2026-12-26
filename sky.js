"use strict";
// The camera follows the most recent answer. Round history is kept separately from
// the small number of sprites currently on screen, including in shared rooms.
const sky = (() => {
  const $ = (id) => document.getElementById(id);
  const lantern =
    '<svg aria-hidden="true" viewBox="0 0 24 30" shape-rendering="crispEdges"><path fill="#57213a" d="M6 0h12v2h3v3h2v13h-2v3h-3v2H6v-2H3v-3H1V5h2V2h3z"/><path fill="currentColor" d="M6 2h12v2h3v13h-3v3H6v-3H3V4h3z"/><path fill="#fff4bf" d="M9 2h6v2h2v13h-2v3H9v-3H7V4h2Z"/><path fill="#fff" d="M10 6h4v9h-4z"/><path fill="#ffcc65" d="M7 21h10v2H7zm4 2h2v5h-2zm-2 4h6v2H9z"/></svg>';
  const levels = ["Lantern Bay", "Moonrise", "Aurora", "Star sea"];
  const stage = (p) => +(p >= 4) + (p >= 8) + (p >= 14);
  function create(id, formId) {
    const root = document.createElement("div");
    root.id = id;
    root.className = "ascent";
    root.innerHTML =
      '<div class="atmosphere"><div class="mountains"></div><div class="skyfield"></div><div class="skyline"><strong></strong><b></b></div><div class="flight-tip"></div></div><div class="recap" hidden><button type="button">Replay flight</button><input type="range" aria-label="Review lanterns" min="0" step="1"><output></output></div>';
    $(formId).before(root);
    const field = root.querySelector(".skyfield"),
      hud = root.querySelector("strong"),
      height = root.querySelector("b"),
      tip = root.querySelector(".flight-tip"),
      recap = root.querySelector(".recap"),
      slider = recap.querySelector("input"),
      output = recap.querySelector("output"),
      btn = recap.querySelector("button");
    let log = [],
      points = 0,
      clock = null,
      key = "",
      cursor = 0;
    function stop() {
      clearInterval(clock);
      clock = null;
      btn.textContent = "Replay flight";
    }
    function show(n, animate = true) {
      const row = log[n - 1],
        p = row?.end ?? 0,
        level = stage(p);
      cursor = n;
      slider.value = n;
      output.textContent = n + "/" + log.length;
      root.style.setProperty("--altitude", Math.max(0, 100 - (p * 100) / 16) + "%");
      root.dataset.level = level;
      height.textContent = (p * 60).toLocaleString("en-IN") + " m";
      hud.textContent = levels[level];
      tip.textContent = row ? row.reason : "Send a word to launch your first lantern";
      const existing = new Map([...field.querySelectorAll(".flight")].map((el) => [+el.dataset.idx, el]));
      for (let k = 0; k < Math.min(n, 7); k++) {
        const i = n - k - 1,
          item = log[i];
        let el = existing.get(i);
        if (!el) {
          el = document.createElement("div");
          el.className = "flight";
          el.dataset.idx = i;
          el.innerHTML = lantern + "<span><b></b><em></em></span>";
          el.querySelector("b").textContent = item.word;
          el.querySelector("em").textContent = "+" + item.value;
          el.title = item.word + " · " + item.reason;
          el.style.setProperty("--fire", item.hue);
          field.append(el);
        }
        el.dataset.age = k;
        existing.delete(i);
        if (!k && animate && !reducedMotion.matches && field.getClientRects().length) {
          const from = $(formId).querySelector("input").getBoundingClientRect(),
            to = field.getBoundingClientRect();
          const dx = from.left + from.width * 0.5 - (to.left + to.width * 0.5);
          const dy = Math.max(100, from.top - to.top - to.height * 0.44);
          if (!$(formId).hidden && from.width && to.width) {
            const ribbon = document.createElement("span");
            ribbon.className = "launch-word";
            ribbon.textContent = item.word;
            document.body.append(ribbon);
            ribbon.style.left = from.left + from.width * 0.5 + "px";
            ribbon.style.top = from.top + from.height / 2 + "px";
            const carry = ribbon.animate(
              [
                { opacity: 1, transform: "translate(-50%,-50%)" },
                { opacity: 1, offset: 0.68 },
                {
                  opacity: 0,
                  transform:
                    "translate(-50%,-50%) translate(" +
                    -dx +
                    "px," +
                    (to.top + to.height * 0.51 - from.top - from.height / 2) +
                    "px) scale(.72)",
                },
              ],
              { duration: 510, easing: "ease-out" },
            );
            carry.onfinish = () => ribbon.remove();
          }
          el.animate(
            [
              { transform: "translate(" + dx + "px," + dy + "px) scale(.55)", opacity: 0 },
              { opacity: 1, offset: 0.14 },
              { transform: "translate(12px,-7px) rotate(4deg)", offset: 0.8 },
              { transform: "none" },
            ],
            { duration: 790, easing: "cubic-bezier(.2,.68,.3,1)" },
          );
          for (let j = 0; j < 14; j++) {
            const spark = document.createElement("i");
            spark.className = "ember";
            field.append(spark);
            const angle = (j * Math.PI) / 7,
              d = 30 + Math.random() * 60;
            spark
              .animate(
                [
                  { transform: "translate(0,0)", opacity: 1 },
                  {
                    transform: "translate(" + Math.cos(angle) * d + "px," + Math.sin(angle) * d + "px)",
                    opacity: 0,
                  },
                ],
                { duration: 660, delay: 470, fill: "both" },
              )
              .finished.then(() => spark.remove());
          }
        }
      }
      existing.forEach((el) => el.remove());
    }
    function reset(round) {
      stop();
      key = round;
      log = [];
      points = 0;
      field.replaceChildren();
      root.hidden = false;
      recap.hidden = true;
      show(0, false);
    }
    function add(word, value, reason, hue, animate = true) {
      points += value;
      log.push({
        word,
        value,
        end: points,
        reason,
        hue: hue || ["", "#ff7d38", "#40efdb", "#e991ff", "#ffcf41"][value],
      });
      show(log.length, animate);
    }
    function reject(word, duplicate) {
      const el = document.createElement("div");
      el.className = "sink";
      el.textContent = word + " · " + (duplicate ? "Already lit" : "No lift");
      field.append(el);
      if (reducedMotion.matches) setTimeout(() => el.remove(), 950);
      else
        el.animate(
          [
            { transform: "translateY(12px)", opacity: 0 },
            { transform: "translateY(-18px)", opacity: 1, offset: 0.3 },
            { transform: "translateY(-14px)", opacity: 1, offset: 0.7 },
            { transform: "translateY(34px)", opacity: 0 },
          ],
          { duration: 1100 },
        ).finished.then(() => el.remove());
    }
    function end() {
      if (!recap.hidden || !log.length) return;
      slider.max = log.length;
      slider.value = log.length;
      recap.hidden = false;
      tip.textContent = log.length + " lanterns · " + points * 60 + " m reached";
    }
    slider.oninput = () => {
      stop();
      show(+slider.value, false);
    };
    btn.onclick = () => {
      if (clock) return stop();
      if (reducedMotion.matches) {
        show((cursor % log.length) + 1, false);
        return;
      }
      show(1);
      if (log.length === 1) return;
      btn.textContent = "Pause";
      clock = setInterval(() => {
        if (document.hidden || !root.getClientRects().length) return stop();
        show(cursor + 1);
        if (cursor === log.length) stop();
      }, 1100);
    };
    function sync(round, rows, me, nameOf, playing, finished) {
      if (!playing && !finished) {
        root.hidden = true;
        stop();
        key = "";
        return;
      }
      if (round !== key || rows.length < log.length) reset(round);
      for (let i = log.length; i < rows.length; i++) {
        const row = rows[i],
          mine = row.by === me;
        add(
          row.label,
          row.points || 1,
          (mine ? "You" : nameOf(row.by)) + " · " + (row.points === 2 ? "Topic switch" : "New answer"),
          mine ? "#ff8e46" : "#59edff",
          i === rows.length - 1 && playing,
        );
      }
      if (finished) end();
    }
    return { reset, add, reject, end, sync, stop };
  }
  return { solo: create("solo-sky", "solo-form"), party: create("party-sky", "nta-form") };
})();
