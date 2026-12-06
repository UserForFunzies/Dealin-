// Interactive mini-games. Each returns a DOM element plus a small controller.

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Getaway timing bar: a marker sweeps back and forth, stop it inside the green zone.
 * opts: { cops, carEscape }
 * Returns { el, start(), stop() -> "perfect" | "good" | "miss" }
 */
export function createGetaway({ cops, carEscape = 0 }) {
  const zoneW = Math.min(45, 16 + carEscape * 90); // % of the track
  const perfectW = 5;
  const center = zoneW / 2 + 5 + Math.random() * (90 - zoneW);
  const speed = 2.2 + cops * 0.35; // radians per second

  const el = document.createElement("div");
  el.className = "getaway";
  el.innerHTML = `
    <div class="track">
      <div class="zone" style="left:${center - zoneW / 2}%;width:${zoneW}%"></div>
      <div class="perfect" style="left:${center - perfectW / 2}%;width:${perfectW}%"></div>
      <div class="marker"></div>
    </div>
    <p class="getaway-hint">Hit <b>Jump!</b> (or Space) when the marker is in the green. Dead center is a clean getaway.${carEscape ? " Your car widens the zone." : ""}</p>`;
  const marker = el.querySelector(".marker");
  let pos = 0, raf = 0, t0 = 0, stopped = false;
  const phase = Math.random() * Math.PI * 2;

  const frame = (t) => {
    if (!t0) t0 = t;
    pos = ((Math.sin(((t - t0) / 1000) * speed + phase) + 1) / 2) * 100;
    marker.style.left = `${pos}%`;
    raf = requestAnimationFrame(frame);
  };
  return {
    el,
    start() { raf = requestAnimationFrame(frame); },
    stop() {
      if (stopped) return null;
      stopped = true;
      cancelAnimationFrame(raf);
      const d = Math.abs(pos - center);
      const result = d <= perfectW / 2 ? "perfect" : d <= zoneW / 2 ? "good" : "miss";
      el.classList.add(`result-${result}`);
      return result;
    },
  };
}

/**
 * Shell game: watch the ball, follow the shuffle, pick the right cup.
 * opts: { getCash(), maxBet, settle(bet, win) -> string|null (error) }
 */
export function createShellGame({ getCash, maxBet, settle }) {
  const el = document.createElement("div");
  el.className = "shellgame";
  el.innerHTML = `
    <div class="shells">
      ${[0, 1, 2].map((i) => `<button type="button" class="shell" data-cup="${i}" aria-label="Cup ${i + 1}" disabled><span class="cup"></span><span class="ball"></span></button>`).join("")}
    </div>
    <p class="shell-msg">Place a bet and watch the ball. The hustler pays even money.</p>
    <div class="shell-controls">
      <label>Bet <input type="number" class="bet" min="1" step="50" inputmode="numeric" /></label>
      <button type="button" class="btn small ghost" data-bet="100">$100</button>
      <button type="button" class="btn small ghost" data-bet="1000">$1k</button>
      <button type="button" class="btn small ghost" data-bet="max">Max</button>
      <button type="button" class="btn primary go">Shuffle</button>
    </div>`;

  const cups = [...el.querySelectorAll(".shell")];
  const msg = el.querySelector(".shell-msg");
  const betInput = el.querySelector(".bet");
  const go = el.querySelector(".go");
  const SLOT_X = [0, 36, 72]; // left %, cup width is 28%
  let slotOf = [0, 1, 2]; // cup index -> slot index
  let ballCup = 0;
  let phase = "bet"; // bet | shuffling | pick
  let bet = 0;

  const limit = () => Math.max(0, Math.min(getCash(), maxBet));
  betInput.value = Math.min(500, limit());
  const place = (dur = 0) => cups.forEach((c, i) => {
    c.style.transitionDuration = `${dur}ms`;
    c.style.left = `${SLOT_X[slotOf[i]]}%`;
  });
  place();
  const lift = (i, up) => cups[i].classList.toggle("lifted", up);
  const showBall = () => cups.forEach((c, i) => c.classList.toggle("has-ball", i === ballCup));

  el.querySelectorAll("[data-bet]").forEach((b) => b.addEventListener("click", () => {
    betInput.value = b.dataset.bet === "max" ? limit() : Math.min(Number(b.dataset.bet), limit());
  }));

  go.addEventListener("click", async () => {
    if (phase !== "bet") return;
    bet = Math.floor(Number(betInput.value) || 0);
    if (bet <= 0) { msg.textContent = "Enter a bet."; return; }
    if (bet > limit()) { msg.textContent = bet > maxBet ? `Table limit is $${maxBet.toLocaleString("en-US")}.` : "You don't have that much cash."; return; }
    phase = "shuffling";
    go.disabled = true; betInput.disabled = true;
    cups.forEach((c) => c.classList.remove("picked", "lifted"));
    ballCup = Math.floor(Math.random() * 3);
    showBall();
    msg.textContent = "Keep your eye on the ball...";
    lift(ballCup, true);
    await sleep(900);
    lift(ballCup, false);
    await sleep(450);
    el.classList.add("hide-ball");
    const swaps = 9 + Math.floor(Math.random() * 5);
    for (let k = 0; k < swaps; k++) {
      const dur = Math.max(170, 420 - k * 25);
      const a = Math.floor(Math.random() * 3);
      const b = (a + 1 + Math.floor(Math.random() * 2)) % 3;
      const ca = slotOf.indexOf(a), cb = slotOf.indexOf(b);
      [slotOf[ca], slotOf[cb]] = [slotOf[cb], slotOf[ca]];
      place(dur);
      await sleep(dur + 40);
    }
    el.classList.remove("hide-ball");
    phase = "pick";
    msg.textContent = "Where's the ball? Pick a cup.";
    cups.forEach((c) => (c.disabled = false));
  });

  cups.forEach((c, i) => c.addEventListener("click", async () => {
    if (phase !== "pick") return;
    phase = "bet";
    cups.forEach((x) => (x.disabled = true));
    const win = i === ballCup;
    const err = settle(bet, win);
    c.classList.add("picked");
    lift(i, true);
    if (!win) { await sleep(500); lift(ballCup, true); }
    msg.textContent = err || (win ? `You found it! +$${bet.toLocaleString("en-US")}` : `Wrong cup. -$${bet.toLocaleString("en-US")}`);
    msg.className = `shell-msg ${err ? "" : win ? "up" : "down"}`;
    go.disabled = limit() <= 0; betInput.disabled = false;
    betInput.value = Math.min(Number(betInput.value) || 0, limit());
    go.textContent = "Play again";
  }));

  return { el };
}
