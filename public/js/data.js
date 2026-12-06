// Static game data: drugs, locations, tuning constants.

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
};

export const DRUGS = [
  { id: "cocaine", name: "Cocaine", min: 15000, max: 29999, cheap: false, expensive: true },
  { id: "heroin", name: "Heroin", min: 5000, max: 13999, cheap: false, expensive: true },
  { id: "acid", name: "Acid", min: 1000, max: 4499, cheap: true, expensive: false },
  { id: "weed", name: "Weed", min: 300, max: 899, cheap: true, expensive: false },
  { id: "speed", name: "Speed", min: 90, max: 249, cheap: false, expensive: true },
  { id: "ludes", name: "Ludes", min: 10, max: 59, cheap: true, expensive: false },
];

// services: which shops are open in a location
export const LOCATIONS = [
  { id: "bronx", name: "The Bronx", image: "loc-bronx", services: ["shark", "bank"], policeRisk: 0.08 },
  { id: "ghetto", name: "The Ghetto", image: "loc-ghetto", services: [], policeRisk: 0.2 },
  { id: "centralpark", name: "Central Park", image: "loc-centralpark", services: [], policeRisk: 0.15 },
  { id: "manhattan", name: "Manhattan", image: "loc-manhattan", services: ["hospital"], policeRisk: 0.22 },
  { id: "coneyisland", name: "Coney Island", image: "loc-coneyisland", services: [], policeRisk: 0.12 },
  { id: "brooklyn", name: "Brooklyn", image: "loc-brooklyn", services: ["gunshop"], policeRisk: 0.15 },
];

export const GUNS = [
  { id: "baretta", name: ".38 Special", price: 350, damage: 1 },
  { id: "saturday", name: "9mm Pistol", price: 650, damage: 2 },
  { id: "ruger", name: "Shotgun", price: 1200, damage: 3 },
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
