# Dope Wars: Street Hustle

A browser remake of the classic Dope Wars trading game. You start in the Bronx owing the loan shark $5,500 at 10% interest a day. Pick a game length (30 to 180 days), then buy low, sell high, pay him back, and get rich.

## Features

- 6 neighborhoods and 6 drugs with random daily prices, plus price spikes and crashes
- Loan shark (borrow/repay) and bank (deposit/withdraw, 3% daily interest) in the Bronx
- Gun shop in Brooklyn and a doctor in Manhattan
- Police encounters: run, fight (needs guns), or surrender your stash
- Random events: muggings, the shark's goons, found stashes, coat and gun offers
- Coat capacity limits what you carry; guns take space too
- Game length of 30, 60, 90 (default) or 180 days
- Price history chart: every price you have seen per drug, by day and neighborhood
- Wait out the cops when you are carrying no drugs
- 7th neighborhood, Queens, with Crazy Eddie's used car lot (3 cars: trunk space, escape bonus, armor)
- Crew hideout in the Ghetto: hire mules (carry 40 each) and muscle (+1 firepower, take bullets); daily wages
- Kevlar vest at the gun shop, informant tips in Central Park, shell game on Coney Island
- Getaway timing mini-game when you run from the cops
- Clickable city map for travel (or the classic list)
- Wanted level (0-5 stars): kills and failed escapes raise it, it decays daily; cop count = 1 + stars
- Shootout mini-game: click cops popping up from cover, reload, your muscle shoots on their own
- Phone with contacts met along the way (cabbie, pilot, crooked cop, bulk supplier); any of them can scam you
- Unlockable spots: Hoboken (arms dealer, Uzi) and Staten Island (motel to lay low)
- Flights from Queens to Mexico, Colombia and Thailand: one dirt-cheap drug each, unique shops, no bank/guns/car, crew tickets, customs on return
- Individual crew members with HP, aim/carry and loyalty, upgradeable from the crew sidebar
- Auto-save and a local top-10 high score table (browser `localStorage`)
- Art generated with the OpenAI Images API (`gpt-image-2`)

## Project layout

```
public/            static site (served as-is, no build step)
  index.html
  css/style.css
  js/data.js       drugs, locations, tuning constants
  js/game.js       game rules (no DOM, runs in Node too)
  js/ui.js         rendering, modals, event flow
  assets/*.webp    generated art
tools/generate-assets.mjs   regenerates art via OpenAI
Dockerfile, nginx.conf, fly.toml   Fly.io hosting
```

## Run locally

```sh
cd public && python3 -m http.server 8000
# open http://localhost:8000
```

## Regenerate UI icons and mini-game sprites

Transparent icons and sprites live in `public/assets/ui/`. They're made with `gpt-image-2.6-flare` (which supports transparent backgrounds), then trimmed and converted to webp with `sharp`:

```sh
cd tools && npm install
OPENAI_API_KEY=sk-... node generate-sprites.mjs              # only missing sprites
OPENAI_API_KEY=sk-... node generate-sprites.mjs --force so-cop  # redo one
```

## Regenerate art

The key is only used at build time on your machine. It is never shipped to the browser.

```sh
OPENAI_API_KEY=sk-... node tools/generate-assets.mjs           # only missing images
OPENAI_API_KEY=sk-... node tools/generate-assets.mjs --force cops shark   # redo specific images
```

Prompts live in `tools/generate-assets.mjs`.

## Deploy to Fly.io

```sh
fly auth login            # or set FLY_API_TOKEN
fly launch --no-deploy --copy-config   # first time only; pick a unique app name if asked
fly deploy
```

## Tuning

Balance numbers (interest, starting cash, prices, police risk) are in `public/js/data.js` and `public/js/game.js`.
