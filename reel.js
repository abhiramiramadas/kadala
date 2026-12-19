// Turning a pasted reel caption (or any recipe text) into a recipe, and
// everyday portion sizes so nobody has to think in grams.

// ---------- portions ----------
// Grams for one of each everyday measure. "each" uses the food's own unit
// weight (an egg, a chapati); the rest depend on what kind of food it is.
export const PORTIONS = [
  { id: "each", label: "piece", hint: "one egg, one banana, one chapati" },
  { id: "palm", label: "palm-sized piece", hint: "chicken, fish or paneer the size of your palm, about 100 g" },
  { id: "katori", label: "katori (small bowl)", hint: "a steel katori: ~150 g of dal, curry, curd or cooked rice" },
  { id: "cup", label: "cup", hint: "a measuring cup: ~200 g cooked rice, ~90 g oats, 240 ml milk" },
  { id: "handful", label: "handful", hint: "a cupped handful: ~30 g nuts or ~40 g leafy veg" },
  { id: "tbsp", label: "tablespoon", hint: "~15 g / ml: oil, ghee, peanut butter, grated coconut" },
  { id: "tsp", label: "teaspoon", hint: "~5 g / ml: oil, sugar, chia" },
  { id: "g", label: "grams", hint: "if you weighed it" },
];

const isLiquid = (f) => f.unit === "ml";
const isDry = (f) => /Pulses|grains/.test(f.cat) && !/cooked|bread|wrap|chapati|porotta|batter/i.test(f.name);

export function portionGrams(food, portion, qty = 1) {
  const f = food;
  let g;
  switch (portion) {
    case "each": g = f.each || 50; break;
    case "palm": g = 100; break;
    case "katori": g = isDry(f) ? 90 : 150; break;
    case "cup": g = isLiquid(f) ? 240 : isDry(f) ? (/oats|poha|aval|cornflakes|muesli/i.test(f.name) ? 90 : 180) : /rice|cooked/i.test(f.name) ? 200 : 150; break;
    case "handful": g = /Extras/.test(f.cat) ? 30 : /Vegetables/.test(f.cat) ? 40 : 35; break;
    case "tbsp": g = 15; break;
    case "tsp": g = 5; break;
    default: g = 1;
  }
  return Math.round(g * qty);
}

// ---------- caption reader ----------
const FRACTIONS = { "½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3 };
const UNIT_WORDS = [
  [/^(kg|kgs|kilo)/, "kg"], [/^(g|gm|gms|gram|grams)\b/, "g"], [/^(ml|millilitre|milliliter)/, "ml"], [/^(l|litre|liter|ltr)\b/, "l"],
  [/^(cups?)/, "cup"], [/^(tbsp|tablespoons?|tbs|tb)\b/, "tbsp"], [/^(tsp|teaspoons?|ts)\b/, "tsp"],
  [/^(nos?|numbers?|pieces?|pcs|whole)\b/, "each"], [/^(handful)/, "handful"], [/^(katori|bowls?)/, "katori"], [/^(pinch|dash)/, "pinch"],
  [/^(cloves?)/, "each"], [/^(slices?)/, "each"], [/^(sprigs?|bunch(es)?)/, "sprig"],
];

function readNumber(str) {
  const m = str.match(/^(\d+\s*\/\s*\d+|\d+(?:\.\d+)?(?:\s*-\s*\d+(?:\.\d+)?)?|[½¼¾⅓⅔])\s*([½¼¾⅓⅔])?/);
  if (!m) return null;
  let n;
  if (FRACTIONS[m[1]]) n = FRACTIONS[m[1]];
  else if (m[1].includes("/")) { const [a, b] = m[1].split("/").map(Number); n = a / b; }
  else if (m[1].includes("-")) { const [a, b] = m[1].split("-").map(Number); n = (a + b) / 2; } // "2-3 cloves" → 2.5
  else n = Number(m[1]);
  if (m[2]) n += FRACTIONS[m[2]];
  return { n, rest: str.slice(m[0].length).trim() };
}

function findQuantity(line) {
  // look for "<number> <unit>" anywhere in the line, e.g. "Onion - 2 nos", "200g chicken", "1/2 cup curd"
  const lower = line.toLowerCase();
  for (let i = 0; i < lower.length; i++) {
    if (!/[\d½¼¾⅓⅔]/.test(lower[i]) || (i > 0 && /[a-z]/.test(lower[i - 1]))) continue;
    const num = readNumber(lower.slice(i));
    if (!num) continue;
    const unit = UNIT_WORDS.find(([re]) => re.test(num.rest));
    return { n: num.n, unit: unit ? unit[1] : null };
  }
  return null;
}

function toGrams(food, q) {
  if (!q) return food.basic || food.cat === "Spice box" ? 0 : Math.min(food.each || 50, 60);
  switch (q.unit) {
    case "kg": return q.n * 1000;
    case "l": return q.n * 1000;
    case "g": case "ml": return q.n;
    case "pinch": case "sprig": return 0;
    case null: return food.each ? q.n * food.each : q.n >= 20 ? q.n : q.n * 50;
    default: return portionGrams(food, q.unit, q.n);
  }
}

const HEADINGS = /^(ingredients?|method|recipe|instructions?|directions|steps?|how to make|procedure|preparation)\s*[:\-–]?\s*$/i;
const STEP_START = /^(step\s*\d+|\d+\s*[.)]|[-•*▪️➡️👉✅]+)\s*/i;
const COOK_VERBS = /\b(heat|add|mix|stir|cook|boil|fry|saute|sauté|grind|blend|serve|pour|marinate|keep|simmer|chop|cut|soak|roast|bake|garnish|transfer|whisk|knead|press|steam|wash|season|combine|toss|let|switch off|close|open|crumble|mash|fold|spread|sprinkle|squeeze|drain|rinse|peel|grate|slice|dice|flip|layer|top|place|melt|reduce|wrap|fill|roll|refrigerate|chill|enjoy)\b/i;

// Build a name list sorted longest-first so "green chilli" wins over "chilli".
function nameIndex(FOODS) {
  const out = [];
  for (const [id, f] of Object.entries(FOODS)) {
    const names = new Set([f.name.toLowerCase().replace(/\s*\(.*?\)\s*/g, " ").trim(), ...(f.aka || []).map((a) => a.toLowerCase())]);
    const paren = f.name.match(/\(([^)]+)\)/); if (paren) names.add(paren[1].toLowerCase());
    for (const n of [...names]) { const short = n.replace(/\s+(powder|seeds|leaves|paste)$/, ""); if (short !== n && short.length >= 4) names.add(short); }
    for (const n of names) if (n.length >= 3) out.push([n, id]);
    const base = f.name.toLowerCase().replace(/\s*\(.*?\)\s*/g, " ").trim();
    if (/oes$/.test(base)) out.push([base.replace(/es$/, ""), id]);
    else if (/ies$/.test(base)) out.push([base.replace(/ies$/, "y"), id]);
    else if (/s$/.test(base) && !/ss$/.test(base)) out.push([base.replace(/s$/, ""), id]);
  }
  return out.sort((a, b) => b[0].length - a[0].length);
}

// "two eggs", "half cup curd", "a handful of spinach" → digits, so typed or
// dictated lists read the same as written captions.
const WORD_NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, half: 0.5, quarter: 0.25 };
export function wordsToNumbers(text) {
  return String(text || "")
    .replace(/\b(one|two|three|four|five|six)\s+and\s+a\s+half\b/gi, (_, w) => String(WORD_NUM[w.toLowerCase()] + 0.5))
    .replace(/\b(a|an)\s+(?=(cups?|tbsp|tablespoons?|tsp|teaspoons?|handful|pinch|katori|bowl|kg|kilo|litre|liter|piece|slice|sprig|bunch|clove)\b)/gi, "1 ")
    .replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|half|quarter)\b(\s+a\b)?(\s+of\b)?/gi, (_, w) => String(WORD_NUM[w.toLowerCase()]));
}

export function parseRecipe(text, FOODS) {
  const index = nameIndex(FOODS);
  let parts = wordsToNumbers(text).replace(/\r/g, "").split(/\n|\s+[•▪️]\s+/);
  // a caption written as one paragraph: fall back to sentences
  if (parts.filter((l) => l.trim()).length < 3) parts = parts.flatMap((l) => l.split(/(?<=[.!?])\s+(?=[A-Z])/));
  const lines = parts
    .map((l) => l.replace(/#[\w\u0D00-\u0D7F]+/g, "").trim())
    .filter((l) => l && !/^@/.test(l));

  const ing = [];
  const seen = new Set();
  const steps = [];
  let mode = null;
  let title = "";

  for (const raw of lines) {
    const line = raw.replace(/^[^\w½¼¾⅓⅔]+/u, "").trim();
    if (!line) continue;
    const h = line.match(HEADINGS);
    if (h) { mode = /ingredient/i.test(h[1]) ? "ing" : "steps"; continue; }
    if (!title && !ing.length && !steps.length && mode === null && line.length < 70 && !/\d/.test(line)) {
      title = line.replace(/[\p{Extended_Pictographic}\uFE0F]/gu, "").replace(/[!.:]+$/, "").trim();
      continue;
    }

    const lower = " " + line.toLowerCase() + " ";
    const found = [];
    let masked = lower;
    for (const [name, id] of index) {
      const re = new RegExp(`(^|[^a-z])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:s|es)?(?=[^a-z]|$)`);
      const m = masked.match(re);
      if (m) { found.push([id, m.index + m[1].length, m[0].length - m[1].length]); masked = masked.slice(0, m.index + m[1].length) + "#".repeat(m[0].length - m[1].length) + masked.slice(m.index + m[0].length); }
    }
    const startsWithVerb = COOK_VERBS.test(line.split(/\s+/).slice(0, 2).join(" "));
    const isStep = mode === "steps" || (mode !== "ing" && (startsWithVerb || /^\s*(step\s*\d+|\d+\s*[.)])/i.test(raw) || (STEP_START.test(raw) && COOK_VERBS.test(line)) || (COOK_VERBS.test(line) && line.split(/\s+/).length > 6)));
    if (isStep) {
      const step = line.replace(STEP_START, "").replace(/^\W+/, "");
      if (step.length > 3) steps.push(step);
    }
    for (const [id, at, len] of found) {
      const again = seen.has(id);
      if (again && isStep) continue;
      seen.add(id);
      // the quantity nearest this ingredient: "2 tbsp oil", "oil - 2 tbsp", "chicken 200g"
      const before = lower.slice(Math.max(0, at - 18), at);
      const after = lower.slice(at + len, at + len + 18);
      const qb = before.match(/([\d½¼¾⅓⅔][\d./\s½¼¾⅓⅔-]*\s*[a-z]*\.?\s*(of\s+)?)$/);
      const qa = after.match(/^\s*[-–:,]?\s*([\d½¼¾⅓⅔][\d./\s½¼¾⅓⅔-]*\s*[a-z]*)/);
      // a number after the name only counts if a unit follows ("chicken 200 g"),
      // otherwise it's the next ingredient's ("2 eggs 1 onion")
      const qaq = qa && findQuantity(qa[1]);
      const qafter = qaq && (qaq.unit || !/[a-z]/.test(qa[1].replace(/^[\d\s./½¼¾⅓⅔-]+/, ""))) ? qaq : null;
      const q = (qb && findQuantity(qb[1])) || qafter || (found.length === 1 && !isStep ? findQuantity(line) : null);
      const g = Math.round(toGrams(FOODS[id], q));
      if (again) { const prev = ing.find((x) => x.id === id); if (q) { prev.g = prev.guessed ? g : prev.g + g; prev.guessed = false; } continue; }
      ing.push({ id, g, guessed: !q });
    }
  }
  return { title, ing, steps };
}

// Best Kadala food for a free-text ingredient name ("finely chopped red onion" → onion).
let _idx = null, _idxFor = null;
export function matchFood(name, FOODS) {
  if (_idxFor !== FOODS || !_idx) { _idx = nameIndex(FOODS); _idxFor = FOODS; }
  const t = " " + String(name || "").toLowerCase().replace(/[^a-z\u0D00-\u0D7F ]+/g, " ").replace(/\s+/g, " ") + " ";
  for (const [n, id] of _idx) {
    const re = new RegExp(`(^|[^a-z])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:s|es)?(?=[^a-z]|$)`);
    if (re.test(t)) return id;
  }
  return null;
}

// One address per reel/video, whatever tracking junk the share link carries.
export function canonicalLink(u) {
  const s = String(u || "").trim();
  let m = s.match(/instagram\.com\/(?:[\w.]+\/)?(reel|reels|p|tv)\/([\w-]+)/i);
  if (m) return `https://www.instagram.com/${m[1].toLowerCase() === "p" ? "p" : "reel"}/${m[2]}/`;
  m = s.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/)|youtu\.be\/)([\w-]{6,})/i);
  if (m) return `https://www.youtube.com/watch?v=${m[1]}`;
  return s.replace(/[?#].*$/, "");
}
export const isYouTube = (u) => /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/)|youtu\.be\/)[\w-]{6,}/i.test(u || "");
