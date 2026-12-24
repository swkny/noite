const $ = (s) => document.querySelector(s);
const { invoke } = window.__TAURI__.core;
const { listen } = window.__TAURI__.event;

const store = {
  get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
};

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
  $("#hello").textContent = t.anon ? "anônimo" : "noite";
  for (const id of ["back", "forward", "reload"]) $("#" + id).disabled = !t.url;
  const name = store.get("name", "").trim();
  $("#hello").title = name;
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
  render();
});
listen("popup", ({ payload }) => newTab(payload.url, payload.incognito));

newTab();
