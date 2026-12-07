// Game rules. No DOM access here, so the logic can be run headless.
import {
  CONFIG, HEAT, DRUGS, LOCATIONS, COUNTRIES, GUNS, CARS, CREW, FIGHTER_ROLES, UPGRADES, UPGRADE_BASE_COST, WAGE_PER_LEVEL,
  CREW_NAMES, CONTACTS, CONTACT_REMEET_DAYS, FOREIGN_SHOPS, CREW_FARE_SHARE, ABROAD_CHEAP, CUSTOMS, PRICE_EVENTS, HEAL_COST_PER_POINT,
} from "./data.js";

const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const chance = (p) => Math.random() < p;
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const drugById = (id) => DRUGS.find((d) => d.id === id);
export const locById = (id) => LOCATIONS.find((l) => l.id === id);
export const countryById = (id) => COUNTRIES.find((c) => c.id === id);
export const placeById = (id) => locById(id) || countryById(id);
export const gunById = (id) => GUNS.find((g) => g.id === id);
export const carById = (id) => CARS.find((c) => c.id === id);
export const roleById = (id) => CREW.find((c) => c.id === id);
export const contactById = (id) => CONTACTS.find((c) => c.id === id);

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
    car: null, // car id
    crew: [], // crew members, see makeMember()
    nextCrewId: 1,
    armor: false,
    passport: false,
    items: [], // unique items bought abroad
    heat: 0,
    contacts: {}, // id -> { met, deal }
    contactCooldown: {}, // id -> day you can meet them again after a scam
    unlocked: { locations: [], countries: [] },
    abroad: null, // { country, crew: [member ids] }
    tip: null, // { loc, drug, expires, real }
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
  s.car ??= null;
  s.armor ??= false;
  s.tip ??= null;
  s.passport ??= false;
  s.items ??= [];
  s.heat ??= 0;
  s.contacts ??= {};
  s.contactCooldown ??= {};
  s.unlocked ??= { locations: [], countries: [] };
  s.abroad ??= null;
  s.nextCrewId ??= 1;
  if (!Array.isArray(s.crew)) {
    // v3 saves stored crew as counts: { mule: 2, muscle: 1 }
    const old = s.crew || {};
    s.crew = [];
    for (const role of ["mule", "muscle"]) for (let i = 0; i < (old[role] || 0); i++) s.crew.push(makeMember(s, role));
  }
  if (s.encounter && s.encounter.hardass === undefined) s.encounter.hardass = true;
  return s;
}

function recordPrices(s) {
  s.history.push({ day: s.day, loc: s.location, prices: { ...s.prices } });
}

// 0 at the start of the game, 1 on the last day.
const progress = (s) => Math.min(1, (s.day - 1) / Math.max(1, s.maxDays - 1));

// ---------- crew members ----------
function makeMember(s, roleId) {
  const r = roleById(roleId);
  const used = new Set(s.crew.map((m) => m.name));
  const name = pick(CREW_NAMES.filter((n) => !used.has(n))) || `Guy #${s.nextCrewId}`;
  const jitter = (v, n) => (v ? clamp(v + rand(-n, n), 1, 100) : 0);
  const hp = jitter(r.base.hp, 5);
  return {
    id: s.nextCrewId++, name, role: roleId, level: 1,
    hp, maxHp: hp, aim: jitter(r.base.aim, 8), carry: r.base.carry, loyalty: jitter(r.base.loyalty, 10), kills: 0,
  };
}
export const memberWage = (m) => Math.round(roleById(m.role).wage * (1 + WAGE_PER_LEVEL * (m.level - 1)));
export const isFighter = (m) => FIGHTER_ROLES.includes(m.role);
// Crew who are with you right now (abroad, only the ones you flew with).
export const activeCrew = (s) => (s.abroad ? s.crew.filter((m) => s.abroad.crew.includes(m.id)) : s.crew);
export const fighters = (s) => activeCrew(s).filter(isFighter);
export const countRole = (s, role) => s.crew.filter((m) => m.role === role).length;

// ---------- derived values ----------
export const isAbroad = (s) => !!s.abroad;
export const drugUnits = (s) => Object.values(s.inventory).reduce((n, i) => n + i.qty, 0);
export const carried = (s) => drugUnits(s) + (s.abroad ? 0 : s.guns.length * CONFIG.gunCapacity);
export const crewCarry = (members) => members.filter((m) => m.role === "mule").reduce((n, m) => n + m.carry, 0);
export const capacity = (s) => s.coat + (!s.abroad && s.car ? carById(s.car).space : 0) + crewCarry(activeCrew(s));
export const freeSpace = (s) => capacity(s) - carried(s);
export const bestGun = (s) => (s.abroad || !s.guns.length ? null : s.guns.map(gunById).sort((a, b) => b.power - a.power)[0]);
export const firepower = (s) =>
  (s.abroad ? 0 : s.guns.reduce((n, id) => n + gunById(id).power, 0)) + fighters(s).reduce((n, m) => n + m.aim / 45, 0);
export const dailyWages = (s) => s.crew.reduce((n, m) => n + memberWage(m), 0);
export const netWorth = (s) => s.cash + s.bank - s.debt;
export const isLastDay = (s) => s.day >= s.maxDays;
export const isCarryingDrugs = (s) => drugUnits(s) > 0;
export const damageReduction = (s) =>
  Math.min(0.6, (s.armor ? CONFIG.armorReduction : 0) + (!s.abroad && s.car ? carById(s.car).armor || 0 : 0));
export const carEscape = (s) => (!s.abroad && s.car ? carById(s.car).escape : 0);
export const stars = (s) => Math.min(5, Math.floor(s.heat / HEAT.starSize));
export const isUnlocked = (s, locId) => !locById(locId)?.locked || s.unlocked.locations.includes(locId);
export const openLocations = (s) => LOCATIONS.filter((l) => isUnlocked(s, l.id));

function addLog(s, text) {
  s.log.unshift({ day: s.day, text });
  s.log.length = Math.min(s.log.length, 60);
}
function addHeat(s, n) {
  s.heat = clamp(s.heat + n, 0, 100);
}

// When capacity shrinks (a mule leaves), drop drugs until they fit. Cheapest drugs go first.
function enforceCapacity(s) {
  let over = carried(s) - capacity(s);
  const lost = [];
  for (const d of [...DRUGS].reverse()) {
    if (over <= 0) break;
    const inv = s.inventory[d.id];
    const n = Math.min(inv.qty, over);
    if (n > 0) {
      inv.qty -= n; over -= n;
      if (inv.qty === 0) inv.cost = 0;
      lost.push(`${n} ${d.name}`);
    }
  }
  return lost;
}

function removeMember(s, id) {
  s.crew = s.crew.filter((m) => m.id !== id);
  if (s.abroad) s.abroad.crew = s.abroad.crew.filter((x) => x !== id);
}

// Damage a crew member. Returns true if they died.
function hurtMember(s, m, dmg) {
  m.hp -= dmg;
  if (m.hp > 0) return false;
  removeMember(s, m.id);
  addLog(s, `${m.name} was killed.`);
  return true;
}

// ---------- market ----------
function generatePrices(s) {
  const prices = {};
  const country = countryById(s.location);
  if (country) {
    const d = drugById(country.cheap);
    prices[d.id] = Math.max(1, Math.round(d.min * (ABROAD_CHEAP[0] + Math.random() * (ABROAD_CHEAP[1] - ABROAD_CHEAP[0]))));
    for (const id of country.also) if (chance(0.6)) { const o = drugById(id); prices[id] = Math.round(rand(o.min, o.max) * 0.8); }
    s.prices = prices;
    return;
  }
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
  if (qty > freeSpace(s)) return "You don't have room for that.";
  if (qty * price > s.cash) return "You can't afford that.";
  addStock(s, drugId, qty, price);
  s.cash -= qty * price;
  addLog(s, `Bought ${qty} ${drugById(drugId).name} at $${fmt(price)}.`);
  return null;
}
function addStock(s, drugId, qty, price) {
  const inv = s.inventory[drugId];
  inv.cost = Math.round((inv.cost * inv.qty + price * qty) / (inv.qty + qty));
  inv.qty += qty;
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

// ---------- bank & shark ----------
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

// ---------- shops ----------
export function buyGun(s, gunId, price) {
  const g = gunById(gunId);
  price = price ?? g.price;
  if (s.guns.length >= CONFIG.maxGuns) return `You can't carry more than ${CONFIG.maxGuns} guns.`;
  if (freeSpace(s) < CONFIG.gunCapacity) return "No room for a gun.";
  if (s.cash < price) return "You can't afford that.";
  s.cash -= price; s.guns.push(gunId);
  addLog(s, `Bought a ${g.name} for $${fmt(price)}.`);
  return null;
}
export function buyArmor(s) {
  if (s.armor) return "You're already wearing a vest.";
  if (s.cash < CONFIG.armorPrice) return "You can't afford that.";
  s.cash -= CONFIG.armorPrice; s.armor = true;
  addLog(s, `Bought a kevlar vest for $${fmt(CONFIG.armorPrice)}.`);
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
export const crewHealCost = (s) => activeCrew(s).reduce((n, m) => n + (m.maxHp - m.hp), 0) * CONFIG.crewHealCostPerPoint;
export function healCrew(s, costOverride) {
  const cost = costOverride ?? crewHealCost(s);
  if (crewHealCost(s) === 0) return "Your crew is in good shape.";
  if (cost > s.cash) return "You can't afford it.";
  s.cash -= cost;
  for (const m of activeCrew(s)) m.hp = m.maxHp;
  addLog(s, `Patched up your crew for $${fmt(cost)}.`);
  return null;
}
export function buyCoat(s, offer) {
  if (s.cash < offer.price) return "You can't afford it.";
  s.cash -= offer.price; s.coat += offer.space;
  addLog(s, `Bought a bigger coat: +${offer.space} pockets.`);
  return null;
}

export const tradeInValue = (s) => (s.car ? Math.round(carById(s.car).price * CONFIG.carTradeIn) : 0);
// Negative when trading down: Eddie pays you the difference.
export const carCost = (s, carId) => carById(carId).price - tradeInValue(s);
export function buyCar(s, carId) {
  const c = carById(carId);
  if (s.car === carId) return "You already drive one.";
  const cost = carCost(s, carId);
  if (cost > 0 && s.cash < cost) return "You can't afford it.";
  const oldSpace = s.car ? carById(s.car).space : 0;
  if (carried(s) > capacity(s) - oldSpace + c.space) return "Your stuff won't fit in that one. Sell some first.";
  const old = s.car;
  s.cash -= cost; s.car = carId;
  addLog(s, !old ? `Bought a ${c.name} for $${fmt(cost)}.`
    : cost >= 0 ? `Traded your ${carById(old).name} in for a ${c.name} (paid $${fmt(cost)}).`
    : `Traded your ${carById(old).name} down to a ${c.name} (got $${fmt(-cost)} back).`);
  return null;
}

export function hire(s, roleId) {
  const r = roleById(roleId);
  if (r.special && !(s.abroad && countryById(s.location)?.shop === "cartel")) return "You can only hire a sicario in Colombia.";
  if (countRole(s, roleId) >= CONFIG.maxCrewPerRole) return `You can't manage more than ${CONFIG.maxCrewPerRole} of them.`;
  if (s.cash < r.hire) return "You can't afford the hiring fee.";
  const m = makeMember(s, roleId);
  s.cash -= r.hire;
  s.crew.push(m);
  if (s.abroad) s.abroad.crew.push(m.id);
  addLog(s, `Hired ${m.name} (${r.name.toLowerCase()}) for $${fmt(r.hire)}.`);
  return null;
}
export function fire(s, memberId) {
  const m = s.crew.find((x) => x.id === memberId);
  if (!m) return "They're not on your crew.";
  if (m.role === "mule" && activeCrew(s).includes(m) && carried(s) > capacity(s) - m.carry) return `${m.name} is carrying your stuff. Sell some first.`;
  removeMember(s, m.id);
  addLog(s, `Let ${m.name} go.`);
  return null;
}

export const upgradeCost = (m) => UPGRADE_BASE_COST * m.level;
export const upgradesFor = (m) => UPGRADES.filter((u) => u.roles.includes(m.role));
export function upgradeMember(s, memberId, upgradeId, { free = false } = {}) {
  const m = s.crew.find((x) => x.id === memberId);
  const u = UPGRADES.find((x) => x.id === upgradeId);
  if (!m || !u || !u.roles.includes(m.role)) return "Can't do that.";
  if (m[u.stat] >= u.max) return `${m.name} is maxed out on that.`;
  const cost = upgradeCost(m);
  if (!free && s.cash < cost) return "You can't afford it.";
  if (!free) s.cash -= cost;
  m[u.stat] = Math.min(u.max, m[u.stat] + u.amount);
  if (u.stat === "maxHp") m.hp += u.amount;
  m.level += 1;
  if (!free) addLog(s, `${u.label} for ${m.name} ($${fmt(cost)}).`);
  return null;
}

export const tipPrice = (s) => Math.min(5000, 300 + s.day * 30);
export function buyTip(s) {
  const price = tipPrice(s);
  if (s.tip) return "You already have a tip. Use it first.";
  if (s.cash < price) return "You can't afford the informant.";
  const loc = pick(openLocations(s).filter((l) => l.id !== s.location));
  const drug = pick(DRUGS.slice(0, 4)); // only tips worth paying for
  s.cash -= price;
  s.tip = { loc: loc.id, drug: drug.id, expires: Math.min(s.maxDays, s.day + 7), real: chance(0.85) };
  addLog(s, `Paid an informant $${fmt(price)}. Tip: ${drug.name} will spike in ${loc.name} (by day ${s.tip.expires}).`);
  return null;
}

// Shell game settlement. The UI runs the shuffle and decides whether the player
// followed the ball; it's a skill game, so it pays even money.
export function settleShell(s, bet, win) {
  bet = Math.floor(bet);
  if (bet <= 0 || bet > s.cash) return "Invalid bet.";
  if (bet > CONFIG.maxShellBet) return `Table limit is $${fmt(CONFIG.maxShellBet)}.`;
  s.cash += win ? bet : -bet;
  addLog(s, win ? `Won $${fmt(bet)} at the shell game.` : `Lost $${fmt(bet)} at the shell game.`);
  return null;
}

// Staten Island hideaway: costs a day and some cash, burns off heat.
export const layLowPrice = 500;
export function layLow(s) {
  if (s.cash < layLowPrice) return "You can't afford the motel.";
  if (isLastDay(s)) return "No time left to lay low.";
  s.cash -= layLowPrice;
  const events = passDay(s);
  addHeat(s, -HEAT.layLow);
  addLog(s, `Laid low in a Staten Island motel. Wanted level down.`);
  return { events };
}

// ---------- foreign shops ----------
export function buyForeignItem(s) {
  const shop = FOREIGN_SHOPS[countryById(s.location)?.shop];
  const item = shop?.item;
  if (!item) return "Nothing for sale here.";
  if (s.items.includes(item.id)) return "You already have one.";
  if (s.cash < item.price) return "You can't afford it.";
  s.cash -= item.price;
  s.items.push(item.id);
  if (item.coat) s.coat += item.coat;
  if (item.id === "passport") s.passport = true;
  addLog(s, `Bought a ${item.name} for $${fmt(item.price)}.`);
  return null;
}
export function campTrain(s, memberId) {
  const shop = FOREIGN_SHOPS.muaythai;
  if (countryById(s.location)?.shop !== "muaythai") return "There's no camp here.";
  const m = activeCrew(s).find((x) => x.id === memberId);
  if (!m) return "They're not here with you.";
  const ups = upgradesFor(m).filter((u) => m[u.stat] < u.max);
  if (!ups.length) return `${m.name} can't get any better.`;
  if (s.cash < shop.trainCost) return "You can't afford it.";
  s.cash -= shop.trainCost;
  for (const u of ups) upgradeMember(s, m.id, u.id, { free: true });
  addLog(s, `${m.name} trained at the Muay Thai camp.`);
  return null;
}

// ---------- phone contacts ----------
export const knownContacts = (s) => CONTACTS.filter((c) => s.contacts[c.id]);

// What a contact can do for you right now: { label, price, text, disabled }
export function contactOffer(s, id) {
  switch (id) {
    case "cabbie": {
      const next = LOCATIONS.find((l) => l.locked && !isUnlocked(s, l.id));
      if (!next) return { text: `"You've seen everything I know, pal."`, disabled: true, label: "Nothing new" };
      const price = 2500 + s.unlocked.locations.length * 3500;
      return { text: `"For ${money(price)} I'll show you a spot in ${next.name} nobody knows about."`, price, label: `Show me (${money(price)})` };
    }
    case "pilot": {
      const next = COUNTRIES.find((c) => !s.unlocked.countries.includes(c.id));
      if (!next) return { text: `"I already fly you everywhere I go, amigo."`, disabled: true, label: "Nothing new" };
      const price = 5000 + s.unlocked.countries.length * 4000;
      return { text: `"${money(price)} and I'll set you up with a regular run to ${next.short}. Flights leave from Queens."`, price, label: `Set it up (${money(price)})` };
    }
    case "dirtycop": {
      const st = stars(s);
      if (st === 0 && s.heat < 5) return { text: `"Your file's clean. Don't waste my time."`, disabled: true, label: "Not needed" };
      const price = 1500 * Math.max(1, st) + 500;
      return { text: `"${money(price)} and a few reports go missing. Your wanted level drops."`, price, label: `Pay (${money(price)})` };
    }
    case "supplier": {
      const deal = supplierDeal(s);
      const d = drugById(deal.drug);
      const price = deal.qty * deal.unit;
      return {
        text: `"I've got ${deal.qty} ${d.name} at ${money(deal.unit)} each. ${money(price)} total, cash up front. Delivered to you."`,
        price, label: `Buy (${money(price)})`, disabled: freeSpace(s) < deal.qty,
        note: freeSpace(s) < deal.qty ? `You need ${deal.qty} free space.` : null,
      };
    }
  }
  return { text: "", disabled: true, label: "" };
}

function supplierDeal(s) {
  const c = s.contacts.supplier;
  if (!c.deal || c.deal.until < s.day) {
    const d = pick(DRUGS.slice(0, 4));
    c.deal = { drug: d.id, qty: rand(2, 6) * 10, unit: Math.round(d.min * (0.4 + Math.random() * 0.2)), until: s.day + 2 };
  }
  return c.deal;
}

// Returns { text, scammed } or an error string.
export function callContact(s, id) {
  const c = contactById(id);
  if (!s.contacts[id]) return "You don't have their number.";
  const offer = contactOffer(s, id);
  if (offer.disabled) return offer.note || "Nothing to do.";
  if (s.cash < offer.price) return "You can't afford it.";
  s.cash -= offer.price;
  if (chance(c.scam)) {
    delete s.contacts[id];
    s.contactCooldown[id] = s.day + CONTACT_REMEET_DAYS;
    addLog(s, `${c.name} took $${fmt(offer.price)} and disappeared.`);
    return { scammed: true, text: `You hand over ${money(offer.price)}. The next time you call, the number's disconnected. ${c.name} scammed you.` };
  }
  let text = "";
  if (id === "cabbie") {
    const next = LOCATIONS.find((l) => l.locked && !isUnlocked(s, l.id));
    s.unlocked.locations.push(next.id);
    text = `Sal drives you out to ${next.name}. It's on your map now.`;
  } else if (id === "pilot") {
    const next = COUNTRIES.find((co) => !s.unlocked.countries.includes(co.id));
    s.unlocked.countries.push(next.id);
    text = `Ricky's got you on the manifest. Flights to ${next.name} now leave from the Queens airport. ${drugById(next.cheap).name} is dirt cheap down there.`;
  } else if (id === "dirtycop") {
    addHeat(s, -45);
    text = `Dirk makes a few calls. Your wanted level is down to ${stars(s)} star${stars(s) === 1 ? "" : "s"}.`;
  } else if (id === "supplier") {
    const deal = s.contacts.supplier.deal;
    addStock(s, deal.drug, deal.qty, deal.unit);
    s.contacts.supplier.deal = null;
    text = `A guy drops off a gym bag: ${deal.qty} ${drugById(deal.drug).name}, as promised.`;
  }
  addLog(s, `${c.name}: ${text}`);
  return { scammed: false, text };
}

function meetContactEvent(s, locId) {
  const candidates = CONTACTS.filter((c) => !s.contacts[c.id] && (s.contactCooldown[c.id] ?? 0) <= s.day)
    .filter((c) => c.id !== "dirtycop" || s.heat > 0)
    .filter((c) => c.id !== "pilot" || locId === "queens" || s.day > 6);
  if (!candidates.length || !chance(0.09)) return null;
  const c = pick(candidates);
  s.contacts[c.id] = { met: s.day, deal: null };
  addLog(s, `Met ${c.name} and got their number.`);
  const lines = {
    cabbie: "A cab driver won't stop talking the whole ride. Turns out Sal knows places that aren't on any map.",
    pilot: "A guy in aviators at the bar says he flies \"cargo\" to South America and Asia. He writes his number on a napkin.",
    dirtycop: "A detective corners you, then slips you a card. \"If your file ever gets too thick, call me.\"",
    supplier: "An old lady at the deli counter sizes you up. \"You move product? I move more. Call me.\"",
  };
  return { type: "message", title: "New contact", image: c.image, text: `<p>${lines[c.id]}</p><p><b>${c.name}</b> was added to your phone.</p>` };
}

// ---------- days passing ----------
// Interest, wages, heat decay, crew recovery. Returns events.
function passDay(s) {
  s.day += 1;
  s.debt = Math.round(s.debt * (1 + CONFIG.debtInterest));
  s.bank = Math.round(s.bank * (1 + CONFIG.bankInterest));
  addHeat(s, -(s.abroad ? HEAT.decayAbroad : HEAT.decayHome));
  for (const m of s.crew) m.hp = Math.min(m.maxHp, m.hp + CONFIG.crewRegenPerDay);
  const events = [];
  const wageEvent = payCrew(s);
  if (wageEvent) events.push(wageEvent);
  return events;
}

function payCrew(s) {
  if (!s.crew.length) return null;
  const quit = [];
  // Least loyal walk first if money is short.
  for (const m of [...s.crew].sort((a, b) => b.loyalty - a.loyalty)) {
    const w = memberWage(m);
    if (s.cash >= w) s.cash -= w;
    else { quit.push(m.name); removeMember(s, m.id); }
  }
  if (!quit.length) return null;
  const lost = enforceCapacity(s);
  addLog(s, `Couldn't make payroll. ${quit.join(", ")} quit.`);
  return { type: "message", title: "Payday problems", image: "hideout",
    text: `You couldn't pay everyone. ${quit.join(", ")} walked off.${lost.length ? ` You had to dump ${lost.join(", ")} that nobody could carry.` : ""}` };
}

// ---------- travel & events ----------
// Returns a list of events for the UI to present in order.
export function travel(s, locId) {
  if (s.over || s.encounter || s.abroad) return [];
  if (locId === s.location || !isUnlocked(s, locId) || !locById(locId)) return [];
  if (isLastDay(s)) return [];
  const events = passDay(s);
  s.location = locId;
  generatePrices(s);
  addLog(s, `Arrived in ${locById(locId).name}.`);
  const loc = locById(locId);

  // Informant tip comes true.
  if (s.tip && s.tip.loc === locId) {
    const t = s.tip; s.tip = null;
    const d = drugById(t.drug);
    if (t.real && s.day <= t.expires) {
      s.prices[d.id] = rand(d.min, d.max) * rand(3, 5);
      events.push({ type: "message", title: "The tip was good!", image: `drug-${d.id}`,
        text: `Just like the informant said, everyone here is desperate for ${d.name}. It's going for $${fmt(s.prices[d.id])}!` });
    } else {
      events.push({ type: "message", title: "Bad tip", image: "informant",
        text: t.real ? `You got here too late. The ${d.name} rush is over.` : `The informant played you. Nobody here cares about ${d.name}.` });
    }
  } else if (s.tip && s.day > s.tip.expires) {
    addLog(s, "Your informant's tip went stale.");
    s.tip = null;
  }

  if (chance(0.25)) events.push(priceEvent(s));

  // Police. Risk grows with how much you carry and your wanted level.
  const load = carried(s) / capacity(s);
  const risk = loc.policeRisk * (0.3 + load) * (1 + 0.3 * stars(s)) * (1 + 0.3 * progress(s));
  if (chance(risk)) {
    recordPrices(s);
    startEncounter(s);
    events.push({ type: "cops" });
    return events; // nothing else happens during a bust
  }

  // Loan shark's goons, if you are deep in debt and avoiding him.
  if (s.debt > CONFIG.startDebt * 2 && s.day > 8 && locId !== "bronx" && chance(0.12)) {
    const dmg = Math.round(rand(8, 20) * (1 - damageReduction(s)));
    const taken = Math.floor(s.cash * 0.25);
    s.health = Math.max(1, s.health - dmg);
    s.cash -= taken;
    addLog(s, `The shark's goons roughed you up (-${dmg} HP) and took $${fmt(taken)}.`);
    events.push({ type: "message", title: "Collection time", image: "shark",
      text: `The loan shark's goons found you. They beat you up (-${dmg} health) and took $${fmt(taken)} "as interest". Your debt is $${fmt(s.debt)}.` });
  }

  const ratEvent = muleRat(s);
  if (ratEvent) events.push(ratEvent);

  if (chance(0.06) && s.cash > 100) {
    const guarded = fighters(s).length > 0;
    const lost = Math.floor(s.cash * (rand(10, 35) / 100) * (guarded ? 0.4 : 1));
    s.cash -= lost;
    addLog(s, `Mugged! Lost $${fmt(lost)}.`);
    events.push({ type: "message", title: "Mugged!", image: loc.image,
      text: `You were mugged in the subway and lost $${fmt(lost)}.${guarded ? " Your muscle chased them off before they took everything." : ""}` });
  }

  if (chance(0.05) && freeSpace(s) > 0) {
    const d = pick(DRUGS);
    const qty = Math.min(freeSpace(s), rand(2, 10));
    addStock(s, d.id, qty, 0);
    addLog(s, `Found ${qty} ${d.name}.`);
    events.push({ type: "message", title: "Lucky find", image: `drug-${d.id}`, text: `You found ${qty} units of ${d.name} on a dead dude in the subway!` });
  }

  const contactEvent = meetContactEvent(s, locId);
  if (contactEvent) events.push(contactEvent);

  if (chance(0.07)) {
    const space = rand(15, 30);
    const price = Math.round((s.coat * rand(2, 4)) / 10) * 10;
    events.push({ type: "offer-coat", offer: { space, price } });
  }

  if (chance(0.06) && s.guns.length < CONFIG.maxGuns) {
    const g = pick(GUNS.filter((x) => !x.dealerOnly));
    const price = Math.round((g.price * rand(60, 90)) / 100);
    events.push({ type: "offer-gun", offer: { gunId: g.id, price } });
  }

  recordPrices(s);
  return events;
}

// A disloyal mule runs off with part of your stash.
function muleRat(s) {
  const mules = activeCrew(s).filter((m) => m.role === "mule");
  if (!mules.length || !isCarryingDrugs(s)) return null;
  const risk = mules.reduce((n, m) => n + ((100 - m.loyalty) / 100) * 0.025, 0);
  if (!chance(risk)) return null;
  const m = [...mules].sort((a, b) => a.loyalty - b.loyalty)[0];
  const top = DRUGS.map((d) => ({ d, inv: s.inventory[d.id] })).sort((a, b) => b.inv.qty - a.inv.qty)[0];
  const stolen = Math.min(top.inv.qty, m.carry);
  top.inv.qty -= stolen;
  if (top.inv.qty === 0) top.inv.cost = 0;
  removeMember(s, m.id);
  const lost = enforceCapacity(s);
  addLog(s, `${m.name} skipped town with ${stolen} ${top.d.name}.`);
  return { type: "message", title: "Rat!", image: "crew-mule",
    text: `${m.name} skipped town with ${stolen} units of ${top.d.name}.${lost.length ? ` You had to dump ${lost.join(", ")} that you couldn't carry.` : ""} Paying bonuses keeps your crew loyal.` };
}

// ---------- flights ----------
export const fareFor = (countryId) => countryById(countryId).fare;
export const crewFare = (countryId) => Math.round(fareFor(countryId) * CREW_FARE_SHARE);
export const flightCost = (countryId, crewIds) => fareFor(countryId) + crewIds.length * crewFare(countryId);

// Can you board with these crew members? Returns an error string or null.
export function flightProblem(s, countryId, crewIds) {
  if (s.abroad) return "You're already abroad.";
  if (!s.unlocked.countries.includes(countryId)) return "You don't have a connection for that flight.";
  if (s.location !== "queens") return "Flights leave from Queens.";
  if (isLastDay(s)) return "No time left for a trip.";
  const cost = flightCost(countryId, crewIds);
  if (s.cash < cost) return `You need ${money(cost)} in cash for the tickets.`;
  const brought = s.crew.filter((m) => crewIds.includes(m.id));
  const room = s.coat + crewCarry(brought);
  if (drugUnits(s) > room) return `You and the mules you're bringing can only carry ${room} units, and you have ${drugUnits(s)}. Sell some or bring more mules.`;
  return null;
}

export function flyTo(s, countryId, crewIds) {
  const err = flightProblem(s, countryId, crewIds);
  if (err) return err;
  const c = countryById(countryId);
  s.cash -= flightCost(countryId, crewIds);
  s.abroad = { country: countryId, crew: [...crewIds] };
  const events = passDay(s);
  s.location = countryId;
  generatePrices(s);
  addLog(s, `Flew to ${c.name}${crewIds.length ? ` with ${crewIds.length} crew` : ""}.`);
  if (chance(0.1) && s.cash > 200) {
    const guarded = fighters(s).length > 0;
    const lost = Math.floor(s.cash * (guarded ? 0.05 : 0.15));
    s.cash -= lost;
    events.push({ type: "message", title: "Shakedown", image: c.image,
      text: `Local cops stop you outside the airport and demand a "tourist tax" of ${money(lost)}.${guarded ? " Your crew stares them down, so they don't push their luck." : ""}` });
  }
  recordPrices(s);
  return { events };
}

export function flyHome(s) {
  if (!s.abroad) return "You're not abroad.";
  const country = countryById(s.abroad.country);
  const events = passDay(s);
  s.abroad = null;
  s.location = "queens";
  generatePrices(s);
  addLog(s, `Flew home from ${country.name}.`);
  // Customs
  if (isCarryingDrugs(s)) {
    const load = drugUnits(s) / Math.max(1, capacity(s));
    const risk = (CUSTOMS.base + CUSTOMS.perLoad * load) * (s.passport ? CUSTOMS.passport : 1);
    if (chance(risk)) events.push({ type: "customs", bribe: customsBribe(s) });
  }
  recordPrices(s);
  return { events };
}

export const stashValue = (s) => DRUGS.reduce((n, d) => n + s.inventory[d.id].qty * Math.round((d.min + d.max) / 2), 0);
const customsBribe = (s) => Math.round(stashValue(s) * CUSTOMS.bribeShare);
export function resolveCustoms(s, choice, bribe) {
  if (choice === "bribe") {
    if (s.cash < bribe) return "You don't have that much cash.";
    s.cash -= bribe;
    addLog(s, `Bribed a customs agent $${fmt(bribe)}.`);
    return null;
  }
  for (const inv of Object.values(s.inventory)) { inv.qty = 0; inv.cost = 0; }
  addHeat(s, 15);
  addLog(s, "Customs seized your whole stash.");
  return null;
}

export function retire(s) {
  s.over = true;
  addLog(s, "You retired from the game.");
}

// ---------- police encounters ----------
// Cop count follows your wanted level: Officer Hardass plus one deputy per star.
export const copsForStars = (st) => Math.min(6, 1 + st);
function startEncounter(s) {
  const cops = copsForStars(stars(s));
  s.encounter = { cops, total: cops, round: 0, hardass: true };
  const deputies = cops - 1;
  addLog(s, deputies === 0 ? "Officer Hardass is chasing you!"
    : `Officer Hardass and ${deputies} ${deputies === 1 ? "deputy are" : "deputies are"} chasing you!`);
}

function copsShoot(s, lines) {
  const e = s.encounter;
  const hitChance = 0.2 + 0.03 * stars(s) + 0.1 * progress(s);
  let dmgTotal = 0;
  for (let i = 0; i < e.cops; i++) {
    if (!chance(hitChance)) continue;
    // Your muscle may take the bullet instead.
    const f = fighters(s);
    if (f.length && chance(0.35)) {
      const m = pick(f);
      const dmg = rand(4, 10);
      lines.push(hurtMember(s, m, dmg) ? `${m.name} takes a bullet for you and goes down!` : `${m.name} takes a hit for you (-${dmg}).`);
      continue;
    }
    dmgTotal += rand(2, 6);
  }
  dmgTotal = Math.round(dmgTotal * (1 - damageReduction(s)));
  if (dmgTotal > 0) {
    s.health -= dmgTotal;
    lines.push(`You've been hit for ${dmgTotal} damage!${damageReduction(s) ? " Your armor soaked up some of it." : ""}`);
  } else if (lines.length < 2) {
    lines.push("They fire at you... and miss!");
  }
  return checkDead(s, lines);
}

function checkDead(s, lines) {
  if (s.health > 0) return null;
  s.health = 0; s.dead = true; s.over = true; s.encounter = null;
  lines.push("You've been killed.");
  addLog(s, "Killed by the cops.");
  return "dead";
}

export const GETAWAY_BONUS = { perfect: 1, good: 0.25, miss: -0.15 };
export const escapeChance = (s, getaway) => {
  const e = s.encounter;
  if (getaway === "perfect") return 1;
  const base = 0.6 - e.cops * 0.06 + carEscape(s) + (getaway ? GETAWAY_BONUS[getaway] : 0);
  return Math.max(0.1, Math.min(0.95, base));
};
export const canWait = (s) => !isCarryingDrugs(s) && stars(s) < HEAT.noWaitStars;
export const canFight = (s) => firepower(s) > 0;

function winFight(s, lines) {
  const e = s.encounter;
  const loot = rand(300, 1200) * e.total;
  s.cash += loot;
  s.encounter = null;
  addHeat(s, HEAT.winShootout);
  lines.push(`You won the shootout and found $${fmt(loot)} on the cops. Your wanted level is now ${stars(s)} star${stars(s) === 1 ? "" : "s"}.`);
  addLog(s, `Beat the cops and found $${fmt(loot)}.`);
  return "won";
}

function killCops(s, n, hardassDown) {
  const e = s.encounter;
  e.cops = Math.max(0, e.cops - n);
  addHeat(s, n * HEAT.perKill + (hardassDown ? HEAT.hardassBonus : 0));
  if (hardassDown) e.hardass = false;
}

// action: "run" | "fight" | "surrender" | "wait"
// opts.getaway: result of the getaway mini-game ("perfect" | "good" | "miss"), optional
// "fight" here is the quick auto-resolved version (used by the simulator); the UI uses applyShootout().
// Returns { lines: string[], outcome: null | "escaped" | "won" | "surrendered" | "released" | "dead" }
export function encounterAction(s, action, opts = {}) {
  const e = s.encounter;
  if (!e) return { lines: [], outcome: null };
  e.round += 1;
  const lines = [];

  if (action === "wait") {
    if (isCarryingDrugs(s)) {
      lines.push("You can't wait them out while you're holding drugs.");
      return { lines, outcome: null };
    }
    if (stars(s) >= HEAT.noWaitStars) {
      lines.push("You're wanted. They know your face and they're not letting you walk.");
      return { lines, outcome: null };
    }
    s.encounter = null;
    addHeat(s, HEAT.released);
    lines.push("You stop and put your hands up. They search you, find nothing illegal, and let you go.");
    addLog(s, "Searched by the cops. You were clean, so they let you go.");
    return { lines, outcome: "released" };
  }

  if (action === "surrender") {
    const fine = Math.floor(s.cash * 0.3);
    for (const inv of Object.values(s.inventory)) { inv.qty = 0; inv.cost = 0; }
    s.cash -= fine;
    s.encounter = null;
    addHeat(s, HEAT.surrender);
    lines.push(`They confiscate all your drugs and fine you $${fmt(fine)}.`);
    addLog(s, `Surrendered to the cops. Lost all drugs and $${fmt(fine)}.`);
    return { lines, outcome: "surrendered" };
  }

  if (action === "run") {
    if (chance(escapeChance(s, opts.getaway))) {
      s.encounter = null;
      lines.push(opts.getaway === "perfect" ? "Perfect getaway! They never stood a chance."
        : carEscape(s) ? `You floor it in your ${carById(s.car).name} and lose them!` : "You lost them in the alleys!");
      addLog(s, "Escaped from the cops.");
      return { lines, outcome: "escaped" };
    }
    addHeat(s, HEAT.failedRun);
    lines.push("You can't lose them!");
    return { lines, outcome: copsShoot(s, lines) };
  }

  // fight (auto-resolved)
  const fp = firepower(s);
  if (fp === 0) {
    lines.push("You don't have a gun!");
    return { lines, outcome: null };
  }
  const hit = Math.min(0.85, 0.3 + fp * 0.08);
  if (chance(hit)) {
    const kills = Math.min(e.cops, fp >= 5 && chance(0.35) ? 2 : 1);
    const hardassDown = e.cops - kills === 0 && e.hardass;
    killCops(s, kills, hardassDown);
    lines.push(kills > 1 ? "You took down two of them!" : hardassDown ? "You got Officer Hardass!" : "You took down a deputy!");
  } else {
    lines.push("You missed!");
  }
  if (e.cops === 0) return { lines, outcome: winFight(s, lines) };
  return { lines, outcome: copsShoot(s, lines) };
}

/**
 * Apply the result of the shootout mini-game.
 * result: { kills, hardassDown, playerDamage, crewDamage: { [memberId]: dmg }, crewKills: { [memberId]: n }, fled }
 * playerDamage is already reduced by armor (the mini-game shows live health).
 */
export function applyShootout(s, result) {
  const e = s.encounter;
  if (!e) return { lines: [], outcome: null };
  e.round += 1;
  const lines = [];
  if (result.kills) {
    killCops(s, result.kills, result.hardassDown);
    lines.push(`You took down ${result.kills} cop${result.kills === 1 ? "" : "s"}${result.hardassDown ? ", including Officer Hardass" : ""}.`);
  }
  for (const [id, n] of Object.entries(result.crewKills || {})) {
    const m = s.crew.find((x) => x.id === Number(id));
    if (m) m.kills += n;
  }
  for (const [id, dmg] of Object.entries(result.crewDamage || {})) {
    const m = s.crew.find((x) => x.id === Number(id));
    if (m && dmg > 0 && hurtMember(s, m, dmg)) lines.push(`${m.name} was killed in the shootout.`);
  }
  s.health = Math.max(0, s.health - (result.playerDamage || 0));
  if (result.playerDamage) lines.push(`You took ${result.playerDamage} damage.`);
  if (checkDead(s, lines)) return { lines, outcome: "dead" };
  if (e.cops === 0) return { lines, outcome: winFight(s, lines) };
  lines.push(`You break off the fight with ${e.cops} cop${e.cops === 1 ? "" : "s"} still after you.`);
  return { lines, outcome: null };
}

// ---------- scores ----------
export function scoreOf(s) {
  return s.dead ? 0 : netWorth(s);
}

export function fmt(n) {
  return Math.round(n).toLocaleString("en-US");
}
const money = (n) => `$${fmt(n)}`;
