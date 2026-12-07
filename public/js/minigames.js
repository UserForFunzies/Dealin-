// Interactive mini-games: getaway (jump the fence) and the shell game.

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ui = (name) => `assets/ui/${name}.webp`;

/**
 * Getaway: you sprint down an alley with a cop behind you. A fence comes at you;
 * hit Jump (Space / click / tap) while it's inside the green zone. Dead center is a clean getaway.
 * opts: { cops, carEscape, background }
 * Returns { el, start(), result: Promise<"perfect" | "good" | "miss"> }
 */
export function createGetaway({ cops, carEscape = 0, background }) {
  const zoneW = Math.min(30, 12 + carEscape * 70); // % of scene width
  const perfectW = 3.2;
  const zoneC = 52; // just in front of the runner's leading foot
  const travelMs = Math.max(1300, 2500 - cops * 170);
  const from = 108, to = -12;

  const el = document.createElement("div");
  el.className = "getaway";
  el.innerHTML = `
    <div class="ga-scene" role="button" aria-label="Jump">
      <div class="ga-bg" style="background-image:url('${background}')"></div>
      <div class="ga-ground"></div>
      <div class="ga-zone" style="left:${zoneC - zoneW / 2}%;width:${zoneW}%"></div>
      <div class="ga-perfect" style="left:${zoneC - perfectW / 2}%;width:${perfectW}%"></div>
      <div class="ga-cop"><img src="${ui("ga-cop")}" alt="" /></div>
      <div class="ga-runner"><img src="${ui("ga-runner")}" alt="" /></div>
      <img class="ga-fence" src="${ui("ga-fence")}" alt="" style="left:${from}%" />
      <div class="ga-hud">Get ready…</div>
    </div>
    <div class="ga-foot">
      <p>Jump when the fence is in the <b class="up">green</b>. Gold center = clean getaway.${carEscape ? " Your car makes the zone wider." : ""}</p>
      <button type="button" class="btn primary big-ish ga-jump"><img src="${ui("icon-run")}" alt="" />Jump! <kbd>Space</kbd></button>
    </div>`;

  const scene = el.querySelector(".ga-scene");
  const fence = el.querySelector(".ga-fence");
  const runner = el.querySelector(".ga-runner");
  const hud = el.querySelector(".ga-hud");
  let t0 = 0, raf = 0, pos = from, state = "ready", resolveResult;
  const result = new Promise((r) => (resolveResult = r));

  const finish = async (res) => {
    if (state === "done") return;
    state = "done";
    cancelAnimationFrame(raf);
    document.removeEventListener("keydown", onKey);
    runner.classList.add(res === "miss" ? "trip" : "jump");
    hud.className = `ga-hud ${res === "miss" ? "bad" : res}`;
    hud.textContent = { perfect: "Clean getaway!", good: "Over the fence!", miss: "You stumbled!" }[res];
    if (res !== "miss") {
      // let the fence slide past under the runner
      const start = pos, s0 = performance.now();
      const slide = (t) => {
        const k = Math.min(1, (t - s0) / 500);
        fence.style.left = `${start + (to - start) * k}%`;
        if (k < 1) requestAnimationFrame(slide);
      };
      requestAnimationFrame(slide);
    }
    await sleep(900);
    scene.classList.remove("running");
    resolveResult(res);
  };

  const jump = () => {
    if (state !== "running") return;
    const d = Math.abs(pos - zoneC);
    finish(d <= perfectW / 2 ? "perfect" : d <= zoneW / 2 ? "good" : "miss");
  };
  const onKey = (e) => { if (e.code === "Space" || e.key === " " || e.key === "Enter") { e.preventDefault(); jump(); } };

  const frame = (t) => {
    if (!t0) t0 = t;
    pos = from + (to - from) * Math.min(1, (t - t0) / travelMs);
    fence.style.left = `${pos}%`;
    if (pos < zoneC - zoneW / 2 - 2) return finish("miss"); // fence hit you
    raf = requestAnimationFrame(frame);
  };

  scene.addEventListener("pointerdown", jump);
  el.querySelector(".ga-jump").addEventListener("click", jump);

  return {
    el,
    result,
    async start() {
      document.addEventListener("keydown", onKey);
      scene.classList.add("running");
      await sleep(650);
      if (state !== "ready") return;
      hud.textContent = "";
      state = "running";
      raf = requestAnimationFrame(frame);
    },
  };
}

/**
 * Shell game: watch the ball, follow the shuffle, pick the right cup.
 * opts: { getCash(), maxBet, settle(bet, win) -> string|null (error) }
 */
export function createShellGame({ getCash, maxBet, settle }) {
  const CHIPS = [
    { v: 100, c: "#3a7bd5" }, { v: 500, c: "#2e9e5b" }, { v: 1000, c: "#111" }, { v: 5000, c: "#8e2de2" }, { v: "max", c: "#c0392b" },
  ];
  const el = document.createElement("div");
  el.className = "shellgame";
  el.innerHTML = `
    <div class="sh-table">
      ${[0, 1, 2].map((i) => `<button type="button" class="sh-cup" data-cup="${i}" aria-label="Cup ${i + 1}" disabled>
        <img class="ball" src="${ui("sh-ball")}" alt="" /><img class="cup" src="${ui("sh-cup")}" alt="" /></button>`).join("")}
    </div>
    <p class="sh-msg">Pick a bet and watch the ball.</p>
    <div class="sh-bet">
      ${CHIPS.map((c) => `<button type="button" class="chipbtn" style="--cc:${c.c}" data-bet="${c.v}">${c.v === "max" ? "MAX" : c.v >= 1000 ? `${c.v / 1000}K` : c.v}</button>`).join("")}
      <span class="sh-betval"></span>
      <button type="button" class="btn primary big-ish go"><img src="${ui("icon-shellgame")}" alt="" />Shuffle</button>
    </div>`;

  const cups = [...el.querySelectorAll(".sh-cup")];
  const msg = el.querySelector(".sh-msg");
  const betVal = el.querySelector(".sh-betval");
  const chipBtns = [...el.querySelectorAll(".chipbtn")];
  const go = el.querySelector(".go");
  const SLOT_X = [4, 37.5, 71]; // left %, cup width 25%
  let slotOf = [0, 1, 2]; // cup index -> slot index
  let ballCup = 0, phase = "bet", bet = 0, chipSel = 500;

  const limit = () => Math.max(0, Math.min(getCash(), maxBet));
  const betFor = (v) => (v === "max" ? limit() : Math.min(v, limit()));
  const drawBet = () => {
    bet = betFor(chipSel);
    betVal.textContent = `$${bet.toLocaleString("en-US")}`;
    chipBtns.forEach((b) => {
      const v = b.dataset.bet === "max" ? "max" : Number(b.dataset.bet);
      b.setAttribute("aria-pressed", String(v === chipSel));
      b.disabled = phase !== "bet" || (v !== "max" && v > limit()) || limit() <= 0;
    });
    go.disabled = phase !== "bet" || bet <= 0;
  };
  const place = (dur = 0) => cups.forEach((c, i) => {
    c.style.transitionDuration = `${dur}ms`;
    c.style.left = `${SLOT_X[slotOf[i]]}%`;
  });
  place();
  drawBet();
  const lift = (i, up) => cups[i].classList.toggle("lifted", up);
  const showBall = () => cups.forEach((c, i) => c.classList.toggle("has-ball", i === ballCup));

  chipBtns.forEach((b) => b.addEventListener("click", () => {
    chipSel = b.dataset.bet === "max" ? "max" : Number(b.dataset.bet);
    drawBet();
  }));

  go.addEventListener("click", async () => {
    if (phase !== "bet" || bet <= 0) return;
    phase = "shuffling";
    drawBet();
    cups.forEach((c) => c.classList.remove("win", "lose", "lifted"));
    msg.className = "sh-msg";
    ballCup = Math.floor(Math.random() * 3);
    showBall();
    msg.textContent = "Keep your eye on the ball…";
    lift(ballCup, true);
    await sleep(950);
    lift(ballCup, false);
    await sleep(380);
    el.classList.add("hide-ball");
    const swaps = 9 + Math.floor(Math.random() * 5);
    for (let k = 0; k < swaps; k++) {
      const dur = Math.max(200, 460 - k * 24);
      const a = Math.floor(Math.random() * 3);
      const b = (a + 1 + Math.floor(Math.random() * 2)) % 3;
      const ca = slotOf.indexOf(a), cb = slotOf.indexOf(b);
      [slotOf[ca], slotOf[cb]] = [slotOf[cb], slotOf[ca]];
      // one cup passes in front, the other behind
      cups[ca].classList.add("over"); cups[cb].classList.add("under");
      place(dur);
      await sleep(dur + 30);
      cups[ca].classList.remove("over"); cups[cb].classList.remove("under");
    }
    el.classList.remove("hide-ball");
    phase = "pick";
    msg.textContent = "Where's the ball? Pick a cup (1, 2 or 3).";
    cups.forEach((c) => (c.disabled = false));
  });

  const pick = async (i) => {
    if (phase !== "pick") return;
    phase = "reveal";
    cups.forEach((x) => (x.disabled = true));
    const win = i === ballCup;
    const err = settle(bet, win);
    lift(i, true);
    cups[i].classList.add(win ? "win" : "lose");
    if (!win) { await sleep(450); lift(ballCup, true); cups[ballCup].classList.add("win"); }
    msg.textContent = err || (win ? `You found it! +$${bet.toLocaleString("en-US")}` : `Wrong cup. -$${bet.toLocaleString("en-US")}`);
    msg.className = `sh-msg ${err ? "" : win ? "up" : "down"}`;
    phase = "bet";
    go.innerHTML = `<img src="${ui("icon-shellgame")}" alt="" />Play again`;
    drawBet();
  };
  cups.forEach((c, i) => c.addEventListener("click", () => pick(i)));

  // Keyboard: 1/2/3 to pick, Enter/Space to shuffle. Removed when the element leaves the page.
  const onKey = (e) => {
    if (!el.isConnected) return document.removeEventListener("keydown", onKey);
    if (["1", "2", "3"].includes(e.key)) pick(Number(e.key) - 1);
  };
  document.addEventListener("keydown", onKey);

  return { el };
}
