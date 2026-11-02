// Little Arcade online rooms. Uses Supabase anonymous auth and RPC-validated actions.
// No database access (or network request) is needed for ordinary offline play.
(() => {
    "use strict";
    const onlineGames = new Set(["ttt", "wordle", "wavelength"]);
    const bar = document.getElementById("multiplayer-bar");
    const summary = document.getElementById("room-summary");
    const dialog = document.getElementById("online-dialog");
    const message = document.getElementById("dialog-message");
    const roomInvite = document.getElementById("room-invite");
    const roomLeave = document.getElementById("room-leave");
    const roomOpen = document.getElementById("online-open");
    let client = null;
    let session = null;
    let room = null;
    let channel = null;
    let loading = false;
    let generation = 0;
    let renderCount = 0;
    let priorFocus = null;
    const config = window.LITTLE_ARCADE_SUPABASE || {};
    const configured = /^https:\/\/[a-z0-9.-]+\.supabase\.co\/?$/i.test(config.url || "") && !!config.publishableKey;

    function showMessage(text) { message.textContent = text; }
    function openDialog() {
        priorFocus = document.activeElement;
        dialog.hidden = false;
        document.body.style.overflow = "hidden";
        document.getElementById("player-name").focus();
        showMessage(configured ? "" : "Online rooms aren't connected yet. Configure Supabase first; solo play works now.");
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
        const {data,error} = await client.rpc(fn,args);
        if (error) throw error;
        return data;
    }
    function reportError(err) {
        const msg = typeof err?.message === "string" ? err.message : "Something went wrong. Try again.";
        showMessage(msg);
        if (room) summary.textContent = "Online: " + msg;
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
                if (!onlineGames.has(selectedGame)) throw new Error("Open Tic-Tac-Toe, Wordle-style or Wavelength-style to create a room.");
                id = await rpc("create_arcade_room", {p_game:selectedGame,p_name:name});
            } else {
                const code = document.getElementById("join-code").value.trim().toUpperCase();
                if (!/^[A-F0-9]{8}$/.test(code)) throw new Error("Enter the eight-character room code.");
                id = await rpc("join_arcade_room", {p_code:code,p_name:name});
            }
            await connectRoom(id);
            document.querySelector(`.game-nav-item[data-game="${room.game}"]`)?.click();
            showMessage(room.status === "waiting" ? "Room created. Share the code and wait for your friend." : "You're both connected. Have fun!");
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
        room = await rpc("arcade_snapshot", {p_room:id});
        if (generation !== callGen) return;
        if (channel) { await client.removeChannel(channel); channel = null; }
        channel = client.channel("arcade-room-" + id)
            .on("postgres_changes", {event:"UPDATE",schema:"public",table:"arcade_rooms",filter:"id=eq."+id}, () => { refreshRoom(); })
            .subscribe(status => {
                if (status === "SUBSCRIBED") refreshRoom();
                if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
                    summary.textContent = "Connection interrupted. Check your internet and retry.";
                }
            });
        updateRoomUI();
    }
    async function refreshRoom() {
        if (!room || !client) return;
        const id = room.id, callGen = generation;
        try {
            const snap = await rpc("arcade_snapshot", {p_room:id});
            if (callGen !== generation || room?.id !== id) return;
            room = snap;
            updateRoomUI();
        } catch (err) { if (callGen === generation) reportError(err); }
    }
    async function leaveRoom(showNote = true) {
        generation++;
        const previous = room;
        room = null;
        if (channel && client) { const previousChannel = channel; channel = null; await client.removeChannel(previousChannel); }
        if (previous) {
            restartFunctions[previous.game]();
        }
        roomInvite.hidden = true;
        updateRoomUI();
        if (showNote) summary.textContent = "Disconnected. The room stays available for its existing players.";
    }
    roomLeave.addEventListener("click", () => leaveRoom());
    document.getElementById("copy-room").addEventListener("click", async () => {
        if (!room) return;
        const url = new URL(window.location.href);
        url.hash = "room="+room.code;
        const text = "Join my Little Arcade room (" + room.code + "): " + url.href;
        try { await navigator.clipboard.writeText(text); showMessage("Invite copied!"); }
        catch (_) { showMessage("Copy the room code above and send it to your friend."); }
    });

    async function takeAction(action, value = null) {
        if (!room || loading) return;
        const id=room.id, callGen=generation;
        loading=true;
        try {
            await rpc("arcade_action", {p_room:id,p_action:action,p_value:value === null ? null : String(value)});
            if (callGen===generation) await refreshRoom();
        } catch(err) { if (callGen===generation) reportError(err); }
        finally { loading=false; }
    }

    function updateRoomUI() {
        const available = onlineGames.has(selectedGame);
        bar.hidden = !available && !room;
        roomLeave.hidden = !room;
        roomOpen.textContent = room ? "Room " + room.code : "Play with friends ↗";
        if (!room) { summary.textContent = available ? "Play solo or invite a friend." : ""; return; }
        document.getElementById("current-room-code").textContent = room.code;
        roomInvite.hidden = false;
        if (room.game !== selectedGame) {
            summary.textContent = "Room " + room.code + " is active in " + gameDetails[room.game].title + ".";
            return;
        }
        const players = room.host_name + (room.guest_name ? " · " + room.guest_name : " · waiting for a friend");
        summary.textContent = "Online room " + room.code + " · " + players;
        if (room.game === "ttt") renderOnlineTtt();
        if (room.game === "wordle") renderOnlineWordle();
        if (room.game === "wavelength") renderOnlineWavelength();
    }
    function renderOnlineTtt() {
        const s=room.state;
        tttBoard = [...s.board];
        tttTurn = s.turn;
        tttFinished = !!s.winner;
        const lines = tttWinningLines.find(line => line.every(i => s.board[i] !== "" && s.board[i] === s.board[line[0]]));
        tttCells.forEach((cell,i) => {
            cell.textContent = s.board[i];
            cell.disabled = room.status !== "active" || !!s.board[i] || !!s.winner || (s.turn === "X") !== room.is_host;
            cell.classList.toggle("player-o", s.board[i] === "O");
            cell.classList.toggle("winning-cell", !!lines?.includes(i));
            cell.setAttribute("aria-label", `Row ${Math.floor(i/3)+1}, column ${i%3+1}: ${s.board[i] || "empty"}`);
        });
        tttStatus.textContent = room.status === "waiting" ? "Waiting for Player O to join…" : s.winner === "draw" ? "It's a draw!" : s.winner ? "Player " + s.winner + " wins!" : (s.turn === "X" ? room.is_host : !room.is_host) ? "Your turn (" + s.turn + ")" : "Waiting for your opponent (" + s.turn + ")";
    }
    function renderOnlineWordle() {
        const s=room.state;
        const mine = room.is_host ? s.host_guesses : s.guest_guesses;
        const theirs = room.is_host ? s.guest_guesses : s.host_guesses;
        const hints={G:"correct",Y:"present",X:"absent"};
        const converted = mine.map(item => ({word:item.word,hints:item.hints.map(h=>hints[h])}));
        renderWordBoard(converted);
        const finished = !!s.winner || mine.length === 6;
        wordleInput.disabled = finished || room.status !== "active";
        wordleSubmit.disabled = wordleInput.disabled;
        wordleInput.value = "";
        if (room.status === "waiting") wordleStatus.textContent = "Waiting for a friend to join your word race.";
        else if (s.winner === "draw") wordleStatus.textContent = "Both ran out of guesses. Word: " + s.answer;
        else if (s.winner) wordleStatus.textContent = (s.winner === (room.is_host ? "host":"guest") ? "You won the race!" : "Your friend won!") + " Word: " + s.answer;
        else if (finished) wordleStatus.textContent = "No guesses left. Your friend's still playing.";
        else wordleStatus.textContent = "Your guess " + (mine.length+1) + "/6 · Rival has guessed " + theirs.length + " times";
    }
    function renderOnlineWavelength() {
        const s = room.state;
        const host = room.is_host;
        const phase = s.phase;
        document.getElementById("wl-left").textContent = s.pair[0];
        document.getElementById("wl-right").textContent = s.pair[1];
        document.getElementById("wl-role").textContent = host ? "YOU ARE THE CLUE GIVER" : "YOU ARE THE GUESSER";
        document.getElementById("wl-clue-wrap").hidden = !host || phase !== "clue" || room.status !== "active";
        document.getElementById("wl-guess-wrap").hidden = (host && phase === "clue") || (!host && phase === "clue") || room.status !== "active";
        document.getElementById("wl-clue-display").textContent = s.clue ? '“' + s.clue + '”' : "";
        document.getElementById("wl-instruction").textContent = host ? "Give a clue about the secret target. Your friend will try to locate it." : "Try to position the slider using the clue your friend gives you.";
        const target = phase === "result" ? s.target : (host && phase === "clue" ? room.target_for_host : null);
        setWavelengthTarget(target ?? 50, target !== null && target !== undefined);
        wlSlider.disabled = host || phase !== "guess";
        document.getElementById("wl-guess-button").disabled = wlSlider.disabled;
        if (phase === "result") {
            wlSlider.value = s.guess;
            setWavelengthGuess(s.guess);
            document.getElementById("wl-score").textContent = "Target " + s.target + " · Guess " + s.guess + " · " + s.score + " / 4 points";
            wlStatus.textContent = "Round complete. Host can press Restart for another round.";
        } else {
            document.getElementById("wl-score").textContent = "";
            wlStatus.textContent = room.status === "waiting" ? "Waiting for the other player to join." : phase === "clue" ? (host ? "Write a clue to start the round." : "Your friend is preparing a clue.") : (host ? "Your friend is making a guess." : "Pick a position and lock it in.");
        }
        if (phase !== "result") setWavelengthGuess(Number(wlSlider.value));
        if (host && phase === "guess") document.getElementById("wl-guess-wrap").hidden = false;
    }

    function onGameChange() { updateRoomUI(); }
    function isActiveFor(game) { return !!room && room.game === game; }
    function moveTtt(pos) { if (isActiveFor("ttt")) takeAction("ttt_move",pos); }
    function guessWord(word) { if (isActiveFor("wordle")) takeAction("word_guess",word); }
    function sendClue(clue) { if (isActiveFor("wavelength")) takeAction("wl_clue",clue); }
    function sendWavelengthGuess(pos) { if (isActiveFor("wavelength")) takeAction("wl_guess",pos); }
    function restart() { if (room) { if (!room.is_host) { summary.textContent="Only the room creator can restart an online round."; return; } takeAction("restart"); } }
    window.arcadeOnline = {onGameChange,isActiveFor,moveTtt,guessWord,sendClue,sendWavelengthGuess,restart};
    onGameChange();
    const match = window.location.hash.match(/^#room=([A-Fa-f0-9]{8})$/);
    if (match) { document.getElementById("join-code").value = match[1].toUpperCase(); openDialog(); }
})();
