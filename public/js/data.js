// Static game data: drugs, locations, shops, tuning constants.

export const CONFIG = {
  days: 90, // default game length
  lengthOptions: [30, 60, 90, 180],
  startCash: 2000,
  startDebt: 5500,
  startCoat: 100,
  debtInterest: 0.1, // per day
  bankInterest: 0.03, // per day
  maxDebt: 50000,
  maxHealth: 100,
  gunCapacity: 5, // inventory space a gun takes
  maxGuns: 4,
  carTradeIn: 0.5, // share of the old car's price you get back
  maxCrewPerRole: 5,
  armorPrice: 2500,
  armorReduction: 0.4, // share of incoming damage the vest stops
  maxShellBet: 10000,
};

export const DRUGS = [
  { id: "cocaine", name: "Cocaine", min: 15000, max: 29999 },
  { id: "heroin", name: "Heroin", min: 5000, max: 13999 },
  { id: "acid", name: "Acid", min: 1000, max: 4499 },
  { id: "weed", name: "Weed", min: 300, max: 899 },
  { id: "speed", name: "Speed", min: 90, max: 249 },
  { id: "ludes", name: "Ludes", min: 10, max: 59 },
];

// services: which shops are open in a location. map: pin position in % of the map image.
export const LOCATIONS = [
  { id: "bronx", name: "The Bronx", image: "loc-bronx", services: ["shark", "bank"], policeRisk: 0.08, map: { x: 62, y: 12 } },
  { id: "ghetto", name: "The Ghetto", image: "loc-ghetto", services: ["hideout"], policeRisk: 0.2, map: { x: 46, y: 22 } },
  { id: "centralpark", name: "Central Park", image: "loc-centralpark", services: ["informant"], policeRisk: 0.15, map: { x: 39, y: 36 } },
  { id: "manhattan", name: "Manhattan", image: "loc-manhattan", services: ["hospital"], policeRisk: 0.22, map: { x: 34, y: 54 } },
  { id: "queens", name: "Queens", image: "loc-queens", services: ["carlot"], policeRisk: 0.1, map: { x: 75, y: 45 } },
  { id: "brooklyn", name: "Brooklyn", image: "loc-brooklyn", services: ["gunshop"], policeRisk: 0.15, map: { x: 47, y: 72 } },
  { id: "coneyisland", name: "Coney Island", image: "loc-coneyisland", services: ["shellgame"], policeRisk: 0.12, map: { x: 56, y: 91 } },
];

export const GUNS = [
  { id: "baretta", name: ".38 Special", price: 350, damage: 1 },
  { id: "saturday", name: "9mm Pistol", price: 650, damage: 2 },
  { id: "ruger", name: "Shotgun", price: 1200, damage: 3 },
];

// space: extra carrying capacity. escape: added to the chance of outrunning the cops.
export const CARS = [
  { id: "beater", name: "Rusty Beater", image: "car-beater", price: 6000, space: 40, escape: 0.05, blurb: "Runs. Mostly." },
  { id: "muscle", name: "Muscle Car", image: "car-muscle", price: 25000, space: 70, escape: 0.2, blurb: "Big engine, small trunk. Cops eat its dust." },
  { id: "van", name: "Armored Van", image: "car-van", price: 60000, space: 200, escape: 0.08, armor: 0.25, blurb: "Huge cargo bay and steel plates. Slow." },
];

// hire: one-off fee. wage: paid every day from cash. Crew quit if you can't pay.
export const CREW = [
  { id: "mule", name: "Mule", hire: 1500, wage: 100, space: 40, blurb: "Carries 40 units for you." },
  { id: "muscle", name: "Muscle", hire: 3000, wage: 250, firepower: 1, blurb: "Packs heat. +1 firepower and takes bullets for you." },
];

export const HEAL_COST_PER_POINT = 40;

// Market events. `drugs` restricts which drugs can be picked.
export const PRICE_EVENTS = [
  { kind: "spike", drugs: ["cocaine", "heroin"], text: (d) => `Addicts are buying ${d} at ridiculous prices!` },
  { kind: "spike", drugs: ["acid", "speed"], text: (d) => `A rave just broke out downtown. Everyone wants ${d}!` },
  { kind: "spike", drugs: ["cocaine", "heroin", "speed"], text: () => `The cops made a big bust! Prices are sky-high!` },
  { kind: "crash", drugs: ["weed"], text: () => `Colombian freighter dusted the Coast Guard! Weed prices have bottomed out!` },
  { kind: "crash", drugs: ["acid"], text: () => `The market is flooded with cheap home-made acid!` },
  { kind: "crash", drugs: ["ludes"], text: () => `Rival dealers raided a pharmacy and are selling cheap ludes!` },
];
