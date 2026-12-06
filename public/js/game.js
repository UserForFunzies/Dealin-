// Game rules. No DOM access here, so the logic can be run headless.
import { CONFIG, DRUGS, LOCATIONS, GUNS, PRICE_EVENTS, HEAL_COST_PER_POINT } from "./data.js";

const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const chance = (p) => Math.random() < p;
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const drugById = (id) => DRUGS.find((d) => d.id === id);
export const locById = (id) => LOCATIONS.find((l) => l.id === id);
export const gunById = (id) => GUNS.find((g) => g.id === id);

export function newGame(name = "Player", maxDays = CONFIG.days) {
  const state = {
    name,
    day: 1,
    maxDays,
    history: [], // { day, loc, prices } for every market you've seen
    cash: CONFIG.startCash,
    debt: CONFIG.startDebt,
    bank: 0,
    health: CONFIG.maxHealth,
    coat: CONFIG.startCoat,
    guns: [], // gun ids
    inventory: Object.fromEntries(DRUGS.map((d) => [d.id, { qty: 0, cost: 0 }])),
    location: "bronx",
    prices: {},
    encounter: null,
    over: false,
    dead: false,
    log: [],
  };
  generatePrices(state);
  recordPrices(state);
  return state;
}

// Brings saves from older versions up to the current shape.
export function migrate(s) {
  s.maxDays ??= 30;
  s.history ??= [{ day: s.day, loc: s.location, prices: { ...s.prices } }];
  return s;
}

function recordPrices(s) {
  s.history.push({ day: s.day, loc: s.location, prices: { ...s.prices } });
}

// 0 at the start of the game, 1 on the last day. Difficulty scales with this
// so longer games aren't harder per day than short ones.
const progress = (s) => Math.min(1, (s.day - 1) / Math.max(1, s.maxDays - 1));

// ---------- derived values ----------
export const carried = (s) =>
  Object.values(s.inventory).reduce((n, i) => n + i.qty, 0) + s.guns.length * CONFIG.gunCapacity;
export const freeSpace = (s) => s.coat - carried(s);
export const firepower = (s) => s.guns.reduce((n, id) => n + gunById(id).damage, 0);
export const netWorth = (s) => s.cash + s.bank - s.debt;
export const isLastDay = (s) => s.day >= s.maxDays;
export const isCarryingDrugs = (s) => Object.values(s.inventory).some((i) => i.qty > 0);

function addLog(s, text) {
  s.log.unshift({ day: s.day, text });
  s.log.length = Math.min(s.log.length, 60);
}

// ---------- market ----------
function generatePrices(s) {
  const prices = {};
  const available = DRUGS.filter(() => chance(0.8));
  while (available.length < 3) {
    const d = pick(DRUGS.filter((x) => !available.includes(x)));
    available.push(d);
  }
  for (const d of available) prices[d.id] = rand(d.min, d.max);
  s.prices = prices;
}

function priceEvent(s) {
  const ev = pick(PRICE_EVENTS);
  const candidates = ev.drugs.filter((id) => s.prices[id] !== undefined);
  const id = candidates.length ? pick(candidates) : pick(ev.drugs);
  const d = drugById(id);
  const base = s.prices[id] ?? rand(d.min, d.max);
  s.prices[id] = ev.kind === "spike" ? base * rand(2, 4) : Math.max(1, Math.floor(base / rand(2, 4)));
  return { type: "message", title: ev.kind === "spike" ? "Prices are up!" : "Prices crashed!", text: ev.text(d.name), image: `drug-${id}` };
}

export function buy(s, drugId, qty) {
  const price = s.prices[drugId];
  qty = Math.floor(qty);
  if (price === undefined) return "Nobody is selling that here.";
  if (qty <= 0) return "Enter a quantity.";
  if (qty > freeSpace(s)) return "You don't have room in your coat.";
  if (qty * price > s.cash) return "You can't afford that.";
  const inv = s.inventory[drugId];
  inv.cost = Math.round((inv.cost * inv.qty + price * qty) / (inv.qty + qty));
  inv.qty += qty;
  s.cash -= qty * price;
  addLog(s, `Bought ${qty} ${drugById(drugId).name} at $${fmt(price)}.`);
  return null;
}

export function sell(s, drugId, qty) {
  const price = s.prices[drugId];
  qty = Math.floor(qty);
  const inv = s.inventory[drugId];
  if (price === undefined) return "Nobody is buying that here.";
  if (qty <= 0) return "Enter a quantity.";
  if (qty > inv.qty) return "You don't have that many.";
  inv.qty -= qty;
  if (inv.qty === 0) inv.cost = 0;
  s.cash += qty * price;
  addLog(s, `Sold ${qty} ${drugById(drugId).name} at $${fmt(price)}.`);
  return null;
}

export const maxBuy = (s, drugId) => {
  const p = s.prices[drugId];
  return p ? Math.max(0, Math.min(freeSpace(s), Math.floor(s.cash / p))) : 0;
};

// ---------- services ----------
export function deposit(s, amt) {
  amt = Math.floor(amt);
  if (amt <= 0 || amt > s.cash) return "Invalid amount.";
  s.cash -= amt; s.bank += amt;
  addLog(s, `Deposited $${fmt(amt)}.`);
  return null;
}
export function withdraw(s, amt) {
  amt = Math.floor(amt);
  if (amt <= 0 || amt > s.bank) return "Invalid amount.";
  s.bank -= amt; s.cash += amt;
  addLog(s, `Withdrew $${fmt(amt)}.`);
  return null;
}
export function repay(s, amt) {
  amt = Math.floor(Math.min(amt, s.debt));
  if (amt <= 0 || amt > s.cash) return "Invalid amount.";
  s.cash -= amt; s.debt -= amt;
  addLog(s, s.debt === 0 ? "You paid off the loan shark in full!" : `Paid the loan shark $${fmt(amt)}.`);
  return null;
}
export const maxBorrow = (s) => Math.max(0, CONFIG.maxDebt - s.debt);
export function borrow(s, amt) {
  amt = Math.floor(amt);
  if (amt <= 0 || amt > maxBorrow(s)) return "The shark won't lend you that much.";
  s.cash += amt; s.debt += amt;
  addLog(s, `Borrowed $${fmt(amt)} from the loan shark.`);
  return null;
}
export function buyGun(s, gunId, price) {
  const g = gunById(gunId);
  price = price ?? g.price;
  if (s.guns.length >= CONFIG.maxGuns) return `You can't carry more than ${CONFIG.maxGuns} guns.`;
  if (freeSpace(s) < CONFIG.gunCapacity) return "No room in your coat for a gun.";
  if (s.cash < price) return "You can't afford that.";
  s.cash -= price; s.guns.push(gunId);
  addLog(s, `Bought a ${g.name} for $${fmt(price)}.`);
  return null;
}
export const healCost = (s) => (CONFIG.maxHealth - s.health) * HEAL_COST_PER_POINT;
export function heal(s) {
  const cost = healCost(s);
  if (cost === 0) return "You're already in perfect health.";
  if (cost > s.cash) return "You can't afford the doctor.";
  s.cash -= cost; s.health = CONFIG.maxHealth;
  addLog(s, `The doctor patched you up for $${fmt(cost)}.`);
  return null;
}
export function buyCoat(s, offer) {
  if (s.cash < offer.price) return "You can't afford it.";
  s.cash -= offer.price; s.coat += offer.space;
  addLog(s, `Bought a bigger coat: +${offer.space} pockets.`);
  return null;
}

// ---------- travel & events ----------
// Returns a list of events for the UI to present in order.
export function travel(s, locId) {
  if (s.over || s.encounter) return [];
  if (locId === s.location) return [];
  if (isLastDay(s)) return [];
  s.day += 1;
  s.debt = Math.round(s.debt * (1 + CONFIG.debtInterest));
  s.bank = Math.round(s.bank * (1 + CONFIG.bankInterest));
  s.location = locId;
  generatePrices(s);
  addLog(s, `Arrived in ${locById(locId).name}.`);

  const events = [];
  const loc = locById(locId);

  if (chance(0.25)) events.push(priceEvent(s));

  // Police. Risk grows with how much you carry and how far into the game you are.
  const load = carried(s) / s.coat;
  const risk = loc.policeRisk * (0.3 + load) * (1 + 0.5 * progress(s));
  if (chance(risk)) {
    recordPrices(s);
    startEncounter(s);
    events.push({ type: "cops" });
    return events; // nothing else happens during a bust
  }

  // Loan shark's goons, if you are deep in debt and avoiding him.
  if (s.debt > CONFIG.startDebt * 2 && s.day > 8 && locId !== "bronx" && chance(0.12)) {
    const dmg = rand(8, 20);
    const taken = Math.floor(s.cash * 0.25);
    s.health = Math.max(1, s.health - dmg);
    s.cash -= taken;
    addLog(s, `The shark's goons roughed you up (-${dmg} HP) and took $${fmt(taken)}.`);
    events.push({ type: "message", title: "Collection time", image: "shark",
      text: `The loan shark's goons found you. They beat you up (-${dmg} health) and took $${fmt(taken)} "as interest". Your debt is $${fmt(s.debt)}.` });
  }

  if (chance(0.06) && s.cash > 100) {
    const lost = Math.floor(s.cash * (rand(10, 35) / 100));
    s.cash -= lost;
    addLog(s, `Mugged! Lost $${fmt(lost)}.`);
    events.push({ type: "message", title: "Mugged!", image: loc.image, text: `You were mugged in the subway and lost $${fmt(lost)}.` });
  }

  if (chance(0.05) && freeSpace(s) > 0) {
    const d = pick(DRUGS);
    const qty = Math.min(freeSpace(s), rand(2, 10));
    const inv = s.inventory[d.id];
    inv.cost = Math.round((inv.cost * inv.qty) / (inv.qty + qty));
    inv.qty += qty;
    addLog(s, `Found ${qty} ${d.name}.`);
    events.push({ type: "message", title: "Lucky find", image: `drug-${d.id}`, text: `You found ${qty} units of ${d.name} on a dead dude in the subway!` });
  }

  if (chance(0.07)) {
    const space = rand(15, 30);
    const price = Math.round((s.coat * rand(2, 4)) / 10) * 10;
    events.push({ type: "offer-coat", offer: { space, price } });
  }

  if (chance(0.06) && s.guns.length < CONFIG.maxGuns) {
    const g = pick(GUNS);
    const price = Math.round((g.price * rand(60, 90)) / 100);
    events.push({ type: "offer-gun", offer: { gunId: g.id, price } });
  }

  recordPrices(s);
  return events;
}

export function retire(s) {
  s.over = true;
  addLog(s, "You retired from the game.");
}

// ---------- police encounters ----------
function startEncounter(s) {
  const cops = Math.min(6, 1 + Math.floor(progress(s) * 3) + rand(0, 1));
  s.encounter = { cops, total: cops, round: 0 };
  const deputies = cops - 1;
  addLog(s, deputies === 0 ? "Officer Hardass is chasing you!"
    : `Officer Hardass and ${deputies} ${deputies === 1 ? "deputy are" : "deputies are"} chasing you!`);
}

function copsShoot(s, lines) {
  const e = s.encounter;
  const hitChance = 0.2 + 0.15 * progress(s);
  let dmgTotal = 0;
  for (let i = 0; i < e.cops; i++) if (chance(hitChance)) dmgTotal += rand(2, 6);
  if (dmgTotal > 0) {
    s.health -= dmgTotal;
    lines.push(`You've been hit for ${dmgTotal} damage!`);
  } else {
    lines.push("They fire at you... and miss!");
  }
  if (s.health <= 0) {
    s.health = 0; s.dead = true; s.over = true; s.encounter = null;
    lines.push("You've been killed.");
    addLog(s, "Killed by the cops.");
    return "dead";
  }
  return null;
}

// action: "run" | "fight" | "surrender" | "wait"
// Returns { lines: string[], outcome: null | "escaped" | "won" | "surrendered" | "released" | "dead" }
export function encounterAction(s, action) {
  const e = s.encounter;
  if (!e) return { lines: [], outcome: null };
  e.round += 1;
  const lines = [];

  // With nothing on you, you can stand still and let them search you.
  if (action === "wait") {
    if (isCarryingDrugs(s)) {
      lines.push("You can't wait them out while you're holding drugs.");
      return { lines, outcome: null };
    }
    s.encounter = null;
    lines.push("You stop and put your hands up. They search you, find nothing illegal, and let you go.");
    addLog(s, "Searched by the cops. You were clean, so they let you go.");
    return { lines, outcome: "released" };
  }

  if (action === "surrender") {
    const fine = Math.floor(s.cash * 0.3);
    for (const inv of Object.values(s.inventory)) { inv.qty = 0; inv.cost = 0; }
    s.cash -= fine;
    s.encounter = null;
    lines.push(`They confiscate all your drugs and fine you $${fmt(fine)}.`);
    addLog(s, `Surrendered to the cops. Lost all drugs and $${fmt(fine)}.`);
    return { lines, outcome: "surrendered" };
  }

  if (action === "run") {
    const escape = Math.max(0.15, 0.6 - e.cops * 0.06);
    if (chance(escape)) {
      s.encounter = null;
      lines.push("You lost them in the alleys!");
      addLog(s, "Escaped from the cops.");
      return { lines, outcome: "escaped" };
    }
    lines.push("You can't lose them!");
    return { lines, outcome: copsShoot(s, lines) };
  }

  // fight
  const fp = firepower(s);
  if (fp === 0) {
    lines.push("You don't have a gun!");
    return { lines, outcome: null };
  }
  const hit = Math.min(0.85, 0.3 + fp * 0.08);
  if (chance(hit)) {
    const kills = fp >= 5 && chance(0.35) ? 2 : 1;
    e.cops = Math.max(0, e.cops - kills);
    lines.push(kills > 1 ? "You took down two of them!" : e.cops === 0 ? "You got Officer Hardass!" : "You took down a deputy!");
  } else {
    lines.push("You missed!");
  }
  if (e.cops === 0) {
    const loot = rand(300, 1200) * e.total;
    s.cash += loot;
    s.encounter = null;
    lines.push(`You won the shootout and found $${fmt(loot)} on the cops.`);
    addLog(s, `Beat the cops and found $${fmt(loot)}.`);
    return { lines, outcome: "won" };
  }
  return { lines, outcome: copsShoot(s, lines) };
}

// ---------- scores ----------
export function scoreOf(s) {
  return s.dead ? 0 : netWorth(s);
}

export function fmt(n) {
  return Math.round(n).toLocaleString("en-US");
}
