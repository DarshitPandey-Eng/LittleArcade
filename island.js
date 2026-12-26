(() => {
  const $ = byId,
    pick = (a) => a[Math.floor(Math.random() * a.length)];
  const shuffle = (a) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const button = (label, fn, cls = "extra") => {
    const b = document.createElement("button");
    b.textContent = label;
    b.onclick = fn;
    b.className = cls;
    return b;
  };
  voyage.init();
  // A curated word pool keeps every message guessable with the existing keyboard.
  const sea = {
    BEACH: "Sand between your toes",
    WHALE: "A giant that comes up for air",
    SHARK: "A fin above the water",
    CORAL: "A reef builder",
    SHELL: "An empty home on the sand",
    OCEAN: "Larger than a sea",
    STORM: "Dark skies and rough water",
    WATER: "It makes up the waves",
    PEARL: "A treasure inside an oyster",
    TIDES: "They rise and fall",
    SHORE: "Where land meets water",
    SANDY: "Like a beach towel after a picnic",
    WAVES: "Surfers wait for these",
    SQUID: "Ten arms and tentacles combined",
    SALTY: "A taste of the sea",
    FERRY: "It carries people across water",
    COAST: "Follow it to stay beside the sea",
    FLEET: "A group of ships",
    BOATS: "Small vessels",
    GULLS: "Birds that steal your chips",
    YACHT: "A boat for pleasure",
    CARGO: "A ship’s load",
    ISLET: "A tiny island",
    FLOOD: "Water beyond its banks",
    KAYAK: "Paddle it either way",
    DIVER: "A visitor to the reef",
    BRINE: "Very salty water",
    SPRAY: "Mist off a breaking wave",
    CANOE: "A narrow boat with a paddle",
    PORTS: "Where ships dock",
    DRIFT: "Move with the current",
    CATCH: "What a fishing boat brings home",
    CLAMS: "Shellfish hiding in the sand",
    FLOAT: "Stay on the surface",
    CRABS: "Sideways walkers",
    SLOOP: "A sailing boat with one mast",
    TROUT: "A fish with spotted skin",
  };
  const words = Object.keys(sea).filter((w) => w.length === 5 && validWords.has(w));
  let previous;
  $("sea-mode").onclick = () => {
    if (raceMode) return;
    restartWordle();
    wordAnswer = previous = pick(words.filter((w) => w !== previous));
    $("practice").setAttribute("aria-pressed", false);
    $("sea-mode").setAttribute("aria-pressed", true);
    $("bottle").hidden = false;
    $("bottle").disabled = false;
    $("bottle").textContent = "Open bottle clue";
    $("bottle").onclick = () => {
      $("bottle").textContent = sea[wordAnswer];
      $("bottle").disabled = true;
    };
    voyage.track("wordle", 0, 6, "Coastal • Find a sea word");
  };
  // Begin with the themed solo rules when there is no active race.
  if (!raceMode) $("sea-mode").click();
  $("math-mode").children[1].click();
  // Each party game also has an independent single-player board.
  function solo(id, label, run) {
    const intro = $(id).querySelector(".party-intro"),
      board = document.createElement("div");
    board.className = "shore-solo";
    board.hidden = true;
    intro.after(board);
    const quit = () => {
      if (!intro.hidden) voyage.track(id, 0, 1);
      board.hidden = true;
      board.replaceChildren();
      intro.classList.remove("at-sea");
    };
    const start = () => {
      intro.classList.add("at-sea");
      board.hidden = false;
      board.replaceChildren();
      run(board, start);
      board.append(button("Back to modes", quit, "back-modes"));
    };
    intro.querySelector(".create-party").after(button(label, start, "extra solo-entry"));
    new MutationObserver(() => {
      if (intro.hidden) quit();
    }).observe(intro, { attributes: true, attributeFilter: ["hidden"] });
  }
  const pictures = [
    ["Sailboat", [8, 12, 44, 108, 236, 8, 255, 126]],
    ["Heart", [0, 102, 255, 255, 126, 60, 24, 0]],
    ["Anchor", [24, 36, 24, 126, 24, 153, 90, 60]],
    ["Crab", [129, 165, 231, 126, 219, 126, 66, 165]],
    ["Fish", [0, 48, 121, 253, 223, 121, 48, 0]],
    ["Lighthouse", [24, 60, 126, 36, 60, 36, 126, 255]],
    ["Palm", [38, 127, 60, 90, 145, 16, 16, 124]],
    ["Star", [24, 24, 255, 126, 60, 126, 102, 66]],
    ["Whale", [20, 8, 0, 56, 124, 223, 254, 120]],
    ["Shell", [60, 90, 165, 165, 165, 90, 60, 60]],
    ["Octopus", [60, 126, 219, 255, 126, 85, 170, 85]],
    ["Wave", [30, 63, 112, 96, 224, 241, 255, 255]],
  ];
  let deck = [];
  solo("draw", "Solo · Pixel postcards", (board, start) => {
    if (!deck.length) deck = shuffle(pictures.slice());
    const [name, rows] = deck.pop();
    board.innerHTML =
      "<h3>" +
      name +
      '</h3><p>Copy the postcard. Tap a square to paint or erase it.</p><div class="postcard"><div class="reference"></div><div class="paintbox"></div></div><p role="status"></p>';
    const bits = rows.flatMap((r) => Array.from({ length: 8 }, (_, i) => !!(r & (128 >> i))));
    const count = bits.filter(Boolean).length;
    let taps = 0;
    const cells = [],
      status = board.querySelector("[role=status]");
    const update = () => {
      const hit = cells.filter((c, i) => bits[i] && c.matches(".ink")).length;
      const extra = cells.filter((c, i) => !bits[i] && c.matches(".ink")).length;
      voyage.track("draw", hit, count, hit + " / " + count + " pixels restored");
      status.textContent = hit + " right · " + extra + " extra";
      if (hit === count && !extra) {
        cells.forEach((c) => (c.disabled = true));
        const mistakes = (taps - count) / 2;
        voyage.finish(
          "draw",
          mistakes === 0 ? 3 : mistakes <= 1 ? 2 : mistakes <= 3 ? 1 : 0,
          name + " restored",
        );
        status.textContent = "Postcard restored · " + mistakes + " corrections";
        board.querySelector(".postcard").classList.add("sent");
        const print=button("Save postcard",()=>{
          const c=document.createElement("canvas");c.width=960;c.height=640;
          const ctx=c.getContext("2d");ctx.imageSmoothingEnabled=false;
          ctx.fillStyle="#fff3d4";ctx.fillRect(0,0,960,640);
          const g=ctx.createLinearGradient(0,32,0,510);
          ["#15193d","#693e84","#ff6975","#ffbf72"].forEach((v,i)=>g.addColorStop(i/3,v));
          ctx.fillStyle=g;ctx.fillRect(28,28,904,472);
          ctx.fillStyle="#193865";ctx.fillRect(28,392,904,108);
          for(let i=0;i<64;i++){
            ctx.fillStyle=i%3?"#fce7af":"#ff9d6d";
            ctx.fillRect(42+i*107%862,44+i*59%298,5,5);
            ctx.fillRect(44+i*127%837,404+i*17%85,24,4);
          }
          for(let pass=0;pass<2;pass++)bits.forEach((on,i)=>{
            if(!on)return;
            ctx.fillStyle=pass?"#ffda76":"#241631";
            ctx.fillRect(304+(i%8)*44,82+(i>>3)*44+(pass?0:10),44,44);
          });
          ctx.fillStyle="#15182f";ctx.font="bold 47px monospace";ctx.fillText(name,42,574);
          ctx.font="bold 22px monospace";ctx.fillText("PAINTER’S COVE  /  LITTLE ARCADE",475,574);
          const link=document.createElement("a");link.href=c.toDataURL();link.download=name+"-postcard.png";link.click();
        });
        status.after(button("New postcard", start, "primary-button"),print);
        celebrate();
      }
    };
    bits.forEach((on, i) => {
      const tile = document.createElement("i");
      if (on) tile.className = "ink";
      board.querySelector(".reference").append(tile);
      const cell = button(
        "",
        () => {
          taps++;
          cell.setAttribute("aria-pressed", cell.classList.toggle("ink"));
          cue("tap");
          update();
        },
        "pixel-cell",
      );
      cell.setAttribute(
        "aria-label",
        "Row " + (1 + (i >> 3)) + ", column " + (1 + (i % 8)) + (on ? ", paint" : ", leave blank"),
      );
      cell.setAttribute("aria-pressed", false);
      board.querySelector(".paintbox").append(cell);
      cells.push(cell);
    });
    update();
  });
  // Generate statements and exhaustively check all four suspects for one consistent solution.
  const names = ["Pip", "Finn", "Nori", "Pearl", "Coral", "Skye", "Reef", "Kai", "Dune", "Marlin"];
  function caseFile() {
    const crew = shuffle(names.slice()).slice(0, 4),
      ids = [0, 1, 2, 3];
    for (let attempt = 0; attempt < 100; attempt++) {
      const statements = ids.map((i) => {
        const [a, b] = shuffle(ids.filter((j) => j !== i));
        return pick([
          { text: crew[a] + " took it.", test: (x) => x === a },
          { text: crew[a] + " is innocent.", test: (x) => x !== a },
          { text: "It was " + crew[a] + " or " + crew[b] + ".", test: (x) => x === a || x === b },
        ]);
      });
      if (new Set(statements.map((s) => s.text)).size !== 4) continue;
      const solutions = ids.filter((x) => statements.every((s, i) => s.test(x) === (i !== x)));
      if (solutions.length === 1) return { crew, statements, answer: solutions[0] };
    }
    return {
      crew,
      statements: ids.map((i) => ({
        text: i ? crew[0] + " took it." : crew[1] + " took it.",
        test: (x) => x === (i ? 0 : 1),
      })),
      answer: 0,
    };
  }
  solo("spy", "Solo · Ghost ship", (board, start) => {
    let solved = 0,
      round = 0;
    const panel = document.createElement("div");
    board.append(panel);
    function next() {
      const { crew, statements, answer } = caseFile();
      const item = ["compass", "captain’s key", "treasure map"][round++];
      panel.innerHTML =
        "<h3>Who took the " +
        item +
        '?</h3><p>Only the thief lies. The other three tell the truth. Choose the thief.</p><div class="suspects"></div><p role="status"></p>';
      voyage.track("spy", round - 1, 3, "Case " + round + " / 3 • " + solved + " solved");
      const options = panel.querySelector(".suspects");
      crew.forEach((name, i) => {
        const b = button(
          "",
          () => {
            const right = i === answer;
            if (right) solved++;
            options.dataset.chosen=String(i);
            b.classList.add("accused");
            const evidence=document.createElement("div");
            evidence.className="proof";
            evidence.textContent=crew[answer]+"’s alibi fails. "+statements[answer].text+" That claim is false.";
            const verdict=document.createElement("div");
            verdict.className="verdict";
            verdict.textContent="THIEF  •  "+crew[answer];
            options.after(verdict,evidence);
            const pin=document.createElement("b");
            pin.className="wanted";
            pin.textContent=crew[i];
            tide.fly(b,verdict,pin,0,450);
            [...options.children].forEach((el, j) => {
              el.disabled = true;
              el.style.setProperty("--reveal",j*110+"ms");
              
              el.classList.add(j === answer ? "liar" : "honest");
              el.querySelector("small").textContent = j === answer ? "LIE" : "TRUE";
            });
            const conflict=statements.findIndex((s,j)=>s.test(i)!==(i!==j));
            evidence.textContent=right?"All three witnesses agree with your choice.":conflict===i?"If "+crew[i]+" stole it, their own statement would be true. The thief must lie.":"If "+crew[i]+" stole it, "+crew[conflict]+" would be lying too. Only the thief lies.";
            panel.querySelector("[role=status]").textContent=crew[answer]+" took the "+item+".";
            cue(right ? "right" : "miss");
            if (round === 3) {
              voyage.finish("spy", solved, solved + " cases solved");
              if (solved === 3) celebrate();
              panel.append(button("New cases", start, "primary-button"));
            } else panel.append(button("Next case →", next, "primary-button"));
          },
          "suspect",
        );
        b.innerHTML = "<b>" + name + "</b><span>" + statements[i].text + "</span><small>›</small>";
        options.append(b);
      });
    }
    next();
  });
})();
