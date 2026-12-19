// Kadala recipe extractor: a YouTube link, a short video, or a caption in,
// a recipe out. Runs as a Vercel function so the Gemini key stays secret.
//
// Env (set in Vercel): GEMINI_API_KEY (required), GEMINI_MODEL (optional).
// Only signed-in Kadala users can call it: the request carries their
// Firebase ID token, which we check with Google before spending any quota.

const FIREBASE_WEB_KEY = "AIzaSyAu3c3-SdRQ2Jti2-VwkENQ7fOHh9WKIMM"; // public web id, not a secret
const ALLOWED_ORIGINS = ["https://abhiramiramadas.github.io", "http://localhost:8000", "http://127.0.0.1:8000"];
const MODELS = [process.env.GEMINI_MODEL, "gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite"].filter(Boolean);
const PER_USER_PER_HOUR = 20;

const recent = new Map(); // uid -> [timestamps], per warm instance; Gemini's own limits are the real cap

const PROMPT = `You are reading a cooking video (or its caption) for a kitchen app used in Kerala, India.
Extract the recipe that is actually shown or said. Do not invent a different recipe.
Return ONLY JSON in this shape:
{
  "is_recipe": true,
  "title": "short dish name",
  "serves": 2,
  "meal": "breakfast" | "lunch" | "dinner" | "snack",
  "ingredients": [
    {"name": "plain English ingredient name, e.g. onion, green chilli, coconut oil, chicken breast",
     "amount": "as said, e.g. 2 medium, 1 tbsp, 200 g",
     "grams": 220,
     "guessed": false,
     "per100g": {"kcal": 40, "protein": 1.1, "carbs": 9, "fat": 0.1, "fibre": 1.7}}
  ],
  "steps": ["one clear instruction per step"],
  "notes": "anything useful the creator mentions (tips, swaps), or empty"
}
Rules: grams is your best estimate of the weight used for the WHOLE recipe (ml for liquids ≈ grams).
Set guessed true when the video gives no amount and you estimated. Salt and spices can be small grams.
per100g is a standard food-table estimate for that ingredient. Keep steps short and in order.
If this is not a recipe, return {"is_recipe": false, "title": "", "ingredients": [], "steps": [], "notes": "why"}.`;

function cors(req, res) {
  const origin = req.headers.origin || "";
  if (ALLOWED_ORIGINS.includes(origin)) res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  res.setHeader("Access-Control-Max-Age", "86400");
}

async function verifyUser(token) {
  if (!token) return null;
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_WEB_KEY}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken: token }),
  });
  if (!r.ok) return null;
  const j = await r.json();
  return j.users?.[0]?.localId || null;
}

const isYouTube = (u) => /^https:\/\/(www\.|m\.)?(youtube\.com\/(watch\?v=|shorts\/|live\/)|youtu\.be\/)[\w-]{6,}/.test(u || "");
function cleanYouTube(u) {
  const m = u.match(/(?:v=|shorts\/|live\/|youtu\.be\/)([\w-]{6,})/);
  return m ? `https://www.youtube.com/watch?v=${m[1]}` : u;
}

async function askGemini(parts, key) {
  let last = "";
  for (const model of MODELS) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
      }),
    });
    const j = await r.json().catch(() => ({}));
    if (r.ok) {
      const text = j.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
      try { return JSON.parse(text.replace(/^```(json)?|```$/g, "").trim()); }
      catch { last = "The model's answer wasn't readable"; continue; }
    }
    last = j.error?.message || `HTTP ${r.status}`;
    // a model that doesn't exist (or is busy / over quota) → try the next one
    if (![400, 404, 429, 500, 503].includes(r.status) || /API key/i.test(last)) break;
  }
  throw new Error(last || "No model answered");
}

export default async function handler(req, res) {
  cors(req, res);
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });

  const key = process.env.GEMINI_API_KEY;
  if (!key) return res.status(503).json({ error: "The extractor isn't set up yet (no Gemini key)." });

  const uid = await verifyUser((req.headers.authorization || "").replace(/^Bearer\s+/i, "")).catch(() => null);
  if (!uid) return res.status(401).json({ error: "Sign in to Kadala to use this." });

  const now = Date.now();
  const mine = (recent.get(uid) || []).filter((t) => now - t < 3600e3);
  if (mine.length >= PER_USER_PER_HOUR) return res.status(429).json({ error: "That's a lot of recipes for one hour. Try again in a bit." });

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  const parts = [];
  const note = String(body.caption || "").slice(0, 6000);
  if (body.youtube) {
    if (!isYouTube(body.youtube)) return res.status(400).json({ error: "That doesn't look like a YouTube link." });
    parts.push({ file_data: { file_uri: cleanYouTube(body.youtube), mime_type: "video/*" } });
  }
  for (const m of (body.media || []).slice(0, 8)) {
    if (!/^(video|audio|image)\//.test(m.mime || "") || typeof m.data !== "string") continue;
    parts.push({ inline_data: { mime_type: m.mime, data: m.data } });
  }
  if (!parts.length && !note) return res.status(400).json({ error: "Send a YouTube link, a video, or some text." });
  if ((body.media || []).some((m) => /^audio\//.test(m.mime))) {
    parts.push({ text: "The audio is the video's soundtrack; the images are frames from the same video, in order." });
  }
  if (note) parts.push({ text: `The caption or notes the user pasted:\n${note}` });
  parts.push({ text: PROMPT });

  mine.push(now); recent.set(uid, mine);
  try {
    const recipe = await askGemini(parts, key);
    return res.status(200).json({ recipe });
  } catch (e) {
    const msg = String(e.message || e);
    const friendly = /private|unavailable|not found|could not|access/i.test(msg) && body.youtube
      ? "Couldn't open that video. It has to be a public YouTube video."
      : /quota|exhausted|rate/i.test(msg) ? "Kadala's free recipe reader is busy right now. Try again in a minute."
      : "Couldn't read that one. Try again, or paste the caption instead.";
    return res.status(502).json({ error: friendly, detail: msg.slice(0, 200) });
  }
}

export const config = { maxDuration: 60 };
