// Kadala sign-in + sync. Your kitchen is saved in this browser always;
// signing in with Google also keeps a copy in your own private Firestore
// document (users/{your id}), so it follows you to your phone or laptop.
// The config below is a public web-app id, not a secret: the database
// rules only let each person read and write their own document.
const CDN = "https://www.gstatic.com/firebasejs/10.12.2/";
const config = {
  apiKey: "AIzaSyAu3c3-SdRQ2Jti2-VwkENQ7fOHh9WKIMM",
  authDomain: "kadala-7081c.firebaseapp.com",
  projectId: "kadala-7081c",
  storageBucket: "kadala-7081c.firebasestorage.app",
  messagingSenderId: "625102982101",
  appId: "1:625102982101:web:7620db540c545b48840b5c",
};

let signedInUser = null;
/** A fresh Firebase ID token for the signed-in person, or null. */
export async function idToken() { try { return signedInUser ? await signedInUser.getIdToken() : null; } catch { return null; } }
export const isSignedIn = () => !!signedInUser;

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/**
 * getState() -> current state object
 * setState(obj) -> replace state and re-render
 * setAfterSave(fn|null) -> hook called with the state after every local save
 * toast(msg)
 */
export async function initSync({ getState, setState, setAfterSave, toast }) {
  const box = document.getElementById("account");
  if (!box) return;
  box.innerHTML = `<button class="btn ghost small" disabled>…</button>`;

  let fb;
  try {
    const [app, auth, store] = await Promise.all([
      import(CDN + "firebase-app.js"),
      import(CDN + "firebase-auth.js"),
      import(CDN + "firebase-firestore.js"),
    ]);
    const a = app.initializeApp(config);
    fb = { auth, store, A: auth.getAuth(a), D: store.getFirestore(a) };
  } catch {
    box.innerHTML = `<span class="account-note" title="Couldn't reach sign-in. Your kitchen is still saved on this device.">offline</span>`;
    return;
  }
  const { auth, store, A, D } = fb;

  let timer = null, uid = null, pushing = false;
  const push = async (state) => {
    if (!uid) return;
    pushing = true;
    try {
      await store.setDoc(store.doc(D, "users", uid), { state: JSON.stringify(state), updated: state.updated || Date.now() });
    } catch { toast("Couldn't sync just now. Saved on this device."); }
    pushing = false;
  };
  const queue = (state) => { clearTimeout(timer); timer = setTimeout(() => push(state), 1200); };

  const signedOut = () => {
    box.innerHTML = `<button class="btn ghost small" id="sign-in" title="Keep your kitchen on every device">Sign in</button>`;
    document.getElementById("sign-in").onclick = async () => {
      try { await auth.signInWithPopup(A, new auth.GoogleAuthProvider()); }
      catch (e) {
        if (e?.code === "auth/popup-blocked" || e?.code === "auth/cancelled-popup-request") auth.signInWithRedirect(A, new auth.GoogleAuthProvider());
        else if (e?.code !== "auth/popup-closed-by-user") toast("Sign-in didn't work. Try again?");
      }
    };
  };
  const signedIn = (u) => {
    const first = (u.displayName || u.email || "you").split(" ")[0];
    const pic = u.photoURL ? `<img src="${esc(u.photoURL)}" alt="" referrerpolicy="no-referrer">` : `<span class="av">${esc(first[0] || "?")}</span>`;
    box.innerHTML = `<button class="acct" id="acct" title="Signed in as ${esc(u.email || first)}. Click to sign out.">${pic}<span>${esc(first)}</span></button>`;
    document.getElementById("acct").onclick = async () => {
      if (!confirm("Sign out? Your kitchen stays on this device.")) return;
      clearTimeout(timer);
      if (!pushing) await push(getState());
      await auth.signOut(A);
    };
  };

  auth.onAuthStateChanged(A, async (u) => {
    signedInUser = u || null;
    if (!u) { uid = null; setAfterSave(null); signedOut(); return; }
    uid = u.uid;
    signedIn(u);
    try {
      const snap = await store.getDoc(store.doc(D, "users", uid));
      const local = getState();
      if (snap.exists()) {
        const remote = JSON.parse(snap.data().state || "{}");
        if ((remote.updated || 0) > (local.updated || 0)) { setState(remote); toast(`Welcome back, ${(u.displayName || "").split(" ")[0] || "friend"}. Kitchen loaded.`); }
        else if ((local.updated || 0) > (remote.updated || 0)) await push(local);
      } else {
        await push(local);
        toast("Signed in. Your kitchen now follows you.");
      }
    } catch { toast("Signed in, but couldn't load your saved kitchen yet."); }
    setAfterSave(queue);
  });
}
