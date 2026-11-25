"use strict";
/* ================================================================
   Local database (IndexedDB) – every student, payment, expense...
   is saved as its own small "document". Only documents that change
   are written, and only those are sent online by sync.js.
   ================================================================ */
const Store = (() => {
  let loadedCount = 0;
  const DBNAME = "school-office", VER = 1;
  let db = null, useLS = false;
  const LSDOCS = "fcg.docs.v3";

  /* ---------- low level ---------- */
  function open() {
    return new Promise(res => {
      try {
        const r = indexedDB.open(DBNAME, VER);
        r.onupgradeneeded = () => { r.result.createObjectStore("docs", { keyPath: "k" }); r.result.createObjectStore("meta", { keyPath: "k" }); };
        r.onsuccess = () => { db = r.result; res(); };
        r.onerror = () => { useLS = true; res(); };
        r.onblocked = () => { useLS = true; res(); };
      } catch (e) { useLS = true; res(); }
    });
  }
  function lsAll() { try { return JSON.parse(localStorage.getItem(LSDOCS) || "{}"); } catch (e) { return {}; } }
  function all(store) {
    if (useLS) { const o = lsAll(); return Promise.resolve(store === "docs" ? Object.values(o.docs || {}) : Object.values(o.meta || {})); }
    return new Promise((res, rej) => { const q = db.transaction(store).objectStore(store).getAll(); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  }
  function putMany(store, items) {
    if (!items.length) return Promise.resolve();
    if (useLS) {
      const o = lsAll(); o[store] = o[store] || {}; items.forEach(it => o[store][it.k] = it);
      try { localStorage.setItem(LSDOCS, JSON.stringify(o)); } catch (e) { toast("This computer's storage is full. Please download a backup."); }
      return Promise.resolve();
    }
    return new Promise((res, rej) => {
      const tx = db.transaction(store, "readwrite"), os = tx.objectStore(store);
      items.forEach(it => os.put(it));
      tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error);
    });
  }
  function clearAll() {
    if (useLS) { localStorage.removeItem(LSDOCS); return Promise.resolve(); }
    return new Promise(res => { const tx = db.transaction(["docs", "meta"], "readwrite"); tx.objectStore("docs").clear(); tx.objectStore("meta").clear(); tx.oncomplete = () => res(); tx.onerror = () => res(); });
  }
  async function getMeta(k, dflt) { const m = (await all("meta")).find(x => x.k === k); return m ? m.v : dflt; }
  function setMeta(k, v) { return putMany("meta", [{ k, v }]); }

  /* ---------- how app data maps to documents ---------- */
  const arrKind = (get, set, sort) => ({ type: "arr", get, set, sort });
  const objKind = (get) => ({ type: "obj", get });
  const CFG = {
    feeCols: [() => state.feeCols, v => state.feeCols = v],
    structure: [() => state.structure, v => state.structure = v],
    calendar: [() => state.calendar, v => state.calendar = v],
    concessions: [() => state.concessions, v => state.concessions = v],
    cats: [() => fin.cats, v => fin.cats = v],
    logo: [() => logo, v => logo = v || ""],
    subjects: [() => exm.subjects, v => exm.subjects = v],
    grading: [() => exm.grading, v => exm.grading = v]
  };
  const KINDS = {
    settings: { type: "single", get: () => state.settings, set: v => state.settings = { ...defaultState().settings, ...v } },
    cfg: { type: "cfg" },
    student: arrKind(() => state.rows, v => state.rows = v, (a, b) => (a.seq || 0) - (b.seq || 0)),
    plan: arrKind(() => state.plans, v => state.plans = v),
    feerec: arrKind(() => fin.records, v => fin.records = v, (a, b) => (a.created || 0) - (b.created || 0)),
    expense: arrKind(() => fin.expenses, v => fin.expenses = v, (a, b) => (a.created || 0) - (b.created || 0)),
    staff: arrKind(() => fin.staff, v => fin.staff = v, (a, b) => (a.seq || 0) - (b.seq || 0)),
    advance: arrKind(() => fin.advances, v => fin.advances = v),
    payroll: objKind(() => fin.payroll),
    att: objKind(() => att.stu),
    satt: objKind(() => att.staff),
    exam: arrKind(() => exm.exams, v => exm.exams = v, (a, b) => String(a.date || "").localeCompare(String(b.date || ""))),
    marks: objKind(() => exm.marks),
    cert: arrKind(() => certs, v => certs = v, (a, b) => (a.created || 0) - (b.created || 0)),
    photo: objKind(() => photos),
    log: arrKind(() => logs, v => logs = v, (a, b) => String(a.ts).localeCompare(String(b.ts)))
  };
  const GROUPS = {
    school: ["settings", "cfg", "student", "plan"], fin: ["feerec", "expense", "staff", "advance", "payroll", "cfg"],
    att: ["att", "satt"], exam: ["exam", "marks", "cfg"], cert: ["cert"], photo: ["photo"], log: ["log"], all: Object.keys(KINDS)
  };
  function entries(kind) {
    const K = KINDS[kind];
    if (K.type === "single") return [["main", K.get()]];
    if (K.type === "cfg") return Object.keys(CFG).map(id => [id, CFG[id][0]()]);
    if (K.type === "arr") return K.get().map(x => [x.id, x]);
    return Object.entries(K.get());
  }
  /* put one document into the in-memory data (used when loading and syncing) */
  function applyDoc(kind, id, data) {
    const K = KINDS[kind]; if (!K) return;
    if (K.type === "single") { if (data) K.set(data); return; }
    if (K.type === "cfg") { if (CFG[id] && data != null) CFG[id][1](data); return; }
    if (K.type === "obj") { const o = K.get(); if (data == null) delete o[id]; else o[id] = data; return; }
    const arr = K.get(), i = arr.findIndex(x => x.id === id);
    if (data == null) { if (i >= 0) arr.splice(i, 1); return; }
    if (i >= 0) arr[i] = data; else arr.push(data);
  }
  function sortAll() { Object.values(KINDS).forEach(K => { if (K.type === "arr" && K.sort) K.get().sort(K.sort); }); }

  /* ---------- change tracking ---------- */
  const last = {};          // kind -> Map(id -> json)
  const revs = new Map();   // "kind/id" -> server revision
  const dirty = new Map();  // "kind/id" -> local version number
  let ver = 0, pending = new Set(), timer = null, listeners = [], frozen = false;
  Object.keys(KINDS).forEach(k => last[k] = new Map());

  function touch(group) { (GROUPS[group] || [group]).forEach(k => pending.add(k)); clearTimeout(timer); timer = setTimeout(flush, 350); }
  async function flush() {
    clearTimeout(timer); if (!pending.size || frozen) return;
    const kinds = [...pending]; pending.clear();
    const out = [];
    kinds.forEach(kind => {
      const seen = new Set(), L = last[kind];
      entries(kind).forEach(([id, obj]) => {
        if (id == null) return;
        seen.add(id); const s = JSON.stringify(obj === undefined ? null : obj);
        if (L.get(id) !== s) { L.set(id, s); out.push(doc(kind, id, obj, false)); }
      });
      [...L.keys()].forEach(id => { if (!seen.has(id)) { L.delete(id); out.push(doc(kind, id, null, true)); } });
    });
    if (!out.length) return;
    try { await putMany("docs", out); } catch (e) { console.error(e); toast("Could not save on this computer. Please download a backup."); }
    listeners.forEach(f => f(out.length));
  }
  function doc(kind, id, data, deleted) {
    const k = kind + "/" + id, v = ++ver; dirty.set(k, v);
    return { k, kind, id, data: data == null ? null : JSON.parse(JSON.stringify(data)), deleted, rev: revs.get(k) || 0, dirty: v };
  }

  /* ---------- loading ---------- */
  async function load() {
    await open();
    let docs = await all("docs");
    if (!docs.length && await migrateOld()) docs = await all("docs");
    docs.forEach(d => {
      revs.set(d.k, d.rev || 0);
      if (d.dirty) { dirty.set(d.k, d.dirty); ver = Math.max(ver, d.dirty); }
      if (d.deleted || !KINDS[d.kind]) return;
      applyDoc(d.kind, d.id, d.data);
      last[d.kind].set(d.id, JSON.stringify(d.data));
    });
    sortAll();
    fixUp();
    loadedCount = docs.length;
    return docs.length;
  }
  /* make older data fit the current version */
  function fixUp() {
    state.settings = { ...defaultState().settings, ...state.settings };
    if (!Array.isArray(state.plans)) state.plans = [];
    if (!state.calendar) state.calendar = {};
    state.rows.forEach((r, i) => { if (!r.seq) r.seq = i + 1; if (!r.fees) r.fees = {}; });
    fin.staff.forEach((s, i) => { if (!s.seq) s.seq = i + 1; });
    if (!exm.grading || !exm.grading.length) exm.grading = DEFAULT_GRADING.slice();
  }
  /* first run of the folder app: bring in data from the old single-file version */
  async function migrateOld() {
    let s = null, f = null, lg = "";
    try { s = JSON.parse(localStorage.getItem("feeChallanGen.v1") || "null"); f = JSON.parse(localStorage.getItem("feeChallanGen.finance.v1") || "null"); lg = localStorage.getItem("feeChallanGen.logo") || ""; } catch (e) {}
    if (!s && !f) return false;
    importLegacy(s, f, lg);
    GROUPS.all.forEach(k => pending.add(k)); await flush();
    return true;
  }
  function importLegacy(s, f, lg) {
    if (s && s.settings) state = { ...defaultState(), ...s, settings: { ...defaultState().settings, ...s.settings } };
    if (f) fin = { records: f.records || [], expenses: f.expenses || [], cats: f.cats && f.cats.length ? f.cats : DEFAULT_CATS.slice(), staff: f.staff || [], payroll: f.payroll || {}, advances: f.advances || [] };
    logo = lg || "";
    fixUp();
  }

  /* ---------- backup & restore ---------- */
  function snapshot() {
    const docs = [];
    Object.keys(KINDS).forEach(kind => entries(kind).forEach(([id, data]) => docs.push({ kind, id, data })));
    return { app: "school-office", version: 3, savedAt: new Date().toISOString(), docs };
  }
  /* replace everything in memory with a backup, then save (deletions included) */
  async function restore(b) {
    state = defaultState(); state.feeCols = []; state.concessions = [];
    fin = { records: [], expenses: [], cats: DEFAULT_CATS.slice(), staff: [], payroll: {}, advances: [] };
    att = { stu: {}, staff: {} }; exm = { subjects: {}, exams: [], marks: {}, grading: DEFAULT_GRADING.slice() };
    certs = []; logs = []; photos = {}; logo = "";
    if (b.docs) b.docs.forEach(d => applyDoc(d.kind, d.id, d.data));
    else if (b.state) { importLegacy(b.state, b.fin, b.logo); }
    else throw new Error("This is not a backup file from this app.");
    sortAll(); fixUp();
    GROUPS.all.forEach(k => pending.add(k)); await flush();
  }
  /* wipe this computer (used before downloading everything from online) */
  async function wipe() {
    frozen = true; await clearAll(); revs.clear(); dirty.clear(); Object.values(last).forEach(m => m.clear());
  }

  /* ---------- used by sync.js ---------- */
  async function dirtyDocs() { await flush(); return (await all("docs")).filter(d => d.dirty && dirty.get(d.k) === d.dirty); }
  async function markClean(sent, revMap) {
    const docs = await all("docs"), byK = new Map(docs.map(d => [d.k, d])), upd = [];
    sent.forEach(s => {
      const d = byK.get(s.k); if (!d) return;
      if (revMap && revMap[s.k]) { d.rev = revMap[s.k]; revs.set(s.k, d.rev); }
      if (d.dirty === s.dirty) { d.dirty = 0; dirty.delete(s.k); }
      upd.push(d);
    });
    await putMany("docs", upd);
  }
  /* apply documents that came from online; returns kinds that changed */
  async function applyRemote(list) {
    const changed = new Set(), puts = [];
    list.forEach(r => {
      const k = r.kind + "/" + r.id;
      if (!KINDS[r.kind] || dirty.has(k)) return;          // local edits win; they will be uploaded
      if ((revs.get(k) || 0) >= r.rev) return;
      revs.set(k, r.rev);
      applyDoc(r.kind, r.id, r.deleted ? null : r.data);
      if (r.deleted) last[r.kind].delete(r.id); else last[r.kind].set(r.id, JSON.stringify(r.data));
      puts.push({ k, kind: r.kind, id: r.id, data: r.deleted ? null : r.data, deleted: !!r.deleted, rev: r.rev, dirty: 0 });
      changed.add(r.kind);
    });
    if (puts.length) { await putMany("docs", puts); sortAll(); fixUp(); sibCache = null; }
    return changed;
  }
  async function markAllDirty() {
    const docs = await all("docs"); docs.forEach(d => { d.dirty = ++ver; dirty.set(d.k, d.dirty); }); await putMany("docs", docs);
  }
  function keys() { const k = new Set(); Object.keys(KINDS).forEach(kind => entries(kind).forEach(([id]) => k.add(kind + "/" + id))); return k; }
  const hasData = () => state.rows.length + fin.records.length + fin.expenses.length + fin.staff.length > 0;

  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => { if (document.hidden) flush(); });

  return { load, touch, flush, snapshot, restore, wipe, dirtyDocs, markClean, applyRemote, markAllDirty, getMeta, setMeta, hasData,
    keys, onSaved: f => listeners.push(f), dirtyCount: () => dirty.size, usingFallback: () => useLS, emptyAtLoad: () => loadedCount === 0 };
})();
