// Generates transparent UI icons and mini-game sprites with the OpenAI Images API.
// Usage (from tools/): npm install && OPENAI_API_KEY=sk-... node generate-sprites.mjs [--force] [name ...]
// Reads the key from $OPENAI_API_KEY or $openaiapi. Output: public/assets/ui/<name>.webp
import { writeFile, mkdir, access } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const key = process.env.OPENAI_API_KEY || process.env.openaiapi;
if (!key) {
  console.error("Set OPENAI_API_KEY (or openaiapi) first.");
  process.exit(1);
}
// This model supports background: "transparent".
const MODEL = process.env.SPRITE_MODEL || "gpt-image-2.6-flare";
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const outDir = path.join(root, "public", "assets", "ui");

const ICON =
  "Game UI icon. Single bold object, centered, filling the frame. Thick black ink outline, flat vibrant colors with hot pink, cyan and gold neon highlights, " +
  "1980s crime comic style, slight glow. Isolated on a transparent background. Absolutely no text, no letters, no numbers, no words, no labels.";
const SPRITE =
  "Gritty 1980s crime comic illustration, bold black ink lines, moody night colors with neon rim light. Isolated on a transparent background, no ground, no shadow box. " +
  "Absolutely no text, no letters, no logos.";

// size: output box in px (longest side), trimmed to content first.
const icon = (name, subject) => ({ name, size: 192, prompt: `${subject}. ${ICON}` });
const SPRITES = [
  // shops & services
  icon("icon-shark", "A shark fin wearing a gold chain, cash bills around it"),
  icon("icon-bank", "A steel bank vault door, slightly open with gold light"),
  icon("icon-gunshop", "A revolver crossed with a shotgun"),
  icon("icon-doctor", "A first aid kit with a red cross and a syringe"),
  icon("icon-carlot", "A classic 1980s muscle car front three-quarter view"),
  icon("icon-hideout", "A pool table eight ball with brass knuckles"),
  icon("icon-informant", "A pair of sunglasses and a whispering cupped hand"),
  icon("icon-shellgame", "Three red cups with a small gold ball"),
  icon("icon-airport", "A jumbo jet airplane taking off, angled upward"),
  icon("icon-armsdealer", "An open wooden crate with submachine guns inside"),
  icon("icon-motel", "A motel room key on a diamond-shaped plastic key tag, with a crescent moon"),
  icon("icon-flyhome", "An airplane flying toward a city skyline silhouette"),
  icon("icon-mercado", "A leather jacket on a hanger with a sombrero hat"),
  icon("icon-cartel", "A passport booklet with a rubber stamp and ink pad"),
  icon("icon-muaythai", "A pair of red boxing gloves hanging by laces"),
  // header / navigation
  icon("icon-phone", "A chunky 1980s brick cell phone with an antenna and green glowing keypad"),
  icon("icon-map", "A folded city street map with a red location pin"),
  icon("icon-crew", "Three silhouetted gangsters in fedoras standing together"),
  icon("icon-log", "A spiral notebook with a pencil"),
  icon("icon-menu", "A stack of three neon bars like a hamburger menu, glowing"),
  icon("icon-chart", "A rising and falling neon line chart on a small screen"),
  // stats
  icon("icon-cash", "A thick roll of green dollar bills with a rubber band"),
  icon("icon-debt", "A heavy iron ball and chain with a dollar sign engraved shape (no text)"),
  icon("icon-health", "A glowing red anatomical heart"),
  icon("icon-space", "A brown trench coat opened to show inner pockets"),
  icon("icon-firepower", "A bullet cartridge with a fiery muzzle flash"),
  icon("icon-day", "A tear-off calendar page with a blank page"),
  icon("icon-wanted", "A red and blue police siren light glowing"),
  icon("icon-car", "A car key with a remote fob"),
  // actions
  icon("icon-buy", "A hand holding out a fan of cash"),
  icon("icon-sell", "A hand holding a small plastic baggie"),
  icon("icon-run", "Running sneakers with motion lines"),
  icon("icon-fight", "A pistol with a bright muzzle flash"),
  icon("icon-surrender", "Two hands raised in surrender with a white flag"),
  icon("icon-wait", "An hourglass with glowing sand"),
  icon("icon-upgrade", "A gold up-arrow chevron with sparkles"),
  icon("icon-travel", "A New York subway car front view with headlights"),
  // shootout
  { name: "so-car", size: 520, prompt: `Side view of a dark blue 1980s police sedan with a light bar, parked, viewed from the side at eye level, full car visible. ${SPRITE}` },
  { name: "so-barrels", size: 360, prompt: `Two rusty dented oil drums standing side by side, front view, plain unlabelled metal. ${SPRITE}` },
  { name: "so-dumpster", size: 420, prompt: `A green metal city dumpster with a closed lid, front view. ${SPRITE}` },
  { name: "so-crates", size: 380, prompt: `A stack of three wooden shipping crates, front view, plain unmarked wood. ${SPRITE}` },
  { name: "so-cop", size: 420, prompt: `Waist-up 1980s uniformed police officer with peaked cap aiming a pistol straight at the viewer with both hands, front view, menacing. ${SPRITE}` },
  { name: "so-hardass", size: 420, prompt: `Waist-up tough police officer with a thick mustache and aviator sunglasses aiming a big chrome revolver straight at the viewer, front view. ${SPRITE}` },
  { name: "so-flash", size: 256, prompt: `Only a bright yellow-white gunshot muzzle flash starburst, a spiky star-shaped burst of fire and sparks. Nothing else: no gun, no hand, no person. ${SPRITE}` },
  { name: "so-hole", size: 96, prompt: `A single bullet hole crack in glass, small, dark center with radial cracks. ${SPRITE}` },
  // shell game
  { name: "sh-cup", size: 220, prompt: `A single upside-down red-and-white striped carnival paper cup, side view, slightly worn. ${SPRITE}` },
  { name: "sh-ball", size: 96, prompt: `A small shiny gold ball with a highlight. ${SPRITE}` },
  // getaway
  { name: "ga-runner", size: 300, prompt: `Side view of a man in a long trench coat sprinting to the right, full body, mid-stride, coat flying. ${SPRITE}` },
  { name: "ga-fence", size: 300, prompt: `A tall chain-link fence panel with barbed wire on top, front view. ${SPRITE}` },
  { name: "ga-cop", size: 300, prompt: `Side view of a police officer running to the right with a flashlight, full body, mid-stride. ${SPRITE}` },
];

const args = process.argv.slice(2);
const force = args.includes("--force");
const only = args.filter((a) => !a.startsWith("--"));
const queue = SPRITES.filter((a) => only.length === 0 || only.includes(a.name));

const exists = async (p) => { try { await access(p); return true; } catch { return false; } };

async function generate(s) {
  const file = path.join(outDir, `${s.name}.webp`);
  if (!force && (await exists(file))) { console.log(`skip  ${s.name}`); return; }
  for (let attempt = 1; attempt <= 6; attempt++) {
    try {
      const res = await fetch("https://api.openai.com/v1/images/generations", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({ model: MODEL, prompt: s.prompt, size: "1024x1024", quality: "medium", background: "transparent", output_format: "png", n: 1 }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(`${res.status} ${body?.error?.message || JSON.stringify(body)}`);
      const png = Buffer.from(body.data[0].b64_json, "base64");
      const out = await sharp(png).trim({ threshold: 1 }).resize(s.size, s.size, { fit: "inside" }).webp({ quality: 86, alphaQuality: 90 }).toBuffer();
      await writeFile(file, out);
      console.log(`ok    ${s.name} (${out.length} bytes)`);
      return;
    } catch (err) {
      console.error(`fail  ${s.name} attempt ${attempt}: ${err.message}`);
      // The image API allows ~20 requests a minute; back off hard on 429.
      const wait = err.message.startsWith("429") ? 20000 + Math.random() * 10000 : 3000 * attempt;
      if (attempt < 6) await new Promise((r) => setTimeout(r, wait));
    }
  }
  process.exitCode = 1;
}

await mkdir(outDir, { recursive: true });
let i = 0;
await Promise.all(Array.from({ length: 5 }, async () => { while (i < queue.length) await generate(queue[i++]); }));
console.log("sprite generation finished");
