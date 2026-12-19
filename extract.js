// Sending a cooking video to Kadala's recipe reader (api/extract.js on Vercel).
// YouTube links go as links. An uploaded video goes whole if it's small;
// otherwise we send its soundtrack (squeezed to a small mono file) plus a few
// frames, which is what the recipe lives in anyway and fits the upload limit.
import { idToken } from "./sync.js";

export const EXTRACT_URL = "https://kadala-api.vercel.app/api/extract";
const WHOLE_LIMIT = 3 * 1024 * 1024;   // bytes; Vercel takes ~4.5 MB per request
const AUDIO_RATE = 11025;              // plenty for speech
const MAX_SECONDS = 150;

const b64 = (buf) => {
  const bytes = new Uint8Array(buf); let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

function wav(samples, rate) {
  const buf = new ArrayBuffer(44 + samples.length * 2), v = new DataView(buf);
  const str = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
  str(0, "RIFF"); v.setUint32(4, 36 + samples.length * 2, true); str(8, "WAVE"); str(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, "data");
  v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) { const x = Math.max(-1, Math.min(1, samples[i])); v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true); }
  return buf;
}

async function soundtrack(file) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = new Ctx();
  const decoded = await ctx.decodeAudioData(await file.arrayBuffer());
  ctx.close?.();
  const secs = Math.min(decoded.duration, MAX_SECONDS);
  const off = new OfflineAudioContext(1, Math.ceil(secs * AUDIO_RATE), AUDIO_RATE);
  const src = off.createBufferSource(); src.buffer = decoded; src.connect(off.destination); src.start(0);
  const out = await off.startRendering();
  return { data: b64(wav(out.getChannelData(0), AUDIO_RATE)), duration: decoded.duration };
}

function frames(file, count = 6) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = url;
    const shots = [];
    const done = () => { URL.revokeObjectURL(url); resolve(shots); };
    v.onerror = done;
    v.onloadedmetadata = async () => {
      const d = Math.min(v.duration || 0, MAX_SECONDS);
      if (!d) return done();
      const w = 480, h = Math.round((v.videoHeight / v.videoWidth || 16 / 9) * w);
      const c = Object.assign(document.createElement("canvas"), { width: w, height: h });
      for (let i = 0; i < count; i++) {
        const t = d * (i + 0.5) / count;
        await new Promise((ok) => { const go = () => { v.removeEventListener("seeked", go); ok(); }; v.addEventListener("seeked", go); v.currentTime = t; setTimeout(go, 2500); });
        try { c.getContext("2d").drawImage(v, 0, 0, w, h); shots.push(c.toDataURL("image/jpeg", 0.6).split(",")[1]); } catch { /* skip frame */ }
      }
      done();
    };
  });
}

/** Turn a picked video file into the media list the reader expects. */
export async function videoMedia(file, onStatus = () => {}) {
  if (file.size <= WHOLE_LIMIT) {
    onStatus("Sending the video…");
    return [{ mime: file.type || "video/mp4", data: b64(await file.arrayBuffer()) }];
  }
  onStatus("Video's big, so taking its sound and a few frames…");
  const media = [];
  try { const a = await soundtrack(file); media.push({ mime: "audio/wav", data: a.data }); }
  catch { /* some phones can't decode the audio; frames still help */ }
  for (const f of await frames(file)) media.push({ mime: "image/jpeg", data: f });
  if (!media.length) throw new Error("Couldn't open that video on this device. Try a shorter clip.");
  return media;
}

/** Ask the reader. Returns the recipe JSON or throws an Error with a friendly message. */
export async function extract({ youtube, media, caption }) {
  const token = await idToken();
  if (!token) throw Object.assign(new Error("Sign in (top right) to read videos. It keeps the free reader from being abused."), { signin: true });
  let r;
  try {
    r = await fetch(EXTRACT_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ youtube, media, caption }),
    });
  } catch { throw new Error("Couldn't reach the recipe reader. Check your internet and try again."); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "The recipe reader had a problem. Try again.");
  if (!j.recipe?.is_recipe && !(j.recipe?.ingredients || []).length) throw new Error(j.recipe?.notes ? `That doesn't look like a recipe: ${j.recipe.notes}` : "That doesn't look like a recipe.");
  return j.recipe;
}
