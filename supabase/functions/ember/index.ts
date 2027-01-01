// Ember's reminder sender. Supabase > Edge Functions > Deploy a new function > Via Editor,
// name it "ember", paste this, deploy, then turn OFF "Verify JWT" in the function's settings:
// this code does its own checks below. It needs no secrets added by hand.
//   GET                              -> the public key a phone needs to subscribe
//   POST {"do":"remind"}             -> send what is due (only the database's timer has the key)
//   POST {"do":"test"} + user token  -> send a test to that user's own phones
const URL_ = Deno.env.get("SUPABASE_URL")!;
const SECRET = (() => {
  try { const k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}"); const v = k.default ?? Object.values(k)[0]; if (v) return v as string; } catch { /* older projects */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
})();
const APP = "https://shubhamgupta57.github.io/streakapp/";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const PUSH_HOSTS = /(^|\.)(push\.apple\.com|googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;

const enc = new TextEncoder();
const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const un64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const join = (...a: Uint8Array[]) => { const o = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };

async function db(path: string, init: RequestInit = {}) {
  const r = await fetch(`${URL_}/rest/v1/${path}`, { ...init, headers: { apikey: SECRET, ...(SECRET.startsWith("sb_") ? {} : { Authorization: `Bearer ${SECRET}` }), "Content-Type": "application/json", ...init.headers } });
  const t = await r.text(); if (!r.ok) throw new Error(`db ${r.status} ${t}`); return t ? JSON.parse(t) : null;
}
const secret = async (key: string) => (await db(`ember_private?key=eq.${key}&select=value`))[0]?.value as string | undefined;

// The push signing key is made on first use and kept in the private table.
async function vapid(): Promise<JsonWebKey> {
  const have = await secret("vapid"); if (have) return JSON.parse(have);
  const k = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
  await db("ember_private?on_conflict=key", { method: "POST", body: JSON.stringify({ key: "vapid", value: JSON.stringify(await crypto.subtle.exportKey("jwk", k.privateKey)) }), headers: { Prefer: "resolution=ignore-duplicates" } });
  return JSON.parse((await secret("vapid"))!);
}
const publicKey = (j: JsonWebKey) => join(new Uint8Array([4]), un64(j.x!), un64(j.y!));

async function hkdf(salt: Uint8Array, key: Uint8Array, info: Uint8Array, len: number) {
  const k = await crypto.subtle.importKey("raw", key as BufferSource, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: salt as BufferSource, info: info as BufferSource }, k, len * 8));
}
// Web Push: RFC 8291 encryption with an RFC 8292 signature.
async function push(sub: { endpoint: string; p256dh: string; auth: string }, message: unknown) {
  const to = new URL(sub.endpoint); if (to.protocol !== "https:" || !PUSH_HOSTS.test(to.hostname)) return 410;
  const theirs = un64(sub.p256dh), pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]) as CryptoKeyPair;
  const ours = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: await crypto.subtle.importKey("raw", theirs as BufferSource, { name: "ECDH", namedCurve: "P-256" }, false, []) }, pair.privateKey, 256));
  const ikm = await hkdf(un64(sub.auth), shared, join(enc.encode("WebPush: info\0"), theirs, ours), 32), salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\0"), 16) as BufferSource, "AES-GCM", false, ["encrypt"]);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\0"), 12);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce as BufferSource }, key, join(enc.encode(JSON.stringify(message)), new Uint8Array([2])) as BufferSource));
  const body = join(salt, new Uint8Array([0, 0, 16, 0, ours.length]), ours, sealed);
  const jwk = await vapid(), sign = await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", x: jwk.x, y: jwk.y, d: jwk.d }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const claim = `${b64(enc.encode('{"typ":"JWT","alg":"ES256"}'))}.${b64(enc.encode(JSON.stringify({ aud: to.origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: APP })))}`;
  const sig = b64(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, sign, enc.encode(claim)));
  const r = await fetch(sub.endpoint, { method: "POST", body, headers: { TTL: "7200", Urgency: "high", "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", Authorization: `vapid t=${claim}.${sig}, k=${b64(publicKey(jwk))}` } });
  if (r.status >= 300) console.warn("push", r.status, await r.text()); return r.status;
}

// What to say. Returns null when nothing needs saying.
export function compose(s: any, tz: string, now = new Date()) {
  const date = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  const today = date(now), yesterday = date(new Date(now.getTime() - 864e5)), sunday = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" }).format(now) === "Sun";
  if (s.from && s.from <= today && today <= s.to) return null; // on holiday
  const fresh = s.day === today, alive = s.streak > 0 && (fresh || (s.day === yesterday && s.done));
  if (fresh && s.done) return sunday ? { title: "Your week is ready", body: "Open Ember for your Sunday review." } : null;
  const left: string[] = fresh ? (s.left ?? []).slice(0, 4) : [];
  const names = left.length > 1 ? `${left.slice(0, -1).join(", ")} and ${left.at(-1)}` : left[0];
  return {
    title: alive ? `Your ${s.streak}-day streak ends at midnight` : "Today still counts",
    body: (left.length ? `Still to do: ${names}.` : "Nothing ticked yet today. Even five minutes counts.") + (sunday ? " Your weekly review is ready too." : ""),
  };
}
async function send(rows: any[], make: (r: any) => unknown) {
  let sent = 0;
  for (const r of rows) {
    const m = make(r); if (!m) continue;
    const status = await push(r, m).catch((e) => (console.error(e), 0));
    if (status === 404 || status === 410) await db(`reminders?endpoint=eq.${encodeURIComponent(r.endpoint)}`, { method: "DELETE" }).catch(console.error);
    else if (status >= 200 && status < 300) sent++;
  }
  return sent;
}
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
async function same(a: string, b: string) { // compare without leaking how much matched
  const [x, y] = await Promise.all([a, b].map(async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s))))); return x.reduce((n, v, i) => n | (v ^ y[i]), 0) === 0;
}

Deno.serve(async (req) => {
  try {
    if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
    if (req.method === "GET") return reply({ key: b64(publicKey(await vapid())) });
    const { do: what } = await req.json().catch(() => ({}));
    if (what === "remind") {
      if (!await same(req.headers.get("x-ember-key") ?? "", (await secret("cron_key")) ?? crypto.randomUUID())) return reply({ error: "not allowed" }, 401);
      return reply({ sent: await send(await db("rpc/ember_claim_due", { method: "POST", body: "{}" }), (r) => compose(r.summary, r.tz)) });
    }
    if (what === "test") {
      const who = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: req.headers.get("apikey") ?? "", Authorization: req.headers.get("Authorization") ?? "" } });
      if (!who.ok) return reply({ error: "sign in first" }, 401);
      const rows = await db(`reminders?user_id=eq.${(await who.json()).id}`);
      return reply({ sent: await send(rows, () => ({ title: "Reminders are on", body: "Ember will nudge you only on days you haven’t finished." })) });
    }
    return reply({ error: "unknown request" }, 400);
  } catch (e) { console.error(e); return reply({ error: "something went wrong" }, 500); }
});
