const gameDetails = {
  price: {
    title: "Guess the Price",
    category: "12 / SHOPPING",
    instructions: "Guess the listed price in whole rupees for the quantity shown. Five items, up to 100 points each. In a party, you have 20 seconds per item.",
    tip: "Closer guesses earn more points. Being 20% high or low earns 80. Only an exact guess earns 100. Pictures are illustrative and prices are fixed snapshots.",
  },
  rush: {
    title: "Arcade Rush",
    category: "11 / CROSSOVER",
    instructions:
      "Clear 12 prompts in 45 seconds. Choose the winning move, find the missing icon or solve a sum. Each miss costs a heart.",
    tip: "Tap a choice or use keys 1, 2 and 3. Switching games ends the current run.",
  },
  ttt: {
    title: "Tic-Tac-Toe",
    category: "01 / THE CLASSICS",
    instructions:
      "Take turns selecting a square. Line up three of your marks horizontally, vertically, or diagonally to win.",
    tip: "Play Byte or a friend. In Fade, placing a fourth mark removes your oldest. The ring shows which mark will vanish. A draw ends the game after 30 turns.",
  },
  rps: {
    title: "Rock Paper Scissors",
    category: "02 / VS THE COMPUTER",
    instructions:
      "Rock beats scissors, scissors beats paper, and paper beats rock. Choose one move each round.",
    tip: "First to three points wins. In Lockout, neither side can repeat its own previous move. Look at Byte’s last move to narrow the possibilities.",
  },
  guess: {
    title: "Number Guess",
    category: "03 / A LITTLE LOGIC",
    instructions:
      "Guess a number from 1 to 100. After every valid guess, you'll see whether you should go higher or lower.",
    tip: "You get seven guesses. Split the remaining range in half to guarantee a solve. Repeated and ruled-out guesses are free.",
  },
  memory: {
    title: "Memory Match",
    category: "04 / TEST YOUR MEMORY",
    instructions:
      "Open two cards. Matching pictures stay face up; different shapes turn over again. Choose a board with 4, 6 or 8 pairs.",
    tip: "A move is one attempt to match two cards. Try to finish in as few moves as possible.",
  },
  reaction: {
    title: "Reaction Test",
    category: "05 / BEAT THE CLOCK",
    instructions:
      "Press the test area to begin. Wait for green, then press it immediately. If you press early, start again.",
    tip: "Your result is measured in milliseconds using the browser's high-resolution clock. The middle of three valid times is your result. Early taps do not count.",
  },
  math: {
    title: "Quick Math",
    category: "06 / THINK FAST",
    instructions:
      "Work through ten arithmetic questions. Enter a whole number and press Check to move to the next question.",
    tip: "Build a streak across ten questions. Expert adds exact division and missing numbers. Review missed questions after the last answer.",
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
      "Launch each new answer as a lantern. Every point lifts the sky 60 m. In solo, start with the last letter of your previous answer for +1 when offered. Switch topics in Blend for +1. In rooms, everyone shares the sky.",
    tip: "Most topics accept small, unambiguous typos. Five-letter rounds require an exact word. In parties, the leading vote wins unless the host chooses a topic.",
  },
};

document.querySelector(".wordmark").addEventListener("click", (event) => {
  event.preventDefault();
  document.body.classList.add("browse");
  togglePicker(false);
  localGames.leave(selectedGame);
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

    localGames.leave(selectedGame);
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
setTheme(savedTheme !== "light" ? "dark" : "light");

function setTheme(theme) {
  const dark = theme === "dark";
  document.documentElement.setAttribute("data-theme", theme);
  themeButton.setAttribute("aria-pressed", String(dark));
  themeButton.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
  themeLabel.textContent = dark ? "Light mode" : "Dark mode";
  document.querySelector('meta[name="theme-color"]').setAttribute("content", dark ? "#0d1124" : "#f6f3eb");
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

document.getElementById("restart-button").onclick = () => {
  if (window.arcadeOnline?.isActiveFor(selectedGame)) {
    window.arcadeOnline.restart();
    return;
  }
  if (selectedGame === "wordle") { if (document.querySelector("#sea-mode").getAttribute("aria-pressed")==="true") document.querySelector("#sea-mode").click(); else restartWordle(); }
  else if (selectedGame === "nta") restartNta();
  else if (selectedGame === "price") priceGame.reset();
  else localGames.reset(selectedGame);
};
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
  window.tideSignal?.(wordGuesses, animate);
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
  voyage.track("wordle",0,6);
  document.querySelector("#sea-mode").setAttribute("aria-pressed","false");
  document.querySelector("#bottle").hidden = true;
  document.querySelector("#wordle").classList.remove("solved");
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
  if (!wordDone) voyage.track("wordle",wordGuesses.length,6,"Message • "+(6-wordGuesses.length)+" guesses left");
  else voyage.finish("wordle",guess===wordAnswer?Math.min(3,7-wordGuesses.length):0,guess===wordAnswer?"Message decoded":"Lost at sea");
  if (wordDone) {
    keys.hidden = true;
    document.querySelector("#share-grid").hidden = false;
    if (guess === wordAnswer) {
      document.getElementById("wordle").classList.add("solved");
      const epoch = animationEpoch;
      setTimeout(
        () => {
          if (epoch === animationEpoch && selectedGame === "wordle") celebrate();
        },
        reducedMotion.matches ? 0 : 800,
      );
    } else cue("miss");
  }
}
function syncRace(snap) {
  document.getElementById("bottle").hidden=true;
  document.getElementById("wordle").classList.remove("solved");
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
  if(finished) voyage.finish("wordle",winner?.id===snap.me?Math.min(3,7-board.length):0,winner?.id===snap.me?"Race won":"Race complete");
  else voyage.track("wordle",board.length,6,"Word race • "+board.length+"/6");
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
