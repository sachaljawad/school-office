"use strict";
/* ================================================================
   Online sync with a free Supabase project.
   - Works without any library: plain fetch() to Supabase's REST API.
   - Offline first: everything is saved on this computer; changes are
     uploaded when the internet is available and others' changes are
     downloaded every minute.
   ================================================================ */
const Sync = (() => {
  const CFG_KEY = "fcg.sync";
  let cfg = {};
  try { cfg = JSON.parse(localStorage.getItem(CFG_KEY) || "{}"); } catch (e) { cfg = {}; }
  /* Project URL and key can be set once by the owner in config.js (in the app folder) */
  const FILE = window.SCHOOL_OFFICE_CONFIG || {};
  const fileUrl = FILE.supabaseUrl ? normalizeUrl(FILE.supabaseUrl) : "", fileKey = cleanKey(FILE.supabaseKey);
  let fileProblem = "";
  if (String(FILE.supabaseUrl || "").trim() || String(FILE.supabaseKey || "").trim()) {
    if (!fileUrl) fileProblem = "config.js: the supabaseUrl does not look right. It should look like https://abcdxyz.supabase.co";
    else if (!fileKey) fileProblem = "config.js: the supabaseKey is empty. Paste the publishable key between the quotes.";
    else if (/^sb_secret_/.test(fileKey) || jwtRole(fileKey) === "service_role") fileProblem = "config.js contains the SECRET key. Replace it with the publishable (anon) key. The secret key must never be put in this app.";
  }
  const fixed = !!(fileUrl && fileKey && !fileProblem);
  function applyFile() { if (!fixed) return; if (cfg.url && cfg.url !== fileUrl) cfg = {}; cfg.url = fileUrl; cfg.key = fileKey; }   // a different project: old sign-in no longer applies
  applyFile();
  let status = "local", lastOk = 0, busy = false, timer = null, pushTimer = null, lastError = "";
  const listeners = [];
  const saveCfg = () => { try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch (e) {} Store.setMeta("sync", cfg).catch(() => {}); };
  /* the sign-in is also kept in the local database, in case the browser loses it (e.g. power cut) */
  async function restoreCfg() {
    if (cfg.refresh) return;
    const m = await Store.getMeta("sync", null);
    if (m && m.url && (!cfg.url || m.url === cfg.url)) { cfg = m; applyFile(); try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch (e) {} }
  }
  const base = () => String(cfg.url || "").replace(/\/+$/, "");
  const configured = () => !!(cfg.url && cfg.key);
  const signedIn = () => configured() && !!cfg.refresh;
  function setStatus(s, err) { status = s; if (err !== undefined) lastError = err; listeners.forEach(f => f()); }

  /* ---------- tidy what the user pastes ---------- */
  function normalizeUrl(u) {
    let s = String(u || "").trim().replace(/^["'<\s]+|["'>\s]+$/g, "");
    const dash = /supabase\.com\/dashboard\/project\/([a-z0-9]+)/i.exec(s);     // pasted the dashboard address
    if (dash) return "https://" + dash[1].toLowerCase() + ".supabase.co";
    if (/^[a-z0-9]{15,30}$/i.test(s)) return "https://" + s.toLowerCase() + ".supabase.co";   // only the project id
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = "https://" + s;                   // forgot https://
    try { const x = new URL(s); if (/\.supabase\.co$/i.test(x.hostname)) x.protocol = "https:"; return x.origin; } catch (e) { return null; }
  }
  function cleanKey(k) { return String(k || "").replace(/[\s"'<>]+/g, ""); }
  function jwtRole(k) { try { return JSON.parse(atob(k.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).role; } catch (e) { return ""; } }
  /* a request could not connect: is the internet down, or is only the Supabase address unreachable? */
  async function diagnose() {
    if (navigator.onLine === false) return "offline";
    try {
      const c = new AbortController(), t = setTimeout(() => c.abort(), 7000);
      await fetch("https://www.gstatic.com/generate_204", { mode: "no-cors", cache: "no-store", signal: c.signal }); clearTimeout(t);
      return "unreachable";
    } catch (e) { return "offline"; }
  }
  const hostOf = () => { try { return new URL(base()).host; } catch (e) { return base() || "the Project URL"; } };
  const UNREACHABLE = () => "The internet works, but this computer could not reach " + hostOf() + ". Check that the Project URL is exactly the one shown in Supabase (Project Settings > API), that the project is not paused (free projects pause after a week of no use: open the Supabase dashboard and click Restore project), and that no firewall, antivirus or VPN is blocking supabase.co.";

  async function call(path, opt = {}, retry = true) {
    const headers = { apikey: cfg.key, "Content-Type": "application/json", ...(opt.headers || {}) };
    if (cfg.access && !path.startsWith("/auth/")) headers.Authorization = "Bearer " + cfg.access;
    let res;
    try { res = await fetch(base() + path, { ...opt, headers }); }
    catch (e) { const err = new Error("offline"); err.offline = true; throw err; }
    if (res.status === 401 && retry && cfg.refresh && !path.startsWith("/auth/")) { await refresh(); return call(path, opt, false); }
    if (!res.ok) {
      let msg = res.status + ""; try { const j = await res.json(); msg = j.msg || j.message || j.error_description || j.error || msg; } catch (e) {}
      const err = new Error(msg); err.status = res.status; throw err;
    }
    const t = await res.text(); return t ? JSON.parse(t) : null;
  }
  function takeSession(j) {
    cfg.access = j.access_token; cfg.refresh = j.refresh_token; cfg.expires = Date.now() + (j.expires_in || 3600) * 1000;
    cfg.email = (j.user && j.user.email) || cfg.email; saveCfg();
  }
  async function refresh() {
    try { takeSession(await call("/auth/v1/token?grant_type=refresh_token", { method: "POST", body: JSON.stringify({ refresh_token: cfg.refresh }) }, false)); }
    catch (e) { if (!e.offline) { cfg.access = ""; cfg.refresh = ""; saveCfg(); setStatus("signin", "Please sign in again."); } throw e; }
  }
  async function ensureToken() { if (cfg.refresh && (!cfg.access || Date.now() > (cfg.expires || 0) - 60000)) await refresh(); }

  async function signIn(url, keyV, email, password) {
    const u = fixed ? fileUrl : normalizeUrl(url || cfg.url), k = fixed ? fileKey : cleanKey(keyV || cfg.key);
    if (fileProblem) throw new Error(fileProblem);
    if (!u) throw new Error("Online sync is not set up yet. The school owner must put the Supabase Project URL in config.js.");
    if (!k) throw new Error("Online sync is not set up yet. The school owner must put the Supabase publishable key in config.js.");
    if (/^sb_secret_/.test(k) || jwtRole(k) === "service_role") throw new Error("That is the secret key. Use the Publishable (anon) key instead. The secret key must never be put in this app.");
    if (/[^\x21-\x7e]/.test(k)) throw new Error("The key has unusual characters. Please copy it again from Supabase (Project Settings > API).");
    if (!String(email || "").trim()) throw new Error("Please type your email address.");
    if (!password) throw new Error("Please type your password.");
    cfg.url = u; cfg.key = k; cfg.email = String(email).trim(); saveCfg(); lastError = "";
    let j;
    try { j = await call("/auth/v1/token?grant_type=password", { method: "POST", body: JSON.stringify({ email: cfg.email, password }) }, false); }
    catch (e) {
      if (!e.offline) throw e;
      if ((await diagnose()) === "offline") throw e;               // really no internet
      const err = new Error(UNREACHABLE()); throw err;              // internet is fine: the address is the problem
    }
    takeSession(j); cfg.baseline = false; saveCfg();     // not finished until this computer has downloaded (or safely uploaded) the school's data
    // the account exists, but is it allowed to use the school's data? (two separate things in Supabase)
    let ok;
    try {
      await call("/rest/v1/docs?select=k:id&limit=1");
      ok = await call("/rest/v1/members?select=email&email=ilike." + encodeURIComponent(cfg.email));
    } catch (e) {
      await signOut();
      if (e.offline) throw e;
      if (e.status === 404 || /schema cache|does not exist|relation/i.test(e.message || ""))
        throw new Error("You signed in, but the school's database tables are missing in Supabase. Open SQL Editor > New query, paste ALL of supabase-setup.sql, press Run, then sign in here again.");
      if (e.status === 401 || e.status === 403 || /permission denied/i.test(e.message || ""))
        throw new Error("You signed in, but Supabase refused access to the school's data (" + e.message + "). Run supabase-setup.sql again in the SQL Editor; it resets the permissions. Then sign in here again.");
      throw e;
    }
    if (!ok || !ok.length) {
      const em = cfg.email; await signOut();
      throw new Error("You signed in correctly, but " + em + " is not on the school's members list. In Supabase, Authentication > Users and the members list are two separate lists, and this app needs the email in both.\n\nFix: open SQL Editor > New query, paste this line, press Run, then sign in here again:\n\ninsert into public.members (email) values ('" + em.replace(/'/g, "''") + "') on conflict do nothing;");
    }
    return true;
  }
  async function signOut() {
    cfg.access = ""; cfg.refresh = ""; cfg.lastRev = 0; cfg.baseline = false; saveCfg(); clearInterval(timer); setStatus("local");
  }
  /* this computer now holds the school's real data, so it may upload its own changes */
  function markBaseline() { cfg.baseline = true; saveCfg(); }
  function forget() { cfg = {}; applyFile(); saveCfg(); clearInterval(timer); setStatus("local"); }

  /* first connection: is there data online already? */
  async function remoteCount() {
    const r = await call("/rest/v1/docs?select=id&deleted=eq.false&limit=1");
    return r ? r.length : 0;
  }
  async function push() {
    if (!cfg.baseline) return 0;          // SAFETY: never upload from a computer that has not yet downloaded the school's data
    const docs = await Store.dirtyDocs(); if (!docs.length) return 0;
    for (let i = 0; i < docs.length; i += 250) {
      const chunk = docs.slice(i, i + 250);
      const rows = await call("/rest/v1/docs?on_conflict=kind,id&select=kind,id,rev", {
        method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=representation" },
        body: JSON.stringify(chunk.map(d => ({ kind: d.kind, id: d.id, data: d.data, deleted: !!d.deleted })))
      });
      const revMap = {}; (rows || []).forEach(r => revMap[r.kind + "/" + r.id] = r.rev);
      await Store.markClean(chunk, revMap);
      (rows || []).forEach(r => cfg.lastSeen = Math.max(cfg.lastSeen || 0, r.rev));
    }
    return docs.length;
  }
  async function pull() {
    const changed = new Set(); let from = Math.max(0, (cfg.lastRev || 0) - 200), got;
    do {
      got = await call("/rest/v1/docs?select=kind,id,data,deleted,rev&rev=gt." + from + "&order=rev.asc&limit=1000") || [];
      (await Store.applyRemote(got)).forEach(k => changed.add(k));
      if (got.length) { from = got[got.length - 1].rev; cfg.lastRev = Math.max(cfg.lastRev || 0, from); }
    } while (got.length === 1000);
    saveCfg();
    return changed;
  }
  /* make the online copy match this computer exactly (deletes online-only records) */
  async function replaceRemote() {
    await ensureToken();
    const local = Store.keys(), extra = []; let from = 0, got;
    do {
      got = await call("/rest/v1/docs?select=kind,id,rev&deleted=eq.false&rev=gt." + from + "&order=rev.asc&limit=1000") || [];
      got.forEach(r => { if (!local.has(r.kind + "/" + r.id)) extra.push({ kind: r.kind, id: r.id, data: null, deleted: true }); });
      if (got.length) from = got[got.length - 1].rev;
    } while (got.length === 1000);
    for (let i = 0; i < extra.length; i += 250)
      await call("/rest/v1/docs?on_conflict=kind,id", { method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=minimal" }, body: JSON.stringify(extra.slice(i, i + 250)) });
    await Store.markAllDirty(); cfg.lastRev = 0; saveCfg();
    await syncNow();
  }
  async function syncNow(quiet) {
    if (!signedIn() || busy || !cfg.baseline) return;
    busy = true; setStatus("syncing");
    try {
      await ensureToken();
      await push();
      const changed = await pull();
      lastOk = Date.now(); setStatus("ok", "");
      if (changed.size && typeof onRemoteChange === "function") onRemoteChange(changed);
    } catch (e) {
      if (e.offline) {
        if ((await diagnose()) === "unreachable") setStatus("error", UNREACHABLE() + " Changes are saved on this computer and will be uploaded later.");
        else setStatus("offline", "No internet. Changes are saved on this computer and will be uploaded later.");
      }
      else if (status !== "signin") { setStatus("error", e.message); if (!quiet) toast("Online sync problem: " + e.message); }
    } finally { busy = false; }
  }
  function start() {
    clearInterval(timer);
    if (signedIn() && cfg.baseline === undefined) { cfg.baseline = (cfg.lastRev || 0) > 0; saveCfg(); }   // sign-ins made before this safety existed
    if (signedIn() && !cfg.baseline) {                                                                      // a sign-in that never finished downloading
      cfg.access = ""; cfg.refresh = ""; cfg.lastRev = 0; saveCfg();
      setStatus("signin", "The last sign-in was not finished, so nothing was uploaded. Please sign in again.");
      return;
    }
    if (signedIn() && Store.emptyAtLoad()) {          // signed in, but this computer's local data is gone: treat it like a brand-new computer
      cfg.access = ""; cfg.refresh = ""; cfg.lastRev = 0; cfg.baseline = false; saveCfg();
      setStatus("signin", "This computer has no saved school data, so please sign in again to download it.");
      return;
    }
    if (!signedIn()) { setStatus(configured() ? "signin" : "local"); return; }
    syncNow(true);
    timer = setInterval(() => { if (!document.hidden) syncNow(true); }, 45000);
  }
  Store.onSaved(() => { if (signedIn()) { clearTimeout(pushTimer); pushTimer = setTimeout(() => syncNow(true), 2500); } });
  window.addEventListener("online", () => syncNow(true));
  window.addEventListener("focus", () => { if (signedIn() && Date.now() - lastOk > 20000) syncNow(true); });

  return {
    signIn, signOut, forget, start, syncNow, markBaseline, replaceRemote, restoreCfg, remoteCount, pull, push, configured, signedIn,
    email: () => signedIn() ? cfg.email : "", cfg: () => ({ url: cfg.url || "", key: cfg.key || "", email: cfg.email || "" }),
    fixed: () => fixed, fileProblem: () => fileProblem, host: () => hostOf(),
    setError: m => setStatus(status, m || ""), status: () => status, lastOk: () => lastOk, lastError: () => lastError, onStatus: f => listeners.push(f),
    resetCursor: () => { cfg.lastRev = 0; saveCfg(); }
  };
})();
