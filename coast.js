// Shared cover art, favourites and per-game colours.
(() => {
  let saved = new Set();
  try { saved = new Set(JSON.parse(localStorage.getItem("little-favourites") || "[]")); } catch {}
  const filters = byId("filters");
  const items = [];
  function refresh() {
    const mode = filters.querySelector('[aria-pressed=true]').textContent;
    let visible = 0;
    for (const {id, box, heart, tag} of items) {
      const active = saved.has(id);
      heart.setAttribute("aria-pressed",active);
      heart.setAttribute("aria-label",(active ? "Unsave " : "Save ") + gameDetails[id].title);
      box.hidden = mode === "Saved" ? !active : mode === "Solo" ? !tag.includes("Solo") :
        mode === "Party" ? !/party|players/.test(tag) : false;
      if (!box.hidden) visible++;
    }
    byId("empty").hidden = visible > 0;
    byId("count").textContent = visible;
  }
  filters.onclick = e => {
    if (e.target.tagName !== "BUTTON") return;
    for(const b of filters.children) b.setAttribute("aria-pressed",b === e.target);
    refresh();
  };
  catalogue.forEach(([id,tag,paint],i) => {
    const card = document.querySelector('[data-id="'+id+'"]');
    const box = document.createElement("article");
    const nav = document.querySelector('[data-game="'+id+'"]');
    const badge = nav.querySelector(".nav-number");
    const heart = document.createElement("button");
    const art = (el) => {
      el.style.setProperty("--x",i%4 * 100/3+"%");
      el.style.setProperty("--y",Math.floor(i/4)*50+"%");
      el.style.setProperty("--paint",paint);
    };
    art(box);
    art(badge);
    badge.innerHTML="";
    badge.style.removeProperty("background");
    const select = () => {
      art(byId("games"));
      byId("game-tip").textContent = gameDetails[id].tip;
    };
    nav.addEventListener("click",select);
    if (selectedGame===id) select();
    card.replaceWith(box);
    box.append(card,heart);
    card.querySelector(".cover").innerHTML='<div class="scene"></div>';
    heart.className="heart";
    heart.innerHTML='<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none"><path d="M12 21 3 12C-2 5 6-1 12 6 18-1 26 5 21 12Z"/></svg>';
    heart.onclick=()=>{
      if(saved.has(id)) saved.delete(id); else saved.add(id);
      try {localStorage.setItem("little-favourites",JSON.stringify([...saved]));} catch {}
      refresh();
    };
    items.push({id,box,heart,tag});
  });
  refresh();
})();
