import { FOODS as BASE_FOODS, SHELVES as BASE_SHELVES } from "./data/foods.js";
import { MORE_FOODS, ALIASES } from "./data/more-foods.js";
import { RECIPES as BASE_RECIPES, STARTER } from "./data/recipes.js";
import { parseRecipe, PORTIONS, portionGrams, matchFood, canonicalLink, isYouTube } from "./reel.js";
import { extract, videoMedia } from "./extract.js";
import { initSync } from "./sync.js";
import { DISHES, guessDish } from "./data/dishes.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const pad = (n) => String(n).padStart(2, "0");
const isoDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);
const SHELVES = [...BASE_SHELVES, "Other"];
const FOODS = { ...BASE_FOODS, ...MORE_FOODS };
for (const [id, names] of Object.entries(ALIASES)) if (FOODS[id]) FOODS[id].aka = [...(FOODS[id].aka || []), ...names];
let RECIPES = [...BASE_RECIPES];
let R = {};

// ---------- state (this browser only) ----------
const KEY = "kadala.v1";
const fresh = () => ({ pantry: {}, shop: [], plan: {}, targets: { kcal: 1700, protein: 75 }, plate: [], custom: {}, mine: [] });
let S = (() => { try { return { ...fresh(), ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return fresh(); } })();
let afterSave = null; // set by sync.js when signed in
const save = () => { S.updated = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* private mode */ } afterSave?.(S); };
// Your own ingredients and reel recipes join the built-in ones.
function mergeMine() {
  for (const [id, f] of Object.entries(S.custom || {})) FOODS[id] = { cat: "Other", unit: "g", k: 0, p: 0, c: 0, f: 0, fb: 0, custom: true, ...f };
  RECIPES = [...BASE_RECIPES, ...(S.mine || [])];
  R = Object.fromEntries(RECIPES.map((r) => [r.id, r]));
}
mergeMine();
const matches = (f, q) => f.name.toLowerCase().includes(q) || (f.aka || []).some((a) => a.includes(q));
const toast = (msg) => { const t = $("toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("on"), 2200); };

const has = (id) => FOODS[id]?.basic || !!S.pantry[id];
const today = new Date();
const todayIso = isoDay(today);

// ---------- nutrition ----------
function nutrition(items) {
  const t = { k: 0, p: 0, c: 0, f: 0, fb: 0, veg: 0 };
  for (const [id, g] of items) {
    const f = FOODS[id]; if (!f || !g) continue;
    const m = g / 100;
    t.k += f.k * m; t.p += f.p * m; t.c += f.c * m; t.f += f.f * m; t.fb += f.fb * m;
    if (f.veg) t.veg += g;
  }
  return t;
}
const recipeItems = (r, serves = 1) => r.ing.map(([id, g]) => [id, g * serves]);

// A plain-language score out of 100 for one meal.
function health(n, snack = false) {
  const why = [];
  let s = 0;
  const pGoal = snack ? 8 : 20, fGoal = snack ? 3 : 7, vGoal = snack ? 80 : 150;
  s += Math.min(n.p / pGoal, 1) * 30;
  if (n.p >= pGoal) why.push([1, `${Math.round(n.p)} g protein keeps you full`]);
  else why.push([0, `Only ${Math.round(n.p)} g protein: add an egg, paneer, dal or curd`]);
  s += Math.min(n.fb / fGoal, 1) * 25;
  if (n.fb >= fGoal) why.push([1, `${Math.round(n.fb)} g fibre`]);
  else if (n.fb < fGoal / 2) why.push([0, "Low in fibre: add vegetables, fruit or pulses"]);
  s += Math.min(n.veg / vGoal, 1) * 20;
  if (n.veg >= vGoal) why.push([1, `${Math.round(n.veg)} g of vegetables and fruit`]);
  const [lo, hi] = snack ? [80, 300] : [250, 650];
  if (n.k >= lo && n.k <= hi) { s += 15; why.push([1, `${Math.round(n.k)} kcal is a sensible ${snack ? "snack" : "meal"}`]); }
  else if (n.k < lo) { s += 9; why.push([0, `Light at ${Math.round(n.k)} kcal: you may be hungry soon`]); }
  else { s += Math.max(0, 15 - (n.k - hi) / 30); why.push([0, `Heavy at ${Math.round(n.k)} kcal: smaller portion of rice, bread or oil`]); }
  const fatPct = n.k ? (n.f * 9) / n.k * 100 : 0;
  if (fatPct <= 35) s += 10; else if (fatPct <= 45) s += 5; else why.push([0, `${Math.round(fatPct)}% of energy from fat: go easier on oil, coconut or cheese`]);
  s = Math.round(s);
  const label = s >= 75 ? "Great everyday food" : s >= 55 ? "Good choice" : s >= 40 ? "Fine sometimes" : "More of a treat";
  return { s, label, why, fatPct };
}

function nutCard(n, snack) {
  const h = health(n, snack);
  const kc = (n.p * 4) + (n.c * 4) + (n.f * 9) || 1;
  return `<div class="nut">
    <div class="verdict"><div class="score ${h.s >= 60 ? "" : h.s >= 40 ? "mid" : "low"}">${h.s}</div>
      <div><b>${h.label}</b><small>Health score out of 100 · per serving</small></div></div>
    <div class="macros">
      <div><b>${Math.round(n.k)}</b><small>kcal</small></div>
      <div><b>${Math.round(n.p)}g</b><small>protein</small></div>
      <div><b>${Math.round(n.fb)}g</b><small>fibre</small></div>
      <div><b>${Math.round(n.c)}g</b><small>carbs</small></div>
    </div>
    <div class="split" aria-hidden="true"><i style="width:${n.p * 4 / kc * 100}%"></i><i style="width:${n.c * 4 / kc * 100}%"></i><i style="width:${n.f * 9 / kc * 100}%"></i></div>
    <div class="legend"><span style="--c:var(--leaf)">protein ${Math.round(n.p * 4 / kc * 100)}%</span><span style="--c:var(--turmeric)">carbs ${Math.round(n.c * 4 / kc * 100)}%</span><span style="--c:var(--chilli)">fat ${Math.round(n.f * 9 / kc * 100)}% (${Math.round(n.f)} g)</span></div>
    <ul class="why">${h.why.map(([ok, t]) => `<li class="${ok ? "" : "minus"}">${esc(t)}</li>`).join("")}</ul>
  </div>`;
}

function matchOf(r) {
  const need = r.ing.filter(([id]) => !FOODS[id]?.basic);
  const got = need.filter(([id]) => has(id));
  return { pct: need.length ? Math.round(got.length / need.length * 100) : 100, missing: need.filter(([id]) => !has(id)).map(([id]) => id) };
}
const dietOf = (r) => r.ing.some(([id]) => FOODS[id]?.nonveg) ? "nonveg" : "veg";

// ---------- routing ----------
const VIEWS = ["today", "kitchen", "cook", "plan", "shop", "check", "reel"];
function route() {
  const h = location.hash.slice(1);
  const view = h.startsWith("r-") && R[h.slice(2)] ? "recipe" : VIEWS.includes(h) ? h : "today";
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("on", v.id === "v-" + view));
  document.querySelectorAll(".nav a").forEach((a) => a.getAttribute("href") === "#" + (view === "recipe" ? "cook" : view) ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  ({ today: renderToday, kitchen: renderKitchen, cook: renderCook, plan: renderPlan, shop: renderShop, check: renderCheck, reel: renderReel, recipe: () => renderRecipe(h.slice(2)) })[view]();
  if (!h.startsWith("r-")) scrollTo(0, 0);
}
addEventListener("hashchange", route);

// ---------- today ----------
const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];
const MEALS = ["breakfast", "lunch", "snack", "dinner"];
const dayKey = (d) => DAYS[(d.getDay() + 6) % 7];

function renderToday() {
  const hr = today.getHours();
  const [greet, title] = hr < 11 ? ["Good morning", "What's for <em>breakfast</em>?"] : hr < 16 ? ["Good afternoon", "What's for <em>lunch</em>?"] : ["Good evening", "What's for <em>dinner</em>?"];
  $("greet").textContent = greet;
  $("hero-title").innerHTML = title;
  const n = Object.keys(S.pantry).length;
  const ready = RECIPES.filter((r) => matchOf(r).pct === 100).length;
  $("hero-lede").textContent = n
    ? `${n} things in your kitchen. You can cook ${ready} recipe${ready === 1 ? "" : "s"} right now without buying anything.`
    : "Tell Kadala what's in your kitchen and it'll tell you what you can cook, how good it is for you, and what to buy next.";

  const meal = hr < 11 ? "breakfast" : hr < 16 ? "lunch" : "dinner";
  const top = RECIPES.filter((r) => r.meal.includes(meal)).map((r) => ({ r, m: matchOf(r) })).sort((a, b) => b.m.pct - a.m.pct).slice(0, 4);
  $("today-cook").innerHTML = n ? top.map(({ r, m }) => `<a class="mini" href="#r-${r.id}"><span><b>${esc(r.name)}</b><small>${m.pct === 100 ? "You have everything" : `Missing ${m.missing.map((id) => FOODS[id].name.toLowerCase()).join(", ")}`}</small></span><span class="match">${m.pct}%</span></a>`).join("")
    : `<p class="empty">Add what's in your kitchen first.</p>`;

  const dk = dayKey(today);
  const rows = MEALS.map((m) => [m, R[S.plan[`${dk}-${m}`]]]);
  const tot = nutrition(rows.flatMap(([, r]) => r ? recipeItems(r) : []));
  $("today-plan").innerHTML = rows.some(([, r]) => r)
    ? rows.map(([m, r]) => `<div class="mini"><span><small>${m}</small><b>${r ? `<a href="#r-${r.id}">${esc(r.name)}</a>` : "—"}</b></span></div>`).join("") + totalsBars(tot)
    : `<p class="empty">Nothing planned for today. <a href="#plan">Plan the week</a>.</p>`;

  const soon = Object.entries(S.pantry).map(([id, v]) => ({ id, left: FOODS[id]?.keeps ? FOODS[id].keeps - daysBetween(v.added, todayIso) : null })).filter((x) => x.left !== null && x.left <= 2).sort((a, b) => a.left - b.left);
  $("today-soon").innerHTML = soon.length ? soon.map(({ id, left }) => {
    const use = RECIPES.find((r) => r.ing.some(([i]) => i === id) && matchOf(r).pct >= 75);
    return `<div class="mini"><span><b>${esc(FOODS[id].name)}</b><small>${use ? `Try: <a href="#r-${use.id}">${esc(use.name)}</a>` : "Use it or freeze it"}</small></span><span class="tag ${left < 0 ? "warn" : "gold"}">${left < 0 ? "past its best" : left === 0 ? "today" : `${left} day${left > 1 ? "s" : ""}`}</span></div>`;
  }).join("") : `<p class="empty">Nothing about to go off.</p>`;
}

function totalsBars(t) {
  const kp = Math.min(t.k / S.targets.kcal * 100, 100), pp = Math.min(t.p / S.targets.protein * 100, 100);
  return `<div class="totals" style="margin-top:12px">
    <div>${Math.round(t.k)} / ${S.targets.kcal} kcal<div class="meter"><i class="${t.k > S.targets.kcal * 1.08 ? "over" : ""}" style="width:${kp}%"></i></div></div>
    <div>${Math.round(t.p)} / ${S.targets.protein} g protein<div class="meter"><i style="width:${pp}%"></i></div></div>
  </div>`;
}

// ---------- kitchen ----------
function renderKitchen() {
  const q = $("pantry-q").value.trim().toLowerCase();
  $("shelves").innerHTML = SHELVES.map((shelf) => {
    const items = Object.entries(FOODS).filter(([, f]) => f.cat === shelf && (!q || matches(f, q)));
    if (!items.length) return "";
    return `<div class="shelf"><h3>${shelf}</h3><div class="chips">${items.map(([id, f]) => {
      const on = !!S.pantry[id] || f.basic;
      let days = "";
      if (S.pantry[id] && f.keeps) {
        const left = f.keeps - daysBetween(S.pantry[id].added, todayIso);
        days = `<span class="days ${left < 0 ? "gone" : left <= 2 ? "soon" : ""}">${left < 0 ? "old" : left + "d"}</span>`;
      }
      return `<button class="chip" data-food="${id}" aria-pressed="${on}" ${f.basic ? 'title="Assumed to be in every kitchen"' : ""}>${esc(f.name)}${days}</button>`;
    }).join("")}</div></div>`;
  }).join("") || `<div class="empty">No “${esc(q)}” yet. <button class="btn small" id="add-custom">Add “${esc(q)}” as my own ingredient</button><br><small>It'll count for recipes and the shopping list; nutrition is unknown, so it counts as zero.</small></div>`;
  $("add-custom")?.addEventListener("click", () => {
    const name = $("pantry-q").value.trim(); if (!name) return;
    const id = "my-" + name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    S.custom[id] = { name: name[0].toUpperCase() + name.slice(1), cat: "Other" };
    S.pantry[id] = { added: todayIso };
    mergeMine(); save(); $("pantry-q").value = ""; renderKitchen(); toast(`Added ${name} to your kitchen`);
  });
}
$("pantry-q").addEventListener("input", renderKitchen);
$("shelves").addEventListener("click", (e) => {
  const b = e.target.closest("[data-food]"); if (!b) return;
  const id = b.dataset.food;
  if (FOODS[id].basic) return toast("The spice box is always assumed to be there");
  S.pantry[id] ? delete S.pantry[id] : (S.pantry[id] = { added: todayIso });
  save(); renderKitchen();
});
$("starter").addEventListener("click", () => { STARTER.forEach((id) => S.pantry[id] ||= { added: todayIso }); save(); renderKitchen(); toast("Added the two-week basket"); });
$("clear-pantry").addEventListener("click", (e) => {
  const b = e.currentTarget;
  if (!b.dataset.armed) { b.dataset.armed = 1; b.textContent = "Sure? Tap again"; setTimeout(() => { delete b.dataset.armed; b.textContent = "Empty it"; }, 2500); return; }
  S.pantry = {}; save(); renderKitchen(); b.textContent = "Empty it"; delete b.dataset.armed;
});

// ---------- cook ----------
const F = { meal: "all", diet: "all" };
$("filters").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  const key = b.dataset.meal ? "meal" : "diet";
  F[key] = b.dataset[key];
  b.parentElement.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
  renderCook();
});
["f-pack", "f-kerala", "f-protein"].forEach((id) => $(id).addEventListener("change", renderCook));

function renderCook() {
  const list = RECIPES
    .filter((r) => F.meal === "all" || r.meal.includes(F.meal))
    .filter((r) => F.diet === "all" || dietOf(r) === F.diet)
    .filter((r) => !$("f-pack").checked || r.pack)
    .filter((r) => !$("f-kerala").checked || r.kerala)
    .map((r) => ({ r, m: matchOf(r), n: nutrition(recipeItems(r)) }))
    .filter(({ n }) => !$("f-protein").checked || n.p >= 20)
    .sort((a, b) => b.m.pct - a.m.pct || health(b.n).s - health(a.n).s);
  $("cards").innerHTML = list.length ? list.map(({ r, m, n }) => {
    const h = health(n, r.meal.includes("snack") && r.meal.length === 1);
    return `<a class="card" href="#r-${r.id}">
      <div class="have-bar"><div class="meter"><i style="width:${m.pct}%"></i></div><span class="match">${m.pct === 100 ? "you have it all" : `${m.pct}% in kitchen`}</span></div>
      <h3>${esc(r.name)}</h3><p>${esc(r.blurb)}</p>
      <div class="facts"><span><b>${Math.round(n.k)}</b> kcal</span><span><b>${Math.round(n.p)}g</b> protein</span><span><b>${r.time}</b> min</span><span>score <b>${h.s}</b></span></div>
      <div class="tags">${r.meal.map((x) => `<span class="tag">${x}</span>`).join("")}${r.mine ? '<span class="tag gold">my recipe</span>' : ""}${r.kerala ? '<span class="tag gold">Kerala</span>' : ""}${r.pack ? '<span class="tag">packs well</span>' : ""}</div>
    </a>`;
  }).join("") : `<p class="empty">Nothing matches those filters.</p>`;
}

// ---------- recipe ----------
let serves = 1;
function renderRecipe(id) {
  const r = R[id];
  const m = matchOf(r);
  const n = nutrition(recipeItems(r));
  const snack = r.meal.length === 1 && r.meal[0] === "snack";
  const opts = DAYS.flatMap((d) => MEALS.map((ml) => `<option value="${d}-${ml}">${d[0].toUpperCase() + d.slice(1)} · ${ml}</option>`)).join("");
  const def = `${dayKey(today)}-${r.meal.includes("dinner") ? "dinner" : r.meal[0]}`;
  $("recipe").innerHTML = `
    <div class="r-top">
      <div>
        <p class="kicker">${r.meal.join(" · ")} · ${r.time} min</p>
        <h1>${esc(r.name)}</h1>
        <p class="lede">${esc(r.blurb)}</p>
        ${r.link ? `<p><a class="btn ghost small" href="${esc(r.link)}" target="_blank" rel="noopener">Watch the reel ↗</a></p>` : ""}
        <div class="r-meta">${r.mine ? '<span class="tag gold">my recipe</span>' : ""}${r.kerala ? '<span class="tag gold">Kerala</span>' : ""}${r.pack ? '<span class="tag">packs for office</span>' : ""}<span class="tag">${dietOf(r) === "veg" ? "veg + egg" : "chicken / fish"}</span><span class="tag ${m.pct === 100 ? "" : "warn"}">${m.pct === 100 ? "you have everything" : `missing ${m.missing.length}`}</span></div>
        <div class="r-actions">
          <select id="plan-slot" aria-label="Add to plan">${opts}</select>
          <button class="btn" id="add-plan">Add to plan</button>
          <button class="btn ghost" id="cook-mode">Cook mode</button>
          ${r.mine ? `<button class="btn ghost" id="del-mine">Delete</button>` : ""}
          ${m.missing.length ? `<button class="btn warm" id="add-missing">Add ${m.missing.length} missing to list</button>` : ""}
        </div>
      </div>
      <div>${nutCard(n, snack)}</div>
    </div>
    <div class="r-cols">
      <div>
        <h2>Ingredients</h2>
        <div class="serves"><button id="s-minus" aria-label="Fewer servings">−</button><span id="s-n"></span><button id="s-plus" aria-label="More servings">+</button></div>
        <ul class="ings" id="ings"></ul>
      </div>
      <div><h2>Method</h2><ol class="steps">${r.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol></div>
    </div>`;
  $("plan-slot").value = def;
  const drawIngs = () => {
    $("s-n").textContent = `${serves} serving${serves > 1 ? "s" : ""}`;
    $("ings").innerHTML = r.ing.map(([fid, g, say]) => {
      const f = FOODS[fid], ok = has(fid);
      const amt = serves === 1 ? say : g ? `${Math.round(g * serves)} ${f.unit === "ml" ? "ml" : "g"}` : say;
      return `<li><span class="have ${ok ? "yes" : ""}" title="${ok ? "In your kitchen" : "Not in your kitchen"}">${ok ? "✓" : ""}</span><span>${esc(f.name)}</span><span class="amt">${esc(amt)}</span></li>`;
    }).join("");
  };
  serves = 1; drawIngs();
  $("s-minus").onclick = () => { serves = Math.max(1, serves - 1); drawIngs(); };
  $("s-plus").onclick = () => { serves = Math.min(8, serves + 1); drawIngs(); };
  $("add-plan").onclick = () => { S.plan[$("plan-slot").value] = r.id; save(); toast("Added to your week"); };
  $("cook-mode").onclick = () => cookMode(r, serves);
  if ($("del-mine")) $("del-mine").onclick = (e) => {
    if (!e.currentTarget.dataset.armed) { e.currentTarget.dataset.armed = 1; e.currentTarget.textContent = "Sure? Tap again"; return; }
    S.mine = S.mine.filter((x) => x.id !== r.id); for (const k in S.plan) if (S.plan[k] === r.id) delete S.plan[k];
    mergeMine(); save(); location.hash = "#cook"; toast("Deleted");
  };
  if ($("add-missing")) $("add-missing").onclick = () => { m.missing.forEach((fid) => addShop(fid, r.name)); save(); toast("Added to the shopping list"); };
  scrollTo(0, 0);
}

// ---------- plan ----------
function renderPlan() {
  $("t-kcal").value = S.targets.kcal; $("t-protein").value = S.targets.protein;
  const start = new Date(today); start.setDate(today.getDate() - ((today.getDay() + 6) % 7));
  $("week").innerHTML = DAYS.map((d, i) => {
    const date = new Date(start); date.setDate(start.getDate() + i);
    const picks = MEALS.map((m) => R[S.plan[`${d}-${m}`]]);
    const tot = nutrition(picks.flatMap((r) => r ? recipeItems(r) : []));
    return `<div class="day ${isoDay(date) === todayIso ? "today" : ""}">
      <h3>${d[0].toUpperCase() + d.slice(1)}<small>${date.getDate()} ${date.toLocaleString("en", { month: "short" })}</small></h3>
      <div class="slots">${MEALS.map((m, j) => `<label class="slot">${m}
        <select data-slot="${d}-${m}"><option value="">—</option>${RECIPES.filter((r) => r.meal.includes(m)).map((r) => `<option value="${r.id}" ${picks[j]?.id === r.id ? "selected" : ""}>${esc(r.name)}</option>`).join("")}</select>
        ${picks[j] ? `<a href="#r-${picks[j].id}">open</a>` : ""}</label>`).join("")}</div>
      ${totalsBars(tot)}
    </div>`;
  }).join("");
}
$("week").addEventListener("change", (e) => {
  const s = e.target.dataset.slot; if (!s) return;
  e.target.value ? (S.plan[s] = e.target.value) : delete S.plan[s];
  save(); renderPlan();
});
$("t-kcal").addEventListener("change", (e) => { S.targets.kcal = Math.max(1000, Math.min(4000, +e.target.value || 1700)); save(); renderPlan(); });
$("t-protein").addEventListener("change", (e) => { S.targets.protein = Math.max(20, Math.min(250, +e.target.value || 75)); save(); renderPlan(); });

// ---------- shop ----------
function addShop(id, why) {
  const ex = S.shop.find((x) => x.id === id && !x.done);
  if (ex) { if (why && !ex.for.includes(why)) ex.for.push(why); return; }
  S.shop.push({ id, name: FOODS[id]?.name || id, for: why ? [why] : [], done: false });
}
function planNeeds() {
  const need = {};
  for (const rid of Object.values(S.plan)) {
    const r = R[rid]; if (!r) continue;
    for (const [id, g] of r.ing) {
      if (FOODS[id].basic || has(id)) continue;
      (need[id] ||= { g: 0, for: new Set() }).g += g; need[id].for.add(r.name);
    }
  }
  return need;
}
function qtyLabel(id, g) {
  const f = FOODS[id];
  if (!f || !g) return "";
  if (f.each) { const n = Math.ceil(g / f.each); return `${n} ${f.unit}${n > 1 && !/s$/.test(f.unit) ? "s" : ""}`; }
  return g >= 1000 ? `${(g / 1000).toFixed(1)} ${f.unit === "ml" ? "L" : "kg"}` : `${Math.ceil(g / 50) * 50} ${f.unit === "ml" ? "ml" : "g"}`;
}
function renderShop() {
  const need = planNeeds();
  const auto = Object.entries(need).filter(([id]) => !S.shop.some((x) => x.id === id));
  const rows = [
    ...auto.map(([id, v]) => ({ id, name: FOODS[id].name, for: [...v.for], g: v.g, auto: true, done: false })),
    ...S.shop.map((x, i) => ({ ...x, i, g: need[x.id]?.g })),
  ];
  const groups = {};
  rows.forEach((r) => (groups[FOODS[r.id]?.cat || "Other"] ||= []).push(r));
  $("shop-list").innerHTML = rows.length ? [...SHELVES, "Other"].filter((s) => groups[s]).map((s) => `<div class="shop-group"><h3>${s}</h3>${groups[s].map((r) => `
    <div class="item ${r.done ? "done" : ""}">
      <input type="checkbox" ${r.done ? "checked" : ""} data-tick="${r.auto ? "a:" + r.id : "i:" + r.i}" aria-label="Bought ${esc(r.name)}">
      <span><span class="nm">${esc(r.name)}</span>${r.for?.length ? `<span class="for">for ${esc(r.for.slice(0, 3).join(", "))}${r.for.length > 3 ? "…" : ""}</span>` : ""}</span>
      <span class="q">${qtyLabel(r.id, r.g)}</span>
      ${r.auto ? "<span></span>" : `<button class="x" data-del="${r.i}" aria-label="Remove">×</button>`}
    </div>`).join("")}</div>`).join("")
    : `<p class="empty">Nothing to buy. Plan some meals, or add items above.</p>`;
}
$("shop-list").addEventListener("change", (e) => {
  const t = e.target.dataset.tick; if (!t) return;
  const [kind, v] = t.split(":");
  if (kind === "a") { S.shop.push({ id: v, name: FOODS[v].name, for: [], done: true }); if (FOODS[v]) S.pantry[v] = { added: todayIso }; }
  else { const it = S.shop[+v]; it.done = e.target.checked; if (FOODS[it.id]) it.done ? (S.pantry[it.id] = { added: todayIso }) : delete S.pantry[it.id]; }
  save(); renderShop();
});
$("shop-list").addEventListener("click", (e) => { const d = e.target.closest("[data-del]"); if (!d) return; S.shop.splice(+d.dataset.del, 1); save(); renderShop(); });
$("add-shop").addEventListener("submit", (e) => {
  e.preventDefault();
  const v = $("shop-new").value.trim(); if (!v) return;
  const id = Object.keys(FOODS).find((k) => FOODS[k].name.toLowerCase() === v.toLowerCase());
  if (id) addShop(id); else S.shop.push({ id: v, name: v, for: [], done: false });
  $("shop-new").value = ""; save(); renderShop();
});
$("clear-bought").addEventListener("click", () => { S.shop = S.shop.filter((x) => !x.done); save(); renderShop(); });
$("copy-list").addEventListener("click", async () => {
  const need = planNeeds();
  const lines = [...Object.keys(need).filter((id) => !S.shop.some((x) => x.id === id)).map((id) => `${FOODS[id].name} ${qtyLabel(id, need[id].g)}`), ...S.shop.filter((x) => !x.done).map((x) => x.name)];
  try { await navigator.clipboard.writeText("Shopping list\n" + lines.map((l) => "• " + l.trim()).join("\n")); toast("Copied: paste it into WhatsApp"); }
  catch { toast("Couldn't copy on this browser"); }
});
$("food-names").innerHTML = Object.values(FOODS).filter((f) => !f.basic).map((f) => `<option value="${esc(f.name)}">`).join("");

// ---------- check a plate ----------
const foodByName = () => Object.fromEntries(Object.entries(FOODS).filter(([, f]) => f.cat !== "Spice box").flatMap(([id, f]) => [[f.name.toLowerCase(), id], ...(f.aka || []).map((a) => [a, id])]));
function fillPlateNames() {
  $("plate-names").innerHTML = Object.values(FOODS).filter((f) => f.cat !== "Spice box").map((f) => `<option value="${esc(f.name)}">`).join("");
}
function plateFood() { return foodByName()[$("plate-search").value.trim().toLowerCase()]; }
function updatePortions() {
  const id = plateFood(), f = FOODS[id];
  const opts = PORTIONS.filter((p) => p.id !== "each" || f?.each);
  const prev = $("plate-unit").value;
  $("plate-unit").innerHTML = opts.map((p) => `<option value="${p.id}">${p.id === "each" && f ? esc(f.unit) : p.label}</option>`).join("");
  if (f) $("plate-unit").value = opts.some((o) => o.id === prev) ? prev : f.each ? "each" : /Protein/.test(f.cat) ? "palm" : /grains|Dairy/.test(f.cat) ? "katori" : "handful";
  updateHint();
}
function updateHint() {
  const id = plateFood(), f = FOODS[id];
  if (!f) { $("plate-hint").textContent = "Search for a food, then choose an everyday amount — no weighing needed."; return; }
  const unit = $("plate-unit").value, n = +$("plate-n").value || 1;
  const g = unit === "g" ? n : portionGrams(f, unit, n);
  const p = PORTIONS.find((x) => x.id === unit);
  $("plate-hint").innerHTML = `≈ <b>${g} ${f.unit === "ml" ? "ml" : "g"}</b> of ${esc(f.name.toLowerCase())} · ${Math.round(f.k * g / 100)} kcal, ${Math.round(f.p * g / 100)} g protein<br><span>${esc(p?.hint || "")}</span>`;
}
$("plate-search").addEventListener("input", updatePortions);
$("plate-unit").addEventListener("change", updateHint);
$("plate-n").addEventListener("input", updateHint);
function renderCheck() {
  fillPlateNames(); updatePortions();
  $("plate-items").innerHTML = S.plate.length ? S.plate.map(([id, g, label], i) => FOODS[id] ? `<div class="pitem"><span>${esc(FOODS[id].name)}<small>${label ? esc(label) + " · " : ""}${Math.round(FOODS[id].k * g / 100)} kcal · ${Math.round(FOODS[id].p * g / 100)} g protein</small></span><input type="number" min="1" max="3000" value="${g}" data-pg="${i}" aria-label="Grams of ${esc(FOODS[id].name)}" title="grams"><button class="x" data-pdel="${i}" aria-label="Remove">×</button></div>` : "").join("")
    : `<p class="empty">Add what's on your plate. Choose “palm-sized piece”, “katori”, “cup” or “piece” and Kadala works out the grams.</p>`;
  $("plate-result").innerHTML = S.plate.length ? nutCard(nutrition(S.plate), false) : `<p class="empty">Your verdict appears here.</p>`;
}
$("add-plate").addEventListener("submit", (e) => {
  e.preventDefault();
  const id = plateFood(); if (!id) return toast("Pick a food from the list");
  const unit = $("plate-unit").value, n = +$("plate-n").value || 1, f = FOODS[id];
  const g = Math.max(1, unit === "g" ? n : portionGrams(f, unit, n));
  const label = unit === "g" ? "" : `${n} ${unit === "each" ? f.unit : PORTIONS.find((p) => p.id === unit).label}`;
  S.plate.push([id, g, label]); save(); $("plate-search").value = ""; $("plate-n").value = 1; renderCheck();
});
$("plate-items").addEventListener("change", (e) => { const i = e.target.dataset.pg; if (i === undefined) return; S.plate[+i][1] = Math.max(1, +e.target.value || 1); S.plate[+i][2] = ""; save(); renderCheck(); });
$("plate-items").addEventListener("click", (e) => { const d = e.target.closest("[data-pdel]"); if (!d) return; S.plate.splice(+d.dataset.pdel, 1); save(); renderCheck(); });

// ---------- cook mode: big steps, tick-off ingredients, screen stays on ----------
async function cookMode(r, sv) {
  let step = 0, lock = null;
  const box = document.createElement("div");
  box.className = "cook"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Cook mode");
  const amt = ([fid, g, say]) => sv === 1 ? say : g ? `${Math.round(g * sv)} ${FOODS[fid]?.unit === "ml" ? "ml" : "g"}` : say;
  const getLock = async () => { try { lock = await navigator.wakeLock?.request("screen"); } catch { lock = null; } };
  const draw = () => {
    box.innerHTML = `
      <div class="cook-top"><span class="kicker">${esc(r.name)} · ${sv} serving${sv > 1 ? "s" : ""}</span><button class="btn ghost small" data-c="x">Close ✕</button></div>
      <div class="cook-body">
        <aside><h3>Ingredients</h3><ul class="cook-ings">${r.ing.map((it, i) => `<li><label><input type="checkbox" data-ci="${i}"> <span>${esc(FOODS[it[0]]?.name || it[0])}</span> <b>${esc(amt(it))}</b></label></li>`).join("")}</ul></aside>
        <section>
          <p class="kicker">Step ${step + 1} of ${r.steps.length}</p>
          <p class="cook-step">${esc(r.steps[step] || "")}</p>
          <div class="cook-nav"><button class="btn ghost" data-c="prev" ${step === 0 ? "disabled" : ""}>← Back</button>
          <button class="btn" data-c="next">${step === r.steps.length - 1 ? "Done 🎉" : "Next →"}</button></div>
          <p class="fine">${lock ? "Screen stays on while this is open." : ""} Tap the step or press → to move on.</p>
        </section>
      </div>`;
  };
  const ticked = new Set();
  const close = () => { lock?.release?.().catch?.(() => {}); box.remove(); document.removeEventListener("keydown", key); document.removeEventListener("visibilitychange", vis); };
  const move = (d) => { if (step + d >= r.steps.length) { toast("Enjoy your food"); return close(); } step = Math.max(0, step + d); draw(); restore(); };
  const restore = () => box.querySelectorAll("[data-ci]").forEach((el) => { el.checked = ticked.has(+el.dataset.ci); });
  const key = (e) => { if (e.key === "Escape") close(); else if (e.key === "ArrowRight" || e.key === " ") { e.preventDefault(); move(1); } else if (e.key === "ArrowLeft") move(-1); };
  const vis = () => { if (document.visibilityState === "visible" && box.isConnected) getLock().then(draw).then(restore); };
  box.addEventListener("click", (e) => {
    const c = e.target.closest("[data-c]")?.dataset.c;
    if (c === "x") close(); else if (c === "next") move(1); else if (c === "prev") move(-1);
    else if (e.target.classList.contains("cook-step")) move(1);
  });
  box.addEventListener("change", (e) => { if (e.target.dataset.ci) { const i = +e.target.dataset.ci; e.target.checked ? ticked.add(i) : ticked.delete(i); } });
  document.body.append(box);
  document.addEventListener("keydown", key);
  document.addEventListener("visibilitychange", vis);
  await getLock(); draw();
}

// ---------- from a reel ----------
let draft = null;
const QUICK = ["onion", "tomato", "garlic", "ginger", "chilli", "oil", "coconutoil", "curd", "egg", "chicken", "paneer", "rice", "coriander", "lemon"];
const allByName = () => Object.fromEntries(Object.entries(FOODS).flatMap(([id, f]) => [[f.name.toLowerCase(), id], ...(f.aka || []).map((a) => [a.toLowerCase(), id])]));
const urlOk = (u) => /^https:\/\/\S+$/.test(u) ? u : "";
const fromDish = (dish) => ({ title: dish.name.replace(/\s*\(.*?\)/, "").split(" / ")[0], ing: dish.ing.map(([id, g]) => ({ id, g, guessed: false })), steps: [...dish.steps], meal: dish.meal, serves: dish.serves, dish: dish.name });
function startDraft(d) {
  draft = { title: "", ing: [], steps: [], meal: "dinner", serves: 1, ...d, url: urlOk($("reel-url").value.trim()) };
  renderReel();
  if (innerWidth < 900) $("reel-out").scrollIntoView({ behavior: "smooth", block: "start" });
}
function renderReel() {
  const u = urlOk($("reel-url").value.trim());
  $("reel-open").hidden = !u; if (u) $("reel-open").href = u;
  if (!draft) { $("reel-out").innerHTML = `<p class="empty">The recipe appears here. Fastest way: type the dish name in step 2 and press Start.</p>`; return; }
  const n = nutrition(draft.ing.map((x) => [x.id, x.g / (draft.serves || 1)]));
  const quick = QUICK.filter((id) => FOODS[id] && !draft.ing.some((x) => x.id === id));
  $("reel-out").innerHTML = `
    ${draft.ai ? `<p class="from-dish">Read from the video. Amounts marked <b>guessed</b> weren't said, so check them. Anything Kadala didn't know was added as your own ingredient.</p>` : ""}
    ${draft.dish ? `<p class="from-dish">Started from a typical <b>${esc(draft.dish)}</b>. Change the amounts, remove what the reel doesn't use, and add what it does.</p>` : ""}
    <div class="reel-head"><label class="field">Name<input id="d-title" value="${esc(draft.title)}" placeholder="Name this recipe"></label>
      <label class="field">Serves<input id="d-serves" type="number" min="1" max="12" value="${draft.serves || 1}"></label></div>
    <label class="field">Meal<select id="d-meal">${["breakfast", "lunch", "dinner", "snack"].map((m) => `<option ${draft.meal === m ? "selected" : ""}>${m}</option>`).join("")}</select></label>
    <h3 style="font-size:22px;margin-top:6px">Ingredients <small class="fine">(whole recipe, grams)</small></h3>
    <ul class="found">${draft.ing.map((x, i) => `<li><span>${esc(FOODS[x.id]?.name || x.id)}${x.guessed ? `<span class="guess">amount guessed: check it</span>` : ""}</span><input type="number" min="0" max="5000" value="${x.g}" data-dg="${i}" aria-label="Grams"><button class="x" data-ddel="${i}" aria-label="Remove">×</button></li>`).join("") || `<li class="fine">Nothing yet. Tap the common ones below or search.</li>`}</ul>
    <div class="row-inline"><input id="d-add" list="all-names" placeholder="Add an ingredient: search any name…" autocomplete="off"><button class="btn ghost small" id="d-add-go" type="button">Add</button></div>
    <datalist id="all-names">${Object.values(FOODS).map((f) => `<option value="${esc(f.name)}">`).join("")}</datalist>
    ${quick.length ? `<div class="chips-add">${quick.map((id) => `<button type="button" data-qadd="${id}">+ ${esc(FOODS[id].name.replace(/\s*\(.*?\)/, ""))}</button>`).join("")}</div>` : ""}
    <label class="field" style="margin-top:12px">Steps (one per line)<textarea id="d-steps" rows="5">${esc(draft.steps.join("\n"))}</textarea></label>
    <h3 style="font-size:22px;margin:6px 0">Per serving</h3>
    ${nutCard(n, draft.meal === "snack")}
    <div class="r-actions"><button class="btn" id="d-save">Save to my recipes</button></div>`;
  const addFood = (id) => { const f = FOODS[id]; if (!f) return false; draft.ing.push({ id, g: f.cat === "Spice box" ? 3 : f.each || (f.unit === "ml" ? 15 : 100) }); renderReel(); return true; };
  $("d-title").oninput = (e) => (draft.title = e.target.value);
  $("d-serves").onchange = (e) => { draft.serves = Math.max(1, +e.target.value || 1); renderReel(); };
  $("d-meal").onchange = (e) => { draft.meal = e.target.value; renderReel(); };
  $("d-steps").oninput = (e) => (draft.steps = e.target.value.split("\n").map((l) => l.trim()).filter(Boolean));
  const addTyped = () => { const id = allByName()[$("d-add").value.trim().toLowerCase()]; if (!addFood(id)) toast("Pick a name from the list"); else $("d-add").focus(); };
  $("d-add").onchange = () => { if (allByName()[$("d-add").value.trim().toLowerCase()]) addTyped(); };
  $("d-add").onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); addTyped(); } };
  $("d-add-go").onclick = addTyped;
  $("reel-out").querySelectorAll("[data-qadd]").forEach((el) => (el.onclick = () => addFood(el.dataset.qadd)));
  $("reel-out").querySelectorAll("[data-dg]").forEach((el) => (el.onchange = () => { draft.ing[+el.dataset.dg].g = Math.max(0, +el.value || 0); draft.ing[+el.dataset.dg].guessed = false; renderReel(); }));
  $("reel-out").querySelectorAll("[data-ddel]").forEach((el) => (el.onclick = () => { draft.ing.splice(+el.dataset.ddel, 1); renderReel(); }));
  $("d-save").onclick = () => {
    if (!draft.title.trim()) return toast("Give it a name first");
    if (!draft.ing.length) return toast("Add at least one ingredient");
    const sv = draft.serves || 1;
    draft.url = canonicalLink(urlOk($("reel-url").value.trim()) || draft.url || "");
    const dupe = draft.url && alreadySaved(draft.url);
    if (dupe) { toast("You've already saved this one"); location.hash = "#r-" + dupe.id; return; }
    const id = "mine-" + draft.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40) + "-" + Date.now().toString(36);
    S.mine.push({ id, name: draft.title.trim(), meal: [draft.meal], time: 20, mine: true, link: draft.url || "",
      blurb: (draft.notes ? draft.notes.slice(0, 220) + " " : "") + (draft.url ? (isYouTube(draft.url) ? "Saved from YouTube." : "Saved from a reel.") : "One of my own recipes."),
      ing: draft.ing.map((x) => [x.id, Math.round(x.g / sv), `${Math.round(x.g / sv)} ${FOODS[x.id]?.unit === "ml" ? "ml" : "g"}`]),
      steps: draft.steps.length ? draft.steps : ["Cook as in the reel."] });
    mergeMine(); save(); draft = null; $("reel-text").value = ""; $("reel-url").value = ""; $("reel-dish").value = ""; $("reel-file").value = "";
    location.hash = "#r-" + id; toast("Saved to your recipes");
  };
}
$("dish-names").innerHTML = DISHES.map((d) => `<option value="${esc(d.name)}">`).join("");
$("reel-url").addEventListener("input", () => {
  const u = urlOk($("reel-url").value.trim()); $("reel-open").hidden = !u; if (u) $("reel-open").href = u;
  const dupe = u && alreadySaved(u);
  reelStatus(dupe ? `Already saved as "${dupe.name}".` : isYouTube(u) ? "YouTube link: press Make the recipe and Kadala will watch it." : /instagram\.com/i.test(u) ? "Instagram doesn't let apps watch reels. Upload the video below, or give the dish name / caption." : "");
});
$("reel-file").addEventListener("change", () => { const f = $("reel-file").files?.[0]; if (f) reelStatus(`${f.name}: press Make the recipe.`); });
const dishFromInput = () => { const v = $("reel-dish").value.trim(); return DISHES.find((d) => d.name.toLowerCase() === v.toLowerCase()) || guessDish(v); };
$("reel-dish-go").addEventListener("click", () => {
  const v = $("reel-dish").value.trim();
  if (!v) return toast("Type the dish name");
  const dish = dishFromInput();
  if (dish) { startDraft(fromDish(dish)); toast("Filled in a typical " + dish.name.split(" (")[0].split(" / ")[0]); }
  else { startDraft({ title: v }); toast("Don't know that one yet: add its ingredients"); }
});
$("reel-dish").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); $("reel-dish-go").click(); } });
const alreadySaved = (u) => { const c = canonicalLink(u); return c && (S.mine || []).find((m) => m.link && canonicalLink(m.link) === c); };
const reelStatus = (t) => { $("reel-status").textContent = t || ""; };
// The reader's answer → a draft. Ingredients Kadala doesn't know become your own,
// with the reader's nutrition estimate, so the numbers still add up.
function draftFromAI(x) {
  const ing = [];
  for (const it of x.ingredients || []) {
    const g = Math.max(0, Math.round(+it.grams || 0));
    let id = matchFood(it.name, FOODS);
    if (!id) {
      const name = String(it.name || "").trim().replace(/^\w/, (c) => c.toUpperCase());
      if (!name) continue;
      id = "my-" + name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 30);
      if (!FOODS[id]) {
        const n = it.per100g || {};
        S.custom[id] = { name, cat: "Other", unit: "g", k: +n.kcal || 0, p: +n.protein || 0, c: +n.carbs || 0, f: +n.fat || 0, fb: +n.fibre || 0, aka: [name.toLowerCase()] };
      }
    }
    const have = ing.find((y) => y.id === id);
    if (have) have.g += g; else ing.push({ id, g, guessed: !!it.guessed });
  }
  mergeMine();
  const meal = ["breakfast", "lunch", "dinner", "snack"].includes(x.meal) ? x.meal : "dinner";
  return { title: x.title || "", ing, steps: (x.steps || []).map(String).filter(Boolean), meal, serves: Math.max(1, Math.min(12, +x.serves || 1)), notes: x.notes || "", ai: true };
}
async function readWithAI(payload, label) {
  const btn = $("reel-read");
  btn.disabled = true; const was = btn.textContent; btn.textContent = "Reading…";
  try {
    if (payload.file) { payload.media = await videoMedia(payload.file, reelStatus); delete payload.file; }
    reelStatus(`${label} This takes 10–40 seconds.`);
    const x = await extract(payload);
    startDraft(draftFromAI(x));
    reelStatus("");
    toast(`Got ${x.ingredients?.length || 0} ingredients. Check the amounts, then save`);
  } catch (e) {
    reelStatus(e.message);
    toast(e.signin ? "Sign in first (top right)" : "Couldn't read it");
    if (e.signin) $("sign-in")?.focus();
  } finally { btn.disabled = false; btn.textContent = was; }
}

$("reel-read").addEventListener("click", () => {
  const link = $("reel-url").value.trim();
  const dupe = link && alreadySaved(link);
  if (dupe) { toast("You've already saved this one"); location.hash = "#r-" + dupe.id; return; }
  const file = $("reel-file").files?.[0];
  const caption = $("reel-text").value.replace(/https?:\/\/\S+/g, " ").trim();
  if (file) return readWithAI({ file, caption }, "Watching your video…");
  if (isYouTube(link)) return readWithAI({ youtube: link, caption }, "Watching the YouTube video…");
  reelRead();
});
function reelRead() {
  const text = $("reel-text").value.replace(/https?:\/\/\S+/g, " ").trim();
  const typedDish = $("reel-dish").value.trim() ? dishFromInput() : null;
  const r = text ? parseRecipe(text, FOODS) : { title: "", ing: [], steps: [] };
  const meal = /breakfast|morning/i.test(text) ? "breakfast" : /snack|evening/i.test(text) ? "snack" : /lunch|tiffin/i.test(text) ? "lunch" : null;
  const serves = +(text.match(/serves?\s*(\d+)|(\d+)\s*servings?/i)?.slice(1).find(Boolean) || 0);
  const dish = typedDish || (r.ing.length < 3 ? guessDish(text) : null);
  if (dish && r.ing.length < 3) {
    // thin caption: start from the typical dish, keep any amounts the caption did give
    const d = fromDish(dish);
    for (const x of r.ing) { const have = d.ing.find((y) => y.id === x.id); if (have) { if (!x.guessed) have.g = x.g; } else d.ing.push(x); }
    if (r.steps.length >= 2) d.steps = r.steps;
    startDraft({ ...d, title: r.title || d.title, meal: meal || d.meal, serves: serves || d.serves });
    return toast(r.ing.length ? `Found ${r.ing.length} in the caption, filled the rest from a typical ${d.title}` : `Caption had no ingredients, so here's a typical ${d.title}`);
  }
  if (!text && !typedDish) {
    if (urlOk($("reel-url").value.trim())) { startDraft({}); $("reel-dish").focus(); return toast("Got the link. Now type the dish name, or add ingredients"); }
    return toast("Type the dish name, paste the caption, or say the ingredients");
  }
  startDraft({ title: r.title || $("reel-dish").value.trim(), ing: r.ing, steps: r.steps, meal: meal || "dinner", serves: serves || 1 });
  toast(r.ing.length ? `Found ${r.ing.length} ingredients` : "Couldn't spot ingredients. Type the dish name in step 2, or add them below");
}

// Say the ingredients: speech-to-text where the browser has it (Chrome, Android, Edge, Safari).
(() => {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return;
  const btn = $("reel-mic"), note = $("mic-note");
  btn.hidden = false;
  let rec = null;
  btn.onclick = () => {
    if (rec) { rec.stop(); return; }
    rec = new SR(); rec.lang = "en-IN"; rec.interimResults = true; rec.continuous = true;
    const startText = $("reel-text").value.trim();
    let finalText = "";
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript; if (e.results[i].isFinal) finalText += t.trim() + "\n"; else interim += t; }
      $("reel-text").value = [startText, finalText.trim(), interim.trim()].filter(Boolean).join("\n");
    };
    rec.onerror = (e) => { note.hidden = false; note.textContent = e.error === "not-allowed" ? "Allow the microphone to use this." : "Couldn't hear that. Try again, closer to the mic."; };
    rec.onend = () => { rec = null; btn.classList.remove("on"); btn.textContent = "🎤 Say the ingredients"; if (finalText.trim()) toast("Got it. Press Make the recipe"); };
    rec.start();
    btn.classList.add("on"); btn.textContent = "■ Stop";
    note.hidden = false; note.textContent = "Listening. Say each ingredient with its amount, like \"two eggs, one onion, half cup curd\". Press Stop when done.";
  };
})();

// Shared to Kadala from another app (Android share sheet, once installed)
(() => {
  const q = new URLSearchParams(location.search);
  if (!q.has("share")) return;
  const text = [q.get("title"), q.get("text")].filter(Boolean).join("\n");
  const url = q.get("url") || (text.match(/https:\/\/\S+/) || [""])[0];
  history.replaceState(null, "", location.pathname + "#reel");
  setTimeout(() => {
    $("reel-url").value = url;
    const rest = text.replace(url, "").trim();
    $("reel-text").value = rest;
    renderReel();
    const dish = guessDish(rest);
    if (dish) $("reel-dish").value = dish.name;
    $("reel-dish").focus();
    toast("Reel added. What dish is it?");
  }, 50);
})();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});

route();
initSync({
  getState: () => S,
  setState: (next) => { S = { ...fresh(), ...next }; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} mergeMine(); route(); },
  setAfterSave: (fn) => { afterSave = fn; },
  toast,
});
