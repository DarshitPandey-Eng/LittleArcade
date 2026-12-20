const gameDetails = {
  ttt: {
    title: "Tic-Tac-Toe",
    category: "01 / THE CLASSICS",
    instructions:
      "Take turns selecting a square. Line up three of your marks horizontally, vertically, or diagonally to win.",
    tip: "Two players can play together on the same screen. No account needed.",
  },
  rps: {
    title: "Rock Paper Scissors",
    category: "02 / VS THE COMPUTER",
    instructions:
      "Rock beats scissors, scissors beats paper, and paper beats rock. Choose one move each round.",
    tip: "The computer uses Math.random() to choose from three options. Scores add up until you restart.",
  },
  guess: {
    title: "Number Guess",
    category: "03 / A LITTLE LOGIC",
    instructions:
      "Guess a number from 1 to 100. After every valid guess, you'll see whether you should go higher or lower.",
    tip: "Only whole numbers between 1 and 100 count as attempts. Correct guesses finish the round.",
  },
  memory: {
    title: "Memory Match",
    category: "04 / TEST YOUR MEMORY",
    instructions:
      "Open two cards. Matching shapes stay face up; different shapes turn over again. Find all six pairs.",
    tip: "A move is one attempt to match two cards. Try to finish in as few moves as possible.",
  },
  reaction: {
    title: "Reaction Test",
    category: "05 / BEAT THE CLOCK",
    instructions:
      "Press the test area to begin. Wait for green, then press it immediately. If you press early, start again.",
    tip: "Your result is measured in milliseconds using the browser's high-resolution clock. Smaller is faster.",
  },
  math: {
    title: "Quick Math",
    category: "06 / THINK FAST",
    instructions:
      "Work through ten arithmetic questions. Enter a whole number and press Check to move to the next question.",
    tip: "Questions include addition, subtraction and multiplication. Your score is out of ten.",
  },
  wordle: {
    title: "Wordle",
    category: "07 / WORD PLAY",
    instructions:
      "Guess a five-letter word in six tries. Green = right spot, yellow = elsewhere in the word, grey = not in the word. Repeated letters are handled carefully.",
    tip: "Play solo or race friends on the same word. First to solve in three minutes wins. Each player has six guesses.",
  },
  draw: {
    title: "Sketch Sprint",
    category: "09 / DRAW TOGETHER",
    instructions:
      "One artist has 90 seconds to draw a secret word. Everyone else guesses on their own screen.",
    tip: "The artist and the first correct guesser each earn one point. The brush passes to the next player every round.",
  },
  spy: {
    title: "Imposter",
    category: "10 / HIDDEN ROLES",
    instructions:
      "Everyone except the imposter gets the same word. Give a short clue without naming it. The imposter tries to blend in.",
    tip: "Vote after all clues arrive or in the last 30 seconds. A unique top vote for the imposter scores for the group. A tie or wrong pick scores for the imposter. No votes means no points.",
  },
  nta: {
    title: "Name Them All",
    category: "08 / RACE YOUR FRIENDS",
    instructions:
      "Play solo or with 2–8 friends. Type an answer and press Enter. Each answer scores once. In Blend, switch between topics to score two points instead of one.",
    tip: "Most topics accept small, unambiguous typos. Five-letter rounds require an exact word. In parties, the leading vote wins unless the host chooses a topic.",
  },
};

document.querySelector(".wordmark").addEventListener("click", (event) => {
  event.preventDefault();
  document.body.classList.add("browse");
  togglePicker(false);
  if (selectedGame === "reaction") restartReaction(false);
  window.scrollTo(0, 0);
});
const navButtons = document.querySelectorAll(".game-nav-item");
let selectedGame = "ttt";
const picker = document.querySelector("#picker");
function togglePicker(open) {
  picker.setAttribute("aria-expanded", String(open));
  document.querySelector("#collection").classList.toggle("expanded", open);
}
picker.onclick = () => togglePicker(picker.getAttribute("aria-expanded") !== "true");
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") togglePicker(false);
});
const wide = matchMedia("(min-width:1081px)");
function sizeHelp() {
  document.querySelector("#help").open = wide.matches;
}
wide.addEventListener("change", sizeHelp);
sizeHelp();

navButtons.forEach(function (button) {
  button.addEventListener("click", function (event) {
    togglePicker(false);
    const nextGame = button.dataset.game;
    document.body.classList.remove("browse");
    window.scrollTo({ top: 0, behavior: "instant" });
    if (nextGame === selectedGame) {
      window.arcadeOnline?.onGameChange();
      return;
    }

    // Don't let a pending reaction timer run after leaving its game.
    if (selectedGame === "reaction" && (reactionState === "waiting" || reactionState === "go")) {
      restartReaction(false);
      reactionStatus.textContent = "Round canceled when you changed games.";
    }

    selectedGame = nextGame;
    document.querySelectorAll(".game-view").forEach(function (view) {
      view.hidden = view.id !== selectedGame;
    });
    navButtons.forEach(function (item) {
      const active = item === button;
      item.classList.toggle("is-active", active);
      item.setAttribute("aria-pressed", String(active));
    });

    if (window.arcadeOnline) window.arcadeOnline.onGameChange();
    const details = gameDetails[selectedGame];
    document.getElementById("game-heading").textContent = details.title;
    document.getElementById("game-category").textContent = details.category;
    document.getElementById("game-instructions").textContent = details.instructions;
    document.getElementById("game-tip").textContent = details.tip;

    // When using the keyboard, move focus to the new game heading.
    // preventScroll avoids an unexpected page jump on phones.
    if (event.detail === 0) {
      document.getElementById("game-heading").focus({ preventScroll: true });
    }
  });
});

// THEME ---------------------------------------------------------------------
const themeButton = document.getElementById("theme-toggle");
const themeLabel = document.getElementById("theme-label");
let savedTheme = null;
try {
  savedTheme = localStorage.getItem("little-arcade-theme");
} catch (error) {
  /* local storage may be unavailable */
}
const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
setTheme(savedTheme === "dark" || (savedTheme !== "light" && prefersDark) ? "dark" : "light");

function setTheme(theme) {
  const dark = theme === "dark";
  document.documentElement.setAttribute("data-theme", theme);
  themeButton.setAttribute("aria-pressed", String(dark));
  themeButton.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
  themeLabel.textContent = dark ? "Light mode" : "Dark mode";
  document.querySelector('meta[name="theme-color"]').setAttribute("content", dark ? "#0d0e10" : "#f5f5f7");
}
themeButton.addEventListener("click", function () {
  const newTheme = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
  setTheme(newTheme);
  try {
    localStorage.setItem("little-arcade-theme", newTheme);
  } catch (error) {
    /* still works without storage */
  }
});

// 01 — TIC-TAC-TOE ----------------------------------------------------------
const tttCells = Array.from(document.querySelectorAll(".ttt-cell"));
const tttStatus = document.getElementById("ttt-status");
const tttWinningLines = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];
let tttBoard = Array(9).fill("");
let tttTurn = "X";
let tttFinished = false;

tttCells.forEach(function (cell, index) {
  cell.addEventListener("click", function () {
    if (tttFinished || tttBoard[index] !== "") return;

    tttBoard[index] = tttTurn;
    cell.textContent = tttTurn;
    cell.disabled = true;
    cell.setAttribute(
      "aria-label",
      "Row " + (Math.floor(index / 3) + 1) + ", column " + ((index % 3) + 1) + ": " + tttTurn,
    );
    cell.classList.toggle("player-o", tttTurn === "O");

    const winningLine = tttWinningLines.find(function (line) {
      return line.every(function (position) {
        return tttBoard[position] === tttTurn;
      });
    });

    if (winningLine) {
      celebrate();
      tttStatus.textContent = "Player " + tttTurn + " wins!";
      tttFinished = true;
      winningLine.forEach(function (position) {
        tttCells[position].classList.add("winning-cell");
      });
    } else if (
      tttBoard.every(function (mark) {
        return mark !== "";
      })
    ) {
      tttStatus.textContent = "It's a draw!";
      tttFinished = true;
    } else {
      tttTurn = tttTurn === "X" ? "O" : "X";
      tttStatus.textContent = "Player " + tttTurn + "'s turn";
    }

    if (tttFinished) {
      tttCells.forEach(function (square) {
        square.disabled = true;
      });
    }
  });
});

function restartTtt() {
  tttBoard = Array(9).fill("");
  tttTurn = "X";
  tttFinished = false;
  tttStatus.textContent = "Player X's turn";
  tttCells.forEach(function (cell, index) {
    cell.textContent = "";
    cell.disabled = false;
    cell.classList.remove("player-o", "winning-cell");
    cell.setAttribute("aria-label", "Row " + (Math.floor(index / 3) + 1) + ", column " + ((index % 3) + 1));
  });
}

// 02 — ROCK PAPER SCISSORS --------------------------------------------------
const rpsMoves = ["Rock", "Paper", "Scissors"];
let rpsScores = { you: 0, computer: 0, draws: 0 };
const rpsStatus = document.getElementById("rps-status");
const rpsDetail = document.getElementById("rps-detail");
const rpsButtons = document.querySelectorAll(".rps-choice");

function updateRpsScores() {
  document.getElementById("rps-you").textContent = rpsScores.you;
  document.getElementById("rps-computer").textContent = rpsScores.computer;
  document.getElementById("rps-draws").textContent = rpsScores.draws;
}

rpsButtons.forEach(function (button) {
  button.addEventListener("click", function () {
    const yourMove = button.dataset.move;
    const computerMove = rpsMoves[Math.floor(Math.random() * rpsMoves.length)];
    rpsButtons.forEach(function (item) {
      item.classList.toggle("selected", item === button);
    });

    if (yourMove === computerMove) {
      rpsScores.draws++;
      rpsStatus.textContent = "It's a draw.";
    } else if (
      (yourMove === "Rock" && computerMove === "Scissors") ||
      (yourMove === "Paper" && computerMove === "Rock") ||
      (yourMove === "Scissors" && computerMove === "Paper")
    ) {
      rpsScores.you++;
      cue("right");
      rpsStatus.textContent = "You win this round!";
    } else {
      rpsScores.computer++;
      rpsStatus.textContent = "Computer wins this round.";
    }
    rpsDetail.textContent = "You: " + yourMove + "  ·  Computer: " + computerMove;
    updateRpsScores();
  });
});

function restartRps() {
  rpsScores = { you: 0, computer: 0, draws: 0 };
  rpsStatus.textContent = "Choose a move to begin";
  rpsDetail.textContent = "Your result will appear here.";
  rpsButtons.forEach(function (button) {
    button.classList.remove("selected");
  });
  updateRpsScores();
}

// 03 — NUMBER GUESS ---------------------------------------------------------
const guessForm = document.getElementById("guess-form");
const guessInput = document.getElementById("guess-input");
const guessStatus = document.getElementById("guess-status");
const guessSubmit = document.getElementById("guess-submit");
let secretNumber;
let guessAttempts;

function restartGuess() {
  secretNumber = Math.floor(Math.random() * 100) + 1;
  guessAttempts = 0;
  guessInput.value = "";
  guessInput.disabled = false;
  guessSubmit.disabled = false;
  guessStatus.textContent = "Take your first guess";
  document.getElementById("guess-attempts").textContent = "0";
}

guessForm.addEventListener("submit", function (event) {
  event.preventDefault();
  if (guessSubmit.disabled) return;
  const entry = guessInput.value.trim();
  const guess = Number(entry);
  if (!/^\d+$/.test(entry) || !Number.isInteger(guess) || guess < 1 || guess > 100) {
    guessStatus.textContent = "Enter a whole number from 1 to 100.";
    return;
  }
  guessAttempts++;
  document.getElementById("guess-attempts").textContent = guessAttempts;

  if (guess === secretNumber) {
    guessStatus.textContent =
      "Correct! You found it in " + guessAttempts + (guessAttempts === 1 ? " attempt." : " attempts.");
    guessInput.disabled = true;
    celebrate();
    guessSubmit.disabled = true;
  } else {
    guessStatus.textContent =
      guess < secretNumber ? "Too low — try a higher number." : "Too high — try a lower number.";
    guessInput.value = "";
    guessInput.focus();
  }
});

// 04 — MEMORY MATCH ---------------------------------------------------------
const memoryGrid = document.getElementById("memory-grid");
const memoryStatus = document.getElementById("memory-status");
const memorySymbols = ["●", "◆", "▲", "■", "✦", "✳"];
let memoryDeck = [];
let memoryFlipped = [];
let memoryMatched = 0;
let memoryMoves = 0;
let memoryLocked = false;
let memoryTimer = null;

function shuffle(items) {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function updateMemoryScore() {
  document.getElementById("memory-pairs").textContent = memoryMatched + " / 6";
  document.getElementById("memory-moves").textContent = memoryMoves;
}

function restartMemory() {
  if (memoryTimer !== null) clearTimeout(memoryTimer);
  memoryTimer = null;
  memoryDeck = shuffle(memorySymbols.concat(memorySymbols));
  memoryFlipped = [];
  memoryMatched = 0;
  memoryMoves = 0;
  memoryLocked = false;
  memoryStatus.textContent = "Choose two cards";
  memoryGrid.replaceChildren();

  memoryDeck.forEach(function (symbol, index) {
    const tile = document.createElement("button");
    tile.type = "button";
    tile.className = "memory-tile";
    tile.setAttribute("aria-label", "Hidden card " + (index + 1));
    tile.addEventListener("click", function () {
      flipMemoryCard(index);
    });
    memoryGrid.append(tile);
  });
  updateMemoryScore();
}

function flipMemoryCard(index) {
  if (memoryLocked || memoryFlipped.includes(index) || memoryMatched === 6) return;
  const tile = memoryGrid.children[index];
  if (!tile || tile.classList.contains("matched")) return;

  tile.textContent = memoryDeck[index];
  tile.classList.add("revealed");
  tile.setAttribute("aria-label", "Card " + (index + 1) + ": " + memoryDeck[index]);
  memoryFlipped.push(index);

  if (memoryFlipped.length !== 2) return;
  memoryMoves++;
  updateMemoryScore();
  const [first, second] = memoryFlipped;

  if (memoryDeck[first] === memoryDeck[second]) {
    memoryMatched++;
    if (memoryMatched === 6) celebrate();
    else cue("right");
    [first, second].forEach(function (position) {
      memoryGrid.children[position].classList.remove("revealed");
      memoryGrid.children[position].classList.add("matched");
      memoryGrid.children[position].disabled = true;
      memoryGrid.children[position].setAttribute("aria-label", "Matched: " + memoryDeck[position]);
    });
    memoryFlipped = [];
    memoryStatus.textContent =
      memoryMatched === 6
        ? "Perfect! All six pairs found in " + memoryMoves + " moves."
        : "Nice match! Keep going.";
    updateMemoryScore();
  } else {
    memoryLocked = true;
    memoryStatus.textContent = "Not a match. Try again.";
    memoryTimer = setTimeout(function () {
      [first, second].forEach(function (position) {
        const card = memoryGrid.children[position];
        card.textContent = "";
        card.classList.remove("revealed");
        card.setAttribute("aria-label", "Hidden card " + (position + 1));
      });
      memoryFlipped = [];
      memoryLocked = false;
      memoryTimer = null;
    }, 780);
  }
}

// 05 — REACTION TEST --------------------------------------------------------
const reactionPad = document.getElementById("reaction-pad");
const reactionPadHeading = document.getElementById("reaction-pad-heading");
const reactionPadCaption = document.getElementById("reaction-pad-caption");
const reactionStatus = document.getElementById("reaction-status");
let reactionState = "idle";
let reactionTimer = null;
let reactionStart = 0;
let reactionBest = null;

function showReaction(state, heading, caption) {
  reactionState = state;
  reactionPad.dataset.state = state;
  reactionPadHeading.textContent = heading;
  reactionPadCaption.textContent = caption;
}

function restartReaction(clearBest = true) {
  if (reactionTimer !== null) clearTimeout(reactionTimer);
  reactionTimer = null;
  reactionStart = 0;
  if (clearBest) reactionBest = null;
  document.getElementById("reaction-best").textContent = reactionBest === null ? "—" : reactionBest + " ms";
  reactionStatus.textContent = "Your reaction time will appear here";
  showReaction("idle", "Ready when you are.", "Click here to start");
}

// Leaving the browser tab can delay timers and make the test inaccurate.
document.addEventListener("visibilitychange", function () {
  if (document.hidden && (reactionState === "waiting" || reactionState === "go")) {
    restartReaction(false);
    reactionStatus.textContent = "Round canceled while the tab was hidden. Try again.";
  }
});

reactionPad.addEventListener("click", function () {
  if (reactionState === "idle" || reactionState === "result" || reactionState === "early") {
    showReaction("waiting", "Wait for green…", "Not yet. Keep watching.");
    reactionStatus.textContent = "Wait for the color to change.";
    reactionTimer = setTimeout(
      function () {
        reactionTimer = null;
        reactionStart = performance.now();
        showReaction("go", "Click now!", "As quickly as you can");
      },
      1500 + Math.floor(Math.random() * 2000),
    );
  } else if (reactionState === "waiting") {
    if (reactionTimer !== null) clearTimeout(reactionTimer);
    reactionTimer = null;
    showReaction("early", "Too soon!", "Click to try again");
    reactionStatus.textContent = "You clicked before green. Try again.";
  } else if (reactionState === "go") {
    const milliseconds = Math.max(0, Math.round(performance.now() - reactionStart));
    if (reactionBest === null || milliseconds < reactionBest) {
      reactionBest = milliseconds;
      cue("bonus");
    }
    document.getElementById("reaction-best").textContent = reactionBest + " ms";
    showReaction("result", milliseconds + " ms", "Click to test again");
    reactionStatus.textContent = "Reaction recorded. Can you beat it?";
  }
});

// 06 — QUICK MATH -----------------------------------------------------------
const mathForm = document.getElementById("math-form");
const mathInput = document.getElementById("math-input");
const mathStatus = document.getElementById("math-status");
const mathSubmit = document.getElementById("math-submit");
const mathEquation = document.getElementById("math-equation");
let mathQuestionNumber = 1;
let mathScore = 0;
let mathAnswer = 0;
let mathFinished = false;
let previousMathEquation = "";

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function generateMathQuestion() {
  let equation = "";
  let answer = 0;
  let attempts = 0;

  // Avoid repeats where possible; limit retries so we never loop forever.
  do {
    attempts++;
    const operator = ["+", "−", "×"][randomInt(0, 2)];
    let left = randomInt(2, 24);
    let right = randomInt(1, 20);

    if (operator === "+") answer = left + right;
    if (operator === "−") {
      if (left < right) [left, right] = [right, left];
      answer = left - right; // Keep the beginner questions non-negative.
    }
    if (operator === "×") {
      left = randomInt(2, 12);
      right = randomInt(2, 12);
      answer = left * right;
    }
    equation = left + " " + operator + " " + right;
  } while (equation === previousMathEquation && attempts < 8);

  previousMathEquation = equation;
  mathAnswer = answer;
  mathEquation.textContent = equation + " = ?";
  document.getElementById("math-progress").textContent = mathQuestionNumber + " / 10";
}

function restartMath() {
  mathQuestionNumber = 1;
  mathScore = 0;
  mathFinished = false;
  previousMathEquation = "";
  mathInput.disabled = false;
  mathSubmit.disabled = false;
  document.getElementById("math-meter").value = 0;
  mathInput.value = "";
  mathStatus.textContent = "Ready to solve?";
  document.getElementById("math-score").textContent = "0";
  generateMathQuestion();
}

mathForm.addEventListener("submit", function (event) {
  event.preventDefault();
  if (mathFinished) return;
  const input = mathInput.value.trim();
  const answer = Number(input);
  if (!/^-?\d+$/.test(input) || !Number.isSafeInteger(answer)) {
    mathStatus.textContent = "Please enter a whole number.";
    return;
  }

  const correct = answer === mathAnswer;
  const rightAnswer = mathAnswer;
  if (correct) {
    mathScore++;
    cue("right");
  } else cue("miss");
  document.getElementById("math-score").textContent = mathScore;
  mathInput.value = "";
  document.getElementById("math-meter").value = mathQuestionNumber;

  if (mathQuestionNumber === 10) {
    mathFinished = true;
    if (mathScore >= 7) celebrate();
    mathInput.disabled = true;
    mathSubmit.disabled = true;
    mathEquation.textContent = mathScore + " / 10";
    mathStatus.textContent =
      (correct ? "Correct! " : "The answer was " + rightAnswer + ". ") +
      "Finished! Press Restart to play again.";
  } else {
    mathQuestionNumber++;
    generateMathQuestion();
    mathStatus.textContent = correct
      ? "Correct! Here's the next one."
      : "Not quite — the answer was " + rightAnswer + ". Try the next one.";
  }
});

// RESTART BUTTON ------------------------------------------------------------
const restartFunctions = {
  ttt: restartTtt,
  rps: restartRps,
  guess: restartGuess,
  memory: restartMemory,
  reaction: restartReaction,
  math: restartMath,
  wordle: restartWordle,
  nta: restartNta,
};
document.getElementById("restart-button").addEventListener("click", function () {
  if (window.arcadeOnline?.isActiveFor(selectedGame)) {
    window.arcadeOnline.restart();
    return;
  }
  restartFunctions[selectedGame]();
});

// Initialize the games that create random content.
restartGuess();
restartMemory();
restartReaction();
restartMath();

// 07 — FIVE-LETTER WORD GAME -----------------------------------------------
// Inspired by familiar word puzzles; this is our own lightweight implementation.
const WORD_ANSWERS = [
  "ABOUT",
  "ABOVE",
  "ABUSE",
  "ACTOR",
  "ACUTE",
  "ADAPT",
  "ADMIT",
  "ADOPT",
  "ADULT",
  "AFTER",
  "AGAIN",
  "AGENT",
  "AGILE",
  "AGREE",
  "AHEAD",
  "AISLE",
  "ALARM",
  "ALBUM",
  "ALERT",
  "ALIEN",
  "ALIKE",
  "ALIVE",
  "ALLOW",
  "ALONE",
  "ALONG",
  "ALTER",
  "AMBER",
  "AMONG",
  "ANGEL",
  "ANGER",
  "ANGLE",
  "ANGRY",
  "ANIME",
  "ANKLE",
  "ANNOY",
  "APART",
  "APPLE",
  "ARENA",
  "ARGUE",
  "ARISE",
  "ARROW",
  "ASIDE",
  "ASSET",
  "AUDIO",
  "AVOID",
  "AWAKE",
  "AWARD",
  "AWARE",
  "BADGE",
  "BAKER",
  "BASIC",
  "BASIS",
  "BATCH",
  "BATON",
  "BEACH",
  "BEGIN",
  "BEING",
  "BELLY",
  "BELOW",
  "BENCH",
  "BERRY",
  "BIRTH",
  "BLACK",
  "BLADE",
  "BLAME",
  "BLANK",
  "BLAST",
  "BLEND",
  "BLESS",
  "BLIND",
  "BLOCK",
  "BLOOM",
  "BLOWN",
  "BLUES",
  "BLUFF",
  "BLUNT",
  "BOARD",
  "BONUS",
  "BOOST",
  "BOOTH",
  "BOUND",
  "BRAIN",
  "BRAND",
  "BRAVE",
  "BREAD",
  "BREAK",
  "BREED",
  "BRICK",
  "BRIEF",
  "BRING",
  "BROAD",
  "BROKE",
  "BROWN",
  "BRUSH",
  "BUILD",
  "BUILT",
  "BUNCH",
  "BURST",
  "BUYER",
  "CABIN",
  "CABLE",
  "CAMEL",
  "CANAL",
  "CANDY",
  "CAPER",
  "CARGO",
  "CARRY",
  "CATCH",
  "CAUSE",
  "CHAIN",
  "CHAIR",
  "CHALK",
  "CHAMP",
  "CHARM",
  "CHART",
  "CHASE",
  "CHEAP",
  "CHEER",
  "CHESS",
  "CHEST",
  "CHIEF",
  "CHILD",
  "CHILL",
  "CHIPS",
  "CHOIR",
  "CHOSE",
  "CHUNK",
  "CIVIC",
  "CLAIM",
  "CLASS",
  "CLEAN",
  "CLEAR",
  "CLERK",
  "CLICK",
  "CLIMB",
  "CLOSE",
  "CLOTH",
  "CLOUD",
  "CLOWN",
  "COACH",
  "COAST",
  "COLOR",
  "COMET",
  "COMIC",
  "CORAL",
  "COUNT",
  "COURT",
  "COVER",
  "CRACK",
  "CRAFT",
  "CRANE",
  "CRASH",
  "CRAZY",
  "CREAM",
  "CREEK",
  "CRIME",
  "CRISP",
  "CROSS",
  "CROWD",
  "CROWN",
  "CRUSH",
  "CURVE",
  "CYCLE",
  "DAILY",
  "DAIRY",
  "DANCE",
  "DEBUT",
  "DECAY",
  "DELAY",
  "DEPTH",
  "DEVIL",
  "DIARY",
  "DIGIT",
  "DINER",
  "DIVER",
  "DOING",
  "DOUBT",
  "DOZEN",
  "DRAFT",
  "DRAIN",
  "DRAMA",
  "DRAWN",
  "DREAM",
  "DRESS",
  "DRIFT",
  "DRINK",
  "DRIVE",
  "DROWN",
  "DRUMS",
  "DRUNK",
  "DUSTY",
  "EAGER",
  "EARLY",
  "EARTH",
  "EASEL",
  "EATEN",
  "EERIE",
  "EIGHT",
  "ELBOW",
  "ELDER",
  "ELECT",
  "ELITE",
  "EMPTY",
  "ENEMY",
  "ENJOY",
  "ENTER",
  "ENTRY",
  "EQUAL",
  "ERROR",
  "ESSAY",
  "EVENT",
  "EVERY",
  "EXACT",
  "EXIST",
  "EXTRA",
  "FABLE",
  "FACED",
  "FACTS",
  "FAIRY",
  "FAITH",
  "FALSE",
  "FANCY",
  "FATAL",
  "FAVOR",
  "FEAST",
  "FENCE",
  "FEVER",
  "FIBER",
  "FIELD",
  "FIERY",
  "FIFTH",
  "FIGHT",
  "FILES",
  "FINAL",
  "FINCH",
  "FIRST",
  "FIXED",
  "FLAIR",
  "FLAKE",
  "FLAME",
  "FLASH",
  "FLEET",
  "FLESH",
  "FLOAT",
  "FLOOD",
  "FLOOR",
  "FLOUR",
  "FLUID",
  "FOCUS",
  "FORCE",
  "FORGE",
  "FORTH",
  "FOUND",
  "FRAME",
  "FRESH",
  "FRONT",
  "FROST",
  "FROZE",
  "FRUIT",
  "FULLY",
  "FUNNY",
  "GAMES",
  "GATES",
  "GAUGE",
  "GEESE",
  "GENIE",
  "GENRE",
  "GHOST",
  "GIANT",
  "GIVEN",
  "GLARE",
  "GLASS",
  "GLEAM",
  "GLIDE",
  "GLOBE",
  "GLORY",
  "GLOVE",
  "GOOSE",
  "GRACE",
  "GRADE",
  "GRAIN",
  "GRAND",
  "GRANT",
  "GRAPE",
  "GRAPH",
  "GRASS",
  "GRAVY",
  "GREAT",
  "GREEN",
  "GRIEF",
  "GRILL",
  "GRIND",
  "GRINS",
  "GROUP",
  "GROVE",
  "GUARD",
  "GUESS",
  "GUEST",
  "GUIDE",
  "GUILD",
  "GUILT",
  "HABIT",
  "HANDS",
  "HANDY",
  "HAPPY",
  "HARDY",
  "HARSH",
  "HASTE",
  "HATCH",
  "HATED",
  "HAVEN",
  "HAZEL",
  "HEARD",
  "HEART",
  "HEAVY",
  "HELLO",
  "HENCE",
  "HERBS",
  "HIKER",
  "HILLS",
  "HINGE",
  "HINTS",
  "HIRED",
  "HOBBY",
  "HOLLY",
  "HOMES",
  "HONEY",
  "HONOR",
  "HOOKS",
  "HOPES",
  "HORSE",
  "HOTEL",
  "HOUSE",
  "HOVER",
  "HUMAN",
  "HUMOR",
  "HURRY",
  "HURTS",
  "ICONS",
  "IDEAL",
  "IMAGE",
  "IMPLY",
  "INBOX",
  "INDEX",
  "INFER",
  "INNER",
  "INPUT",
  "ISSUE",
  "ITEMS",
  "IVORY",
  "JELLY",
  "JEWEL",
  "JOINT",
  "JOKER",
  "JOLLY",
  "JUDGE",
  "JUICE",
  "JUMPS",
  "KAYAK",
  "KEEPS",
  "KICKS",
  "KINDS",
  "KINGS",
  "KITES",
  "KNEEL",
  "KNIFE",
  "KNOCK",
  "KNOWN",
  "LABEL",
  "LABOR",
  "LACKS",
  "LADEN",
  "LAKES",
  "LARGE",
  "LASER",
  "LATER",
  "LAUGH",
  "LAYER",
  "LEADS",
  "LEAFY",
  "LEAKS",
  "LEAPS",
  "LEARN",
  "LEAST",
  "LEAVE",
  "LEDGE",
  "LEMON",
  "LEVEL",
  "LEVER",
  "LIGHT",
  "LILAC",
  "LIMIT",
  "LINEN",
  "LINKS",
  "LIONS",
  "LITER",
  "LIVED",
  "LIVER",
  "LOCAL",
  "LOGIC",
  "LOOSE",
  "LOVED",
  "LOVER",
  "LUCKY",
  "LUNAR",
  "LUNCH",
  "LYRIC",
  "MAGIC",
  "MAJOR",
  "MAKER",
  "MAKES",
  "MANGO",
  "MAPLE",
  "MARCH",
  "MATCH",
  "MAYBE",
  "MEALS",
  "MEANT",
  "MEDIA",
  "MERGE",
  "MERIT",
  "MERRY",
  "METAL",
  "METER",
  "MICRO",
  "MIDST",
  "MIGHT",
  "MILES",
  "MINDS",
  "MINER",
  "MINUS",
  "MIXED",
  "MODEL",
  "MOIST",
  "MOLAR",
  "MONEY",
  "MONTH",
  "MOODY",
  "MORAL",
  "MOTOR",
  "MOUNT",
  "MOUSE",
  "MOVER",
  "MOVIE",
  "MUDDY",
  "MURAL",
  "MUSIC",
  "NAKED",
  "NAMES",
  "NAVAL",
  "NEEDS",
  "NERVE",
  "NEVER",
  "NEWER",
  "NICHE",
  "NIGHT",
  "NOBLE",
  "NOISE",
  "NORTH",
  "NOTED",
  "NOTES",
  "NOVEL",
  "NURSE",
  "OCCUR",
  "OCEAN",
  "OFFER",
  "OFTEN",
  "OLIVE",
  "ONION",
  "OPERA",
  "ORBIT",
  "ORDER",
  "ORGAN",
  "OTHER",
  "OUGHT",
  "OUTER",
  "OWNER",
  "OZONE",
  "PACED",
  "PAGES",
  "PAINT",
  "PALER",
  "PANEL",
  "PANIC",
  "PAPER",
  "PARKS",
  "PARTS",
  "PARTY",
  "PATCH",
  "PAUSE",
  "PEACH",
  "PEARL",
  "PEDAL",
  "PENNY",
  "PERCH",
  "PHASE",
  "PHONE",
  "PIANO",
  "PIECE",
  "PILOT",
  "PITCH",
  "PIXEL",
  "PIZZA",
  "PLACE",
  "PLAIN",
  "PLANE",
  "PLANT",
  "PLATE",
  "PLAZA",
  "PLEAD",
  "PLEAS",
  "PLIED",
  "PLUCK",
  "PLUMB",
  "PLUME",
  "POEMS",
  "POETS",
  "POINT",
  "POLAR",
  "PONDS",
  "PORCH",
  "POSED",
  "POUND",
  "POWER",
  "PRESS",
  "PRICE",
  "PRIDE",
  "PRIME",
  "PRINT",
  "PRIOR",
  "PRIZE",
  "PROBE",
  "PROOF",
  "PROUD",
  "PROVE",
  "PULSE",
  "PUNCH",
  "PUPIL",
  "PURSE",
  "QUART",
  "QUEEN",
  "QUEST",
  "QUEUE",
  "QUICK",
  "QUIET",
  "QUITE",
  "QUOTA",
  "RACES",
  "RACKS",
  "RADIO",
  "RAINY",
  "RAISE",
  "RALLY",
  "RANCH",
  "RANGE",
  "RAPID",
  "RATIO",
  "REACH",
  "REACT",
  "READY",
  "REALM",
  "REBEL",
  "REFER",
  "RELAX",
  "RELAY",
  "RENTS",
  "REPLY",
  "RERUN",
  "RESET",
  "RIDER",
  "RIDGE",
  "RIGHT",
  "RINGS",
  "RIPEN",
  "RISEN",
  "RISES",
  "RISKY",
  "RIVAL",
  "RIVER",
  "ROADS",
  "ROAST",
  "ROBOT",
  "ROCKS",
  "ROLES",
  "ROMAN",
  "ROOMS",
  "ROOTS",
  "ROUGH",
  "ROUND",
  "ROYAL",
  "RUGBY",
  "RULER",
  "RURAL",
  "SADLY",
  "SAINT",
  "SALAD",
  "SALES",
  "SALON",
  "SALTY",
  "SANDY",
  "SATIN",
  "SAUCE",
  "SAVED",
  "SCALE",
  "SCARY",
  "SCENE",
  "SCENT",
  "SCOOP",
  "SCOPE",
  "SCORE",
  "SCOUT",
  "SCRAP",
  "SCREW",
  "SEATS",
  "SEEDS",
  "SEEMS",
  "SENSE",
  "SERVE",
  "SETUP",
  "SEVEN",
  "SHADE",
  "SHAKE",
  "SHAPE",
  "SHARE",
  "SHARP",
  "SHEEP",
  "SHEET",
  "SHELL",
  "SHIFT",
  "SHINE",
  "SHIRT",
  "SHOCK",
  "SHOES",
  "SHOOT",
  "SHORE",
  "SHORT",
  "SHOWN",
  "SIGHT",
  "SIGNS",
  "SILLY",
  "SINCE",
  "SIREN",
  "SITES",
  "SIXTH",
  "SIZED",
  "SIZES",
  "SKATE",
  "SKIES",
  "SKILL",
  "SLATE",
  "SLEEP",
  "SLICE",
  "SLIDE",
  "SLOPE",
  "SMALL",
  "SMART",
  "SMELL",
  "SMILE",
  "SMOKE",
  "SNACK",
  "SNAKE",
  "SNEAK",
  "SNOOP",
  "SOCKS",
  "SOLAR",
  "SOLID",
  "SOLVE",
  "SONGS",
  "SORRY",
  "SOUND",
  "SOUTH",
  "SPACE",
  "SPARE",
  "SPARK",
  "SPEAK",
  "SPEED",
  "SPELL",
  "SPEND",
  "SPICE",
  "SPICY",
  "SPIKE",
  "SPILL",
  "SPINE",
  "SPLIT",
  "SPOIL",
  "SPOKE",
  "SPOON",
  "SPORT",
  "SPRAY",
  "SQUAD",
  "SQUAT",
  "STACK",
  "STAGE",
  "STAIR",
  "STAKE",
  "STAND",
  "STARK",
  "STARS",
  "START",
  "STATE",
  "STEAK",
  "STEAL",
  "STEAM",
  "STEEL",
  "STEEP",
  "STICK",
  "STIFF",
  "STILL",
  "STOCK",
  "STOLE",
  "STOMP",
  "STONE",
  "STOOD",
  "STORE",
  "STORM",
  "STORY",
  "STRAP",
  "STRAW",
  "STRIP",
  "STUCK",
  "STUFF",
  "STYLE",
  "SUGAR",
  "SUNNY",
  "SUPER",
  "SURGE",
  "SWAMP",
  "SWARM",
  "SWEAR",
  "SWEET",
  "SWEPT",
  "SWIFT",
  "SWING",
  "SWIRL",
  "SWORD",
  "TABLE",
  "TAKEN",
  "TALKS",
  "TANGO",
  "TASTE",
  "TAXES",
  "TEACH",
  "TEAMS",
  "TEARS",
  "TEMPO",
  "TENDS",
  "TENSE",
  "THANK",
  "THEME",
  "THICK",
  "THIEF",
  "THING",
  "THINK",
  "THORN",
  "THOSE",
  "THREE",
  "THROW",
  "THUMB",
  "TIDAL",
  "TIGER",
  "TIGHT",
  "TILES",
  "TIMER",
  "TIMES",
  "TIRED",
  "TITLE",
  "TOAST",
  "TODAY",
  "TOKEN",
  "TOOLS",
  "TOOTH",
  "TOPIC",
  "TOTAL",
  "TOUCH",
  "TOUGH",
  "TOWER",
  "TOWNS",
  "TRACE",
  "TRACK",
  "TRADE",
  "TRAIL",
  "TRAIN",
  "TRIAL",
  "TRIBE",
  "TRICK",
  "TRIED",
  "TRIPS",
  "TRUCK",
  "TRULY",
  "TRUNK",
  "TRUST",
  "TULIP",
  "TUNED",
  "TWICE",
  "TWINS",
  "TWIST",
  "UNCLE",
  "UNDER",
  "UNFIT",
  "UNION",
  "UNITE",
  "UNITY",
  "UNTIL",
  "UPPER",
  "UPSET",
  "URBAN",
  "USAGE",
  "USUAL",
  "VALID",
  "VALUE",
  "VALVE",
  "VAPOR",
  "VAULT",
  "VENOM",
  "VENUE",
  "VERGE",
  "VERSE",
  "VESTS",
  "VIDEO",
  "VIEWS",
  "VIGOR",
  "VINYL",
  "VIRUS",
  "VITAL",
  "VIVID",
  "VOICE",
  "VOTER",
  "VOWEL",
  "WAGES",
  "WAIST",
  "WAITS",
  "WALKS",
  "WALLS",
  "WANTS",
  "WASTE",
  "WATCH",
  "WATER",
  "WAVES",
  "WEARY",
  "WEIGH",
  "WEIRD",
  "WHEAT",
  "WHEEL",
  "WHERE",
  "WHILE",
  "WHIRL",
  "WHITE",
  "WHOLE",
  "WHOSE",
  "WIDER",
  "WIDTH",
  "WIELD",
  "WINDS",
  "WINES",
  "WINGS",
  "WIPER",
  "WIRED",
  "WISER",
  "WITCH",
  "WOMAN",
  "WOMEN",
  "WOODS",
  "WORLD",
  "WORRY",
  "WORSE",
  "WORTH",
  "WOUND",
  "WRAPS",
  "WRIST",
  "WRITE",
  "WRONG",
  "YACHT",
  "YARDS",
  "YEARS",
  "YEAST",
  "YIELD",
  "YOUNG",
  "YOUTH",
  "ZEBRA",
  "ZESTY",
  "ZONAL",
  "ZONES",
];
const wordleBoard = document.getElementById("wordle-board");
const wordleStatus = document.getElementById("wordle-status");
let wordAnswer = "";
let wordGuesses = [];
let wordDone = false;

function wordFeedback(guess, answer) {
  // Two passes are essential: repeated letters cannot be counted twice.
  const hints = Array(5).fill("absent");
  const leftovers = {};
  for (let i = 0; i < 5; i++) {
    if (guess[i] === answer[i]) hints[i] = "correct";
    else leftovers[answer[i]] = (leftovers[answer[i]] || 0) + 1;
  }
  for (let i = 0; i < 5; i++) {
    if (hints[i] === "correct") continue;
    if (leftovers[guess[i]] > 0) {
      hints[i] = "present";
      leftovers[guess[i]]--;
    }
  }
  return hints;
}
const keys = document.querySelector("#keys");
const keyButtons = new Map();
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
let draft = "",
  raceMode = false,
  canGuess = true,
  sending = false,
  boardKey = "",
  pendingReveal = 0;
let animationEpoch = 0;
for (const letters of ["QWERTYUIOP", "ASDFGHJKL", ["Enter", ..."ZXCVBNM", "⌫"]]) {
  const row = document.createElement("div");
  for (const letter of letters) {
    const button = document.createElement("button");
    button.textContent = letter;
    button.type = "button";
    if (letter === "⌫") button.setAttribute("aria-label", "Backspace");
    button.onclick = () => typeKey(letter);
    row.append(button);
    keyButtons.set(letter, button);
  }
  keys.append(row);
}
document.addEventListener("keydown", (e) => {
  if (
    document.body.classList.contains("browse") ||
    selectedGame !== "wordle" ||
    !document.querySelector("#online-dialog").hidden ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey ||
    e.isComposing ||
    e.target.matches("input,textarea,select")
  )
    return;
  if (e.key === "Enter" && e.target.closest("button,summary") && !draft) return;
  const k = e.key === "Backspace" ? "⌫" : e.key.length === 1 ? e.key.toUpperCase() : e.key;
  if (keyButtons.has(k)) {
    e.preventDefault();
    typeKey(k);
  }
});
function paintDraft() {
  const start = wordGuesses.length * 5;
  for (let i = 0; i < 5 && start + i < 30; i++) {
    const el = wordleBoard.children[start + i];
    const letter = draft[i] || "";
    if (el.textContent !== letter && letter && !reducedMotion.matches)
      el.animate([{ transform: "scale(.82)" }, { transform: "scale(1.09)" }, { transform: "scale(1)" }], 150);
    el.textContent = letter;
    el.classList.toggle("filled", !!letter);
    el.setAttribute("aria-label", letter || "Empty letter");
  }
}
function paintBoard(animate = false) {
  const epoch = ++animationEpoch;
  clearTimeout(pendingReveal);
  pendingReveal = 0;
  wordleBoard.replaceChildren();
  const priority = ["absent", "present", "correct"];
  const marks = {};
  for (let i = 0; i < 30; i++) {
    const n = Math.floor(i / 5),
      c = i % 5,
      g = wordGuesses[n];
    const el = document.createElement("div");
    el.className = "wordle-cell";
    wordleBoard.append(el);
    el.setAttribute("aria-label", "Empty letter");
    if (!g) continue;
    const ch = g.word[c],
      mark = g.hints[c];
    el.textContent = ch;
    el.classList.add("wordle-" + mark);
    el.setAttribute("aria-label", ch + ", " + mark);
    if (priority.indexOf(mark) > priority.indexOf(marks[ch])) marks[ch] = mark;
    if (animate && n === wordGuesses.length - 1 && !reducedMotion.matches) {
      const win = g.hints.every((h) => h === "correct");
      el.animate(
        [
          {
            transform: "rotateX(0deg)",
            background: "var(--surface-soft)",
            color: "var(--ink)",
            borderColor: "var(--border)",
          },
          {
            transform: "rotateX(90deg)",
            background: "var(--surface-soft)",
            color: "var(--ink)",
            borderColor: "var(--border)",
            offset: 0.45,
          },
          { transform: "rotateX(90deg)", offset: 0.46 },
          { transform: win ? "translateY(-6px)" : "rotateX(0deg)", offset: 0.82 },
          { transform: "none" },
        ],
        { duration: 440, delay: c * 94, fill: "backwards", easing: "ease-in-out" },
      );
    }
  }
  paintDraft();
  const tint = () => {
    if (epoch !== animationEpoch) return;
    pendingReveal = 0;
    keyButtons.forEach((button, ch) => (button.className = marks[ch] ? "wordle-" + marks[ch] : ""));
  };
  if (animate && !reducedMotion.matches) pendingReveal = setTimeout(tint, 820);
  else tint();
}
let dailyKey = "";
function restartWordle() {
  dailyKey = "";
  document.querySelector("#daily").setAttribute("aria-pressed", "false");
  document.querySelector("#practice").setAttribute("aria-pressed", "true");
  document.querySelector("#share-grid").hidden = true;
  let next;
  do {
    next = WORD_ANSWERS[Math.floor(Math.random() * WORD_ANSWERS.length)];
  } while (next === wordAnswer);
  wordAnswer = next;
  wordGuesses = [];
  draft = "";
  wordDone = false;
  canGuess = true;
  sending = false;
  boardKey = "";
  raceMode = false;
  document.querySelector("#race").hidden = true;
  document.querySelector(".wordle-wrap").hidden = false;
  keys.hidden = false;
  wordleStatus.textContent = "Guess 1 of 6";
  paintBoard();
}
function rejectGuess(msg) {
  cue("miss");
  wordleStatus.textContent = msg;
  if (!reducedMotion.matches)
    wordleBoard.animate(
      [0, -6, 6, -4, 4, 0].map((x) => ({ transform: "translateX(" + x + "px)" })),
      300,
    );
}
async function typeKey(k) {
  if (wordDone || !canGuess || sending || pendingReveal) return;
  if (k !== "Enter") {
    if (k === "⌫") draft = draft.slice(0, -1);
    else if (draft.length < 5) draft += k;
    paintDraft();
    wordleStatus.textContent = "Guess " + (wordGuesses.length + 1) + " of 6";
    return;
  }
  if (draft.length !== 5) return rejectGuess("Enter five letters");
  if (!validWords.has(draft)) return rejectGuess("Word not in dictionary");
  if (wordGuesses.some((g) => g.word === draft)) return rejectGuess("Already tried " + draft);
  if (raceMode) {
    sending = true;
    const key = boardKey;
    try {
      await window.arcadeOnline.guess(draft);
    } catch (e) {
      if (boardKey === key) rejectGuess(e.message || "Try again");
    } finally {
      if (boardKey === key) sending = false;
    }
    return;
  }
  const guess = draft;
  draft = "";
  wordGuesses.push({ word: guess, hints: wordFeedback(guess, wordAnswer) });
  wordDone = guess === wordAnswer || wordGuesses.length === 6;
  paintBoard(true);
  wordleStatus.textContent =
    guess === wordAnswer
      ? "Solved in " + wordGuesses.length + "/6!"
      : wordDone
        ? "The word was " + wordAnswer
        : "Guess " + (wordGuesses.length + 1) + " of 6";
  if (dailyKey) saveDaily();
  if (wordDone) {
    keys.hidden = true;
    document.querySelector("#share-grid").hidden = false;
    if (guess === wordAnswer) celebrate();
    else cue("miss");
  }
}
function syncRace(snap) {
  const s = snap.state,
    round = snap.id + "/" + s.round,
    board = snap.board || [];
  const fresh = boardKey !== round;
  raceMode = true;
  if (fresh || board.length !== wordGuesses.length) {
    const reveal = !fresh && board.length > wordGuesses.length;
    boardKey = round;
    wordGuesses = board;
    draft = "";
    sending = false;
    paintBoard(reveal);
  }
  const finished = s.phase === "finished";
  canGuess = s.phase === "playing" && board.length < 6 && snap.ms_left > 0;
  wordDone = !canGuess;
  keys.hidden = !canGuess;
  document.querySelector("#race").hidden = false;
  document.querySelector(".wordle-wrap").hidden = s.phase === "lobby";
  const winner = s.players.find((p) => p.round_score);
  if (finished) {
    draft = "";
    paintDraft();
    wordleStatus.textContent = (winner ? winner.name + " won!" : "No solve.") + " Word was " + s.answer;
  } else if (!canGuess) wordleStatus.textContent = "Waiting for the result…";
  else if (fresh || !draft) wordleStatus.textContent = "Guess " + (board.length + 1) + " of 6";
}
// 08 — NAME THEM ALL (online) -----------------------------------------------
// The game itself runs in multiplayer.js, because every answer is checked on the server.
// Restart with no room open simply offers the "Play with friends" dialog.
function restartNta() {
  if (window.arcadeOnline) window.arcadeOnline.openDialog();
}

// Initialize the word game once its constants and handlers are ready.
restartWordle();
