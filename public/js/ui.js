import { CONFIG, DRUGS, LOCATIONS, GUNS, CARS, CREW } from "./data.js";
import * as G from "./game.js";
import { priceChart, LOC_COLORS } from "./chart.js";
import { createGetaway, createShellGame } from "./minigames.js";

const SAVE_KEY = "dopewars.save.v1";
const SCORES_KEY = "dopewars.scores.v1";
const $ = (sel) => document.querySelector(sel);
const money = (n) => `${n < 0 ? "-" : ""}$${G.fmt(Math.abs(n))}`;
const img = (name) => `assets/${name}.webp`;

let state = null;
let busy = false; // true while an event chain is being shown
let chartDrug = DRUGS[0].id;
let travelView = localStorage.getItem("dopewars.view") === "list" ? "list" : "map";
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

/**
 * Shows the modal and resolves with the value of the pressed button.
 * buttons: [{ label, value, kind, onClick }]; onClick may return an error string to keep the modal open.
 */
function showModal({ title, text = "", image, content, buttons = [{ label: "OK", value: "ok", kind: "primary" }] }) {
  return new Promise((resolve) => {
    $("#modal-title").textContent = title;
    $("#modal-text").innerHTML = text;
    $("#modal-error").textContent = "";
    const imgBox = $("#modal-img");
    imgBox.hidden = !image;
    if (image) imgBox.style.backgroundImage = `url('${img(image)}')`;
    imgBox.classList.toggle("icon", !!image && /^(drug-|car-|gun$|coat$|armor$)/.test(image));
    const c = $("#modal-content");
    c.replaceChildren();
    if (content) c.append(content);
    const bar = $("#modal-buttons");
    bar.replaceChildren();
    for (const b of buttons) {
      const el = document.createElement("button");
      el.className = `btn ${b.kind || ""}`;
      el.textContent = b.label;
      el.disabled = !!b.disabled;
      el.addEventListener("click", () => {
        if (b.onClick) {
          const err = b.onClick();
          if (err) { $("#modal-error").textContent = err; return; }
        }
        modal.close();
        resolve(b.value);
      });
      bar.append(el);
    }
    if (!modal.open) modal.showModal();
    bar.querySelector(".primary")?.focus();
  });
}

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

async function askAmount({ title, text, image, max, initial, actionLabel, action, describe }) {
  const q = quantityInput(max, initial ?? max);
  if (describe) q.onchange = (v, note) => { note.textContent = describe(v); };
  const p = showModal({
    title, text, image, content: q,
    buttons: [
      { label: "Cancel", value: "cancel", kind: "ghost" },
      { label: actionLabel, value: "ok", kind: "primary", onClick: () => action(q.value()) },
    ],
  });
  q.init();
  q.querySelector("input[type=number]").select();
  await p;
  render();
}

// ---------- rendering ----------
function render() {
  const s = state;
  const loc = G.locById(s.location);
  $("#s-day").textContent = `${s.day} / ${s.maxDays}`;
  $("#s-cash").textContent = money(s.cash);
  $("#s-bank").textContent = money(s.bank);
  $("#s-debt").textContent = money(s.debt);
  $("#s-health").textContent = s.health;
  $("#s-health-bar").style.width = `${s.health}%`;
  $("#s-health-bar").className = s.health < 30 ? "low" : s.health < 60 ? "mid" : "";
  $("#s-coat").textContent = `${G.carried(s)} / ${G.capacity(s)}`;
  $("#s-guns").textContent = G.firepower(s) ? `${G.firepower(s)}${s.armor ? " +vest" : ""}` : s.armor ? "Vest" : "None";
  const crewN = s.crew.mule + s.crew.muscle;
  $("#s-crew").textContent = crewN ? `${s.crew.mule}M ${s.crew.muscle}G` : "None";
  $("#s-crew").parentElement.title = crewN ? `${s.crew.mule} mules, ${s.crew.muscle} muscle. Wages ${money(G.dailyWages(s))}/day` : "Hire crew at the Ghetto hideout";
  $("#s-car").textContent = s.car ? G.carById(s.car).name : "None";
  document.querySelector(".stat.debt").classList.toggle("clear", s.debt === 0);

  $("#hero").style.backgroundImage = `linear-gradient(to top, rgba(8,8,14,.95), rgba(8,8,14,.1) 60%), url('${img(loc.image)}')`;
  $("#loc-name").textContent = loc.name;

  // services
  const sv = $("#services");
  sv.replaceChildren();
  const svc = {
    shark: ["Loan shark", openShark], bank: ["Bank", openBank], gunshop: ["Gun shop", openGunShop], hospital: ["Doctor", openHospital],
    carlot: ["Car lot", openCarLot], hideout: ["Crew hideout", openHideout], informant: ["Informant", openInformant], shellgame: ["Shell game", openShellGame],
  };
  for (const id of loc.services) {
    const b = document.createElement("button");
    b.className = "btn service";
    b.textContent = svc[id][0];
    b.addEventListener("click", svc[id][1]);
    sv.append(b);
  }

  // market
  const tb = $("#market");
  tb.replaceChildren();
  for (const d of DRUGS) {
    const price = s.prices[d.id];
    const inv = s.inventory[d.id];
    const tr = document.createElement("tr");
    if (price === undefined) tr.className = "unavailable";
    let trend = "";
    if (price !== undefined && inv.qty > 0) trend = price > inv.cost ? "up" : price < inv.cost ? "down" : "";
    tr.innerHTML = `
      <td><img src="${img(`drug-${d.id}`)}" alt="" loading="lazy" /></td>
      <td class="name"><button class="link" title="Show price history">${d.name}</button></td>
      <td class="price">${price === undefined ? "<span class=muted>none here</span>" : money(price)}</td>
      <td>${inv.qty || "<span class=muted>0</span>"}</td>
      <td class="${trend}">${inv.qty ? money(inv.cost) : ""}</td>
      <td class="actions"></td>`;
    tr.querySelector(".name .link").addEventListener("click", () => {
      chartDrug = d.id;
      renderChart();
      document.querySelector("#chart").scrollIntoView({ behavior: "smooth", block: "center" });
    });
    tr.classList.toggle("charted", d.id === chartDrug);
    const actions = tr.querySelector(".actions");
    const buyB = button("Buy", "small primary", () => openBuy(d), price === undefined || G.maxBuy(s, d.id) === 0);
    const sellB = button("Sell", "small", () => openSell(d), price === undefined || inv.qty === 0);
    actions.append(buyB, sellB);
    tb.append(tr);
  }

  renderChart();

  // travel
  const tv = $("#travel");
  tv.replaceChildren();
  if (G.isLastDay(s)) {
    $("#travel-title").textContent = "Last day. Sell up and cash out.";
    const b = button("End the game", "primary big", finishGame);
    tv.append(b);
  } else {
    $("#travel-title").textContent = "Take the subway to…";
    const tipLoc = s.tip && s.day <= s.tip.expires ? s.tip.loc : null;
    const tag = (l) => l.id === s.location ? "<em>You are here</em>" : l.id === tipLoc ? `<em class="tip">Tip: ${G.drugById(s.tip.drug).name}</em>` : "";
    const toggle = document.createElement("div");
    toggle.className = "seg small view-toggle";
    for (const v of ["map", "list"]) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = v === "map" ? "Map" : "List";
      b.setAttribute("aria-pressed", String(travelView === v));
      b.addEventListener("click", () => { travelView = v; localStorage.setItem("dopewars.view", v); render(); });
      toggle.append(b);
    }
    tv.append(toggle);
    if (travelView === "map") {
      const map = document.createElement("div");
      map.className = "citymap";
      map.style.backgroundImage = `url('${img("map")}')`;
      for (const l of LOCATIONS) {
        const b = document.createElement("button");
        b.className = `pin${l.id === s.location ? " here" : ""}${l.id === tipLoc ? " tipped" : ""}${l.map.x > 65 ? " flip" : ""}`;
        b.style.left = `${l.map.x}%`;
        b.style.top = `${l.map.y}%`;
        b.style.setProperty("--c", LOC_COLORS[l.id]);
        b.disabled = l.id === s.location;
        b.title = l.id === s.location ? `${l.name} (you are here)` : `Travel to ${l.name}`;
        b.innerHTML = `<i></i><span>${l.name}</span>`;
        b.addEventListener("click", () => doTravel(l.id));
        map.append(b);
      }
      tv.append(map);
    } else {
      for (const l of LOCATIONS) {
        const b = document.createElement("button");
        b.className = "travel-btn";
        b.disabled = l.id === s.location;
        b.style.backgroundImage = `linear-gradient(to right, rgba(8,8,14,.85), rgba(8,8,14,.3)), url('${img(l.image)}')`;
        b.innerHTML = `<span>${l.name}</span>${tag(l)}`;
        b.addEventListener("click", () => doTravel(l.id));
        tv.append(b);
      }
    }
  }

  // log
  const log = $("#log");
  log.replaceChildren(...s.log.slice(0, 25).map((e) => {
    const li = document.createElement("li");
    li.innerHTML = `<span class="muted">D${e.day}</span> `;
    li.append(e.text);
    return li;
  }));

  save();
}

function renderChart() {
  const s = state;
  const tabs = $("#chart-tabs");
  tabs.replaceChildren(...DRUGS.map((d) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = d.name;
    b.setAttribute("role", "tab");
    b.setAttribute("aria-selected", String(d.id === chartDrug));
    b.addEventListener("click", () => { chartDrug = d.id; renderChart(); });
    return b;
  }));
  const drug = G.drugById(chartDrug);
  $("#chart").innerHTML = priceChart(s.history, drug, { day: s.day, avgCost: s.inventory[drug.id].cost });
  const seen = new Set(s.history.filter((h) => h.prices[drug.id] !== undefined).map((h) => h.loc));
  $("#chart-legend").innerHTML = LOCATIONS.map((l) =>
    `<span class="${seen.has(l.id) ? "" : "unseen"}"><i style="background:${LOC_COLORS[l.id]}"></i>${l.name}</span>`).join("");
  document.querySelectorAll("#market tr").forEach((tr, i) => tr.classList.toggle("charted", DRUGS[i].id === chartDrug));
}

function button(label, kind, onClick, disabled = false) {
  const b = document.createElement("button");
  b.className = `btn ${kind}`;
  b.textContent = label;
  b.disabled = disabled;
  b.addEventListener("click", onClick);
  return b;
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
  });
}

function openSell(d) {
  const price = state.prices[d.id];
  const inv = state.inventory[d.id];
  return askAmount({
    title: `Sell ${d.name}`, image: `drug-${d.id}`,
    text: `<p>Price: <b>${money(price)}</b> each. You have <b>${inv.qty}</b> (paid ${money(inv.cost)} avg).</p>`,
    max: inv.qty, actionLabel: "Sell",
    describe: (v) => {
      const profit = v * (price - inv.cost);
      return `Total: ${money(v * price)} (${profit >= 0 ? "profit" : "loss"} ${money(Math.abs(profit))})`;
    },
    action: (v) => G.sell(state, d.id, v),
  });
}

// ---------- services ----------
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

async function openGunShop() {
  const s = state;
  const list = document.createElement("div");
  list.className = "shop-list";
  for (const g of GUNS) {
    const row = document.createElement("div");
    row.className = "shop-row";
    row.innerHTML = `<img src="${img("gun")}" alt="" /><div><b>${g.name}</b><span class="muted">Firepower ${g.damage} · takes ${CONFIG.gunCapacity} pockets</span></div>`;
    row.append(button(`Buy ${money(g.price)}`, "small primary", () => {
      const err = G.buyGun(s, g.id);
      $("#modal-error").textContent = err || `Bought a ${g.name}. You now carry ${s.guns.length} gun(s).`;
      render();
    }));
    list.append(row);
  }
  const vest = document.createElement("div");
  vest.className = "shop-row";
  vest.innerHTML = `<img src="${img("armor")}" alt="" /><div><b>Kevlar vest</b><span class="muted">Stops ${CONFIG.armorReduction * 100}% of bullet damage · no pockets used</span></div>`;
  vest.append(button(s.armor ? "Owned" : `Buy ${money(CONFIG.armorPrice)}`, "small primary", (ev) => {
    const err = G.buyArmor(s);
    $("#modal-error").textContent = err || "You strap on the vest.";
    if (!err) { ev.target.textContent = "Owned"; ev.target.disabled = true; }
    render();
  }, s.armor));
  list.append(vest);
  await showModal({
    title: "Gun Shop", image: "gunshop",
    text: `<p>"No questions asked." You carry ${s.guns.length}/${CONFIG.maxGuns} guns, firepower ${G.firepower(s)}.</p>`,
    content: list, buttons: [{ label: "Leave", value: "leave", kind: "primary" }],
  });
  render();
}

async function openHospital() {
  const s = state;
  const cost = G.healCost(s);
  await showModal({
    title: "Back-alley Doctor", image: "hospital",
    text: cost === 0 ? "<p>\"You look fine to me. Get out of here.\"</p>"
      : `<p>"I can patch you up to full health for <b>${money(cost)}</b>."</p>`,
    buttons: [
      { label: "Leave", value: "leave", kind: "ghost" },
      ...(cost > 0 ? [{ label: "Heal", value: "heal", kind: "primary", onClick: () => G.heal(s) }] : []),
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
        const err = G.buyCar(s, c.id);
        $("#modal-error").textContent = err || `The ${c.name} is yours. Keys are in it.`;
        render(); draw();
      }, owned));
      return row;
    }));
    $("#modal-text").innerHTML = `<p>"Cash only, no paperwork, no questions!" A car adds cargo space and helps you outrun the cops.${s.car ? ` Eddie will give you <b>${money(G.tradeInValue(s))}</b> for your ${G.carById(s.car).name}.` : ""}</p>`;
  };
  const p = showModal({
    title: "Crazy Eddie's Used Cars", image: "carlot",
    content: list, buttons: [{ label: "Leave", value: "leave", kind: "primary" }],
  });
  draw();
  await p;
  render();
}

async function openHideout() {
  const s = state;
  const list = document.createElement("div");
  list.className = "shop-list";
  const draw = () => {
    list.replaceChildren(...CREW.map((r) => {
      const row = document.createElement("div");
      row.className = "shop-row crew";
      row.innerHTML = `<div class="crew-count">${s.crew[r.id]}</div><div><b>${r.name}</b>
        <span class="muted">${r.blurb}</span><span class="muted">Hire ${money(r.hire)} · wage ${money(r.wage)}/day</span></div>`;
      const btns = document.createElement("div");
      btns.className = "row-btns";
      btns.append(
        button("Let go", "small ghost", () => { $("#modal-error").textContent = G.fire(s, r.id) || ""; render(); draw(); }, s.crew[r.id] === 0),
        button("Hire", "small primary", () => { $("#modal-error").textContent = G.hire(s, r.id) || `Welcome aboard.`; render(); draw(); }, s.crew[r.id] >= CONFIG.maxCrewPerRole),
      );
      row.append(btns);
      return row;
    }));
    $("#modal-text").innerHTML = `<p>Wages are paid from your cash every day: currently <b>${money(G.dailyWages(s))}/day</b>. If you can't pay, they walk.</p>`;
  };
  const p = showModal({ title: "Crew Hideout", image: "hideout", content: list, buttons: [{ label: "Leave", value: "leave", kind: "primary" }] });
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
  await showModal({
    title: "The Informant", image: "informant",
    text: `<p>A twitchy guy on a bench waves you over. "Psst. For <b>${money(price)}</b> I'll tell you where prices are about to go through the roof."</p>
      <p class="muted">Tips are usually right. Usually.</p>`,
    buttons: [
      { label: "No thanks", value: "no", kind: "ghost" },
      { label: `Pay ${money(price)}`, value: "yes", kind: "primary", disabled: s.cash < price, onClick: () => G.buyTip(s) },
    ],
  }).then(async (v) => {
    render();
    if (v === "yes") await openInformant();
  });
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

// ---------- travel & events ----------
async function doTravel(locId) {
  if (busy) return;
  busy = true;
  try {
    const events = G.travel(state, locId);
    render();
    for (const ev of events) {
      await presentEvent(ev);
      render();
      if (state.over) break;
    }
    if (state.over) return endScreen();
  } finally {
    busy = false;
  }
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
      text: `<p>A shady guy in the subway offers you a <b>${g.name}</b> (firepower ${g.damage}) for <b>${money(ev.offer.price)}</b>.</p>`,
      buttons: [
        { label: "No thanks", value: "no", kind: "ghost" },
        { label: "Buy it", value: "yes", kind: "primary", onClick: () => G.buyGun(s, g.id, ev.offer.price) },
      ],
    });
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
    const fp = G.firepower(s);
    const clean = !G.isCarryingDrugs(s);
    const action = await showModal({
      title: "Cops!", image: "cops",
      text: `<div class="fight-log">${lines.map((l) => `<p>${l}</p>`).join("")}</div>
        <p class="fight-status">Cops left: <b>${e.cops}</b> · Your health: <b>${s.health}</b> · Firepower: <b>${fp}</b></p>
        ${clean ? `<p class="clean-note">You aren't carrying any drugs. You can stop and let them search you.</p>` : ""}`,
      buttons: [
        clean
          ? { label: "Wait for them", value: "wait", kind: "ghost" }
          : { label: "Surrender", value: "surrender", kind: "ghost" },
        { label: "Run", value: "run" },
        { label: fp ? "Fight" : "Fight (no gun)", value: "fight", kind: "primary danger", disabled: fp === 0 },
      ],
    });
    let getaway;
    if (action === "run") getaway = await playGetaway(e.cops);
    const res = G.encounterAction(s, action, { getaway });
    lines = res.lines;
    if (getaway) lines.unshift({ perfect: "Clean jump!", good: "Good jump.", miss: "You stumbled!" }[getaway]);
    render();
    if (res.outcome) {
      const msg = { escaped: "Got away", won: "You beat the cops", surrendered: "Busted", released: "Free to go", dead: "Game over" }[res.outcome];
      const hurt = res.outcome !== "dead" && s.health < 60 ? "<p>You're hurt. A doctor in Manhattan can patch you up.</p>" : "";
      await showModal({ title: msg, image: res.outcome === "dead" ? "gameover" : "cops",
        text: lines.map((l) => `<p>${l}</p>`).join("") + hurt });
    }
  }
}

async function playGetaway(cops) {
  const ctl = createGetaway({ cops, carEscape: G.carEscape(state) });
  let result = null;
  const done = showModal({
    title: "Run for it!", image: "getaway", content: ctl.el,
    text: state.car ? `<p>You sprint for your ${G.carById(state.car).name}.</p>` : "<p>You bolt down an alley. There's a fence ahead...</p>",
    buttons: [{ label: "Jump!", value: "jump", kind: "primary", onClick: () => { result = ctl.stop(); } }],
  });
  ctl.start();
  // Freezing up counts as a miss.
  const timer = setTimeout(() => { if (result === null) $("#modal-buttons .primary")?.click(); }, 6000);
  await done;
  clearTimeout(timer);
  return result || "miss";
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
    ? scores.map((x) => `<li><span></span><b>${escapeHtml(x.name)} <small class="muted">${x.days ?? 30}d</small></b><span>${x.dead ? "☠ " : ""}${money(x.score)}</span></li>`).join("")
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
$("#btn-menu").addEventListener("click", () => { if (!busy) { save(); state = null; showTitle(); } });
$("#btn-howto").addEventListener("click", () => showModal({
  title: "How to play",
  text: `<ul class="howto">
    <li>Each subway ride takes a day. Pick a game length of ${CONFIG.lengthOptions.join(", ")} days on the title screen.</li>
    <li>The price history chart shows every price you've seen for each drug. Click a drug name in the market to jump to it.</li>
    <li>Prices change every time you arrive somewhere. Buy low, travel, sell high.</li>
    <li>Your debt grows ${CONFIG.debtInterest * 100}% a day. Pay the loan shark in the Bronx as soon as you can.</li>
    <li>The bank (also in the Bronx) keeps your cash safe from muggers and pays ${CONFIG.bankInterest * 100}% a day.</li>
    <li>Your coat limits how much you can carry. Guns take up ${CONFIG.gunCapacity} pockets each.</li>
    <li>The more you carry, the more likely the cops are to stop you. Run, fight (with a gun from the Brooklyn gun shop), or surrender your stash. If you're carrying no drugs, you can just wait and let them search you.</li>
    <li>Get patched up by the doctor in Manhattan.</li>
    <li>Buy a car in Queens for trunk space and faster getaways. Hire mules (extra space) and muscle (extra firepower) at the Ghetto hideout, but they want paying every day.</li>
    <li>When you run from the cops, hit <b>Jump!</b> while the marker is in the green zone. Dead center is a guaranteed escape.</li>
    <li>Buy tips from the informant in Central Park, buy a kevlar vest at the gun shop, and try your luck at the shell game on Coney Island.</li>
    <li>Your score is cash + bank − debt on the last day.</li></ul>`,
}));

function renderLengthOptions() {
  $("#length-options").replaceChildren(...CONFIG.lengthOptions.map((n) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = `${n} days`;
    b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", String(n === gameLength));
    b.addEventListener("click", () => {
      gameLength = n;
      localStorage.setItem("dopewars.length", String(n));
      renderLengthOptions();
    });
    return b;
  }));
}

$("#player-name").value = localStorage.getItem("dopewars.name") || "";
renderLengthOptions();
showTitle();
