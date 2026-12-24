const $ = (s) => document.querySelector(s);
const { invoke } = window.__TAURI__.core;
const { listen } = window.__TAURI__.event;

const store = {
  get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
};

const load = (k, d) => { try { return JSON.parse(store.get(k)) ?? d; } catch { return d; } };
const save = (k, v) => store.set(k, JSON.stringify(v));
let favorites = load("favorites", [
  { name: "YouTube", url: "https://www.youtube.com/" },
  { name: "WhatsApp", url: "https://web.whatsapp.com/" },
  { name: "Gmail", url: "https://mail.google.com/" },
  { name: "Instagram", url: "https://www.instagram.com/" },
  { name: "Wikipédia", url: "https://pt.wikipedia.org/" },
]);
let visits = load("history", []);

let tabs = [], active = null, panel = null, seq = 0;
const current = () => tabs.find((t) => t.id === active);

function toUrl(text) {
  if (/^https?:\/\//i.test(text)) return text;
  if (/^localhost(:\d+)?(\/.*)?$/i.test(text)) return "http://" + text;
  if (/^[^\s]+\.[a-z]{2,}(:\d+)?([/?#].*)?$/i.test(text)) return "https://" + text;
  return $("#engine").value + encodeURIComponent(text);
}

async function call(cmd, args) {
  try { await invoke(cmd, args); }
  catch (e) { $("#note").textContent = "Erro: " + e; console.error(cmd, e); }
}

// Mostra a aba ativa (criando a webview se ela tiver sido descarregada)
async function sync() {
  render();
  const t = current();
  if (t.url && !t.live) {
    t.live = true;
    await call("open_tab", { id: t.id, url: t.url, incognito: t.anon });
  }
  if ($("#saver").checked) {
    for (const other of tabs.filter((o) => o.live && o.id !== active)) {
      other.live = false;
      await call("close_tab", { id: other.id });
    }
  }
  await call("show", { active: t.url ? t.id : null, panel: !!panel });
}

function newTab(url = "", anon = false) {
  tabs.push({ id: ++seq, url, title: "", anon, live: false });
  active = seq;
  sync();
  if (!url) $("#search input").focus();
}

async function closeTab(id) {
  const i = tabs.findIndex((t) => t.id === id);
  const [gone] = tabs.splice(i, 1);
  if (gone.live) await call("close_tab", { id });
  if (!tabs.length) return newTab();
  if (active === id) active = tabs[Math.max(0, i - 1)].id;
  sync();
}

async function go(text) {
  text = text.trim();
  if (!text) return;
  const t = current();
  t.url = toUrl(text);
  t.title = text;
  $("#note").textContent = "";
  document.activeElement.blur();
  if (t.live) {
    render();
    await call("open_tab", { id: t.id, url: t.url, incognito: t.anon });
  } else await sync();
}

const titleOf = (t) => t.title || (t.anon ? "Aba anônima" : "Nova aba");

function toggleFavorite(url, name) {
  const found = favorites.some((f) => f.url === url);
  favorites = found ? favorites.filter((f) => f.url !== url) : [...favorites, { name, url }];
  save("favorites", favorites);
  render();
}

// Abas anônimas nunca entram no histórico
function remember(t) {
  if (t.anon || !/^https?:/.test(t.url)) return;
  visits = [{ url: t.url, name: t.title || t.url }, ...visits.filter((v) => v.url !== t.url)].slice(0, 100);
  save("history", visits);
}

function renderSaved() {
  $("#shortcuts").replaceChildren(...favorites.map((f) => {
    const box = document.createElement("div");
    box.className = "shortcut";
    const open = document.createElement("button");
    open.className = "open";
    open.title = f.url;
    const letter = document.createElement("b");
    letter.textContent = (f.name[0] || "?").toUpperCase();
    const label = document.createElement("span");
    label.textContent = f.name;
    open.append(letter, label);
    open.onclick = () => go(f.url);
    const remove = document.createElement("button");
    remove.className = "remove";
    remove.title = "Remover atalho";
    remove.textContent = "×";
    remove.onclick = () => toggleFavorite(f.url);
    box.append(open, remove);
    return box;
  }));
  $("#history").replaceChildren(...visits.map((v) => {
    const b = document.createElement("button");
    b.textContent = v.name;
    b.title = v.url;
    b.onclick = () => go(v.url);
    return b;
  }));
}

function tick() {
  const now = new Date(), h = now.getHours();
  const greeting = h < 5 ? "Boa noite" : h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
  const name = store.get("name", "").trim();
  $("#clock").textContent = now.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  $("#hello").textContent = current()?.anon ? "Aba anônima: nada entra no histórico" : greeting + (name ? ", " + name : "");
}

function render() {
  const t = current();
  $("#tabs").replaceChildren(...tabs.map((tab) => {
    const el = document.createElement("div");
    el.className = "tab" + (tab.id === active ? " on" : "") + (tab.anon ? " anon" : "");
    const name = document.createElement("span");
    name.textContent = titleOf(tab);
    const x = document.createElement("button");
    x.textContent = "×";
    x.title = "Fechar (Ctrl+W)";
    x.onclick = (e) => { e.stopPropagation(); closeTab(tab.id); };
    el.onclick = () => { active = tab.id; sync(); };
    el.append(name, x);
    return el;
  }));
  $("#all").replaceChildren(...tabs.map((tab) => {
    const b = document.createElement("button");
    b.textContent = titleOf(tab);
    b.className = tab.id === active ? "on" : "";
    b.onclick = () => { active = tab.id; sync(); };
    return b;
  }));
  const address = $("#address input");
  if (document.activeElement !== address) address.value = t.url;
  $("#home").hidden = !!t.url;
  for (const id of ["back", "forward", "reload"]) $("#" + id).disabled = !t.url;
  const name = store.get("name", "").trim();
  const saved = favorites.some((f) => f.url === t.url);
  $("#star").disabled = !t.url;
  $("#star").classList.toggle("on", saved);
  tick();
  renderSaved();
  $("#account").textContent = name ? name[0].toUpperCase() : "?";
}

function toggle(name) {
  panel = panel === name ? null : name;
  $("#panel").hidden = !panel;
  document.body.classList.toggle("panel", !!panel);
  for (const s of document.querySelectorAll("#panel section")) s.hidden = s.dataset.name !== panel;
  for (const id of ["list", "menu", "account"]) $("#" + id).classList.toggle("active", id === panel);
  sync();
}

for (const f of [$("#address"), $("#search")]) {
  f.onsubmit = (e) => {
    e.preventDefault();
    const input = f.querySelector("input");
    go(input.value);
    if (f.id === "search") input.value = "";
  };
}
$("#address input").onfocus = (e) => e.target.select();
$("#star").onclick = () => { const t = current(); if (t.url) toggleFavorite(t.url, t.title || new URL(t.url).hostname); };
$("#clear").onclick = () => { visits = []; save("history", visits); render(); };
setInterval(tick, 10000);
$("#new").onclick = () => newTab();
$("#anon").onclick = () => newTab("", true);
for (const id of ["back", "forward", "reload"]) $("#" + id).onclick = () => call("tab_action", { id: active, action: id });
for (const id of ["list", "menu", "account"]) $("#" + id).onclick = () => toggle(id);

$("#engine").value = store.get("engine", $("#engine").value);
$("#engine").onchange = (e) => store.set("engine", e.target.value);
$("#saver").checked = store.get("saver", "0") === "1";
$("#saver").onchange = (e) => { store.set("saver", e.target.checked ? "1" : "0"); sync(); };
$("#name").value = store.get("name", "");
$("#name").oninput = (e) => { store.set("name", e.target.value); render(); };

addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  if (e.ctrlKey && e.shiftKey && k === "n") newTab("", true);
  else if (e.ctrlKey && k === "t") newTab();
  else if (e.ctrlKey && k === "w") closeTab(active);
  else if (e.ctrlKey && k === "d") $("#star").click();
  else if (e.ctrlKey && k === "l") $("#address input").focus();
  else if (k === "escape" && panel) toggle(panel);
  else return;
  e.preventDefault();
});

listen("tab", ({ payload }) => {
  const t = tabs.find((t) => t.id === payload.id);
  if (!t) return;
  if (payload.url) t.url = payload.url;
  if (payload.title) t.title = payload.title;
  if (payload.url) remember(t);
  render();
});
listen("popup", ({ payload }) => newTab(payload.url, payload.incognito));

newTab();
