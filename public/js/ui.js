import { CONFIG, HEAT, DRUGS, LOCATIONS, COUNTRIES, GUNS, CARS, CREW, FOREIGN_SHOPS } from "./data.js";
import * as G from "./game.js";
import { priceChart, LOC_COLORS } from "./chart.js";
import { createGetaway, createShellGame } from "./minigames.js";
import { createShootout } from "./shootout.js";

const SAVE_KEY = "dopewars.save.v1";
const SCORES_KEY = "dopewars.scores.v1";
const $ = (sel) => document.querySelector(sel);
const money = (n) => `${n < 0 ? "-" : ""}$${G.fmt(Math.abs(n))}`;
const img = (name) => `assets/${name}.webp`;
const ui = (name) => `assets/ui/${name}.webp`;
const iconImg = (name) => (name ? `<img src="${ui(`icon-${name}`)}" alt="" />` : "");
const STAR_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6.2 6.8.8-5 4.7 1.3 6.7L12 17.6l-6 3.3 1.3-6.7-5-4.7 6.8-.8z"/></svg>`;
const starsHtml = (n) => `<span class="stars" role="img" aria-label="${n} of 5 stars">${Array.from({ length: 5 }, (_, i) => `<i class="${i < n ? "on" : ""}">${STAR_SVG}</i>`).join("")}</span>`;

let state = null;
let busy = false; // true while an event chain is being shown
let chartDrug = DRUGS[0].id;
let travelView = localStorage.getItem("dopewars.view") === "list" ? "list" : "map";
let lastStats = null; // to flash chips when values change

// ---------- toasts ----------
function toast(text, kind = "", icon = null) {
  const box = $("#toasts");
  const t = document.createElement("div");
  t.className = `toast ${kind}`;
  t.innerHTML = icon ? `<img src="${icon}" alt="" />` : "";
  const span = document.createElement("span");
  span.textContent = text;
  t.append(span);
  box.append(t);
  while (box.children.length > 4) box.firstElementChild.remove();
  setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 260); }, 2600);
}

// ---------- tabs ----------
function selectTab(group, tab) {
  const bar = document.querySelector(`.tabs[data-group="${group}"]`);
  bar.querySelectorAll("button").forEach((b) => {
    const on = b.dataset.tab === tab;
    b.setAttribute("aria-selected", String(on));
    document.getElementById(`tab-${b.dataset.tab}`).hidden = !on;
  });
  localStorage.setItem(`dopewars.tab.${group}`, tab);
}
document.querySelectorAll(".tabs").forEach((bar) => {
  bar.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => selectTab(bar.dataset.group, b.dataset.tab)));
  const saved = localStorage.getItem(`dopewars.tab.${bar.dataset.group}`);
  if (saved && bar.querySelector(`[data-tab="${saved}"]`)) selectTab(bar.dataset.group, saved);
});
let gameLength = Number(localStorage.getItem("dopewars.length")) || CONFIG.days;
if (!CONFIG.lengthOptions.includes(gameLength)) gameLength = CONFIG.days;

// ---------- persistence ----------
const save = () => state && !state.over ? localStorage.setItem(SAVE_KEY, JSON.stringify(state)) : localStorage.removeItem(SAVE_KEY);
const loadSave = () => {
  try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); return s ? G.migrate(s) : null; } catch { return null; }
};
const loadScores = () => { try { return JSON.parse(localStorage.getItem(SCORES_KEY)) || []; } catch { return []; } };
function recordScore(s) {
  const scores = loadScores();
  scores.push({ name: s.name, score: G.scoreOf(s), dead: s.dead, days: s.maxDays, date: new Date().toISOString().slice(0, 10) });
  scores.sort((a, b) => b.score - a.score);
  localStorage.setItem(SCORES_KEY, JSON.stringify(scores.slice(0, 10)));
}

// ---------- modal ----------
const modal = $("#modal");
modal.addEventListener("cancel", (e) => e.preventDefault()); // Esc can't skip events
let modalResolve = null;

function closeModal(value) {
  if (modal.open) modal.close();
  const r = modalResolve;
  modalResolve = null;
  r?.(value);
}

// Buttons get a matching icon from their label unless one is given (icon: false for none).
const AUTO_ICONS = [
  [/^(buy|max)\b/i, "buy"], [/^sell|^all\b/i, "sell"], [/^run/i, "run"], [/^fight/i, "fight"], [/^surrender|^let them take/i, "surrender"],
  [/^wait/i, "wait"], [/^fly|^set it up/i, "airport"], [/^heal/i, "doctor"], [/^(repay|borrow)/i, "shark"], [/^(deposit|withdraw)/i, "bank"],
  [/^(pay|bribe)/i, "cash"], [/^hire/i, "crew"], [/^lay low/i, "motel"], [/^upgrade|^train/i, "upgrade"], [/^show me/i, "map"],
  [/^trade|^yours/i, "car"], [/^shuffle|^play again/i, "shellgame"], [/^end the game|^end anyway/i, "day"],
];
function setLabel(el, label, icon) {
  if (icon === undefined) icon = AUTO_ICONS.find(([re]) => re.test(label))?.[1];
  el.textContent = "";
  if (icon) el.insertAdjacentHTML("afterbegin", iconImg(icon));
  el.append(label);
}

/**
 * Shows the modal and resolves with the value of the pressed button (or closeModal(value)).
 * buttons: [{ label, value, kind, onClick }]; onClick may return an error string to keep the modal open.
 */
function showModal({ title, text = "", image, content, wide = false, buttons = [{ label: "OK", value: "ok", kind: "primary" }] }) {
  return new Promise((resolve) => {
    modalResolve = resolve;
    modal.classList.toggle("wide", wide);
    $("#modal-title").textContent = title;
    $("#modal-text").innerHTML = text;
    $("#modal-error").textContent = "";
    const imgBox = $("#modal-img");
    imgBox.hidden = !image;
    if (image) imgBox.style.backgroundImage = `url('${img(image)}')`;
    imgBox.classList.toggle("icon", !!image && /^(drug-|car-|gun$|coat$|armor$|phone$)/.test(image));
    const c = $("#modal-content");
    c.replaceChildren();
    if (content) c.append(content);
    const bar = $("#modal-buttons");
    bar.replaceChildren();
    for (const b of buttons) {
      const el = document.createElement("button");
      el.className = `btn ${b.kind || ""}`;
      setLabel(el, b.label, b.icon);
      el.disabled = !!b.disabled;
      el.addEventListener("click", () => {
        if (b.onClick) {
          const err = b.onClick();
          if (err) { $("#modal-error").textContent = err; return; }
        }
        closeModal(b.value);
      });
      bar.append(el);
    }
    if (!modal.open) modal.showModal();
    modal.scrollTop = 0;
    bar.querySelector(".primary:not(:disabled)")?.focus();
  });
}
const setNote = (t) => { $("#modal-error").textContent = t || ""; };

// Quantity picker with slider and max button.
function quantityInput(max, initial = max) {
  const wrap = document.createElement("div");
  wrap.className = "qty";
  wrap.innerHTML = `
    <input type="range" min="0" max="${max}" value="${initial}" />
    <div class="qty-row">
      <input type="number" min="0" max="${max}" value="${initial}" inputmode="numeric" />
      <button type="button" class="btn small ghost" data-v="0">None</button>
      <button type="button" class="btn small ghost" data-v="${Math.floor(max / 2)}">Half</button>
      <button type="button" class="btn small ghost" data-v="${max}">Max</button>
    </div>
    <p class="qty-note"></p>`;
  const range = wrap.querySelector("input[type=range]");
  const num = wrap.querySelector("input[type=number]");
  const note = wrap.querySelector(".qty-note");
  const set = (v) => {
    v = Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
    range.value = num.value = v;
    wrap.onchange?.(v, note);
  };
  range.addEventListener("input", () => set(range.value));
  num.addEventListener("input", () => set(num.value));
  wrap.querySelectorAll("[data-v]").forEach((b) => b.addEventListener("click", () => set(b.dataset.v)));
  wrap.value = () => Math.max(0, Math.min(max, Math.floor(Number(num.value) || 0)));
  wrap.init = () => set(initial);
  num.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); $("#modal-buttons .primary")?.click(); }
  });
  return wrap;
}

async function askAmount({ title, text, image, max, initial, actionLabel, action, describe, done }) {
  const q = quantityInput(max, initial ?? max);
  if (describe) q.onchange = (v, note) => { note.textContent = describe(v); };
  let amount = 0;
  const p = showModal({
    title, text, image, content: q,
    buttons: [
      { label: "Cancel", value: "cancel", kind: "ghost" },
      { label: actionLabel, value: "ok", kind: "primary", onClick: () => { amount = q.value(); return action(amount); } },
    ],
  });
  q.init();
  q.querySelector("input[type=number]").select();
  const v = await p;
  if (v === "ok" && amount > 0) done?.(amount);
  render();
}

function button(label, kind, onClick, disabled = false, icon) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = `btn ${kind}`;
  setLabel(b, label, icon);
  b.disabled = disabled;
  b.addEventListener("click", onClick);
  return b;
}

// ---------- rendering ----------
// [label, icon, open]
const SERVICES = {
  shark: ["Loan shark", "shark", () => openShark()], bank: ["Bank", "bank", () => openBank()], gunshop: ["Gun shop", "gunshop", () => openGunShop()],
  hospital: ["Doctor", "doctor", () => openHospital()], carlot: ["Car lot", "carlot", () => openCarLot()], hideout: ["Crew hideout", "hideout", () => openHideout()],
  informant: ["Informant", "informant", () => openInformant()], shellgame: ["Shell game", "shellgame", () => openShellGame()], airport: ["Airport", "airport", () => openAirport()],
  armsdealer: ["Arms dealer", "armsdealer", () => openArmsDealer()], hideaway: ["Motel", "motel", () => openHideaway()],
  mercado: ["Mercado", "mercado", () => openForeignShop()], cartel: ["Cartel back room", "cartel", () => openForeignShop()], muaythai: ["Muay Thai camp", "muaythai", () => openForeignShop()],
  flyhome: ["Fly home", "flyhome", () => doFlyHome()],
};

// Flash a top-bar chip green/red when its value moves.
function flashChip(sel, delta) {
  if (!delta) return;
  const c = $(sel);
  c.classList.remove("flash-up", "flash-down");
  void c.offsetWidth;
  c.classList.add(delta > 0 ? "flash-up" : "flash-down");
}

// Lowest and highest price you've seen for a drug in the last two weeks, and where.
function priceRange(s, drugId) {
  let lo = null, hi = null;
  for (const h of s.history) {
    const p = h.prices[drugId];
    if (p === undefined || h.day < s.day - 14 || (h.day === s.day && h.loc === s.location)) continue;
    if (!lo || p < lo.p) lo = { p, loc: h.loc };
    if (!hi || p > hi.p) hi = { p, loc: h.loc };
  }
  return { lo, hi };
}
const placeShort = (id) => { const p = G.placeById(id); return p.short || p.name.replace(/^The /, ""); };

function render() {
  const s = state;
  const place = G.placeById(s.location);
  $("#s-day").textContent = `${s.day} / ${s.maxDays}`;
  $("#s-cash").textContent = money(s.cash);
  $("#s-debt").textContent = money(s.debt);
  $("#s-health").textContent = s.health;
  $("#s-health-bar").style.width = `${s.health}%`;
  $("#s-health-bar").className = s.health < 30 ? "low" : s.health < 60 ? "mid" : "";
  $("#s-wanted").innerHTML = starsHtml(G.stars(s));
  $(".chip.wanted").classList.toggle("hot", G.stars(s) >= HEAT.noWaitStars);
  $(".chip.debt").classList.toggle("clear", s.debt === 0);
  $("#phone-count").textContent = G.knownContacts(s).length || "";
  $("#crew-count").textContent = s.crew.length || "";
  if (lastStats) {
    flashChip(".chip.cash", s.cash - lastStats.cash);
    flashChip(".chip.health", s.health - lastStats.health);
    flashChip(".chip.wanted", lastStats.stars - G.stars(s));
  }
  lastStats = { cash: s.cash, health: s.health, stars: G.stars(s) };

  $("#hero").style.backgroundImage = `linear-gradient(to top, rgba(8,8,14,.96), rgba(8,8,14,.15) 65%), url('${img(place.image)}')`;
  $("#loc-name").textContent = place.name;
  $("#hero").classList.toggle("abroad", !!s.abroad);

  // loadout: the secondary stats, kept out of the top bar
  const fp = Math.round(G.firepower(s) * 10) / 10;
  const car = s.abroad ? (s.car ? "Parked in NYC" : "None") : s.car ? G.carById(s.car).name : "None";
  const chips = [
    ["space", "Space", `${G.carried(s)}/${G.capacity(s)}`],
    ["bank", "Bank", money(s.bank)],
    ["firepower", "Firepower", `${fp || 0}${s.armor ? " + vest" : ""}`],
    ["car", "Car", car],
  ];
  $("#loadout").innerHTML = chips.map(([i, k, v]) => `<span title="${k}">${iconImg(i)}<em>${k}</em> ${v}</span>`).join("");

  // services
  const services = s.abroad ? [place.shop, "flyhome"] : place.services;
  $("#services").replaceChildren(...services.map((id) => {
    const [label, icon, open] = SERVICES[id];
    const b = document.createElement("button");
    b.type = "button";
    b.className = `service-tile ${id === "flyhome" || id === "airport" ? "fly" : ""}`;
    b.innerHTML = `${iconImg(icon)}<span>${label}</span>`;
    b.addEventListener("click", open);
    return b;
  }));

  renderMarket();
  renderChart();
  renderTravel();
  renderCrew();

  // log
  $("#log").replaceChildren(...s.log.slice(0, 40).map((e) => {
    const li = document.createElement("li");
    li.innerHTML = `<span class="muted">D${e.day}</span> `;
    li.append(e.text);
    return li;
  }));

  save();
}

function renderMarket() {
  const s = state;
  const place = G.placeById(s.location);
  $("#market").replaceChildren(...DRUGS.map((d) => {
    const price = s.prices[d.id];
    const inv = s.inventory[d.id];
    const row = document.createElement("div");
    row.className = `mrow${price === undefined ? " unavailable" : ""}${d.id === chartDrug ? " charted" : ""}`;
    const { lo, hi } = priceRange(s, d.id);
    let hint = "";
    if (price !== undefined && hi && price >= hi.p) hint = `<small class="tag-hot">best price you've seen</small>`;
    else if (price !== undefined && lo && price <= lo.p) hint = `<small class="tag-hot">cheapest you've seen</small>`;
    else if (price !== undefined && inv.qty) {
      const pct = Math.round(((price - inv.cost) / Math.max(1, inv.cost)) * 100);
      hint = `<small class="${pct >= 0 ? "up" : "down"}">${pct >= 0 ? "+" : ""}${pct}% vs what you paid</small>`;
    }
    const seen = lo && hi ? `Low <b>${money(lo.p)}</b> ${placeShort(lo.loc)} · High <b>${money(hi.p)}</b> ${placeShort(hi.loc)}` : "No other prices seen yet";
    const cheapHere = s.abroad && place.cheap === d.id;
    row.innerHTML = `
      <img src="${img(`drug-${d.id}`)}" alt="" loading="lazy" />
      <div class="name"><button class="link" title="Show price history">${d.name}${cheapHere ? '<span class="deal">LOCAL SPECIALTY</span>' : ""}</button><span class="seen">${seen}</span></div>
      <div class="price">${price === undefined ? "<span class=muted>not sold here</span>" : `<b>${money(price)}</b>${hint}`}</div>
      <div class="held">${inv.qty ? `<b>${inv.qty}</b><small>@ ${money(inv.cost)}</small>` : "<span class=muted>0</span>"}</div>
      <div class="actions"></div>`;
    row.querySelector(".name .link").addEventListener("click", () => {
      chartDrug = d.id;
      selectTab("main", "history");
      renderChart();
    });
    const canBuy = price !== undefined && G.maxBuy(s, d.id) > 0;
    const canSell = price !== undefined && inv.qty > 0;
    const buyG = document.createElement("div");
    buyG.className = "btn-group";
    buyG.append(
      button("Buy", "small primary", () => openBuy(d), !canBuy),
      button("Max", "small primary", () => quickBuy(d), !canBuy, false),
    );
    buyG.lastChild.title = canBuy ? `Buy ${G.maxBuy(s, d.id)} now` : "";
    const sellG = document.createElement("div");
    sellG.className = "btn-group";
    sellG.append(
      button("Sell", "small", () => openSell(d), !canSell),
      button("All", "small", () => quickSell(d), !canSell, false),
    );
    sellG.lastChild.title = canSell ? `Sell all ${inv.qty} now` : "";
    row.querySelector(".actions").append(buyG, sellG);
    return row;
  }));
}

function quickBuy(d) {
  const n = G.maxBuy(state, d.id);
  const price = state.prices[d.id];
  const err = G.buy(state, d.id, n);
  if (err) toast(err, "bad");
  else toast(`Bought ${n} ${d.name} for ${money(n * price)}`, "good", img(`drug-${d.id}`));
  render();
}
function quickSell(d) {
  const inv = state.inventory[d.id];
  const n = inv.qty, price = state.prices[d.id], profit = n * (price - inv.cost);
  const err = G.sell(state, d.id, n);
  if (err) toast(err, "bad");
  else toast(`Sold ${n} ${d.name} for ${money(n * price)} (${profit >= 0 ? "+" : "-"}${money(Math.abs(profit))})`, profit >= 0 ? "good" : "bad", img(`drug-${d.id}`));
  render();
}

function renderTravel() {
  const s = state;
  const tv = $("#travel");
  tv.replaceChildren();
  if (G.isLastDay(s)) {
    $("#travel-title").textContent = "Last day. Sell up and cash out.";
    tv.append(button("End the game", "primary big", finishGame));
    return;
  }
  if (s.abroad) {
    const c = G.countryById(s.abroad.country);
    $("#travel-title").textContent = `You're in ${c.short}`;
    const info = document.createElement("div");
    info.className = "abroad-info";
    info.innerHTML = `<p><b>${G.drugById(c.cheap).name}</b> is the local specialty and dirt cheap here.</p>
      <p class="muted">No bank out here, so it's cash only. Your guns and car are back in New York. Your return ticket is paid for.</p>`;
    tv.append(info, button("Fly home to Queens", "primary big", doFlyHome, false, "flyhome"));
    return;
  }
  $("#travel-title").innerHTML = `Each ride takes a day. Press a number key to travel.`;
  const tipLoc = s.tip && s.day <= s.tip.expires ? s.tip.loc : null;
  const tag = (l) => l.id === s.location ? "<em>You are here</em>" : l.id === tipLoc ? `<em class="tip">Tip: ${G.drugById(s.tip.drug).name}</em>` : "";
  const toggle = document.createElement("div");
  toggle.className = "seg small view-toggle";
  for (const v of ["map", "list"]) {
    const b = button(v === "map" ? "Map" : "List", "", () => { travelView = v; localStorage.setItem("dopewars.view", v); render(); }, false, false);
    b.setAttribute("aria-pressed", String(travelView === v));
    toggle.append(b);
  }
  tv.append(toggle);
  const places = G.openLocations(s);
  if (travelView === "map") {
    const map = document.createElement("div");
    map.className = "citymap";
    map.style.backgroundImage = `url('${img("map")}')`;
    places.forEach((l, i) => {
      const b = document.createElement("button");
      b.className = `pin${l.id === s.location ? " here" : ""}${l.id === tipLoc ? " tipped" : ""}${l.map.x > 65 ? " flip" : ""}${l.locked ? " secret" : ""}`;
      b.style.left = `${l.map.x}%`;
      b.style.top = `${l.map.y}%`;
      b.style.setProperty("--c", LOC_COLORS[l.id]);
      b.disabled = l.id === s.location;
      b.title = l.id === s.location ? `${l.name} (you are here)` : `Travel to ${l.name} (${i + 1})`;
      b.innerHTML = `<i></i><span>${l.name}</span>${l.id === s.location ? "" : `<kbd>${i + 1}</kbd>`}`;
      b.addEventListener("click", () => doTravel(l.id));
      map.append(b);
    });
    tv.append(map);
    const hidden = LOCATIONS.filter((l) => !G.isUnlocked(s, l.id)).length;
    if (hidden) {
      const p = document.createElement("p");
      p.className = "map-note muted";
      p.textContent = `${hidden} spot${hidden === 1 ? "" : "s"} still off your map. Someone who drives this city for a living might know.`;
      tv.append(p);
    }
  } else {
    places.forEach((l, i) => {
      const b = document.createElement("button");
      b.className = "travel-btn";
      b.disabled = l.id === s.location;
      b.style.backgroundImage = `linear-gradient(to right, rgba(8,8,14,.88), rgba(8,8,14,.3)), url('${img(l.image)}')`;
      b.innerHTML = `<span>${l.name}</span>${tag(l) || `<kbd>${i + 1}</kbd>`}`;
      b.addEventListener("click", () => doTravel(l.id));
      tv.append(b);
    });
  }
}

function statBar(label, value, max, cls = "") {
  return `<div class="cstat ${cls}"><span>${label}</span><i class="bar"><i style="width:${Math.max(0, Math.min(100, (value / max) * 100))}%"></i></i><b>${value}</b></div>`;
}

function renderCrew() {
  const s = state;
  const list = $("#crew-list");
  $("#crew-wages").textContent = s.crew.length ? `${money(G.dailyWages(s))}/day` : "none";
  if (!s.crew.length) {
    list.innerHTML = `<div class="empty-state"><img src="${ui("icon-crew")}" alt="" />No crew yet. Hire mules and muscle at the crew hideout in the Ghetto.</div>`;
    return;
  }
  const here = new Set(G.activeCrew(s).map((m) => m.id));
  list.replaceChildren(...s.crew.map((m) => {
    const r = G.roleById(m.role);
    const card = document.createElement("div");
    card.className = `crew-card ${m.role}${here.has(m.id) ? "" : " away"}`;
    card.innerHTML = `
      <img src="${img(r.image)}" alt="" />
      <div class="crew-main">
        <div class="crew-name"><b>${m.name}</b> <span class="muted">${r.name} · Lv ${m.level}</span>${s.abroad ? `<em>${here.has(m.id) ? "with you" : "in NYC"}</em>` : ""}</div>
        ${statBar("HP", m.hp, m.maxHp, m.hp < m.maxHp * 0.4 ? "low" : "")}
        ${G.isFighter(m) ? statBar("Aim", m.aim, 100, "aim") : statBar("Carry", m.carry, 100, "carry")}
        ${statBar("Loyal", m.loyalty, 100, "loyal")}
        <div class="crew-foot muted">${money(G.memberWage(m))}/day${G.isFighter(m) ? ` · ${m.kills} kill${m.kills === 1 ? "" : "s"}` : ""}</div>
      </div>`;
    const btns = document.createElement("div");
    btns.className = "crew-btns";
    btns.append(
      button("Upgrade", "small primary", () => openUpgrade(m.id)),
      button("Let go", "small ghost", async () => {
        const v = await showModal({ title: `Let ${m.name} go?`, image: r.image, text: `<p>${m.name} walks, and you stop paying ${money(G.memberWage(m))}/day.</p>`,
          buttons: [{ label: "Keep", value: "no", kind: "ghost" }, { label: "Let go", value: "yes", kind: "danger" }] });
        if (v !== "yes") return;
        const err = G.fire(s, m.id);
        toast(err || `${m.name} left your crew.`, err ? "bad" : "");
        render();
      }),
    );
    card.querySelector(".crew-main").append(btns);
    return card;
  }));
}

function renderChart() {
  const s = state;
  $("#chart-tabs").replaceChildren(...DRUGS.map((d) => {
    const b = button(d.name, "", () => { chartDrug = d.id; renderChart(); }, false, false);
    b.setAttribute("role", "tab");
    b.setAttribute("aria-selected", String(d.id === chartDrug));
    return b;
  }));
  const drug = G.drugById(chartDrug);
  $("#chart").innerHTML = priceChart(s.history, drug, { day: s.day, avgCost: s.inventory[drug.id].cost });
  const seen = new Set(s.history.filter((h) => h.prices[drug.id] !== undefined).map((h) => h.loc));
  const places = [...G.openLocations(s), ...COUNTRIES.filter((c) => s.unlocked.countries.includes(c.id))];
  $("#chart-legend").innerHTML = places.map((l) =>
    `<span class="${seen.has(l.id) ? "" : "unseen"}"><i style="background:${LOC_COLORS[l.id]}"></i>${l.short || l.name}</span>`).join("");
  document.querySelectorAll("#market .mrow").forEach((r, i) => r.classList.toggle("charted", DRUGS[i].id === chartDrug));
}

// ---------- market actions ----------
function openBuy(d) {
  const price = state.prices[d.id];
  const max = G.maxBuy(state, d.id);
  return askAmount({
    title: `Buy ${d.name}`, image: `drug-${d.id}`,
    text: `<p>Price: <b>${money(price)}</b> each. You can afford <b>${max}</b> and have room for <b>${G.freeSpace(state)}</b>.</p>`,
    max, actionLabel: "Buy",
    describe: (v) => `Total: ${money(v * price)}`,
    action: (v) => G.buy(state, d.id, v),
    done: (v) => toast(`Bought ${v} ${d.name} for ${money(v * price)}`, "good", img(`drug-${d.id}`)),
  });
}

function openSell(d) {
  const price = state.prices[d.id];
  const inv = state.inventory[d.id];
  const cost = inv.cost;
  return askAmount({
    title: `Sell ${d.name}`, image: `drug-${d.id}`,
    text: `<p>Price: <b>${money(price)}</b> each. You have <b>${inv.qty}</b> (paid ${money(inv.cost)} avg).</p>`,
    max: inv.qty, actionLabel: "Sell",
    describe: (v) => {
      const profit = v * (price - inv.cost);
      return `Total: ${money(v * price)} (${profit >= 0 ? "profit" : "loss"} ${money(Math.abs(profit))})`;
    },
    action: (v) => G.sell(state, d.id, v),
    done: (v) => {
      const profit = v * (price - cost);
      toast(`Sold ${v} ${d.name} for ${money(v * price)} (${profit >= 0 ? "+" : "-"}${money(Math.abs(profit))})`, profit >= 0 ? "good" : "bad", img(`drug-${d.id}`));
    },
  });
}

// ---------- NYC services ----------
async function openShark() {
  const s = state;
  const choice = await showModal({
    title: "The Loan Shark", image: "shark",
    text: s.debt > 0
      ? `<p>"You owe me <b>${money(s.debt)}</b>. That grows 10% every day, so don't keep me waiting."</p>`
      : `<p>"You're all square with me. Need some more capital?"</p>`,
    buttons: [
      { label: "Leave", value: "leave", kind: "ghost" },
      { label: "Borrow", value: "borrow", disabled: G.maxBorrow(s) === 0 },
      { label: "Repay", value: "repay", kind: "primary", disabled: s.debt === 0 || s.cash === 0 },
    ],
  });
  if (choice === "repay") {
    await askAmount({ title: "Repay the shark", image: "shark", text: `<p>Debt: <b>${money(s.debt)}</b></p>`,
      max: Math.min(s.cash, s.debt), actionLabel: "Repay", describe: (v) => `Debt left: ${money(s.debt - v)}`, action: (v) => G.repay(s, v) });
  } else if (choice === "borrow") {
    await askAmount({ title: "Borrow money", image: "shark", text: `<p>"I can spot you up to <b>${money(G.maxBorrow(s))}</b>. Same terms."</p>`,
      max: G.maxBorrow(s), initial: 0, actionLabel: "Borrow", describe: (v) => `New debt: ${money(s.debt + v)}`, action: (v) => G.borrow(s, v) });
  }
  render();
}

async function openBank() {
  const s = state;
  const choice = await showModal({
    title: "The Bank", image: "bank",
    text: `<p>Balance: <b>${money(s.bank)}</b>. Pays ${Math.round(CONFIG.bankInterest * 100)}% a day, and muggers can't touch it.</p>`,
    buttons: [
      { label: "Leave", value: "leave", kind: "ghost" },
      { label: "Withdraw", value: "withdraw", disabled: s.bank === 0 },
      { label: "Deposit", value: "deposit", kind: "primary", disabled: s.cash === 0 },
    ],
  });
  if (choice === "deposit") {
    await askAmount({ title: "Deposit", image: "bank", text: `<p>Cash on hand: <b>${money(s.cash)}</b></p>`,
      max: s.cash, actionLabel: "Deposit", action: (v) => G.deposit(s, v) });
  } else if (choice === "withdraw") {
    await askAmount({ title: "Withdraw", image: "bank", text: `<p>Balance: <b>${money(s.bank)}</b></p>`,
      max: s.bank, actionLabel: "Withdraw", action: (v) => G.withdraw(s, v) });
  }
  render();
}

function gunRow(s, g) {
  const row = document.createElement("div");
  row.className = "shop-row";
  row.innerHTML = `<img src="${img("gun")}" alt="" /><div><b>${g.name}</b><span class="muted">${g.damage} damage · ${g.clip}-round clip · ${CONFIG.gunCapacity} pockets</span></div>`;
  row.append(button(`Buy ${money(g.price)}`, "small primary", () => {
    setNote(G.buyGun(s, g.id) || `Bought a ${g.name}. You now carry ${s.guns.length} gun(s).`);
    render();
  }));
  return row;
}

async function openGunShop() {
  const s = state;
  const list = document.createElement("div");
  list.className = "shop-list";
  for (const g of GUNS.filter((x) => !x.dealerOnly)) list.append(gunRow(s, g));
  const vest = document.createElement("div");
  vest.className = "shop-row";
  vest.innerHTML = `<img src="${img("armor")}" alt="" /><div><b>Kevlar vest</b><span class="muted">Stops ${CONFIG.armorReduction * 100}% of bullet damage · no pockets used</span></div>`;
  vest.append(button(s.armor ? "Owned" : `Buy ${money(CONFIG.armorPrice)}`, "small primary", (ev) => {
    const err = G.buyArmor(s);
    setNote(err || "You strap on the vest.");
    if (!err) { ev.target.textContent = "Owned"; ev.target.disabled = true; }
    render();
  }, s.armor));
  list.append(vest);
  await showModal({
    title: "Gun Shop", image: "gunshop",
    text: `<p>"No questions asked." You carry ${s.guns.length}/${CONFIG.maxGuns} guns. In a shootout you use your best one.</p>`,
    content: list, buttons: [{ label: "Leave", value: "leave", kind: "primary" }],
  });
  render();
}

async function openArmsDealer() {
  const s = state;
  const list = document.createElement("div");
  list.className = "shop-list";
  for (const g of GUNS.filter((x) => x.dealerOnly)) list.append(gunRow(s, g));
  await showModal({
    title: "Dockside Arms Dealer", image: "armsdealer",
    text: `<p>"Military surplus. Fell off a boat." Things you won't find in Brooklyn.</p>`,
    content: list, buttons: [{ label: "Leave", value: "leave", kind: "primary" }],
  });
  render();
}

async function openHospital() {
  const s = state;
  const cost = G.healCost(s);
  const crewCost = G.crewHealCost(s);
  await showModal({
    title: "Back-alley Doctor", image: "hospital",
    text: `<p>${cost ? `"I can patch you up to full health for <b>${money(cost)}</b>."` : `"You look fine to me."`}</p>
      ${s.crew.length ? `<p>${crewCost ? `Fixing up your crew costs <b>${money(crewCost)}</b>.` : "Your crew is in good shape."}</p>` : ""}`,
    buttons: [
      { label: "Leave", value: "leave", kind: "ghost" },
      ...(crewCost > 0 ? [{ label: "Heal crew", value: "crew", onClick: () => G.healCrew(s) }] : []),
      ...(cost > 0 ? [{ label: "Heal me", value: "heal", kind: "primary", onClick: () => G.heal(s) }] : []),
    ],
  });
  render();
}

async function openCarLot() {
  const s = state;
  const list = document.createElement("div");
  list.className = "shop-list";
  const draw = () => {
    list.replaceChildren(...CARS.map((c) => {
      const row = document.createElement("div");
      row.className = "shop-row big";
      const owned = s.car === c.id;
      const cost = G.carCost(s, c.id);
      row.innerHTML = `<img src="${img(c.image)}" alt="" /><div><b>${c.name}</b>
        <span class="muted">+${c.space} space · +${Math.round(c.escape * 100)}% escape${c.armor ? ` · ${c.armor * 100}% armor` : ""}</span>
        <span class="muted blurb">${c.blurb}</span></div>`;
      const label = owned ? "Yours" : !s.car ? `Buy ${money(cost)}` : cost >= 0 ? `Trade up · ${money(cost)}` : `Trade down · +${money(-cost)}`;
      row.append(button(label, "small primary", () => {
        setNote(G.buyCar(s, c.id) || `The ${c.name} is yours. Keys are in it.`);
        render(); draw();
      }, owned));
      return row;
    }));
    $("#modal-text").innerHTML = `<p>"Cash only, no paperwork, no questions!" A car adds cargo space and helps you outrun the cops.${s.car ? ` Eddie will give you <b>${money(G.tradeInValue(s))}</b> for your ${G.carById(s.car).name}.` : ""}</p>`;
  };
  const p = showModal({ title: "Crazy Eddie's Used Cars", image: "carlot", content: list, buttons: [{ label: "Leave", value: "leave", kind: "primary" }] });
  draw();
  await p;
  render();
}

function hireRows(s, roles) {
  const list = document.createElement("div");
  list.className = "shop-list";
  const draw = () => {
    list.replaceChildren(...roles.map((r) => {
      const row = document.createElement("div");
      row.className = "shop-row big";
      const b = r.base;
      row.innerHTML = `<img src="${img(r.image)}" alt="" /><div><b>${r.name}</b> <span class="muted">(you have ${G.countRole(s, r.id)})</span>
        <span class="muted">${r.blurb}</span>
        <span class="muted">${b.carry ? `Carry ${b.carry}` : `Aim ~${b.aim}`} · HP ~${b.hp} · Hire ${money(r.hire)} · ${money(r.wage)}/day</span></div>`;
      row.append(button("Hire", "small primary", () => {
        const err = G.hire(s, r.id);
        setNote(err || `${s.crew[s.crew.length - 1].name} joins your crew. Check the crew panel to upgrade them.`);
        render(); draw();
      }, G.countRole(s, r.id) >= CONFIG.maxCrewPerRole));
      return row;
    }));
  };
  draw();
  return list;
}

async function openHideout() {
  const s = state;
  await showModal({
    title: "Crew Hideout", image: "hideout",
    text: `<p>Wages come out of your cash every day (now <b>${money(G.dailyWages(s))}/day</b>). If you can't pay, they walk. Disloyal mules sometimes run off with product.</p>`,
    content: hireRows(s, CREW.filter((r) => !r.special)), buttons: [{ label: "Leave", value: "leave", kind: "primary" }],
  });
  render();
}

async function openUpgrade(memberId) {
  const s = state;
  const box = document.createElement("div");
  box.className = "shop-list";
  const draw = () => {
    const m = s.crew.find((x) => x.id === memberId);
    if (!m) return closeModal();
    $("#modal-title").textContent = `${m.name} · Level ${m.level}`;
    $("#modal-text").innerHTML = `<p>Each upgrade costs <b>${money(G.upgradeCost(m))}</b> (goes up with level). Higher level means a higher wage: now ${money(G.memberWage(m))}/day.</p>`;
    box.replaceChildren(...G.upgradesFor(m).map((u) => {
      const row = document.createElement("div");
      row.className = "shop-row";
      const cur = m[u.stat];
      row.innerHTML = `<div class="crew-count small">${cur}</div><div><b>${u.label}</b><span class="muted">${u.text} (max ${u.max})</span></div>`;
      row.append(button(cur >= u.max ? "Maxed" : `Buy ${money(G.upgradeCost(m))}`, "small primary", () => {
        setNote(G.upgradeMember(s, m.id, u.id) || "Done.");
        render(); draw();
      }, cur >= u.max));
      return row;
    }));
  };
  const m = s.crew.find((x) => x.id === memberId);
  const p = showModal({ title: m.name, image: G.roleById(m.role).image, content: box, buttons: [{ label: "Done", value: "ok", kind: "primary" }] });
  draw();
  await p;
  render();
}

async function openInformant() {
  const s = state;
  if (s.tip && s.day <= s.tip.expires) {
    const t = s.tip;
    await showModal({ title: "The Informant", image: "informant",
      text: `<p>"I already told you, man. <b>${G.drugById(t.drug).name}</b> is gonna blow up in <b>${G.locById(t.loc).name}</b>. Get there by day ${t.expires}."</p>` });
    return;
  }
  const price = G.tipPrice(s);
  const v = await showModal({
    title: "The Informant", image: "informant",
    text: `<p>A twitchy guy on a bench waves you over. "Psst. For <b>${money(price)}</b> I'll tell you where prices are about to go through the roof."</p>
      <p class="muted">Tips are usually right. Usually.</p>`,
    buttons: [
      { label: "No thanks", value: "no", kind: "ghost" },
      { label: `Pay ${money(price)}`, value: "yes", kind: "primary", disabled: s.cash < price, onClick: () => G.buyTip(s) },
    ],
  });
  render();
  if (v === "yes") await openInformant();
}

async function openShellGame() {
  const s = state;
  const game = createShellGame({
    getCash: () => s.cash,
    maxBet: CONFIG.maxShellBet,
    settle: (bet, win) => { const err = G.settleShell(s, bet, win); render(); return err; },
  });
  await showModal({
    title: "Boardwalk Shell Game", image: "shellgame",
    text: `<p>"Step right up! Follow the ball, double your money!" Table limit ${money(CONFIG.maxShellBet)}.</p>`,
    content: game.el, buttons: [{ label: "Walk away", value: "leave", kind: "ghost" }],
  });
  render();
}

async function openHideaway() {
  const s = state;
  const v = await showModal({
    title: "Seaside Motel", image: "hideaway",
    text: `<p>A motel where nobody asks your name. Spend a day here for <b>${money(G.layLowPrice)}</b> and your wanted level drops by about ${Math.round(HEAT.layLow / HEAT.starSize)} stars' worth.</p>
      <p>Wanted level now: ${starsHtml(G.stars(s))}</p><p class="muted">The day still passes: interest and wages too.</p>`,
    buttons: [{ label: "Leave", value: "no", kind: "ghost" }, { label: "Lay low for a day", value: "yes", kind: "primary", disabled: s.cash < G.layLowPrice || G.isLastDay(s) }],
  });
  if (v !== "yes") return;
  const r = G.layLow(s);
  if (typeof r === "string") return showModal({ title: "Can't do it", text: `<p>${r}</p>` });
  await runEvents(r.events);
}

// ---------- phone ----------
async function openPhone() {
  if (busy) return;
  const s = state;
  const box = document.createElement("div");
  box.className = "shop-list";
  const draw = () => {
    const known = G.knownContacts(s);
    if (!known.length) {
      box.innerHTML = `<p class="muted">No contacts yet. Keep your eyes open. You'll meet people around the city.</p>`;
      return;
    }
    box.replaceChildren(...known.map((c) => {
      const offer = G.contactOffer(s, c.id);
      const abroadBlock = s.abroad && c.id === "supplier";
      const row = document.createElement("div");
      row.className = "shop-row big contact";
      row.innerHTML = `<img src="${img(c.image)}" alt="" /><div><b>${c.name}</b><span class="muted">${c.blurb}</span>
        <span class="offer">${abroadBlock ? `"I only deliver in New York, sweetheart."` : offer.text}</span>${offer.note ? `<span class="muted">${offer.note}</span>` : ""}</div>`;
      row.append(button(offer.label || "Call", "small primary", () => {
        const r = G.callContact(s, c.id);
        if (typeof r === "string") setNote(r);
        else { setNote(""); showCallResult(c, r); }
        render(); draw();
      }, offer.disabled || abroadBlock || s.cash < (offer.price || 0)));
      return row;
    }));
  };
  const p = showModal({ title: "Your Phone", image: "phone", text: `<p>Contacts you've met. Any of them might take your money and run.</p>`, content: box, buttons: [{ label: "Hang up", value: "ok", kind: "primary" }] });
  draw();
  await p;
  render();
}
function showCallResult(c, r) {
  const div = document.createElement("div");
  div.className = `call-result ${r.scammed ? "bad" : "good"}`;
  div.textContent = r.text;
  $("#modal-content").prepend(div);
}

// ---------- flights ----------
async function openAirport() {
  const s = state;
  const unlocked = COUNTRIES.filter((c) => s.unlocked.countries.includes(c.id));
  if (!unlocked.length) {
    await showModal({ title: "JFK Airport", image: "airport",
      text: `<p>Flights to places where product is cheap don't show up on the departures board. You'd need a pilot who doesn't ask questions.</p>` });
    return;
  }
  const box = document.createElement("div");
  const selected = new Set(s.crew.filter((m) => m.role === "mule").map((m) => m.id));
  let choice = null;
  const draw = () => {
    box.innerHTML = "";
    const crewBox = document.createElement("div");
    crewBox.className = "fly-crew";
    if (s.crew.length) {
      crewBox.innerHTML = `<p><b>Bring crew</b> <span class="muted">(extra ticket each)</span></p>`;
      for (const m of s.crew) {
        const lab = document.createElement("label");
        lab.className = "check";
        lab.innerHTML = `<input type="checkbox" ${selected.has(m.id) ? "checked" : ""} /> ${m.name} <span class="muted">${G.roleById(m.role).name}${m.role === "mule" ? `, carries ${m.carry}` : `, aim ${m.aim}`}</span>`;
        lab.querySelector("input").addEventListener("change", (e) => { e.target.checked ? selected.add(m.id) : selected.delete(m.id); draw(); });
        crewBox.append(lab);
      }
    }
    const list = document.createElement("div");
    list.className = "shop-list";
    for (const c of unlocked) {
      const ids = [...selected];
      const cost = G.flightCost(c.id, ids);
      const problem = G.flightProblem(s, c.id, ids);
      const row = document.createElement("div");
      row.className = "shop-row big";
      row.innerHTML = `<img src="${img(c.image)}" alt="" /><div><b>${c.name}</b>
        <span class="muted">Cheap <b>${G.drugById(c.cheap).name}</b> · ${FOREIGN_SHOPS[c.shop].name}</span>
        <span class="muted">Round trip ${money(G.fareFor(c.id))}${ids.length ? ` + ${ids.length} × ${money(G.crewFare(c.id))} crew` : ""} = <b>${money(cost)}</b></span>
        ${problem ? `<span class="warn">${problem}</span>` : ""}</div>`;
      row.append(button("Fly", "small primary", () => { choice = { country: c.id, crew: ids }; closeModal("fly"); }, !!problem));
      list.append(row);
    }
    box.append(crewBox, list);
  };
  draw();
  const v = await showModal({
    title: "JFK Airport", image: "airport",
    text: `<p>Ricky's flights leave tonight. Guns and your car stay in New York. There's no bank abroad, so bring cash. You can only bring what fits in your coat and your mules' bags, and customs may search you on the way back.</p>`,
    content: box, buttons: [{ label: "Leave", value: "leave", kind: "ghost" }],
  });
  if (v !== "fly" || !choice) return;
  if (busy) return;
  busy = true;
  try {
    const r = G.flyTo(s, choice.country, choice.crew);
    if (typeof r === "string") { await showModal({ title: "Can't board", text: `<p>${r}</p>` }); return; }
    render();
    await presentEvents(r.events);
  } finally { busy = false; }
}

async function doFlyHome() {
  const s = state;
  if (busy || !s.abroad) return;
  const units = G.drugUnits(s);
  const v = await showModal({
    title: "Fly home?", image: "airport",
    text: `<p>Fly back to Queens. It takes a day.</p>${units ? `<p>You're bringing <b>${units}</b> units through customs.${s.passport ? " Your fake passport should help." : " A fake passport would help."}</p>` : ""}`,
    buttons: [{ label: "Stay", value: "no", kind: "ghost" }, { label: "Fly home", value: "yes", kind: "primary" }],
  });
  if (v !== "yes") return;
  busy = true;
  try {
    const r = G.flyHome(s);
    if (typeof r === "string") return;
    render();
    await presentEvents(r.events);
  } finally { busy = false; }
}

async function openForeignShop() {
  const s = state;
  const country = G.countryById(s.location);
  const shop = FOREIGN_SHOPS[country.shop];
  const box = document.createElement("div");
  box.className = "shop-list";
  const draw = () => {
    box.replaceChildren();
    if (shop.item) {
      const it = shop.item;
      const row = document.createElement("div");
      row.className = "shop-row";
      const owned = s.items.includes(it.id);
      row.innerHTML = `<div class="crew-count small">1x</div><div><b>${it.name}</b><span class="muted">${it.text}</span></div>`;
      row.append(button(owned ? "Owned" : `Buy ${money(it.price)}`, "small primary", () => { setNote(G.buyForeignItem(s) || `You got the ${it.name}.`); render(); draw(); }, owned));
      box.append(row);
    }
    if (shop.hires) box.append(hireRows(s, [G.roleById(shop.hires)]));
    if (country.shop === "muaythai") {
      const here = G.activeCrew(s);
      if (!here.length) {
        const p = document.createElement("p");
        p.className = "muted";
        p.textContent = "You didn't bring any crew to train. Bring them next time (pick them at the airport).";
        box.append(p);
      }
      for (const m of here) {
        const row = document.createElement("div");
        row.className = "shop-row";
        row.innerHTML = `<img src="${img(G.roleById(m.role).image)}" alt="" /><div><b>${m.name}</b><span class="muted">Lv ${m.level} · ${G.upgradesFor(m).map((u) => `${u.id === "hp" ? "HP" : u.stat} ${m[u.stat]}`).join(" · ")}</span></div>`;
        row.append(button(`Train ${money(shop.trainCost)}`, "small primary", () => { setNote(G.campTrain(s, m.id) || `${m.name} comes back tougher.`); render(); draw(); }));
        box.append(row);
      }
      if (here.length) {
        const row = document.createElement("div");
        row.className = "shop-row";
        row.innerHTML = `<div class="crew-count small">+</div><div><b>Herbal healing</b><span class="muted">Heal everyone you brought</span></div>`;
        row.append(button(`Heal ${money(shop.healCost)}`, "small primary", () => { setNote(G.healCrew(s, shop.healCost) || "Everyone feels great."); render(); draw(); }));
        box.append(row);
      }
    }
  };
  draw();
  await showModal({ title: shop.name, image: shop.image, text: shop.text ? `<p>${shop.text}</p>` : "", content: box, buttons: [{ label: "Leave", value: "leave", kind: "primary" }] });
  render();
}

// ---------- travel & events ----------
async function doTravel(locId) {
  if (busy) return;
  busy = true;
  try {
    const events = G.travel(state, locId);
    render();
    await presentEvents(events);
  } finally {
    busy = false;
  }
}

async function runEvents(events) {
  if (busy) return;
  busy = true;
  try { render(); await presentEvents(events); } finally { busy = false; }
}

// Consecutive plain messages are shown together as one "day report" instead of a popup each.
async function presentEvents(events) {
  for (let i = 0; i < events.length; i++) {
    if (events[i].type === "message") {
      const batch = [];
      while (i < events.length && events[i].type === "message") batch.push(events[i++]);
      i--;
      await showReport(batch);
    } else {
      await presentEvent(events[i]);
    }
    render();
    if (state.over) break;
  }
  if (state.over) return endScreen();
}

function showReport(msgs) {
  if (msgs.length === 1) return showModal(msgs[0]);
  const box = document.createElement("div");
  box.className = "report";
  for (const m of msgs) {
    const item = document.createElement("div");
    item.className = "report-item";
    item.innerHTML = `<div style="background-image:url('${img(m.image)}')"></div><div><b>${m.title}</b><div class="report-text">${/^\s*</.test(m.text) ? m.text : `<p>${m.text}</p>`}</div></div>`;
    box.append(item);
  }
  return showModal({ title: `Day ${state.day} in ${G.placeById(state.location).short || G.placeById(state.location).name}`, text: `<p class="muted">${msgs.length} things happened on the way.</p>`, content: box });
}

async function presentEvent(ev) {
  const s = state;
  if (ev.type === "message") return showModal(ev);
  if (ev.type === "offer-coat") {
    await showModal({
      title: "Bigger coat?", image: "coat",
      text: `<p>A guy offers you a trench coat with <b>${ev.offer.space}</b> more pockets for <b>${money(ev.offer.price)}</b>.</p>`,
      buttons: [
        { label: "No thanks", value: "no", kind: "ghost" },
        { label: "Buy it", value: "yes", kind: "primary", disabled: s.cash < ev.offer.price, onClick: () => G.buyCoat(s, ev.offer) },
      ],
    });
    return;
  }
  if (ev.type === "offer-gun") {
    const g = G.gunById(ev.offer.gunId);
    await showModal({
      title: "Want a piece?", image: "gun",
      text: `<p>A shady guy in the subway offers you a <b>${g.name}</b> (${g.damage} damage, ${g.clip}-round clip) for <b>${money(ev.offer.price)}</b>.</p>`,
      buttons: [
        { label: "No thanks", value: "no", kind: "ghost" },
        { label: "Buy it", value: "yes", kind: "primary", onClick: () => G.buyGun(s, g.id, ev.offer.price) },
      ],
    });
    return;
  }
  if (ev.type === "customs") {
    const v = await showModal({
      title: "Customs!", image: "customs",
      text: `<p>A customs agent pulls you aside and opens your bags. He looks at the stash, then at you. "This could go away for <b>${money(ev.bribe)}</b>."</p>`,
      buttons: [
        { label: "Let them take it", value: "surrender", kind: "ghost" },
        { label: `Bribe ${money(ev.bribe)}`, value: "bribe", kind: "primary", disabled: s.cash < ev.bribe },
      ],
    });
    G.resolveCustoms(s, v, ev.bribe);
    if (v === "surrender") await showModal({ title: "Seized", image: "customs", text: "<p>They take everything and flag your name. Your wanted level goes up.</p>" });
    return;
  }
  if (ev.type === "cops") return runEncounter();
}

async function runEncounter() {
  const s = state;
  const dep = s.encounter.cops - 1;
  let lines = [`<b>Officer Hardass</b>${dep > 0 ? ` and <b>${dep}</b> ${dep === 1 ? "deputy are" : "deputies are"}` : " is"} chasing you!`];
  while (s.encounter) {
    const e = s.encounter;
    const st = G.stars(s);
    const clean = !G.isCarryingDrugs(s);
    const wanted = st >= HEAT.noWaitStars;
    const crewN = G.fighters(s).length;
    const action = await showModal({
      title: "Cops!", image: "cops",
      text: `<div class="fight-log">${lines.map((l) => `<p>${l}</p>`).join("")}</div>
        <p class="fight-status">Cops: <b>${e.cops}</b> · Health: <b>${s.health}</b> · Wanted: ${starsHtml(st)}${crewN ? ` · Muscle: <b>${crewN}</b>` : ""}</p>
        ${clean && !wanted ? `<p class="clean-note">You aren't carrying any drugs. You can stop and let them search you.</p>` : ""}
        ${clean && wanted ? `<p class="warn">You're clean, but you're wanted. They won't just let you go.</p>` : ""}`,
      buttons: [
        clean
          ? { label: wanted ? "Wait (wanted)" : "Wait for them", value: "wait", kind: wanted ? "ghost" : "go", disabled: wanted }
          : { label: "Surrender", value: "surrender", kind: "ghost" },
        { label: "Run", value: "run", kind: "primary" },
        { label: G.canFight(s) ? "Fight" : "Fight (no gun)", value: "fight", kind: "danger", disabled: !G.canFight(s) },
      ],
    });
    let res;
    if (action === "fight") {
      const result = await playShootout();
      res = G.applyShootout(s, result);
    } else {
      let getaway;
      if (action === "run") getaway = await playGetaway(e.cops);
      res = G.encounterAction(s, action, { getaway });
      if (getaway) res.lines.unshift({ perfect: "Clean jump!", good: "Good jump.", miss: "You stumbled!" }[getaway]);
    }
    lines = res.lines;
    render();
    if (res.outcome) {
      const msg = { escaped: "Got away", won: "You beat the cops", surrendered: "Busted", released: "Free to go", dead: "Game over" }[res.outcome];
      const hurt = res.outcome !== "dead" && s.health < 60 ? "<p>You're hurt. A doctor in Manhattan can patch you up.</p>" : "";
      await showModal({ title: msg, image: res.outcome === "dead" ? "gameover" : "cops",
        text: lines.map((l) => `<p>${l}</p>`).join("") + hurt + (res.outcome !== "dead" ? `<p>Wanted level: ${starsHtml(G.stars(s))}</p>` : "") });
    }
  }
}

async function playShootout() {
  const s = state;
  const e = s.encounter;
  const gun = G.bestGun(s);
  const sh = createShootout({
    cops: e.cops, hardass: e.hardass, stars: G.stars(s),
    background: img(G.placeById(s.location).image),
    player: { hp: s.health, reduction: G.damageReduction(s) },
    weapon: gun ? { name: gun.name, damage: gun.damage, clip: gun.clip + Math.max(0, s.guns.length - 1) * 2 } : null,
    crew: G.fighters(s).map((m) => ({ id: m.id, name: m.name, hp: m.hp, aim: m.aim, role: m.role, image: img(G.roleById(m.role).image) })),
  });
  const p = showModal({ title: "Shootout!", content: sh.el, wide: true, buttons: [] });
  sh.start();
  const result = await sh.result;
  closeModal("done");
  await p;
  return result;
}

async function playGetaway(cops) {
  const s = state;
  const ctl = createGetaway({ cops, carEscape: G.carEscape(s), background: img(G.placeById(s.location).image) });
  const done = showModal({
    title: "Run for it!", content: ctl.el, wide: true,
    text: G.carEscape(s) ? `<p>You sprint for your ${G.carById(s.car).name}. Clear the fence and you're gone.</p>` : `<p>You bolt down an alley with ${cops === 1 ? "Hardass" : `${cops} cops`} behind you. There's a fence ahead…</p>`,
    buttons: [],
  });
  ctl.start();
  const result = await ctl.result;
  closeModal("done");
  await done;
  return result;
}

async function finishGame() {
  const s = state;
  const unsold = DRUGS.filter((d) => s.inventory[d.id].qty > 0);
  if (unsold.length) {
    const ok = await showModal({
      title: "Cash out?",
      text: `<p>You're still holding ${unsold.map((d) => d.name).join(", ")}. Unsold drugs are worth nothing at the end.</p>`,
      buttons: [{ label: "Go back", value: "no", kind: "ghost" }, { label: "End anyway", value: "yes", kind: "primary" }],
    });
    if (ok !== "yes") return;
  }
  G.retire(s);
  endScreen();
}

async function endScreen() {
  const s = state;
  s.over = true;
  recordScore(s);
  save();
  const worth = G.netWorth(s);
  let title, image, text;
  if (s.dead) {
    title = "You're dead"; image = "gameover";
    text = `<p>The cops got you on day ${s.day}. Score: <b>$0</b>.</p>`;
  } else if (s.debt > 0 && worth < 0) {
    title = "The shark wants his money"; image = "shark";
    text = `<p>You finished with <b>${money(worth)}</b> net worth and still owe ${money(s.debt)}. You'd better leave town.</p>`;
  } else {
    title = worth > 1_000_000 ? "Kingpin!" : "You made it"; image = "win";
    text = `<p>After ${s.day} days you finished with a net worth of <b>${money(worth)}</b>.</p>
      <p class="muted">Cash ${money(s.cash)} + bank ${money(s.bank)} − debt ${money(s.debt)}</p>`;
  }
  await showModal({ title, image, text, buttons: [{ label: "Back to title", value: "ok", kind: "primary" }] });
  state = null;
  showTitle();
}

// ---------- screens ----------
function showTitle() {
  $("#game-screen").hidden = true;
  $("#title-screen").hidden = false;
  const saved = loadSave();
  $("#btn-continue").hidden = !(saved && !saved.over);
  const scores = loadScores();
  $("#highscores").innerHTML = scores.length
    ? scores.map((x) => `<li><span></span><b>${escapeHtml(x.name)} <small class="muted">${x.days ?? 30}d</small></b><span>${x.dead ? "(dead) " : ""}${money(x.score)}</span></li>`).join("")
    : "<li class=muted>No scores yet.</li>";
}

function showGame() {
  $("#title-screen").hidden = true;
  $("#game-screen").hidden = false;
  render();
  // Resume an encounter if the page was reloaded during one.
  if (state.encounter) {
    busy = true;
    runEncounter().then(() => { busy = false; if (state?.over) endScreen(); });
  }
}

const escapeHtml = (t) => t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

$("#btn-new").addEventListener("click", () => {
  const saved = loadSave();
  if (saved && !saved.over && !confirm("Start a new game? Your current game will be lost.")) return;
  const name = $("#player-name").value.trim() || "Player";
  localStorage.setItem("dopewars.name", name);
  state = G.newGame(name, gameLength);
  state.log.unshift({ day: 1, text: `Welcome to the Bronx, ${name}. You owe the loan shark $${G.fmt(state.debt)}.` });
  showGame();
});
$("#btn-continue").addEventListener("click", () => { state = loadSave(); if (state) showGame(); });
$("#btn-menu").addEventListener("click", () => { if (!busy) { save(); state = null; lastStats = null; showTitle(); } });
$("#btn-phone").addEventListener("click", () => openPhone());
$("#btn-howto").addEventListener("click", () => showModal({
  title: "How to play",
  text: `<ul class="howto">
    <li>Each subway ride takes a day. Pick a game length of ${CONFIG.lengthOptions.join(", ")} days on the title screen.</li>
    <li>Prices change every time you arrive somewhere. Buy low, travel, sell high. The price history chart shows every price you've seen.</li>
    <li>Your debt grows ${CONFIG.debtInterest * 100}% a day. Pay the loan shark in the Bronx as soon as you can. The bank there keeps cash safe and pays ${CONFIG.bankInterest * 100}% a day.</li>
    <li><b>Wanted level:</b> killing cops, winning shootouts and failed escapes raise it. More stars means more cops, more often, and at ${HEAT.noWaitStars}+ stars they won't let you go even when you're clean. It cools off every day, faster when you're abroad.</li>
    <li><b>Cops:</b> run (hit Jump! in the green zone), fight (a shootout: click cops to shoot, R to reload), surrender your stash, or wait if you're clean.</li>
    <li><b>Phone:</b> you'll meet contacts. Sal unlocks secret spots on the map, Ricky sets up flights, Dirk lowers your wanted level, Mama Rosa sells bulk. Any of them might scam you.</li>
    <li><b>Flights</b> leave from the Queens airport. Each country sells one drug dirt cheap and has a unique shop. No bank, no guns, no car. Bring crew for an extra ticket each, and watch out for customs on the way home.</li>
    <li><b>Crew:</b> hire mules and muscle at the Ghetto hideout. Upgrade them from the crew panel. They need wages every day and loyalty keeps mules from running off.</li>
    <li>Cars (Queens), guns and vests (Brooklyn), the doctor (Manhattan), the informant (Central Park) and the shell game (Coney Island) are all there to help.</li>
    <li>Your score is cash + bank − debt on the last day.</li>
    <li><b>Shortcuts:</b> <kbd>1</kbd>–<kbd>9</kbd> travel, <kbd>P</kbd> phone, <kbd>H</kbd> price history, <kbd>T</kbd> travel, <kbd>C</kbd> crew, <kbd>L</kbd> log. In the market, <b>Max</b> buys as much as you can and <b>All</b> sells everything.</li></ul>`,
}));

// Keyboard shortcuts on the main screen (ignored while a popup is open or while typing).
document.addEventListener("keydown", (e) => {
  if (!state || busy || modal.open || $("#game-screen").hidden) return;
  if (e.ctrlKey || e.metaKey || e.altKey || /input|textarea/i.test(document.activeElement?.tagName)) return;
  const k = e.key.toLowerCase();
  if (/^[1-9]$/.test(k) && !state.abroad && !G.isLastDay(state)) {
    const l = G.openLocations(state)[Number(k) - 1];
    if (l && l.id !== state.location) { e.preventDefault(); doTravel(l.id); }
    return;
  }
  const map = { p: () => openPhone(), h: () => selectTab("main", $("#tab-history").hidden ? "history" : "market"), t: () => selectTab("side", "travel"), c: () => selectTab("side", "crew"), l: () => selectTab("side", "log") };
  if (map[k]) { e.preventDefault(); map[k](); }
});

function renderLengthOptions() {
  $("#length-options").replaceChildren(...CONFIG.lengthOptions.map((n) => {
    const b = button(`${n} days`, "", () => {
      gameLength = n;
      localStorage.setItem("dopewars.length", String(n));
      renderLengthOptions();
    }, false, false);
    b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", String(n === gameLength));
    return b;
  }));
}

$("#player-name").value = localStorage.getItem("dopewars.name") || "";
renderLengthOptions();
showTitle();
