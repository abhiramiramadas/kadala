import { FOODS, SHELVES } from "./data/foods.js";
import { RECIPES, STARTER } from "./data/recipes.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const pad = (n) => String(n).padStart(2, "0");
const isoDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const daysBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);
const R = Object.fromEntries(RECIPES.map((r) => [r.id, r]));

// ---------- state (this browser only) ----------
const KEY = "kadala.v1";
const fresh = () => ({ pantry: {}, shop: [], plan: {}, targets: { kcal: 1700, protein: 75 }, plate: [] });
let S = (() => { try { return { ...fresh(), ...JSON.parse(localStorage.getItem(KEY)) }; } catch { return fresh(); } })();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* private mode */ } };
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
const VIEWS = ["today", "kitchen", "cook", "plan", "shop", "check"];
function route() {
  const h = location.hash.slice(1);
  const view = h.startsWith("r-") && R[h.slice(2)] ? "recipe" : VIEWS.includes(h) ? h : "today";
  document.querySelectorAll(".view").forEach((v) => v.classList.toggle("on", v.id === "v-" + view));
  document.querySelectorAll(".nav a").forEach((a) => a.getAttribute("href") === "#" + (view === "recipe" ? "cook" : view) ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  ({ today: renderToday, kitchen: renderKitchen, cook: renderCook, plan: renderPlan, shop: renderShop, check: renderCheck, recipe: () => renderRecipe(h.slice(2)) })[view]();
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
    const items = Object.entries(FOODS).filter(([, f]) => f.cat === shelf && (!q || f.name.toLowerCase().includes(q)));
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
  }).join("") || `<p class="empty">No ingredient called that yet.</p>`;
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
      <div class="tags">${r.meal.map((x) => `<span class="tag">${x}</span>`).join("")}${r.kerala ? '<span class="tag gold">Kerala</span>' : ""}${r.pack ? '<span class="tag">packs well</span>' : ""}</div>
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
        <div class="r-meta">${r.kerala ? '<span class="tag gold">Kerala</span>' : ""}${r.pack ? '<span class="tag">packs for office</span>' : ""}<span class="tag">${dietOf(r) === "veg" ? "veg + egg" : "chicken / fish"}</span><span class="tag ${m.pct === 100 ? "" : "warn"}">${m.pct === 100 ? "you have everything" : `missing ${m.missing.length}`}</span></div>
        <div class="r-actions">
          <select id="plan-slot" aria-label="Add to plan">${opts}</select>
          <button class="btn" id="add-plan">Add to plan</button>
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
$("plate-food").innerHTML = SHELVES.filter((s) => s !== "Spice box").map((s) => `<optgroup label="${s}">${Object.entries(FOODS).filter(([, f]) => f.cat === s).map(([id, f]) => `<option value="${id}">${esc(f.name)}</option>`).join("")}</optgroup>`).join("");
$("plate-food").addEventListener("change", () => { const f = FOODS[$("plate-food").value]; $("plate-g").value = f.each || 100; });
function renderCheck() {
  $("plate-items").innerHTML = S.plate.length ? S.plate.map(([id, g], i) => `<div class="pitem"><span>${esc(FOODS[id].name)}<small>${Math.round(FOODS[id].k * g / 100)} kcal · ${Math.round(FOODS[id].p * g / 100)} g protein</small></span><input type="number" min="1" max="2000" value="${g}" data-pg="${i}" aria-label="Grams of ${esc(FOODS[id].name)}"><button class="x" data-pdel="${i}" aria-label="Remove">×</button></div>`).join("")
    : `<p class="empty">Add what's on the plate, with rough grams. A cup of cooked rice is about 200 g, a chapati about 40 g, an egg 50 g.</p>`;
  $("plate-result").innerHTML = S.plate.length ? nutCard(nutrition(S.plate), false) : `<p class="empty">Your verdict appears here.</p>`;
}
$("add-plate").addEventListener("submit", (e) => { e.preventDefault(); S.plate.push([$("plate-food").value, Math.max(1, +$("plate-g").value || 100)]); save(); renderCheck(); });
$("plate-items").addEventListener("change", (e) => { const i = e.target.dataset.pg; if (i === undefined) return; S.plate[+i][1] = Math.max(1, +e.target.value || 1); save(); renderCheck(); });
$("plate-items").addEventListener("click", (e) => { const d = e.target.closest("[data-pdel]"); if (!d) return; S.plate.splice(+d.dataset.pdel, 1); save(); renderCheck(); });

route();
