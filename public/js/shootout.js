// Shootout mini-game: cops pop up from behind cover, click them before they shoot you.
// Your fighters (muscle / sicarios) shoot on their own. Pure DOM, no canvas.

const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const SPOTS = [
  { x: 4, y: 44, cover: "car" }, { x: 23, y: 32, cover: "barrel" }, { x: 42, y: 47, cover: "car" },
  { x: 61, y: 30, cover: "barrel" }, { x: 80, y: 44, cover: "car" },
];
const COP_HP = 2, HARDASS_HP = 5, RELOAD_MS = 1100;

/**
 * opts: {
 *   cops, hardass, stars, background,
 *   player: { hp, reduction },
 *   weapon: { name, damage, clip } | null,
 *   crew: [{ id, name, hp, aim, role }],
 * }
 * Returns { el, start(), result: Promise<{ outcome, kills, hardassDown, playerDamage, crewDamage, crewKills }> }
 */
export function createShootout(opts) {
  const el = document.createElement("div");
  el.className = "shootout";
  el.innerHTML = `
    <div class="so-hud">
      <div class="so-hp"><span>You</span><i class="bar"><i></i></i><b></b></div>
      <div class="so-ammo"></div>
      <div class="so-cops"></div>
    </div>
    <div class="so-arena" style="background-image:linear-gradient(rgba(8,8,14,.55),rgba(8,8,14,.75)),url('${opts.background}')">
      ${SPOTS.map((p, i) => `<div class="so-spot" data-i="${i}" style="left:${p.x}%;top:${p.y}%"><div class="so-slot"></div><div class="so-cover ${p.cover}"></div></div>`).join("")}
      <div class="so-flash"></div>
      <div class="so-banner"></div>
    </div>
    <div class="so-crew"></div>
    <div class="so-controls">
      <span class="so-tip">${opts.weapon ? `Click cops to shoot. <b>R</b> or right-click to reload.` : `You have no gun, so your crew does the shooting.`}</span>
      <button type="button" class="btn so-reload" ${opts.weapon ? "" : "disabled"}>Reload</button>
      <button type="button" class="btn ghost so-flee">Break off</button>
    </div>`;

  const arena = el.querySelector(".so-arena");
  const slots = [...el.querySelectorAll(".so-slot")];
  const flash = el.querySelector(".so-flash");
  const banner = el.querySelector(".so-banner");
  const hpBar = el.querySelector(".so-hp .bar i");
  const hpText = el.querySelector(".so-hp b");
  const ammoBox = el.querySelector(".so-ammo");
  const copsBox = el.querySelector(".so-cops");
  const crewBox = el.querySelector(".so-crew");
  const reloadBtn = el.querySelector(".so-reload");

  const startHp = opts.player.hp;
  const st = {
    hp: startHp, ammo: opts.weapon?.clip ?? 0, reloading: 0,
    pool: opts.cops, // cops not yet killed
    hardassAlive: !!opts.hardass,
    up: [], // active cops
    kills: 0, hardassDown: false,
    crew: opts.crew.map((m) => ({ ...m, startHp: m.hp, next: performance.now() + rand(900, 1800), kills: 0 })),
    nextSpawn: performance.now() + 600,
    over: false,
  };
  const maxUp = Math.min(3, 1 + Math.ceil(opts.stars / 2));
  const upMs = Math.max(1300, 2400 - opts.stars * 150);
  const aimMs = Math.max(550, 950 - opts.stars * 60);

  let resolveResult;
  const result = new Promise((r) => (resolveResult = r));

  // ---------- rendering ----------
  function drawHud() {
    hpBar.style.width = `${Math.max(0, st.hp)}%`;
    hpBar.className = st.hp < 30 ? "low" : st.hp < 60 ? "mid" : "";
    hpText.textContent = Math.max(0, st.hp);
    if (opts.weapon) {
      const pips = Array.from({ length: opts.weapon.clip }, (_, i) => `<i class="${i < st.ammo ? "" : "spent"}"></i>`).join("");
      ammoBox.innerHTML = st.reloading ? `<span class="reloading">Reloading…</span>` : `<span>${opts.weapon.name}</span><span class="pips">${pips}</span>`;
    } else ammoBox.innerHTML = `<span class="muted">No gun</span>`;
    copsBox.innerHTML = `Cops left <b>${st.pool}</b>${st.hardassAlive ? " · Hardass" : ""}`;
    crewBox.innerHTML = st.crew.map((m) =>
      `<span class="so-mate ${m.hp <= 0 ? "down" : ""}"><b>${m.name}</b> <i class="bar"><i style="width:${Math.max(0, (m.hp / m.startHp) * 100)}%"></i></i></span>`).join("");
  }
  function say(text, cls = "") {
    banner.textContent = text;
    banner.className = `so-banner show ${cls}`;
    clearTimeout(say.t);
    say.t = setTimeout(() => (banner.className = "so-banner"), 900);
  }
  function spark(x, y, cls) {
    const s = document.createElement("i");
    s.className = `so-spark ${cls}`;
    s.style.left = `${x}px`; s.style.top = `${y}px`;
    arena.append(s);
    setTimeout(() => s.remove(), 400);
  }

  // ---------- cops ----------
  function spawn(now) {
    const free = slots.map((_, i) => i).filter((i) => !st.up.some((c) => c.spot === i));
    const waiting = st.pool - st.up.length;
    if (!free.length || waiting <= 0 || st.up.length >= maxUp) return;
    const hardassUp = st.up.some((c) => c.hardass);
    const hardass = st.hardassAlive && !hardassUp && (waiting === 1 || Math.random() < 0.25);
    const spot = free[randInt(0, free.length - 1)];
    const card = document.createElement("div");
    card.className = `so-cop ${hardass ? "hardass" : ""}`;
    card.style.backgroundImage = `url('assets/${hardass ? "hardass-aim" : "cop-aim"}.webp')`;
    card.innerHTML = `<i class="so-cop-hp"></i>`;
    slots[spot].append(card);
    requestAnimationFrame(() => card.classList.add("up"));
    const cop = { spot, hardass, hp: hardass ? HARDASS_HP : COP_HP, el: card, upAt: now, downAt: now + upMs, fireAt: now + aimMs, aimingShown: false };
    cop.maxHp = cop.hp;
    card.addEventListener("pointerdown", (ev) => { ev.stopPropagation(); shoot(ev, cop); });
    st.up.push(cop);
  }
  function retire(cop, killed) {
    st.up = st.up.filter((c) => c !== cop);
    cop.el.classList.remove("up", "aiming");
    if (killed) cop.el.classList.add("dead");
    setTimeout(() => cop.el.remove(), 350);
  }
  function damageCop(cop, dmg, who) {
    cop.hp -= dmg;
    cop.el.querySelector(".so-cop-hp").style.width = `${Math.max(0, (cop.hp / cop.maxHp) * 100)}%`;
    cop.el.classList.add("hit");
    setTimeout(() => cop.el.classList.remove("hit"), 120);
    if (cop.hp > 0) return false;
    st.pool -= 1;
    st.kills += 1;
    if (cop.hardass) { st.hardassAlive = false; st.hardassDown = true; }
    retire(cop, true);
    say(cop.hardass ? "Hardass is down!" : who ? `${who} drops one!` : "Got one!", "good");
    if (st.pool <= 0) end("won");
    return true;
  }
  function copFires(cop, now) {
    cop.el.classList.add("firing");
    setTimeout(() => cop.el.classList.remove("firing"), 120);
    cop.fireAt = now + rand(900, 1300);
    const mates = st.crew.filter((m) => m.hp > 0);
    if (mates.length && Math.random() < 0.35) {
      const m = mates[randInt(0, mates.length - 1)];
      if (Math.random() < 0.5) {
        m.hp -= randInt(4, 9);
        say(m.hp <= 0 ? `${m.name} is down!` : `${m.name} is hit!`, "bad");
      }
      return;
    }
    if (Math.random() < 0.55 + opts.stars * 0.03) {
      const dmg = Math.max(1, Math.round(randInt(3, 7) * (1 - opts.player.reduction)));
      st.hp -= dmg;
      flash.classList.remove("on"); void flash.offsetWidth; flash.classList.add("on");
      if (st.hp <= 0) end("dead");
    }
  }

  // ---------- player ----------
  function shoot(ev, cop) {
    if (st.over) return;
    if (ev.button === 2) return reload();
    if (!opts.weapon) { say("No gun! Your crew is shooting.", ""); return; }
    if (st.reloading) return;
    if (st.ammo <= 0) { say("Click... reload!", "bad"); return; }
    st.ammo -= 1;
    const r = arena.getBoundingClientRect();
    spark(ev.clientX - r.left, ev.clientY - r.top, cop ? "hit" : "miss");
    if (cop && st.up.includes(cop)) damageCop(cop, opts.weapon.damage);
    if (st.ammo === 0) setTimeout(reload, 250);
    drawHud();
  }
  function reload() {
    if (!opts.weapon || st.reloading || st.over || st.ammo === opts.weapon.clip) return;
    st.reloading = performance.now() + RELOAD_MS;
    drawHud();
  }
  arena.addEventListener("pointerdown", (ev) => shoot(ev, null));
  arena.addEventListener("contextmenu", (ev) => { ev.preventDefault(); reload(); });
  reloadBtn.addEventListener("click", reload);
  el.querySelector(".so-flee").addEventListener("click", () => end("fled"));
  const onKey = (ev) => { if (ev.key === "r" || ev.key === "R") reload(); };

  // ---------- loop ----------
  let timer = 0;
  function tick() {
    const now = performance.now();
    if (st.reloading && now >= st.reloading) { st.reloading = 0; st.ammo = opts.weapon.clip; }
    if (now >= st.nextSpawn) { spawn(now); st.nextSpawn = now + rand(450, 1100); }
    for (const cop of [...st.up]) {
      if (!cop.aimingShown && now >= cop.fireAt - 350) { cop.aimingShown = true; cop.el.classList.add("aiming"); }
      if (now >= cop.fireAt) copFires(cop, now);
      if (st.over) return;
      if (now >= cop.downAt) retire(cop, false);
    }
    for (const m of st.crew) {
      if (m.hp <= 0 || now < m.next || !st.up.length) continue;
      m.next = now + rand(1300, 2100);
      const target = st.up[randInt(0, st.up.length - 1)];
      if (Math.random() < (m.aim / 100) * 0.85) {
        if (damageCop(target, m.role === "sicario" ? 2 : 1, m.name) ) m.kills += 1;
        if (st.over) return;
      }
    }
    drawHud();
  }

  function end(outcome) {
    if (st.over) return;
    st.over = true;
    clearInterval(timer);
    document.removeEventListener("keydown", onKey);
    drawHud();
    say({ won: "You won the shootout!", dead: "You're hit bad...", fled: "You break off and run!" }[outcome], outcome === "won" ? "good big" : "bad big");
    const crewDamage = {}, crewKills = {};
    for (const m of st.crew) {
      if (m.startHp !== m.hp) crewDamage[m.id] = m.startHp - Math.max(0, m.hp) + (m.hp <= 0 ? 1 : 0);
      if (m.kills) crewKills[m.id] = m.kills;
    }
    setTimeout(() => resolveResult({
      outcome, kills: st.kills, hardassDown: st.hardassDown,
      playerDamage: Math.min(startHp, startHp - st.hp), crewDamage, crewKills,
    }), 1100);
  }

  return {
    el,
    result,
    start() {
      drawHud();
      document.addEventListener("keydown", onKey);
      timer = setInterval(tick, 50);
    },
  };
}
