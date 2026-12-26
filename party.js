// Keep pointer state intact across snapshots while an artist is drawing.
const partyView = (() => {
  const el = byId,
    canvas = el("paper"),
    ctx = canvas.getContext("2d");
  const colors = ["#23223d", "#ee5450", "#f39521", "#15935f", "#4068eb", "#ffffff"];
  const form = el("move"),
    input = form.querySelector("input"),
    msg = el("party-msg");
  let thickness = 1;
  const sizes = document.createElement("div");
  sizes.className = "brushes";
  sizes.setAttribute("role", "group");
  sizes.setAttribute("aria-label", "Brush size");
  ["Fine", "Medium", "Bold"].forEach((title, i) => {
    const button = document.createElement("button");
    button.textContent = title;
    button.setAttribute("aria-pressed", i === 0);
    button.onclick = () => {
      thickness = i + 1;
      for (const child of sizes.children) child.setAttribute("aria-pressed", child === button);
    };
    sizes.append(button);
  });
  el("tools").append(sizes);
  let room,
    roundKey = "",
    send,
    stroke = null,
    color = 0,
    busy = false,
    queue = Promise.resolve(),
    pointer;
  const make = (tag, text) => {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  };
  const name = (id) => room.state.players.find((p) => p.id === id)?.name || "Guest";
  function ink(line) {
    const [c, w, x, y, ...points] = line;
    ctx.lineWidth = w * 6;
    ctx.strokeStyle = colors[c];
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.01, y);
    for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.stroke();
  }
  let replayId=0;
  const replay=make("button","Replay sketch");
  replay.hidden=true;
  replay.className="extra";
  el("drawing").append(replay);
  function stopReplay(){
    cancelAnimationFrame(replayId);
    replayId=0;replay.textContent="Replay sketch";
  }
  replay.onclick=()=>{
    if(replayId){stopReplay();redraw();return}
    const lines=room.state.strokes.map(s=>s.split(" ").map(Number));
    const spans=lines.flatMap(line=>{
      const [c,w,...points]=line;
      if(points.length===2)return [line];
      const result=[];
      for(let i=2;i<points.length;i+=2)result.push([c,w,...points.slice(i-2,i+2)]);
      return result;
    });
    if(!spans.length)return;
    const start=performance.now();
    let pos=0;
    ctx.clearRect(0,0,800,500);
    replay.textContent="Show finished sketch";
    const frame=now=>{
      const end=Math.min(spans.length,Math.ceil(spans.length*(now-start)/Math.min(6500,1200+spans.length*9)));
      while(pos<end)ink(spans[pos++]);
      if(pos===spans.length){stopReplay();redraw()}else replayId=requestAnimationFrame(frame);
    };
    replayId=requestAnimationFrame(frame);
  };
  function redraw() {
    ctx.clearRect(0, 0, 800, 500);
    for (const line of room.state.strokes) ink(line.split(" ").map(Number));
    if (stroke) ink(stroke);
  }
  function point(e) {
    const rect = canvas.getBoundingClientRect();
    return [
      Math.min(800, Math.max(0, Math.round((800 * (e.clientX - rect.left)) / rect.width))),
      Math.min(500, Math.max(0, Math.round((500 * (e.clientY - rect.top)) / rect.height))),
    ];
  }
  function submit(action, value = "") {
    const key = roundKey,
      execute = send;
    queue = queue.then(async () => {
      if (key !== roundKey) return;
      try {
        const result = await execute(action, value);
        if (key === roundKey) msg.textContent = result === "ok" ? "" : result;
      } catch (e) {
        if (key === roundKey) msg.textContent = e.message;
      }
    });
    return queue;
  }
  canvas.onpointerdown = (e) => {
    if (room?.state.artist !== room?.me || room.state.phase !== "playing" || stroke) return;
    pointer = e.pointerId;
    canvas.setPointerCapture(pointer);
    stroke = [color, color === 5 ? 3 : thickness, ...point(e)];
    ink(stroke);
  };
  canvas.onpointermove = (e) => {
    if (!stroke || e.pointerId !== pointer) return;
    const p = point(e);
    if (Math.hypot(stroke.at(-2) - p[0], stroke.at(-1) - p[1]) < 3) return;
    ink([...stroke.slice(0, 2), ...stroke.slice(-2), ...p]);
    stroke.push(...p);
    if (stroke.length >= 700) {
      submit("ink", stroke.join(" "));
      stroke = [...stroke.slice(0, 2), ...p];
    }
  };
  canvas.onpointerup =
    canvas.onpointercancel =
    canvas.onlostpointercapture =
      (e) => {
        if (stroke && e.pointerId === pointer) {
          submit("ink", stroke.join(" "));
          stroke = null;
        }
      };
  colors.forEach((fill, i) => {
    const btn = make("button", i === 5 ? "Erase" : "");
    btn.setAttribute("aria-label", ["Black", "Red", "Orange", "Green", "Blue", "Eraser"][i]);
    btn.setAttribute("aria-pressed", i === 0);
    btn.className = "swatch";
    btn.style.background = fill;
    btn.onclick = () => {
      color = i;
      document.querySelectorAll(".swatch").forEach((b) => b.setAttribute("aria-pressed", b === btn));
    };
    el("tools").insertBefore(btn, el("undo"));
  });
  el("undo").onclick = () => submit("undo");
  el("clear").onclick = () => submit("clear");
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (!input.value.trim() || busy) return;
    busy = true;
    const value = input.value.trim();
    input.value = "";
    input.focus();
    await submit(room.state.game === "spy" ? "clue" : "guess", value);
    busy = false;
  };
  function votes(left) {
    const s = room.state,
      box = el("votes");
    if (
      s.game !== "spy" ||
      s.phase !== "playing" ||
      room.private?.vote ||
      (Object.keys(s.clues).length < s.players.length && left > 30000)
    ) {
      box.hidden = true;
      return;
    }
    if (!box.hidden && box.childElementCount) return;
    box.hidden = false;
    box.replaceChildren(make("b", "Who is the imposter?"));
    for (const p of s.players)
      if (p.id !== room.me) {
        const button = make("button", p.name);
        button.onclick = () => submit("vote", p.id);
        box.append(button);
      }
  }
  function render(snap, action, start) {
    room = snap;
    send = action;
    const s = room.state,
      spy = s.game === "spy",
      screen = el("session"),
      playing = s.phase === "playing",
      end = s.phase === "finished";
    const artist = s.artist === room.me,
      role = room.private?.word,
      min = spy ? 3 : 2;
    const key = room.id + "/" + s.game + "/" + s.round;
    replay.hidden=spy||!end||!s.strokes?.length;
    if(key!==roundKey||!end)stopReplay();
    if (key !== roundKey) {
      roundKey = key;
      voyage.track(s.game,0,1,spy?"Find the stowaway":"Paint the secret");
      msg.textContent = input.value = "";
      stroke = null;
      el("votes").replaceChildren();
      el("votes").hidden = true;
    }
    if (screen.parentNode !== el(s.game)) el(s.game).append(screen);
    screen.hidden = false;
    const startBtn = el("start-party");
    startBtn.hidden = playing || !room.is_host;
    startBtn.disabled = s.players.length < min;
    startBtn.textContent = end ? "Next round" : "Start round";
    startBtn.onclick = start;
    const hint = el("party-hint");
    hint.textContent =
      s.players.length < min
        ? "Invite friends · " + min + " players minimum"
        : room.is_host
          ? "Ready to play?"
          : "Waiting for " + name(room.host_id);
    el("party-time").textContent = "";
    el("drawing").hidden = spy || (!playing && !end);
    el("mystery").hidden = !spy || (!playing && !end);
    el("tools").hidden = !artist || !playing;
    canvas.classList.toggle("artist", artist && playing);
    form.hidden = !playing || (spy ? !!s.clues[room.me] : artist);
    input.placeholder = spy ? "Give a short clue" : "Guess the drawing";
    if (playing) {
      if (spy)
        hint.textContent =
          (role ? "Your word is " + role : "You’re the imposter. Blend in!") +
          (room.private.vote ? " · Vote locked" : "");
      else hint.textContent = artist ? "Draw " + role : name(s.artist) + " is drawing";
    }
    screen.classList.toggle("final-round", end);
    if (end) {
      const scored=s.players.find(p=>p.id===room.me)?.round_score;
      voyage.finish(s.game,scored?3:1,scored?"Party point":"Round complete");
      const winners = s.players.filter((p) => p.round_score).map((p) => p.name);
      hint.textContent =
        (spy ? name(s.actor) + " was the imposter. " : "") +
        "Word: " +
        s.answer +
        " · " +
        (winners.length ? winners.join(", ") + " +1" : "No points");
    }
    if (spy && (playing || end)) {
      el("clues").replaceChildren(
        ...s.players.map((p) =>
          make(
            "p",
            p.name +
              " · " +
              (s.clues[p.id] || "…") +
              (end && s.votes[p.id] ? " → " + name(s.votes[p.id]) : ""),
          ),
        ),
      );
      [...el("clues").children].forEach((card,i)=>{
        card.classList.toggle("caught",end&&s.players[i].id===s.actor);
        card.classList.toggle("sealed",!s.clues[s.players[i].id]);
      });
      votes(room.ms_left);
    } else if (!spy && (playing || end)&&!replayId) redraw();
    el("roster").replaceChildren(
      ...s.players.map((p) => make("span", p.name + (p.id === room.me ? " (you)" : "") + " · " + p.score)),
    );
  }
  return { render, votes };
})();
