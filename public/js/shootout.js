// Shootout mini-game: cops pop up from behind cover, click them before they shoot you.
// Your fighters (muscle / sicarios) shoot on their own. Pure DOM, no canvas.

const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const ui = (name) => `assets/ui/${name}.webp`;

// x: center %, bottom: %, w: width % of arena, well: where the cop hides (bottom offset as % of cover height)
const SPOTS = [
  { x: 14, bottom: 4, w: 30, cover: "so-car", well: 38 },
  { x: 37, bottom: 26, w: 13, cover: "so-barrels", well: 55 },
  { x: 55, bottom: 6, w: 20, cover: "so-dumpster", well: 55 },
  { x: 72, bottom: 27, w: 12, cover: "so-crates", well: 60 },
  { x: 87, bottom: 4, w: 26, cover: "so-car", well: 38, flip: true },
];
const COP_HP = 2, HARDASS_HP = 5, RELOAD_MS = 1100;

/**
 * opts: {
 *   cops, hardass, stars, background,
 *   player: { hp, reduction },
 *   weapon: { name, damage, clip } | null,
 *   crew: [{ id, name, hp, aim, role, image }],
 * }
 * Returns { el, start(), result: Promise<{ outcome, kills, hardassDown, playerDamage, crewDamage, crewKills }> }
 */
export function createShootout(opts) {
  const el = document.createElement("div");
  el.className = "shootout";
  el.innerHTML = `
    <div class="so-arena" style="background-image:linear-gradient(rgba(8,8,14,.45),rgba(8,8,14,.7)),url('${opts.background}')">
      ${SPOTS.map((p, i) => `
        <div class="so-spot" data-i="${i}" style="left:${p.x}%;bottom:${p.bottom}%;width:${p.w}%;z-index:${p.bottom > 10 ? 1 : 3}">
          <div class="so-well" style="bottom:${p.well}%;width:${((p.bottom > 10 ? 12.5 : 15.5) / p.w) * 100}%"></div>
          <img class="cover" src="${ui(p.cover)}" alt="" style="${p.flip ? "transform:scaleX(-1)" : ""}" />
        </div>`).join("")}
      <div class="so-vignette"></div>
      <div class="so-hud">
        <div class="so-hp"><img src="${ui("icon-health")}" alt="" /><i class="bar"><i></i></i><b></b></div>
        <div class="so-cops"></div>
      </div>
      <div class="so-crew"></div>
      <div class="so-ammo"></div>
      <div class="so-holes"></div>
      <div class="so-flash"></div>
      <div class="so-banner"></div>
    </div>
    <div class="so-controls">
      <span class="so-tip">${opts.weapon ? `Click cops to shoot. Red glow = about to fire. <kbd>R</kbd> or right-click to reload.` : `You have no gun, so your crew does the shooting. Stay alive.`}</span>
      <button type="button" class="btn so-reload" ${opts.weapon ? "" : "disabled"}><img src="${ui("icon-firepower")}" alt="" />Reload <kbd>R</kbd></button>
      <button type="button" class="btn ghost so-flee"><img src="${ui("icon-run")}" alt="" />Break off</button>
    </div>`;

  const arena = el.querySelector(".so-arena");
  const wells = [...el.querySelectorAll(".so-well")];
  const flash = el.querySelector(".so-flash");
  const holes = el.querySelector(".so-holes");
  const banner = el.querySelector(".so-banner");
  const hpBar = el.querySelector(".so-hp .bar i");
  const hpText = el.querySelector(".so-hp b");
  const ammoBox = el.querySelector(".so-ammo");
  const copsBox = el.querySelector(".so-cops");
  const crewBox = el.querySelector(".so-crew");

  const startHp = opts.player.hp;
  const st = {
    hp: startHp, ammo: opts.weapon?.clip ?? 0, reloadUntil: 0,
    pool: opts.cops, hardassAlive: !!opts.hardass,
    up: [], kills: 0, hardassDown: false,
    crew: opts.crew.map((m) => ({ ...m, startHp: m.hp, next: performance.now() + rand(1500, 2400), kills: 0 })),
    nextSpawn: 0, over: false, started: false,
  };
  const maxUp = Math.min(3, 1 + Math.ceil(opts.stars / 2));
  const upMs = Math.max(1300, 2400 - opts.stars * 150);
  const aimMs = Math.max(600, 1000 - opts.stars * 60);

  let resolveResult;
  const result = new Promise((r) => (resolveResult = r));

  // ---------- rendering ----------
  let lastAmmoKey = "";
  function drawHud() {
    hpBar.style.width = `${Math.max(0, st.hp)}%`;
    hpBar.className = st.hp < 30 ? "low" : st.hp < 60 ? "mid" : "";
    hpText.textContent = Math.max(0, st.hp);
    const now = performance.now();
    const ammoKey = `${st.ammo}|${st.reloadUntil ? Math.floor((st.reloadUntil - now) / 50) : 0}`;
    if (ammoKey !== lastAmmoKey) {
      lastAmmoKey = ammoKey;
      if (!opts.weapon) ammoBox.innerHTML = `<span class="muted">No gun</span>`;
      else if (st.reloadUntil) {
        const k = 1 - Math.max(0, st.reloadUntil - now) / RELOAD_MS;
        ammoBox.innerHTML = `<span class="so-reloading">Reloading…</span><span class="so-reloadbar"><i style="width:${k * 100}%"></i></span>`;
      } else {
        ammoBox.innerHTML = `<span class="pips">${Array.from({ length: opts.weapon.clip }, (_, i) => `<i class="${i < st.ammo ? "" : "spent"}"></i>`).join("")}</span><span>${opts.weapon.name}</span>`;
      }
    }
    const dead = opts.cops - st.pool;
    copsBox.innerHTML = Array.from({ length: opts.cops }, (_, i) => {
      const boss = opts.hardass && i === opts.cops - 1;
      const gone = boss ? !st.hardassAlive : i < dead - (opts.hardass && !st.hardassAlive ? 1 : 0);
      return `<img class="${gone ? "gone" : ""} ${boss ? "boss" : ""}" src="${ui(boss ? "so-hardass" : "so-cop")}" alt="" />`;
    }).join("");
    crewBox.innerHTML = st.crew.map((m) =>
      `<span class="so-mate ${m.hp <= 0 ? "down" : ""} ${m.flashUntil > now ? "shooting" : ""}"><img src="${m.image}" alt="" /><b>${m.name}</b><i class="bar"><i style="width:${Math.max(0, (m.hp / m.startHp) * 100)}%"></i></i></span>`).join("");
  }
  function say(text, cls = "", ms = 900) {
    banner.textContent = text;
    banner.className = `so-banner show ${cls}`;
    clearTimeout(say.t);
    say.t = setTimeout(() => (banner.className = "so-banner"), ms);
  }
  function arenaXY(target) {
    const a = arena.getBoundingClientRect(), r = target.getBoundingClientRect();
    return { x: r.left - a.left + r.width / 2, y: r.top - a.top + r.height * 0.35 };
  }
  function fx(cls, x, y, text) {
    const s = document.createElement(text ? "span" : "i");
    s.className = cls;
    s.style.left = `${x}px`; s.style.top = `${y}px`;
    if (text) s.textContent = text;
    arena.append(s);
    setTimeout(() => s.remove(), 700);
  }
  function hurtFx() {
    flash.classList.remove("on"); void flash.offsetWidth; flash.classList.add("on");
    arena.classList.remove("shake"); void arena.offsetWidth; arena.classList.add("shake");
    const h = document.createElement("img");
    h.src = ui("so-hole");
    h.style.left = `${rand(15, 85)}%`; h.style.top = `${rand(20, 75)}%`;
    h.style.setProperty("--r", `${randInt(0, 359)}deg`);
    holes.append(h);
    setTimeout(() => h.remove(), 1600);
  }

  // ---------- cops ----------
  function spawn(now) {
    const free = wells.map((_, i) => i).filter((i) => !st.up.some((c) => c.spot === i));
    const waiting = st.pool - st.up.length;
    if (!free.length || waiting <= 0 || st.up.length >= maxUp) return;
    const hardassUp = st.up.some((c) => c.hardass);
    const regularsLeft = st.pool - (st.hardassAlive ? 1 : 0) - st.up.filter((c) => !c.hardass).length;
    const hardass = st.hardassAlive && !hardassUp && (regularsLeft <= 0 || Math.random() < 0.25);
    if (!hardass && regularsLeft <= 0) return;
    const spot = free[randInt(0, free.length - 1)];
    const card = document.createElement("div");
    card.className = `so-cop ${hardass ? "hardass" : ""}`;
    card.innerHTML = `<img class="body" src="${ui(hardass ? "so-hardass" : "so-cop")}" alt="" draggable="false" /><img class="flash" src="${ui("so-flash")}" alt="" /><i class="so-cop-hp"></i>`;
    wells[spot].append(card);
    requestAnimationFrame(() => requestAnimationFrame(() => card.classList.add("up")));
    const cop = { spot, hardass, hp: hardass ? HARDASS_HP : COP_HP, el: card, downAt: now + upMs + (hardass ? 500 : 0), fireAt: now + aimMs + 170, aiming: false };
    cop.maxHp = cop.hp;
    card.addEventListener("pointerdown", (ev) => { ev.stopPropagation(); shoot(ev, cop); });
    st.up.push(cop);
  }
  function retire(cop, killed) {
    st.up = st.up.filter((c) => c !== cop);
    cop.el.classList.remove("up", "aiming");
    if (killed) cop.el.classList.add("dead");
    setTimeout(() => cop.el.remove(), 420);
  }
  function damageCop(cop, dmg, who) {
    cop.hp -= dmg;
    cop.el.querySelector(".so-cop-hp").style.width = `${Math.max(0, (cop.hp / cop.maxHp) * 70)}%`;
    cop.el.classList.add("hit");
    setTimeout(() => cop.el.classList.remove("hit"), 90);
    const p = arenaXY(cop.el);
    fx("so-dmg", p.x + rand(-12, 12), p.y - 10, `-${dmg}`);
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
    cop.el.classList.remove("firing"); void cop.el.offsetWidth; cop.el.classList.add("firing");
    cop.fireAt = now + rand(950, 1350);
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
      hurtFx();
      if (st.hp <= 0) end("dead");
    }
  }

  // ---------- player ----------
  function shoot(ev, cop) {
    if (st.over || !st.started) return;
    if (ev.button === 2) return reload();
    if (!opts.weapon) { say("No gun! Your crew is shooting.", "", 700); return; }
    if (st.reloadUntil) return;
    if (st.ammo <= 0) { say("Click… reload!", "bad", 700); return; }
    st.ammo -= 1;
    const r = arena.getBoundingClientRect();
    fx(`so-spark ${cop ? "hit" : "miss"}`, ev.clientX - r.left, ev.clientY - r.top);
    if (cop && st.up.includes(cop)) damageCop(cop, opts.weapon.damage);
    if (st.ammo === 0) setTimeout(reload, 200);
    drawHud();
  }
  function reload() {
    if (!opts.weapon || st.reloadUntil || st.over || st.ammo === opts.weapon.clip) return;
    st.reloadUntil = performance.now() + RELOAD_MS;
    drawHud();
  }
  arena.addEventListener("pointerdown", (ev) => shoot(ev, null));
  arena.addEventListener("contextmenu", (ev) => { ev.preventDefault(); reload(); });
  el.querySelector(".so-reload").addEventListener("click", reload);
  el.querySelector(".so-flee").addEventListener("click", () => end("fled"));
  const onKey = (ev) => { if (ev.key === "r" || ev.key === "R") reload(); };

  // ---------- loop ----------
  let timer = 0;
  function tick() {
    const now = performance.now();
    if (st.reloadUntil && now >= st.reloadUntil) { st.reloadUntil = 0; st.ammo = opts.weapon.clip; }
    if (now >= st.nextSpawn) { spawn(now); st.nextSpawn = now + rand(450, 1050); }
    for (const cop of [...st.up]) {
      if (!cop.aiming && now >= cop.fireAt - 380) { cop.aiming = true; cop.el.classList.add("aiming"); }
      if (now >= cop.fireAt) copFires(cop, now);
      if (st.over) return;
      if (now >= cop.downAt) retire(cop, false);
    }
    for (const m of st.crew) {
      if (m.hp <= 0 || now < m.next || !st.up.length) continue;
      m.next = now + rand(1300, 2100);
      m.flashUntil = now + 250;
      const target = st.up[randInt(0, st.up.length - 1)];
      if (Math.random() < (m.aim / 100) * 0.85) {
        if (damageCop(target, m.role === "sicario" ? 2 : 1, m.name)) m.kills += 1;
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
    say({ won: "You won the shootout!", dead: "You're hit bad…", fled: "You break off and run!" }[outcome], outcome === "won" ? "good big" : "bad big", 2000);
    const crewDamage = {}, crewKills = {};
    for (const m of st.crew) {
      if (m.startHp !== m.hp) crewDamage[m.id] = m.startHp - Math.max(0, m.hp) + (m.hp <= 0 ? 1 : 0);
      if (m.kills) crewKills[m.id] = m.kills;
    }
    setTimeout(() => resolveResult({
      outcome, kills: st.kills, hardassDown: st.hardassDown,
      playerDamage: Math.min(startHp, startHp - st.hp), crewDamage, crewKills,
    }), 1200);
  }

  return {
    el,
    result,
    start() {
      drawHud();
      document.addEventListener("keydown", onKey);
      say("Ready…", "big", 700);
      setTimeout(() => {
        if (st.over) return;
        say("Go!", "good big", 500);
        st.started = true;
        st.nextSpawn = performance.now() + 250;
        timer = setInterval(tick, 40);
      }, 800);
    },
  };
}
