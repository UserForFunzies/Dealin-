// Generates game art with the OpenAI Images API.
// Usage: openaiapi=sk-... node tools/generate-assets.mjs [--force] [name ...]
// Reads the key from $OPENAI_API_KEY or $openaiapi. Images are written to public/assets/.
import { writeFile, mkdir, access } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const key = process.env.OPENAI_API_KEY || process.env.openaiapi;
if (!key) {
  console.error("Set OPENAI_API_KEY (or openaiapi) first.");
  process.exit(1);
}

const MODEL = process.env.IMAGE_MODEL || "gpt-image-2";
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const outDir = path.join(root, "public", "assets");

const STYLE =
  "Gritty 1980s New York crime comic illustration, bold ink lines, moody neon and sodium-light palette, " +
  "grainy texture, cinematic. No text, no letters, no logos, no watermarks.";
const ICON_STYLE =
  "Single object centered on a plain dark charcoal background, retro 1980s comic illustration, bold ink outline, " +
  "soft neon rim light, game inventory icon. No text, no letters, no hands, no people.";

const wide = { size: "1536x1024" };
const square = { size: "1024x1024" };

const ASSETS = [
  { name: "title", ...wide, prompt: `A lone figure in a long trench coat under a flickering streetlight in a rainy 1980s New York alley, steam rising from a manhole, city skyline behind. ${STYLE}` },
  { name: "loc-bronx", ...wide, prompt: `The Bronx at dusk, elevated subway tracks over a street of brick tenements, graffiti, a corner bodega. ${STYLE}` },
  { name: "loc-ghetto", ...wide, prompt: `A run-down city block at night with boarded-up storefronts, burning trash barrel, broken streetlights. ${STYLE}` },
  { name: "loc-centralpark", ...wide, prompt: `Central Park at night, a lamp-lit path under bare trees, park benches, Manhattan skyline glowing beyond. ${STYLE}` },
  { name: "loc-manhattan", ...wide, prompt: `Midtown Manhattan at night, Times Square style neon signs without readable text, yellow taxis, crowded wet streets. ${STYLE}` },
  { name: "loc-coneyisland", ...wide, prompt: `Coney Island boardwalk at night, a rollercoaster and Ferris wheel silhouetted, carnival lights, ocean in the background. ${STYLE}` },
  { name: "loc-brooklyn", ...wide, prompt: `Brooklyn waterfront at night under a big suspension bridge, cobblestone street, old warehouses. ${STYLE}` },
  { name: "cops", ...wide, prompt: `A tough 1980s police officer with a mustache and aviator sunglasses, red and blue police lights behind him in a dark street, pointing forward. ${STYLE}` },
  { name: "shark", ...square, prompt: `Portrait of a menacing loan shark in a pinstripe suit with a gold chain and cigar, sitting behind a desk in a smoky back office. ${STYLE}` },
  { name: "bank", ...square, prompt: `Interior of an old marble bank lobby with a teller window and iron bars, warm lamp light at night. ${STYLE}` },
  { name: "gunshop", ...square, prompt: `A shady pawn shop counter at night with handguns displayed in a glass case, a neon sign glow without readable text. ${STYLE}` },
  { name: "hospital", ...square, prompt: `A back-alley doctor's clinic with a single hanging lamp, a worn examination table and medical supplies. ${STYLE}` },
  { name: "coat", ...square, prompt: `A long tan trench coat hanging on a hook, its inside lined with many hidden pockets. ${ICON_STYLE}` },
  { name: "gameover", ...wide, prompt: `A chalk outline on a rainy city street at night with police tape and flashing red and blue lights. ${STYLE}` },
  { name: "win", ...wide, prompt: `A penthouse balcony at night overlooking the Manhattan skyline, a briefcase overflowing with cash on a table. ${STYLE}` },
  { name: "drug-cocaine", ...square, prompt: `A small clear plastic baggie of white powder. ${ICON_STYLE}` },
  { name: "drug-heroin", ...square, prompt: `A small folded paper packet with a little brown powder spilling out. ${ICON_STYLE}` },
  { name: "drug-acid", ...square, prompt: `A small sheet of perforated colorful blotter paper with a psychedelic swirl pattern. ${ICON_STYLE}` },
  { name: "drug-weed", ...square, prompt: `A small glass jar full of green cannabis buds. ${ICON_STYLE}` },
  { name: "drug-speed", ...square, prompt: `A handful of small white and orange capsule pills. ${ICON_STYLE}` },
  { name: "drug-ludes", ...square, prompt: `A few round white tablets with a score line, in a small pharmacy pill bottle tipped over. ${ICON_STYLE}` },
  { name: "gun", ...square, prompt: `A snub-nose revolver lying on its side. ${ICON_STYLE}` },
  // v3: new location, shops and activities
  { name: "loc-queens", ...wide, prompt: `A Queens neighborhood at night under an elevated 7 train, rows of small shops, a used car lot with string lights. ${STYLE}` },
  { name: "carlot", ...square, prompt: `A sleazy used car salesman in a loud plaid sport coat leaning on a car in a lot lit by string bulbs at night. ${STYLE}` },
  { name: "car-beater", ...square, prompt: `A rusty dented 1970s compact sedan with mismatched door colors. ${ICON_STYLE}` },
  { name: "car-muscle", ...square, prompt: `A black 1980s American muscle car with a hood scoop and chrome wheels. ${ICON_STYLE}` },
  { name: "car-van", ...square, prompt: `A boxy dark grey armored cargo van with reinforced bumpers and tinted windows. ${ICON_STYLE}` },
  { name: "hideout", ...square, prompt: `A gang hideout in a basement with a pool table, a few tough guys in leather jackets and bandanas leaning on the walls, a single bulb. ${STYLE}` },
  { name: "armor", ...square, prompt: `A black bulletproof kevlar vest. ${ICON_STYLE}` },
  { name: "informant", ...square, prompt: `A twitchy informant in a hoodie and sunglasses whispering from a park bench under a lamp at night, pigeons nearby. ${STYLE}` },
  { name: "shellgame", ...square, prompt: `A street hustler running a shell game on a cardboard box on a carnival boardwalk at night, three cups and a small ball, crowd watching. ${STYLE}` },
  { name: "getaway", ...wide, prompt: `A man in a trench coat sprinting through a narrow wet alley at night, police flashlights behind him, motion blur. ${STYLE}` },
  // v4: unlockable neighborhoods, countries, contacts, shootout
  { name: "loc-statenisland", ...wide, prompt: `Staten Island at night, the ferry terminal and a quiet waterfront with the distant Manhattan skyline across the harbor, fog. ${STYLE}` },
  { name: "loc-hoboken", ...wide, prompt: `Hoboken New Jersey at night, brownstones and an old brick rail terminal on the Hudson river, Manhattan skyline glowing across the water. ${STYLE}` },
  { name: "loc-mexico", ...wide, prompt: `A dusty Tijuana street at night with colorful painted buildings, string lights, taco stands and old pickup trucks. ${STYLE}` },
  { name: "loc-colombia", ...wide, prompt: `Medellin hillside barrio at night with dense red brick houses stacked up the mountain, cable car lights, jungle mist. ${STYLE}` },
  { name: "loc-thailand", ...wide, prompt: `A Bangkok night market alley with neon signs without readable text, tuk-tuks, steam from street food stalls, golden temple roof in the distance. ${STYLE}` },
  { name: "airport", ...square, prompt: `A 1980s airport terminal at night, a jumbo jet visible through tall windows, departure board with blank tiles, a lone traveler with a briefcase. ${STYLE}` },
  { name: "customs", ...square, prompt: `A stern customs agent in uniform searching an open suitcase on a steel table under harsh fluorescent light, sniffer dog beside him. ${STYLE}` },
  { name: "contact-cabbie", ...square, prompt: `Portrait of a chatty New York cab driver with a flat cap and toothpick leaning out of a yellow taxi window at night. ${STYLE}` },
  { name: "contact-pilot", ...square, prompt: `Portrait of a sleazy bush pilot in a leather bomber jacket and aviator sunglasses standing by a small propeller plane on a dark airstrip. ${STYLE}` },
  { name: "contact-dirtycop", ...square, prompt: `Portrait of a corrupt plainclothes detective in a rumpled trench coat counting cash in a dark parking garage, badge on belt. ${STYLE}` },
  { name: "contact-supplier", ...square, prompt: `Portrait of a heavyset older woman with gold jewelry and a fur coat sitting in the back of a restaurant kitchen, shrewd look. ${STYLE}` },
  { name: "shop-mercado", ...square, prompt: `A Mexican market stall at night selling leather jackets and coats with many hidden pockets, a smiling vendor in a cowboy hat. ${STYLE}` },
  { name: "shop-cartel", ...square, prompt: `A cartel forger's back room with stacks of passports, ink stamps and a magnifying lamp on a wooden desk. ${STYLE}` },
  { name: "shop-muaythai", ...square, prompt: `A gritty Muay Thai training gym at night with heavy bags, a boxing ring and fighters training under hanging lights. ${STYLE}` },
  { name: "armsdealer", ...square, prompt: `An arms dealer opening a crate full of submachine guns in a dim warehouse by the docks at night. ${STYLE}` },
  { name: "hideaway", ...square, prompt: `A cheap motel room at night with blinds drawn, a man lying low on the bed watching a small tv, neon motel sign glow through the window. ${STYLE}` },
  { name: "phone", ...square, prompt: `A chunky 1980s brick cell phone with an extended antenna and glowing green keypad. ${ICON_STYLE}` },
  { name: "cop-aim", ...square, prompt: `A uniformed 1980s police officer peeking out from behind cover aiming a pistol straight at the viewer, dark night background, muzzle pointed forward, dramatic close-up. ${STYLE}` },
  { name: "hardass-aim", ...square, prompt: `A tough police officer with a thick mustache and aviator sunglasses aiming a big revolver straight at the viewer, close-up, dark night background with red and blue light. ${STYLE}` },
  { name: "crew-mule", ...square, prompt: `Portrait of a young street hustler carrying a big gym bag over his shoulder, hoodie and gold chain, alley at night. ${STYLE}` },
  { name: "crew-muscle", ...square, prompt: `Portrait of a huge intimidating bodyguard with a shaved head, leather jacket, arms crossed, alley at night. ${STYLE}` },
  { name: "map", ...wide, prompt:
    "Top-down stylized illustrated map of New York City in the 1980s: Manhattan island in the center-left, the Bronx to the north, Queens to the east, Brooklyn to the southeast, dark blue rivers and harbor, " +
    "glowing street grids in neon pink and cyan on a dark navy background, retro synthwave cartography, subway lines as glowing threads. Absolutely no text, no labels, no letters, no numbers, no legend, no compass." },
];

const args = process.argv.slice(2);
const force = args.includes("--force");
const only = args.filter((a) => !a.startsWith("--"));
const queue = ASSETS.filter((a) => only.length === 0 || only.includes(a.name));

async function exists(p) {
  try { await access(p); return true; } catch { return false; }
}

async function generate(asset) {
  const file = path.join(outDir, `${asset.name}.webp`);
  if (!force && (await exists(file))) {
    console.log(`skip  ${asset.name} (exists)`);
    return;
  }
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch("https://api.openai.com/v1/images/generations", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model: MODEL,
          prompt: asset.prompt,
          size: asset.size,
          quality: "medium",
          output_format: "webp",
          output_compression: 80,
          n: 1,
        }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(`${res.status} ${body?.error?.message || JSON.stringify(body)}`);
      await writeFile(file, Buffer.from(body.data[0].b64_json, "base64"));
      console.log(`ok    ${asset.name}`);
      return;
    } catch (err) {
      console.error(`fail  ${asset.name} attempt ${attempt}: ${err.message}`);
      if (attempt < 3) await new Promise((r) => setTimeout(r, 3000 * attempt));
    }
  }
  process.exitCode = 1;
}

await mkdir(outDir, { recursive: true });
const CONCURRENCY = 4;
let i = 0;
await Promise.all(
  Array.from({ length: CONCURRENCY }, async () => {
    while (i < queue.length) await generate(queue[i++]);
  })
);
console.log("asset generation finished");
