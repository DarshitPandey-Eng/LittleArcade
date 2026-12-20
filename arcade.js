"use strict";
const byId = (id) => document.getElementById(id);
const choose = (id) => document.querySelector('.game-nav-item[data-game="' + id + '"]').click();
const catalogue = [
  [
    "wordle",
    "Solo + party",
    "#a6edbc",
    '<rect x="20" y="16" width="50" height="52" rx="9" fill="#40ae7a"/><rect x="20" y="10" width="50" height="52" rx="9" fill="white"/><path d="M30 25l7 22 8-14 8 14 7-22" stroke-width="6"/>',
  ],
  [
    "draw",
    "2–8 players",
    "#ffd394",
    '<path d="M14 69l6-23L62 4q7-4 19 13L38 60Z" fill="#ffdc54"/><path d="M14 69l6-23 18 14Z" fill="white"/><path d="M54 12l16 16 11-11Q73 1 62 4Z" fill="#fe7563"/><path d="M50 60q28-16 12-2t18 1"/>',
  ],
  [
    "spy",
    "3–8 players",
    "#c9bcff",
    '<path d="M12 34q33 9 66 0L68 57q-14 14-23-2-13 17-24 0Z" fill="#262541"/><path fill="white" d="M22 42l16 5q-11 11-16-5m46 0-16 5q11 11 16-5"/><path fill="#9381ff" d="M8 29h74L69 23 59 5 44 10 29 5 21 23Z"/>',
  ],
  [
    "nta",
    "2–8 players",
    "#ffa9bb",
    '<path fill="white" d="M14 10h62v42H40L21 67V52h-7Z"/><path d="M26 24h37M26 37h25"/><path stroke="#227455" stroke-width="7" d="M52 50l10 10 19-25"/>',
  ],
  [
    "ttt",
    "2 local players",
    "#9cdaff",
    '<path d="M30 8v60m30-60v60M11 27h68M11 50h68"/><path d="M13 9l11 11m-11 0L24 9m41 46 11 11m-11 0 11-11" stroke-width="5"/><circle cx="45" cy="39" r="8" fill="white"/>',
  ],
  [
    "memory",
    "Solo",
    "#ffccae",
    '<rect x="11" y="13" width="40" height="53" rx="7" fill="#ff8b64" transform="rotate(-12 31 40)"/><g transform="rotate(10 54 38)"><rect x="32" y="8" width="43" height="55" rx="7" fill="white"/><path d="M53 19l12 16-12 16-12-16Z" fill="#ff805c"/></g>',
  ],
  [
    "reaction",
    "Solo",
    "#ffeb8f",
    '<path d="M49 5L17 44h24l-5 26 36-41H48l8-24Z" fill="#ff964d"/><path d="M12 16l8 7m50 28 8 7M8 30h7m52-17 7-7"/>',
  ],
  [
    "rps",
    "Solo",
    "#b8e6dd",
    '<circle fill="white" cx="25" cy="54" r="11"/><circle fill="white" cx="65" cy="54" r="11"/><path d="M31 45L69 7Q73 29 51 37L59 45M31 45L39 37Q15 26 20 7L59 45" fill="#a3a1ee"/>',
  ],
  [
    "guess",
    "Solo",
    "#c5ceff",
    '<circle cx="45" cy="38" r="31" fill="white"/><path d="M32 30c1-19 30-16 25 0-2 7-12 5-12 15m0 11v1" stroke-width="7"/>',
  ],
  [
    "math",
    "Solo",
    "#f4bdea",
    '<rect x="20" y="4" width="50" height="66" rx="8" fill="white"/><rect x="27" y="12" width="36" height="14" rx="2" fill="#a6edbc"/><path d="M29 39h12m-6-6v12m15-6h11M30 52l9 9m-9 0 9-9m12 1h10m-10 7h10"/>',
  ],
];
for (const [id, tag, color, icon] of catalogue) {
  const card = document.createElement("button");
  card.className = "tile";
  card.dataset.id = id;
  card.style.setProperty("--paint", color);
  card.innerHTML =
    '<div class="cover"><svg viewBox="0 0 90 76" fill="none" stroke="#212136" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    icon +
    "</svg></div><strong>" +
    gameDetails[id].title +
    "</strong><small>" +
    tag +
    "</small>";
  card.onclick = () => choose(id);
  byId("cards").append(card);
}
byId("filters").onclick = (e) => {
  if (e.target.tagName !== "BUTTON") return;
  for (const b of byId("filters").children) b.setAttribute("aria-pressed", b === e.target);
  for (const [i, card] of [...byId("cards").children].entries()) {
    card.hidden =
      e.target.textContent === "Party" ? i > 3 : e.target.textContent === "Solo" ? i > 0 && i < 5 : false;
  }
};
function launch(join) {
  if (window.arcadeOnline.returnToRoom()) return;
  choose("nta");
  byId("online-open").click();
  if (join) byId("join-code").focus();
}
byId("host").onclick = () => launch(false);
byId("enter-code").onclick = () => launch(true);
byId("back-room").onclick = () => window.arcadeOnline.returnToRoom();
let soundOn = false,
  audioCtx;
try {
  soundOn = localStorage.getItem("la-sound") === "yes";
} catch {}
function setSound() {
  byId("sound").setAttribute("aria-pressed", soundOn);
  byId("sound").setAttribute("aria-label", soundOn ? "Mute sound" : "Enable sound");
  byId("volume").setAttribute("d", soundOn ? "M16 8q4 4 0 8m3-11q7 7 0 14" : "m16 9 6 6m0-6-6 6");
}
function chime(hz = 450) {
  if (!soundOn || !window.AudioContext) return;
  audioCtx ??= new AudioContext();
  const o = audioCtx.createOscillator(),
    g = audioCtx.createGain(),
    t = audioCtx.currentTime;
  o.frequency.value = hz;
  g.gain.value = 0.03;
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
  o.connect(g).connect(audioCtx.destination);
  o.start();
  o.stop(t + 0.14);
}
setSound();
byId("sound").onclick = () => {
  soundOn = !soundOn;
  setSound();
  try {
    localStorage.setItem("la-sound", soundOn ? "yes" : "no");
  } catch {}
};
document.addEventListener("click", (e) => {
  if (e.target.closest("button")) chime(e.target.closest("#keys") ? 330 : 540);
});
function saveDaily() {
  try {
    localStorage.setItem(
      "la-daily",
      JSON.stringify({ day: dailyKey, words: wordGuesses.map((g) => g.word) }),
    );
  } catch {}
}
byId("practice").onclick = restartWordle;
byId("daily").onclick = () => {
  if (raceMode) return;
  restartWordle();
  const date = new Date();
  dailyKey = date.toISOString().slice(0, 10);
  wordAnswer = WORD_ANSWERS[(Math.floor(+date / 86400000) * 137) % WORD_ANSWERS.length];
  byId("daily").setAttribute("aria-pressed", "true");
  byId("practice").setAttribute("aria-pressed", "false");
  try {
    const data = JSON.parse(localStorage.getItem("la-daily"));
    if (data?.day === dailyKey)
      wordGuesses = data.words
        .slice(0, 6)
        .filter((w) => validWords.has(w))
        .map((word) => ({ word, hints: wordFeedback(word, wordAnswer) }));
  } catch {}
  const won = wordGuesses.some((g) => g.word === wordAnswer);
  wordDone = keys.hidden = won || wordGuesses.length === 6;
  byId("share-grid").hidden = !wordDone;
  wordleStatus.textContent = won
    ? "Daily solved in " + wordGuesses.length + "/6"
    : wordDone
      ? "The word was " + wordAnswer
      : "Daily · Guess " + (wordGuesses.length + 1) + " of 6";
  paintBoard();
};
byId("share-grid").onclick = async () => {
  const squares = { correct: "🟩", present: "🟨", absent: "⬜" };
  const msg =
    "Little Arcade · Wordle " +
    dailyKey +
    "\n" +
    wordGuesses.map((g) => g.hints.map((h) => squares[h]).join("")).join("\n");
  try {
    await navigator.clipboard.writeText(msg);
    wordleStatus.textContent = "Grid copied!";
  } catch {
    window.prompt("Copy your result", msg);
  }
};
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("./sw.js").catch(() => console.warn("Offline cache unavailable."));
}
