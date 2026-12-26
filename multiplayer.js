// Little Arcade online rooms — Name Them All and Wordle races.
// Uses Supabase anonymous auth and server-side (RPC) rules; every answer is checked in the database.
// No database access (or network request) is needed for ordinary offline play.
(() => {
  "use strict";
  const bar = document.getElementById("multiplayer-bar");
  const summary = document.getElementById("room-summary");
  const dialog = document.getElementById("online-dialog");
  const message = document.getElementById("dialog-message");
  const roomInvite = document.getElementById("room-invite");
  const roomLeave = document.getElementById("room-leave");
  const roomOpen = document.getElementById("online-open");

  // Name Them All screen
  const ntaIntro = document.getElementById("nta-intro");
  const ntaRoom = document.getElementById("nta-room");
  const ntaRound = document.getElementById("nta-round");
  const ntaTitle = document.getElementById("nta-title");
  const ntaPrompt = document.getElementById("nta-prompt");
  const ntaTimer = document.getElementById("nta-timer");
  const ntaForm = document.getElementById("nta-form");
  const ntaInput = document.getElementById("nta-input");
  const ntaSubmit = document.getElementById("nta-submit");
  const ntaStatus = document.getElementById("nta-status");
  const ntaCount = document.getElementById("nta-count");
  const ntaFound = document.getElementById("nta-found");
  const ntaPlayers = document.getElementById("nta-players");
  const ntaStart = document.getElementById("nta-start");

  const raceStart = document.getElementById("race-start");
  const raceClock = document.getElementById("race-clock");
  const isRace = () => room?.state.game === "wordle";
  const activeGame = () => room?.state.game || "nta";
  const extra = () => ["spy", "draw"].includes(activeGame());
  const onlineGames = ["wordle", "nta", "draw", "spy", "price"];
  const note = byId("party-note");
  const switcher = byId("switch-game");
  function returnToRoom() {
    if (room) choose(activeGame());
    return !!room;
  }
  switcher.onchange = async () => {
    if (!room) return;
    const id = room.id;
    switcher.disabled = true;
    note.textContent = "";
    try {
      await rpc("party_switch", { p_room: id, p_game: switcher.value });
      await refreshRoom();
    } catch (e) {
      note.textContent = e.message;
      switcher.value = activeGame();
    } finally {
      switcher.disabled = false;
    }
  };
  document
    .querySelectorAll(".create-party")
    .forEach((b) => (b.onclick = () => (room ? returnToRoom() : openDialog())));
  const missed = document.getElementById("missed");
  const POLL_MS = 2500; // safety net in case Realtime is not enabled for the table
  let client = null;
  let session = null;
  let room = null; // latest snapshot from the server
  let channel = null;
  let loading = false; // true while creating / joining a room
  let generation = 0; // bumped whenever the room changes, so stale replies are ignored
  let priorFocus = null;
  let deadline = 0; // performance.now() value at which the round ends
  let timerId = null;
  let closing = false;
  let refreshing = false;
  let refreshAgain = false;
  let lastKey = ""; // identifies the round currently drawn on screen
  const config = window.LITTLE_ARCADE_SUPABASE || {};
  const configured =
    /^https:\/\/[a-z0-9.-]+\.supabase\.co\/?$/i.test(config.url || "") && !!config.publishableKey;

  function showMessage(text) {
    message.textContent = text;
  }
  function setStatus(text, tone) {
    ntaStatus.textContent = text;
    if (tone) ntaStatus.dataset.tone = tone;
    else delete ntaStatus.dataset.tone;
  }

  // DIALOG -----------------------------------------------------------------
  byId("transfer").onclick = async () => {
    if (!room?.is_host) return;
    try {
      await rpc("party_host", {
        p_room: room.id,
        p_player: byId("next-host").value,
      });
      await refreshRoom();
      closeDialog();
    } catch (e) {
      showMessage(e.message);
    }
  };
  function openDialog() {
    byId("handoff").hidden =
      !room?.is_host || room.state.phase === "playing" || room.state.players.length < 2;
    byId("next-host").replaceChildren();
    if (room)
      for (const player of room.state.players)
        if (player.id !== room.me) byId("next-host").add(new Option(player.name, player.id));

    document.querySelector("#online-dialog-title").textContent = room
      ? "Invite friends"
      : selectedGame === "wordle"
        ? "Wordle race"
        : gameDetails[selectedGame].title;
    dialog
      .querySelectorAll(".form-label,#player-name,.dialog-buttons,.dialog-copy")
      .forEach((el) => (el.hidden = !!room));
    priorFocus = document.activeElement;
    dialog.hidden = false;
    document.body.style.overflow = "hidden";
    document.getElementById(room ? "copy-room" : "player-name").focus();
    showMessage(
      configured ? "" : "Online rooms aren't connected yet. Configure Supabase first; solo games work now.",
    );
    roomInvite.hidden = !room;
  }
  function closeDialog() {
    dialog.hidden = true;
    const origin = dialog.dataset.origin;
    delete dialog.dataset.origin;
    if (origin && !room) {
      document.querySelector(".wordmark").click();
      priorFocus = byId(origin);
    }
    document.body.style.overflow = "";
    if (priorFocus && typeof priorFocus.focus === "function") priorFocus.focus();
  }
  roomOpen.addEventListener("click", openDialog);
  document.getElementById("dialog-close").addEventListener("click", closeDialog);
  dialog.addEventListener("mousedown", (e) => {
    if (e.target === dialog) closeDialog();
  });
  document.addEventListener("keydown", (e) => {
    if (dialog.hidden) return;
    if (e.key === "Escape") closeDialog();
    if (e.key === "Tab") {
      const tabs = [...dialog.querySelectorAll("button:not([disabled]),input:not([disabled])")].filter(
        (el) => el.getClientRects().length,
      );
      if (!tabs.length) return;
      const first = tabs[0],
        last = tabs[tabs.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });
  try {
    document.getElementById("player-name").value = localStorage.getItem("la-player-name") || "";
  } catch (_) {
    /* privacy mode */
  }

  // SUPABASE ---------------------------------------------------------------
  async function initClient() {
    if (!configured)
      throw new Error(
        "Add your Supabase URL and public key to supabase-config.js, then run supabase.sql in Supabase.",
      );
    if (!client) {
      const lib = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
      client = lib.createClient(config.url, config.publishableKey, {
        auth: { persistSession: true, autoRefreshToken: true },
      });
    }
    const { data: current, error: authError } = await client.auth.getSession();
    if (authError) throw authError;
    session = current.session;
    if (!session) {
      const { data, error } = await client.auth.signInAnonymously();
      if (error) throw error;
      session = data.session;
    }
    return client;
  }
  function playerName() {
    const value =
      byId("player-name").value.trim().slice(0, 24) ||
      ["Sunny", "Mint", "Indigo", "Peach", "Lime", "Sky", "Plum"][Math.floor(Math.random() * 7)] +
        " " +
        Math.floor(100 + Math.random() * 900);
    byId("player-name").value = value;
    if (!value) throw new Error("Enter your name before creating or joining a room.");
    try {
      localStorage.setItem("la-player-name", value);
    } catch (_) {
      /* privacy mode */
    }
    return value;
  }
  async function rpc(fn, args) {
    const { data, error } = await client.rpc(fn, args);
    if (error) throw error;
    return data;
  }
  function reportError(err) {
    const msg =
      typeof err?.message === "string" && err.message ? err.message : "Something went wrong. Try again.";
    showMessage(msg);
    if (room) note.textContent = msg;
    else if (dialog.hidden) {
      try {
        sessionStorage.removeItem("la-room");
      } catch {}
    }
    if (isRace()) summary.textContent = msg;
    else if (room) setStatus(msg, "bad");
  }

  async function begin(action) {
    if (loading) return;
    loading = true;
    document.getElementById("create-room").disabled = true;
    document.getElementById("join-room").disabled = true;
    showMessage("Connecting…");
    try {
      const name = playerName(),
        game = selectedGame;
      await initClient();
      if (room) await leaveRoom(false);
      let id;
      if (action === "create") {
        id = await rpc(game === "wordle" ? "create_word_race" : "create_arcade_room", { p_name: name });
      } else {
        const code = document.getElementById("join-code").value.trim().toUpperCase();
        if (!/^[A-F0-9]{8}$/.test(code)) throw new Error("Enter the eight-character room code.");
        id = await rpc("join_arcade_room", { p_code: code, p_name: name });
      }
      if (action === "create" && ["spy", "draw", "price"].includes(game))
        await rpc("party_switch", { p_room: id, p_game: game });
      await connectRoom(id);
      if (location.hash.startsWith("#room="))
        history.replaceState(null, "", location.pathname + location.search);
      document.querySelector('.game-nav-item[data-game="' + activeGame() + '"]')?.click();
      closeDialog();
      if (action === "create") openDialog();
      showMessage(
        room.state.players.length < 2
          ? "Room created. Share the code and wait for your friends."
          : "You're in. Have fun!",
      );
    } catch (err) {
      reportError(err);
    } finally {
      loading = false;
      document.getElementById("create-room").disabled = false;
      document.getElementById("join-room").disabled = false;
    }
  }
  document.getElementById("create-room").addEventListener("click", () => begin("create"));
  document.getElementById("join-room").addEventListener("click", () => begin("join"));
  document.getElementById("join-code").addEventListener("keydown", (e) => {
    if (e.key === "Enter") begin("join");
  });

  async function connectRoom(id) {
    const callGen = ++generation;
    const snap = await rpc("arcade_snapshot", { p_room: id });
    if (generation !== callGen) return;
    applySnapshot(snap);
    if (channel) {
      await client.removeChannel(channel);
      channel = null;
    }
    if (generation !== callGen) return;
    channel = client
      .channel("arcade-room-" + id)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "arcade_rooms",
          filter: "id=eq." + id,
        },
        () => {
          refreshRoom();
        },
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") refreshRoom();
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
          summary.textContent = "Live connection interrupted. Updating every few seconds instead.";
        }
      });
  }
  // Fetch the newest room state. Calls are queued so replies always arrive in order.
  async function refreshRoom() {
    if (!room || !client) return;
    if (refreshing) {
      refreshAgain = true;
      return;
    }
    refreshing = true;
    const id = room.id,
      callGen = generation;
    try {
      const snap = await rpc("arcade_snapshot", { p_room: id });
      if (callGen === generation && room?.id === id) applySnapshot(snap);
    } catch (err) {
      if (callGen === generation) reportError(err);
    } finally {
      refreshing = false;
      if (refreshAgain) {
        refreshAgain = false;
        refreshRoom();
      }
    }
  }
  setInterval(() => {
    if (room && !document.hidden) refreshRoom();
  }, POLL_MS);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refreshRoom();
  });

  async function leaveRoom(showNote = true) {
    generation++;
    if (isRace()) restartWordle();
    room = null;
    if (location.hash.startsWith("#room="))
      history.replaceState(null, "", location.pathname + location.search);
    try {
      sessionStorage.removeItem("la-room");
    } catch {}
    lastKey = "";
    if (channel && client) {
      const previousChannel = channel;
      channel = null;
      await client.removeChannel(previousChannel);
    }
    stopTimer();
    roomInvite.hidden = true;
    updateRoomUI();
    if (showNote)
      summary.textContent = "Disconnected. The room stays available; rejoin any time with its code.";
  }
  roomLeave.addEventListener("click", () => leaveRoom());
  document.getElementById("copy-room").addEventListener("click", async () => {
    if (!room) return;
    const url = new URL(window.location.href);
    url.hash = "room=" + room.code + "&game=" + activeGame();
    const text = "Join my Little Arcade room (" + room.code + "): " + url.href;
    try {
      await navigator.clipboard.writeText(text);
      showMessage("Invite copied!");
    } catch (_) {
      showMessage("Copy the room code above and send it to your friends.");
    }
  });

  // GAME ACTIONS -----------------------------------------------------------
  async function startRound() {
    if (!room || room.state.phase === "playing") return;
    const id = room.id,
      callGen = generation;
    raceStart.disabled = ntaStart.disabled = true;
    try {
      if (activeGame() === "nta") {
        const options = mix.party.read();
        await rpc("nta_begin", {
          p_room: id,
          p_first: options.first,
          p_second: options.second,
          p_seconds: options.seconds,
        });
      } else await rpc("arcade_start", { p_room: id });
      if (callGen === generation) await refreshRoom();
    } catch (err) {
      if (callGen === generation) reportError(err);
    } finally {
      if (callGen === generation && room)
        raceStart.disabled = ntaStart.disabled = room.state.players.length < 2;
    }
  }
  raceStart.onclick = startRound;
  async function guess(text) {
    if (!isRace()) return;
    const id = room.id,
      round = room.state.round,
      callGen = generation;
    try {
      await rpc("race_guess", { p_room: id, p_round: round, p_text: text });
    } catch (error) {
      await refreshRoom();
      if (room?.state.phase === "playing") throw error;
      return;
    }
    const snap = await rpc("arcade_snapshot", { p_room: id });
    if (callGen === generation) applySnapshot(snap);
  }
  byId("vote-topic").onchange = async (e) => {
    if (!room || !e.target.value) return;
    try {
      await rpc("nta_vote", { p_room: room.id, p_title: e.target.value });
      await refreshRoom();
    } catch (err) {
      reportError(err);
    }
  };
  ntaStart.addEventListener("click", startRound);

  // Answers are never blocked by a previous answer still travelling: each one is its own request.
  async function submitAnswer(text) {
    if (!room || !client) return;
    const id = room.id,
      callGen = generation;
    try {
      const round = room.state.round;
      const res = await rpc("arcade_submit", { p_room: id, p_text: text });
      if (callGen !== generation || room.state.phase !== "playing" || room.state.round !== round) return;
      if (res.result!=="correct" && res.result!=="late")sky.party.reject(text,res.result==="duplicate");
      if (res.result === "correct") {
        cue(res.points === 2 ? "bonus" : "right");
        setStatus("✓ " + res.label + (res.points === 2 ? "  +2 switch!" : "  +1 point"), "good");
      } else if (res.result === "duplicate")
        setStatus(res.label + " was already named" + (res.mine ? " by you." : " by " + res.by + "."), "bad");
      else if (res.result === "late") setStatus("Time's up!", "bad");
      else if (res.result === "invalid") setStatus("Type a word or two, then press Enter.", "bad");
      else setStatus("“" + text + "” isn't on the list. Try another!", "bad");
      refreshRoom();
    } catch (err) {
      if (callGen === generation) reportError(err);
    }
  }
  ntaForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const text = ntaInput.value.trim();
    if (!room || ntaInput.disabled || !text) return;
    ntaInput.value = "";
    ntaInput.focus();
    submitAnswer(text);
  });

  // SNAPSHOTS & RENDERING ----------------------------------------------------
  function applySnapshot(snap) {
    if (room?.id === snap.id && (room.version > snap.version || room.state.round > snap.state.round)) return;
    const changed = room && activeGame() !== (snap.state.game || "nta");
    if (changed && isRace()) restartWordle();
    if (!room || changed || room.state.round !== snap.state.round) note.textContent = "";
    if (
      room?.state.phase === "playing" &&
      snap.state.phase === "finished" &&
      selectedGame === activeGame() &&
      !document.body.classList.contains("browse")
    ) {
      const metric =
        snap.state.game === "price" && snap.state.seen.length === 5 ? "match_points" : "round_score";
      const high = Math.max(...snap.state.players.map((p) => p[metric]));
      if (high && snap.state.players.some((p) => p.id === snap.me && p[metric] === high)) celebrate();
      else cue("end");
    }
    room = snap;
    try {
      sessionStorage.setItem("la-room", room.code);
    } catch {}
    deadline = performance.now() + (snap.ms_left || 0);
    if (changed) choose(activeGame());
    updateRoomUI();
  }
  function updateRoomUI() {
    const here = room && selectedGame === activeGame(),
      isNew = ["draw", "spy"].includes(selectedGame);
    const playing = room?.state.phase === "playing";
    bar.hidden = room ? !here : !onlineGames.includes(selectedGame) || isNew;
    roomLeave.hidden = !room;
    byId("back-room").hidden = !room || (here && !document.body.classList.contains("browse"));
    byId("back-room").textContent = "My party";
    byId("host").lastElementChild.textContent = room ? "Return to party" : "Start a party";
    byId("enter-code").hidden = !!room;
    byId("quick-mix").hidden = !!room;
    byId("lobby").hidden = !here;
    switcher.parentElement.hidden = !room?.is_host || playing;
    switcher.value = activeGame();
    byId("session").hidden = !room || !extra();
    byId("modes").hidden = !!room && isRace();
    for (const id of ["draw", "spy"]) {
      const intro = byId(id).querySelector(".party-intro");
      intro.hidden = !!room && activeGame() === id;
      intro.querySelector("p").textContent = room
        ? "Your party is in " + gameDetails[activeGame()].title + "."
        : gameDetails[id].instructions;
      intro.querySelector("button").textContent = room ? "Return to party" : "Play with friends";
    }
    roomOpen.textContent = room ? "Invite · " + room.code : "Play with friends";
    byId("restart-button").hidden = !!here || isNew || selectedGame === "nta";
    byId("solo").hidden = !!room;
    if (room) mix.cancel();
    ntaIntro.hidden = !!room && activeGame() === "nta";
    ntaRoom.hidden = !room || activeGame() !== "nta";
    ntaIntro.querySelector(".supporting-text").textContent = room
      ? "Use My party to return. Hosts can switch games between rounds."
      : "";
    if (selectedGame === "price" && (!room || activeGame() !== "price")) priceGame.solo();
    if (!room) {
      summary.textContent = selectedGame === "wordle" ? "Solo · 6 guesses" : "Solo or 2–8 players";
      return;
    }
    summary.textContent = room.state.players.length + " / 8 players";
    byId("current-room-code").textContent = room.code;
    roomInvite.hidden = false;
    if (!playing) stopTimer();
    if (activeGame() === "price") {
      const {
        id,
        state: { round },
      } = room;
      priceGame.online(
        room,
        async (guess) => {
          if (room?.id !== id || room.state.round !== round) return;
          try {
            await rpc("price_submit", {
              p_room: id,
              p_round: round,
              p_guess: guess,
            });
          } finally {
            if (room?.id === id) await refreshRoom();
          }
        },
        startRound,
      );
      if (playing) {
        tick();
        if (timerId === null) timerId = setInterval(tick, 250);
      }
    } else if (extra()) {
      const id = room.id,
        round = room.state.round;
      partyView.render(
        room,
        async (action, value) => {
          if (room?.id !== id || room.state.round !== round) return "Round over";
          const result = await rpc("party_move", {
            p_room: id,
            p_round: round,
            p_action: action,
            p_value: value,
          });
          await refreshRoom();
          return result;
        },
        startRound,
      );
      if (playing) {
        tick();
        if (timerId === null) timerId = setInterval(tick, 250);
      }
    } else if (isRace()) renderRace();
    else renderNta();
  }
  function renderRace() {
    const s = room.state;
    syncRace(room);
    const playing = s.phase === "playing",
      lobby = s.phase === "lobby";
    const waiting = s.players.length < 2;
    raceStart.hidden = playing || !room.is_host;
    raceStart.disabled = waiting;
    raceStart.textContent = lobby ? "Start race" : "Race again";
    document.getElementById("race-title").textContent = playing
      ? "First to solve wins"
      : waiting
        ? "Invite a friend to race"
        : !room.is_host
          ? "Waiting for the host"
          : lobby
            ? "Same word · 3 minutes"
            : "Race complete";
    raceClock.textContent = playing ? formatTime(deadline - performance.now()) : "";
    if (playing && timerId === null) timerId = setInterval(tick, 250);
    if (!playing) stopTimer();
    const players = document.getElementById("race-players");
    players.replaceChildren();
    for (const p of s.players) {
      const entry = document.createElement("span");
      entry.textContent =
        (p.id === room.me ? "You" : p.name) + " · " + (playing ? (p.tries || 0) + "/6" : p.score + " pts");
      players.append(entry);
    }
  }
  function formatTime(ms) {
    const total = Math.max(0, Math.ceil(ms / 1000));
    return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
  }
  function stopTimer() {
    if (timerId !== null) {
      clearInterval(timerId);
      timerId = null;
    }
  }
  let lastSecond;
  function tick() {
    if (!room || room.state.phase !== "playing") {
      stopTimer();
      return;
    }
    const left = deadline - performance.now();
    const sec = Math.ceil(left / 1000);
    if (
      sec > 0 &&
      sec <= 3 &&
      sec !== lastSecond &&
      selectedGame === activeGame() &&
      !document.body.classList.contains("browse")
    )
      cue("tick");
    lastSecond = sec;
    if (extra()) partyView.votes(left);
    if (activeGame() === "price") priceGame.clock(sec);
    else (extra() ? byId("party-time") : isRace() ? raceClock : ntaTimer).textContent = formatTime(left);
    ntaTimer.classList.toggle("is-low", left <= 10000);
    if (left <= 0) {
      if (isRace()) canGuess = false;
      ntaInput.disabled = true;
      ntaSubmit.disabled = true;
      // Ask the server to close the round; try again shortly if it has not yet.
      if (!closing) {
        closing = true;
        refreshRoom().finally(() =>
          setTimeout(() => {
            closing = false;
          }, 1200),
        );
      }
    }
  }

  function listItem(className, main, small) {
    const li = document.createElement("li");
    if (className) li.className = className;
    const a = document.createElement("span");
    a.textContent = main;
    li.append(a);
    if (small) {
      const b = document.createElement("small");
      b.textContent = small;
      li.append(b);
    }
    return li;
  }

  function renderNta() {
    const s = room.state;
    const me = room.me;
    const nameOf = (id) => (s.players.find((p) => p.id === id) || {}).name || "Someone";
    const playing = s.phase === "playing";
    const finished = s.phase === "finished";
    const lobby = s.phase === "lobby";
    const score=s.players.find(p=>p.id===me)?.round_score||0;
    if(finished)voyage.finish("nta",+(score>=4)+(score>=8)+(score>=14),score+" party points");
    else voyage.track("nta",score,14,lobby?"Festival • Party lobby":score+" party points");

    byId("party-settings").hidden = playing || !room.is_host;
    byId("party-vote").querySelector("label").textContent = room.is_host
      ? "Party vote · optional"
      : "Vote for a topic";
    byId("party-vote").hidden = playing;
    const counts = {};
    for (const title of Object.values(s.ballots || {})) counts[title] = (counts[title] || 0) + 1;
    byId("tally").textContent =
      Object.entries(counts)
        .map(([t, n]) => t + " · " + n)
        .join(" / ") || "Optional · Ties are random";
    byId("vote-topic").value = s.ballots?.[me] || "";
    // Header and countdown
    ntaRound.textContent = lobby ? "LOBBY" : "ROUND " + s.round + (finished ? " · FINISHED" : "");
    ntaTitle.textContent = s.topic
      ? [s.topic.title, s.topic.second].filter(Boolean).join(" + ")
      : "Pick a round";
    ntaPrompt.textContent = s.topic
      ? s.topic.second
        ? "Alternate topics for +2 points."
        : s.topic.prompt
      : "The host chooses when to begin. Each round has a new topic.";
    if (playing) {
      const left = deadline - performance.now();
      ntaTimer.textContent = formatTime(left);
      ntaTimer.classList.toggle("is-low", left <= 10000);
      if (timerId === null) timerId = setInterval(tick, 250);
    } else {
      stopTimer();
      ntaTimer.textContent = finished ? "0:00" : "—";
      ntaTimer.classList.remove("is-low");
    }

    // Answer box
    const wasDisabled = ntaInput.disabled;
    const canType = playing && deadline - performance.now() > 0;
    ntaInput.disabled = !canType;
    ntaSubmit.disabled = !canType;
    const key = s.round + ":" + (s.topic ? s.topic.id : "");
    if (key !== lastKey) {
      // a new round just began (or we just joined)
      lastKey = key;
      if (playing) {
        ntaInput.value = "";
        ntaFound.scrollTop = 0;
        setStatus("Go! Type an answer and press Enter.");
      }
    }
    if (
      canType &&
      wasDisabled &&
      dialog.hidden &&
      selectedGame === "nta" &&
      !document.body.classList.contains("browse")
    )
      ntaInput.focus();

    // Players, best first
    const ranked = s.players
      .map((p, i) => ({ p, i }))
      .sort((a, b) => b.p.round_score - a.p.round_score || b.p.score - a.p.score || a.i - b.i);
    ntaPlayers.replaceChildren();
    ranked.forEach(({ p }, rank) => {
      const li = document.createElement("li");
      if (p.id === me) li.className = "me";
      const name = document.createElement("span");
      name.className = "nta-pname";
      name.textContent =
        rank + 1 + ". " + p.name + (p.id === room.host_id ? " (host)" : "") + (p.id === me ? " (you)" : "");
      const pts = document.createElement("span");
      pts.className = "nta-pscore";
      const strong = document.createElement("strong");
      strong.textContent = String(s.round === 0 ? p.score : p.round_score);
      const total = document.createElement("small");
      total.textContent = s.round === 0 ? "points" : "total " + p.score;
      pts.append(strong, total);
      li.append(name, pts);
      ntaPlayers.append(li);
    });

    // Answers found (and, once the round is over, the ones nobody found)
    ntaForm.hidden=!playing; sky.party.sync(room.id+"/"+key,s.found,me,nameOf,playing,finished);
    ntaCount.textContent = s.found.length + " / " + s.total;
    const newlyFound = s.found.length > ntaFound.childElementCount;
    ntaFound.replaceChildren();
    [...s.found]
      .reverse()
      .forEach((f) =>
        ntaFound.append(
          listItem(f.by === me ? "mine" : "", f.label, nameOf(f.by) + (f.points === 2 ? " +2" : "")),
        ),
      );
    if (newlyFound && playing) ntaFound.firstElementChild?.classList.add("just-added");
    ntaForm.hidden = !playing;
    ntaRoom.classList.toggle("finished", finished);
    ntaFound.closest(".nta-panel").hidden = !s.found.length && !playing;
    missed.hidden = !finished || !s.missed?.length;
    if (missed.hidden) missed.open = false;
    else if (missed.dataset.round !== room.id + ":" + key) {
      missed.dataset.round = room.id + ":" + key;
      missed.open = false;
      missed.querySelector("summary").textContent = "Review " + s.missed.length + " missed answers";
      missed.querySelector("ul").replaceChildren(...s.missed.map((label) => listItem("missed", label)));
    }

    // Status line and start button
    const isHost = room.is_host;
    const enough = s.players.length >= 2;
    ntaStart.hidden = !(isHost && !playing);
    ntaStart.textContent = lobby ? "Start round" : "Next round";
    if (!ntaStart.hidden) ntaStart.disabled = !enough;
    if (lobby) {
      setStatus(
        isHost
          ? enough
            ? "Everyone in? Press Start round."
            : "Waiting for friends. Share code " + room.code + "."
          : "Waiting for " + nameOf(room.host_id) + " to start.",
      );
    } else if (finished) {
      const best = Math.max(...s.players.map((p) => p.round_score));
      const winners = s.players.filter((p) => p.round_score === best).map((p) => p.name);
      const everything = s.found.length === s.total;
      const head =
        best === 0
          ? "Nobody scored this round."
          : winners.length === 1
            ? winners[0] + " wins the round with " + best + (best === 1 ? " point!" : " points!")
            : "Tie between " + winners.join(" & ") + " with " + best + " each!";
      setStatus(
        (everything ? "Every answer found! " : "Time's up! ") +
          head +
          (isHost ? "" : " Waiting for the host's next round."),
        "info",
      );
    }
  }

  // PUBLIC API (used by script.js) ----------------------------------------------
  function onGameChange() {
    updateRoomUI();
  }
  function isActiveFor(game) {
    return !!room && game === activeGame();
  }
  function restart() {
    if (!room) return;
    if (!room.is_host) {
      setStatus("Only the room creator can start a round.", "bad");
      return;
    }
    startRound();
  }
  window.arcadeOnline = {
    onGameChange,
    isActiveFor,
    restart,
    openDialog,
    guess,
    returnToRoom,
  };
  onGameChange();
  const match = window.location.hash.match(/^#room=([A-Fa-f0-9]{8})(?:&game=(wordle|nta|spy|draw|price))?$/);
  if (match) {
    document.querySelector('[data-game="' + (match[2] || "nta") + '"]').click();
    document.getElementById("join-code").value = match[1].toUpperCase();
    openDialog();
  } else {
    try {
      const code = sessionStorage.getItem("la-room");
      if (code && byId("player-name").value) {
        byId("join-code").value = code;
        begin("join");
      }
    } catch {}
  }
})();
