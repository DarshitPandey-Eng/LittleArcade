// Little Arcade online rooms — used only by Name Them All.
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

    const POLL_MS = 4000;          // safety net in case Realtime is not enabled for the table
    let client = null;
    let session = null;
    let room = null;               // latest snapshot from the server
    let channel = null;
    let loading = false;           // true while creating / joining a room
    let generation = 0;            // bumped whenever the room changes, so stale replies are ignored
    let priorFocus = null;
    let deadline = 0;              // performance.now() value at which the round ends
    let timerId = null;
    let closing = false;
    let refreshing = false;
    let refreshAgain = false;
    let lastKey = "";              // identifies the round currently drawn on screen
    const config = window.LITTLE_ARCADE_SUPABASE || {};
    const configured = /^https:\/\/[a-z0-9.-]+\.supabase\.co\/?$/i.test(config.url || "") && !!config.publishableKey;

    function showMessage(text) { message.textContent = text; }
    function setStatus(text, tone) {
        ntaStatus.textContent = text;
        if (tone) ntaStatus.dataset.tone = tone; else delete ntaStatus.dataset.tone;
    }

    // DIALOG -----------------------------------------------------------------
    function openDialog() {
        priorFocus = document.activeElement;
        dialog.hidden = false;
        document.body.style.overflow = "hidden";
        document.getElementById("player-name").focus();
        showMessage(configured ? "" : "Online rooms aren't connected yet. Configure Supabase first; solo games work now.");
        roomInvite.hidden = !room;
    }
    function closeDialog() {
        dialog.hidden = true;
        document.body.style.overflow = "";
        if (priorFocus && typeof priorFocus.focus === "function") priorFocus.focus();
    }
    roomOpen.addEventListener("click", openDialog);
    document.getElementById("dialog-close").addEventListener("click", closeDialog);
    dialog.addEventListener("mousedown", e => { if (e.target === dialog) closeDialog(); });
    document.addEventListener("keydown", e => {
        if (dialog.hidden) return;
        if (e.key === "Escape") closeDialog();
        if (e.key === "Tab") {
            const tabs = [...dialog.querySelectorAll("button:not([disabled]),input:not([disabled])")].filter(el => el.getClientRects().length);
            if (!tabs.length) return;
            const first = tabs[0], last = tabs[tabs.length - 1];
            if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
            else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        }
    });
    try { document.getElementById("player-name").value = localStorage.getItem("la-player-name") || ""; } catch (_) { /* privacy mode */ }

    // SUPABASE ---------------------------------------------------------------
    async function initClient() {
        if (!configured) throw new Error("Add your Supabase URL and public key to supabase-config.js, then run supabase.sql in Supabase.");
        if (!client) {
            const lib = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
            client = lib.createClient(config.url, config.publishableKey, {
                auth: {persistSession: true, autoRefreshToken: true}
            });
        }
        const {data: current, error: authError} = await client.auth.getSession();
        if (authError) throw authError;
        session = current.session;
        if (!session) {
            const {data, error} = await client.auth.signInAnonymously();
            if (error) throw error;
            session = data.session;
        }
        return client;
    }
    function playerName() {
        const value = document.getElementById("player-name").value.trim().slice(0, 24);
        if (!value) throw new Error("Enter your name before creating or joining a room.");
        try { localStorage.setItem("la-player-name", value); } catch (_) { /* privacy mode */ }
        return value;
    }
    async function rpc(fn, args) {
        const {data, error} = await client.rpc(fn, args);
        if (error) throw error;
        return data;
    }
    function reportError(err) {
        const msg = typeof err?.message === "string" && err.message ? err.message : "Something went wrong. Try again.";
        showMessage(msg);
        if (room) setStatus(msg, "bad");
    }

    async function begin(action) {
        if (loading) return;
        loading = true;
        document.getElementById("create-room").disabled = true;
        document.getElementById("join-room").disabled = true;
        showMessage("Connecting…");
        try {
            const name = playerName();
            await initClient();
            if (room) await leaveRoom(false);
            let id;
            if (action === "create") {
                id = await rpc("create_arcade_room", {p_name: name});
            } else {
                const code = document.getElementById("join-code").value.trim().toUpperCase();
                if (!/^[A-F0-9]{8}$/.test(code)) throw new Error("Enter the eight-character room code.");
                id = await rpc("join_arcade_room", {p_code: code, p_name: name});
            }
            await connectRoom(id);
            document.querySelector('.game-nav-item[data-game="nta"]')?.click();
            showMessage(room.state.players.length < 2 ? "Room created. Share the code and wait for your friends." : "You're in. Have fun!");
        } catch (err) { reportError(err); }
        finally {
            loading = false;
            document.getElementById("create-room").disabled = false;
            document.getElementById("join-room").disabled = false;
        }
    }
    document.getElementById("create-room").addEventListener("click", () => begin("create"));
    document.getElementById("join-room").addEventListener("click", () => begin("join"));
    document.getElementById("join-code").addEventListener("keydown", e => { if (e.key === "Enter") begin("join"); });

    async function connectRoom(id) {
        const callGen = ++generation;
        const snap = await rpc("arcade_snapshot", {p_room: id});
        if (generation !== callGen) return;
        applySnapshot(snap);
        if (channel) { await client.removeChannel(channel); channel = null; }
        if (generation !== callGen) return;
        channel = client.channel("arcade-room-" + id)
            .on("postgres_changes", {event: "UPDATE", schema: "public", table: "arcade_rooms", filter: "id=eq." + id}, () => { refreshRoom(); })
            .subscribe(status => {
                if (status === "SUBSCRIBED") refreshRoom();
                if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
                    summary.textContent = "Live connection interrupted. Updating every few seconds instead.";
                }
            });
    }
    // Fetch the newest room state. Calls are queued so replies always arrive in order.
    async function refreshRoom() {
        if (!room || !client) return;
        if (refreshing) { refreshAgain = true; return; }
        refreshing = true;
        const id = room.id, callGen = generation;
        try {
            const snap = await rpc("arcade_snapshot", {p_room: id});
            if (callGen === generation && room?.id === id) applySnapshot(snap);
        } catch (err) { if (callGen === generation) reportError(err); }
        finally {
            refreshing = false;
            if (refreshAgain) { refreshAgain = false; refreshRoom(); }
        }
    }
    setInterval(() => { if (room && !document.hidden) refreshRoom(); }, POLL_MS);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshRoom(); });

    async function leaveRoom(showNote = true) {
        generation++;
        room = null;
        lastKey = "";
        if (channel && client) { const previousChannel = channel; channel = null; await client.removeChannel(previousChannel); }
        stopTimer();
        roomInvite.hidden = true;
        updateRoomUI();
        if (showNote) summary.textContent = "Disconnected. The room stays available; rejoin any time with its code.";
    }
    roomLeave.addEventListener("click", () => leaveRoom());
    document.getElementById("copy-room").addEventListener("click", async () => {
        if (!room) return;
        const url = new URL(window.location.href);
        url.hash = "room=" + room.code;
        const text = "Join my Little Arcade room (" + room.code + "): " + url.href;
        try { await navigator.clipboard.writeText(text); showMessage("Invite copied!"); }
        catch (_) { showMessage("Copy the room code above and send it to your friends."); }
    });

    // GAME ACTIONS -----------------------------------------------------------
    async function startRound() {
        if (!room) return;
        const id = room.id, callGen = generation;
        ntaStart.disabled = true;
        try {
            await rpc("arcade_start", {p_room: id});
            if (callGen === generation) await refreshRoom();
        } catch (err) { if (callGen === generation) reportError(err); }
        finally { if (callGen === generation && room) ntaStart.disabled = room.state.players.length < 2; }
    }
    ntaStart.addEventListener("click", startRound);

    // Answers are never blocked by a previous answer still travelling: each one is its own request.
    async function submitAnswer(text) {
        if (!room || !client) return;
        const id = room.id, callGen = generation;
        try {
            const res = await rpc("arcade_submit", {p_room: id, p_text: text});
            if (callGen !== generation) return;
            if (res.result === "correct") setStatus("✓ " + res.label + "  +1 point", "good");
            else if (res.result === "duplicate") setStatus(res.label + " was already named" + (res.mine ? " by you." : " by " + res.by + "."), "bad");
            else if (res.result === "late") setStatus("Time's up!", "bad");
            else if (res.result === "invalid") setStatus("Type a word or two, then press Enter.", "bad");
            else setStatus("“" + text + "” isn't on the list. Try another!", "bad");
            refreshRoom();
        } catch (err) { if (callGen === generation) reportError(err); }
    }
    ntaForm.addEventListener("submit", event => {
        event.preventDefault();
        const text = ntaInput.value.trim();
        if (!room || ntaInput.disabled || !text) return;
        ntaInput.value = "";
        ntaInput.focus();
        submitAnswer(text);
    });

    // SNAPSHOTS & RENDERING ----------------------------------------------------
    function applySnapshot(snap) {
        room = snap;
        deadline = performance.now() + (snap.ms_left || 0);
        updateRoomUI();
    }

    function updateRoomUI() {
        const onNta = typeof selectedGame === "string" && selectedGame === "nta";
        bar.hidden = !onNta && !room;
        roomLeave.hidden = !room;
        const arrow = document.createElement("span");
        arrow.setAttribute("aria-hidden", "true");
        arrow.textContent = "↗";
        roomOpen.replaceChildren(document.createTextNode((room ? "Room " + room.code : "Play with friends") + " "), arrow);

        ntaIntro.hidden = !!room;
        ntaRoom.hidden = !room;
        if (!room) {
            summary.textContent = onNta ? "Create a room or join your friends." : "";
            return;
        }
        document.getElementById("current-room-code").textContent = room.code;
        roomInvite.hidden = false;
        const count = room.state.players.length;
        summary.textContent = !onNta
            ? "Room " + room.code + " is active in Name Them All."
            : "Room " + room.code + " · " + count + (count === 1 ? " player" : " players");
        renderNta();
    }

    function formatTime(ms) {
        const total = Math.max(0, Math.ceil(ms / 1000));
        return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
    }
    function stopTimer() { if (timerId !== null) { clearInterval(timerId); timerId = null; } }
    function tick() {
        if (!room || room.state.phase !== "playing") { stopTimer(); return; }
        const left = deadline - performance.now();
        ntaTimer.textContent = formatTime(left);
        ntaTimer.classList.toggle("is-low", left <= 10000);
        if (left <= 0) {
            ntaInput.disabled = true;
            ntaSubmit.disabled = true;
            // Ask the server to close the round; try again shortly if it has not yet.
            if (!closing) { closing = true; refreshRoom().finally(() => setTimeout(() => { closing = false; }, 1200)); }
        }
    }

    function listItem(className, main, small) {
        const li = document.createElement("li");
        if (className) li.className = className;
        const a = document.createElement("span");
        a.textContent = main;
        li.append(a);
        if (small) { const b = document.createElement("small"); b.textContent = small; li.append(b); }
        return li;
    }

    function renderNta() {
        const s = room.state;
        const me = room.me;
        const nameOf = id => (s.players.find(p => p.id === id) || {}).name || "Someone";
        const playing = s.phase === "playing";
        const finished = s.phase === "finished";
        const lobby = s.phase === "lobby";

        // Header and countdown
        ntaRound.textContent = lobby ? "LOBBY" : "ROUND " + s.round + (finished ? " · FINISHED" : "");
        ntaTitle.textContent = s.topic ? s.topic.title : "Waiting to start";
        ntaPrompt.textContent = s.topic ? s.topic.prompt : "The host chooses when to begin. Each round has a new topic.";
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
        const canType = playing && (deadline - performance.now()) > 0;
        ntaInput.disabled = !canType;
        ntaSubmit.disabled = !canType;
        const key = s.round + ":" + (s.topic ? s.topic.id : "");
        if (key !== lastKey) {                      // a new round just began (or we just joined)
            lastKey = key;
            if (playing) { ntaInput.value = ""; ntaFound.scrollTop = 0; setStatus("Go! Type an answer and press Enter."); }
        }
        if (canType && wasDisabled && dialog.hidden) ntaInput.focus();

        // Players, best first
        const ranked = s.players.map((p, i) => ({p, i})).sort((a, b) => (b.p.round_score - a.p.round_score) || (b.p.score - a.p.score) || (a.i - b.i));
        ntaPlayers.replaceChildren();
        ranked.forEach(({p}, rank) => {
            const li = document.createElement("li");
            if (p.id === me) li.className = "me";
            const name = document.createElement("span");
            name.className = "nta-pname";
            name.textContent = (rank + 1) + ". " + p.name + (p.id === room.host_id ? " (host)" : "") + (p.id === me ? " (you)" : "");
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
        ntaCount.textContent = s.found.length + " / " + s.total;
        ntaFound.replaceChildren();
        [...s.found].reverse().forEach(f => ntaFound.append(listItem(f.by === me ? "mine" : "", f.label, nameOf(f.by))));
        if (finished && Array.isArray(s.missed)) s.missed.forEach(label => ntaFound.append(listItem("missed", label, "not found")));

        // Status line and start button
        const isHost = room.is_host;
        const enough = s.players.length >= 2;
        ntaStart.hidden = !(isHost && !playing);
        ntaStart.textContent = lobby ? "Start round" : "Next round";
        if (!ntaStart.hidden) ntaStart.disabled = !enough;
        if (lobby) {
            setStatus(isHost ? (enough ? "Everyone in? Press Start round." : "Waiting for friends. Share code " + room.code + ".") : "Waiting for " + nameOf(room.host_id) + " to start.");
        } else if (finished) {
            const best = Math.max(...s.players.map(p => p.round_score));
            const winners = s.players.filter(p => p.round_score === best).map(p => p.name);
            const everything = s.found.length === s.total;
            const head = best === 0 ? "Nobody scored this round." : winners.length === 1 ? winners[0] + " wins the round with " + best + (best === 1 ? " answer!" : " answers!") : "Tie between " + winners.join(" & ") + " with " + best + " each!";
            setStatus((everything ? "Every answer found! " : "Time's up! ") + head + (isHost ? "" : " Waiting for the host's next round."), "info");
        }
    }

    // PUBLIC API (used by script.js) ----------------------------------------------
    function onGameChange() { updateRoomUI(); }
    function isActiveFor(game) { return !!room && game === "nta"; }
    function restart() {
        if (!room) return;
        if (!room.is_host) { setStatus("Only the room creator can start a round.", "bad"); return; }
        startRound();
    }
    window.arcadeOnline = {onGameChange, isActiveFor, restart, openDialog};
    onGameChange();
    const match = window.location.hash.match(/^#room=([A-Fa-f0-9]{8})$/);
    if (match) { document.getElementById("join-code").value = match[1].toUpperCase(); openDialog(); }
})();
