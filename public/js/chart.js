// Small dependency-free SVG line chart of observed prices for one drug.
import { LOCATIONS, COUNTRIES } from "./data.js";

export const LOC_COLORS = {
  bronx: "#ffcc4d",
  ghetto: "#ff5c5c",
  centralpark: "#5bd970",
  manhattan: "#2de2e6",
  coneyisland: "#ff3ea5",
  brooklyn: "#a98bff",
  queens: "#ff9f43",
  hoboken: "#7fdbff",
  statenisland: "#c8e66b",
  mexico: "#ff6f3c",
  colombia: "#f9f871",
  thailand: "#e056fd",
};

const W = 640, H = 260, M = { top: 14, right: 16, bottom: 30, left: 64 };

const short = (n) =>
  n >= 1e6 ? `$${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M` : n >= 1e4 ? `$${Math.round(n / 1e3)}k` : n >= 1e3 ? `$${(n / 1e3).toFixed(1)}k` : `$${Math.round(n)}`;

function niceTicks(min, max, count) {
  const span = max - min || 1;
  const step0 = span / count;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= step0);
  const ticks = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) ticks.push(v);
  return ticks;
}

/**
 * history: [{ day, loc, prices }], drug: { id, min, max }
 * opts: { day, avgCost }
 * Returns an SVG string.
 */
export function priceChart(history, drug, { day, avgCost = 0 }) {
  const pts = history
    .filter((h) => h.prices[drug.id] !== undefined)
    .map((h) => ({ day: h.day, loc: h.loc, price: h.prices[drug.id] }));

  const x0 = 1, x1 = Math.max(day, 2);
  const values = [drug.min, drug.max, ...pts.map((p) => p.price), ...(avgCost ? [avgCost] : [])];
  let y0 = Math.min(...values), y1 = Math.max(...values);
  const pad = (y1 - y0) * 0.08;
  y0 = Math.max(0, y0 - pad); y1 += pad;

  const sx = (d) => M.left + ((d - x0) / (x1 - x0)) * (W - M.left - M.right);
  const sy = (v) => H - M.bottom - ((v - y0) / (y1 - y0)) * (H - M.top - M.bottom);

  const parts = [];
  // normal price range band
  parts.push(`<rect class="band" x="${M.left}" width="${W - M.left - M.right}" y="${sy(drug.max)}" height="${sy(drug.min) - sy(drug.max)}"><title>Normal range ${short(drug.min)} – ${short(drug.max)}</title></rect>`);

  for (const t of niceTicks(y0, y1, 4)) {
    parts.push(`<line class="grid" x1="${M.left}" x2="${W - M.right}" y1="${sy(t)}" y2="${sy(t)}"/>`);
    parts.push(`<text class="tick" x="${M.left - 8}" y="${sy(t) + 4}" text-anchor="end">${short(t)}</text>`);
  }
  for (const t of niceTicks(x0, x1, Math.min(8, x1 - x0)).filter((t) => Number.isInteger(t))) {
    parts.push(`<text class="tick" x="${sx(t)}" y="${H - 10}" text-anchor="middle">${t}</text>`);
  }
  parts.push(`<text class="axis" x="${W - M.right}" y="${H - 10}" text-anchor="end" dy="-14">day</text>`);

  if (avgCost) {
    parts.push(`<line class="avg" x1="${M.left}" x2="${W - M.right}" y1="${sy(avgCost)}" y2="${sy(avgCost)}"/>`);
    parts.push(`<text class="avg-label" x="${W - M.right - 4}" y="${sy(avgCost) - 5}" text-anchor="end">you paid ${short(avgCost)}</text>`);
  }

  if (pts.length > 1) {
    parts.push(`<polyline class="line" points="${pts.map((p) => `${sx(p.day)},${sy(p.price)}`).join(" ")}"/>`);
  }
  const names = Object.fromEntries([...LOCATIONS, ...COUNTRIES].map((l) => [l.id, l.name]));
  pts.forEach((p, i) => {
    const last = i === pts.length - 1 && p.day === day;
    parts.push(`<circle cx="${sx(p.day)}" cy="${sy(p.price)}" r="${last ? 6 : 4.5}" fill="${LOC_COLORS[p.loc]}" class="${last ? "now" : ""}"><title>Day ${p.day} · ${names[p.loc]} · $${p.price.toLocaleString("en-US")}</title></circle>`);
  });

  const empty = pts.length === 0 ? `<text class="empty" x="${W / 2}" y="${H / 2}" text-anchor="middle">No prices seen yet</text>` : "";
  return `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${drug.name} price history">${parts.join("")}${empty}</svg>`;
}
