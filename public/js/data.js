// Static game data: drugs, places, shops, contacts, tuning constants.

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
  crewHealCostPerPoint: 20,
  crewRegenPerDay: 3,
};

// Wanted level. Heat runs 0-100; every `starSize` points is one star (max 5).
export const HEAT = {
  starSize: 15,
  perKill: 8,
  hardassBonus: 12,
  winShootout: 5,
  failedRun: 3,
  surrender: -10,
  released: -4,
  decayHome: 2, // per day in NYC
  decayAbroad: 6, // per day out of the country
  layLow: 35, // Staten Island hideaway
  noWaitStars: 3, // at this level cops won't let you go even if you're clean
};

export const DRUGS = [
  { id: "cocaine", name: "Cocaine", min: 15000, max: 29999 },
  { id: "heroin", name: "Heroin", min: 5000, max: 13999 },
  { id: "acid", name: "Acid", min: 1000, max: 4499 },
  { id: "weed", name: "Weed", min: 300, max: 899 },
  { id: "speed", name: "Speed", min: 90, max: 249 },
  { id: "ludes", name: "Ludes", min: 10, max: 59 },
];

// services: which shops are open. map: pin position in % of the map image.
// locked: has to be unlocked through a contact first.
export const LOCATIONS = [
  { id: "bronx", name: "The Bronx", image: "loc-bronx", services: ["shark", "bank"], policeRisk: 0.08, map: { x: 62, y: 12 } },
  { id: "ghetto", name: "The Ghetto", image: "loc-ghetto", services: ["hideout"], policeRisk: 0.2, map: { x: 46, y: 22 } },
  { id: "centralpark", name: "Central Park", image: "loc-centralpark", services: ["informant"], policeRisk: 0.15, map: { x: 39, y: 36 } },
  { id: "manhattan", name: "Manhattan", image: "loc-manhattan", services: ["hospital"], policeRisk: 0.22, map: { x: 34, y: 54 } },
  { id: "queens", name: "Queens", image: "loc-queens", services: ["carlot", "airport"], policeRisk: 0.1, map: { x: 75, y: 45 } },
  { id: "brooklyn", name: "Brooklyn", image: "loc-brooklyn", services: ["gunshop"], policeRisk: 0.15, map: { x: 47, y: 72 } },
  { id: "coneyisland", name: "Coney Island", image: "loc-coneyisland", services: ["shellgame"], policeRisk: 0.12, map: { x: 56, y: 91 } },
  { id: "hoboken", name: "Hoboken", image: "loc-hoboken", services: ["armsdealer"], policeRisk: 0.12, map: { x: 21, y: 44 }, locked: true },
  { id: "statenisland", name: "Staten Island", image: "loc-statenisland", services: ["hideaway"], policeRisk: 0.05, map: { x: 17, y: 86 }, locked: true },
];

// Countries you can fly to from Queens once a contact sets it up.
// cheap: the drug sold for next to nothing. also: other drugs that sometimes show up.
export const COUNTRIES = [
  { id: "mexico", name: "Tijuana, Mexico", short: "Mexico", image: "loc-mexico", cheap: "weed", also: ["speed", "ludes"], fare: 2500, shop: "mercado" },
  { id: "colombia", name: "Medellín, Colombia", short: "Colombia", image: "loc-colombia", cheap: "cocaine", also: ["weed"], fare: 4000, shop: "cartel" },
  { id: "thailand", name: "Bangkok, Thailand", short: "Thailand", image: "loc-thailand", cheap: "heroin", also: ["speed"], fare: 5000, shop: "muaythai" },
];
export const CREW_FARE_SHARE = 0.6; // each crew member's ticket, as a share of your fare
export const ABROAD_CHEAP = [0.12, 0.3]; // cheap drug price as a share of its NYC minimum
export const CUSTOMS = { base: 0.2, perLoad: 0.5, passport: 0.3, bribeShare: 0.25 };

// damage: per bullet in a shootout. clip: rounds before reloading. power: used by the auto-resolved fight.
export const GUNS = [
  { id: "baretta", name: ".38 Special", price: 350, damage: 1, clip: 6, power: 1 },
  { id: "saturday", name: "9mm Pistol", price: 650, damage: 1, clip: 15, power: 2 },
  { id: "ruger", name: "Shotgun", price: 1200, damage: 3, clip: 5, power: 3 },
  { id: "uzi", name: "Uzi", price: 4500, damage: 1, clip: 32, power: 4, dealerOnly: true },
];

// space: extra carrying capacity. escape: added to the chance of outrunning the cops.
export const CARS = [
  { id: "beater", name: "Rusty Beater", image: "car-beater", price: 6000, space: 40, escape: 0.05, blurb: "Runs. Mostly." },
  { id: "muscle", name: "Muscle Car", image: "car-muscle", price: 25000, space: 70, escape: 0.2, blurb: "Big engine, small trunk. Cops eat its dust." },
  { id: "van", name: "Armored Van", image: "car-van", price: 60000, space: 200, escape: 0.08, armor: 0.25, blurb: "Huge cargo bay and steel plates. Slow." },
];

// Crew roles. base: starting stats. Each hire gets a little random variation.
export const CREW = [
  { id: "mule", name: "Mule", image: "crew-mule", hire: 1500, wage: 100, base: { hp: 20, carry: 40, aim: 0, loyalty: 55 }, blurb: "Carries product for you." },
  { id: "muscle", name: "Muscle", image: "crew-muscle", hire: 3000, wage: 250, base: { hp: 30, carry: 0, aim: 45, loyalty: 65 }, blurb: "Shoots cops and takes bullets for you." },
  { id: "sicario", name: "Sicario", image: "crew-muscle", hire: 8000, wage: 400, base: { hp: 50, carry: 0, aim: 80, loyalty: 85 }, blurb: "Cartel-trained killer. Only hired in Colombia.", special: true },
];
export const FIGHTER_ROLES = ["muscle", "sicario"];

// Upgrades you can buy for a crew member. Cost = UPGRADE_BASE_COST * member level.
export const UPGRADES = [
  { id: "aim", label: "Range time", stat: "aim", amount: 10, max: 95, roles: FIGHTER_ROLES, text: "+10 aim" },
  { id: "carry", label: "Bigger bag", stat: "carry", amount: 15, max: 100, roles: ["mule"], text: "+15 carry" },
  { id: "hp", label: "Body armor", stat: "maxHp", amount: 10, max: 100, roles: ["mule", "muscle", "sicario"], text: "+10 max health" },
  { id: "loyalty", label: "Cash bonus", stat: "loyalty", amount: 15, max: 100, roles: ["mule", "muscle", "sicario"], text: "+15 loyalty" },
];
export const UPGRADE_BASE_COST = 600;
export const WAGE_PER_LEVEL = 0.1; // wage goes up 10% per level

export const CREW_NAMES = [
  "Tony", "Vinnie", "Ray", "Marco", "Big Sal", "Junior", "Paulie", "Dee", "Rico", "Moose", "Lefty", "Nicky", "Benny",
  "Shorty", "Tito", "Frankie", "Ice", "Dutch", "Carmine", "Lou", "Smokey", "Angel", "Boots", "Chico", "Mikey",
];

// Phone contacts you meet along the way. scam: chance they take your money and vanish.
export const CONTACTS = [
  { id: "cabbie", name: "Sal the Cabbie", image: "contact-cabbie", scam: 0.12, blurb: "Knows every corner of the city, and a few places off the map." },
  { id: "pilot", name: "Ricky Skies", image: "contact-pilot", scam: 0.18, blurb: "Flies anything anywhere. Doesn't ask what's in the bags." },
  { id: "dirtycop", name: "Detective Dirk", image: "contact-dirtycop", scam: 0.15, blurb: "Can make your police file disappear. For a price." },
  { id: "supplier", name: "Mama Rosa", image: "contact-supplier", scam: 0.15, blurb: "Moves serious weight. Bulk deals, cash up front." },
];
export const CONTACT_REMEET_DAYS = 10;

// Unique shops abroad.
export const FOREIGN_SHOPS = {
  mercado: { name: "Mercado de Contrabando", image: "shop-mercado", item: { id: "smugglercoat", name: "Smuggler's coat", price: 6000, coat: 60, text: "+60 pockets, sewn into the lining. Yours forever." } },
  cartel: { name: "The Cartel's Back Room", image: "shop-cartel", item: { id: "passport", name: "Fake passport", price: 10000, text: "Customs searches you far less often." }, hires: "sicario" },
  muaythai: { name: "Muay Thai Camp", image: "shop-muaythai", trainCost: 1500, healCost: 500, text: "Train crew you brought with you: every stat they can improve goes up at once." },
};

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
