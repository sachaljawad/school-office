"use strict";
/* ================================================================
   Tabs, settings fields and the school logo
   ================================================================ */
const LOCKED_TABS = new Set(["finance", "payroll"]);
let curTab = "home";
function showTab(name) {
  if (LOCKED_TABS.has(name) && !pinOk()) return askPin(() => showTab(name));
  curTab = name;
  $$(".tab").forEach(b => b.classList.toggle("active", b.dataset.tab === name));
  $$(".panel").forEach(p => p.classList.toggle("active", p.id === "panel-" + name));
  renderTab(name);
  checkBackupBanner();
  window.scrollTo(0, 0);
}
function renderTab(name) {
  if (name === "home") renderHome();
  else if (name === "students") renderGrid();
  else if (name === "preview") { renderScope(); renderPreview(); }
  else if (name === "finance") renderFinance();
  else if (name === "payroll") renderPayroll();
  else if (name === "attendance") renderAttendance();
  else if (name === "exams") renderExams();
  else if (name === "settings") renderSetup();
}
/* something changed on another computer: refresh what is on screen */
function onRemoteChange(kinds) {
  bindSettings(); renderLogo();
  if (LOCKED_TABS.has(curTab) && !pinOk()) return;
  const busy = document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && document.activeElement.closest("main");
  if (!busy && !$$("dialog").some(d => d.open)) renderTab(curTab);
}
$$(".tab").forEach(b => b.onclick = () => showTab(b.dataset.tab));
$$("[data-goto]").forEach(b => b.onclick = () => showTab(b.dataset.goto));

/* fields with data-s="..." are bound to state.settings */
function bindSettings() {
  $$("[data-s]").forEach(el => {
    const k = el.dataset.s;
    if (document.activeElement === el) return;
    if (el.type === "checkbox") el.checked = !!state.settings[k]; else el.value = state.settings[k] ?? "";
  });
  $("#brandSchool").textContent = state.settings.schoolName || "";
  $("#recFin").checked = state.settings.recordOnPrint !== false;
}
$$("[data-s]").forEach(el => {
  const k = el.dataset.s;
  const upd = () => { state.settings[k] = el.type === "checkbox" ? el.checked : el.value; if (k === "schoolName") $("#brandSchool").textContent = el.value; save(); };
  el.addEventListener("input", upd); el.addEventListener("change", upd);
});
$("#deviceUser").value = deviceUser();
$("#deviceUser").addEventListener("input", e => { try { localStorage.setItem("fcg.user", e.target.value.trim()); } catch (err) {} });
function renderLogo() { $("#logoPrev").innerHTML = logo ? '<img src="' + logo + '" alt="">' : "No logo"; }
$("#logoFile").onchange = async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  try { logo = await readImage(f, 240, "image/png"); save(); renderLogo(); } catch (err) { toast(err.message); }
};
$("#logoRemove").onclick = () => { logo = ""; save(); renderLogo(); };

/* ================================================================
   Sub-sections for Setup and Payroll
   ================================================================ */
function wireSubtabs(sectionId, onShow) {
  const sec = $("#" + sectionId);
  sec.querySelectorAll(".subtab[data-sub]").forEach(b => b.onclick = () => {
    sec.querySelectorAll(".subtab[data-sub]").forEach(x => x.classList.toggle("active", x === b));
    sec.querySelectorAll(".spanel").forEach(p => p.classList.toggle("active", p.dataset.sp === b.dataset.sub));
    if (onShow) onShow(b.dataset.sub);
  });
}
const activeSub = id => { const b = $("#" + id + " .subtab.active[data-sub]"); return b ? b.dataset.sub : ""; };
/* ================================================================
   Printing documents (receipts, statements, reports, payslips)
   ================================================================ */
function printDoc(html, orient) {
  $("#printArea").innerHTML = '<div class="doc">' + html + "</div>";
  document.body.classList.add("print-doc");
  $("#pageSize").textContent = "@page{size:A4 " + (orient || "portrait") + ";margin:10mm}";
  setTimeout(() => window.print(), 80);
}
window.addEventListener("afterprint", () => {
  if (!document.body.classList.contains("print-doc")) return;
  document.body.classList.remove("print-doc");
  $("#printArea").innerHTML = "";
  $("#pageSize").textContent = "@page{size:A4 landscape;margin:0}";
});
function docHead(title, sub) {
  const S = state.settings;
  return '<div class="dh">' + (logo ? '<img src="' + logo + '" alt="">' : "") + '<div class="t"><h1>' + esc(S.schoolName) + "</h1>" +
    (hasVal(S.address) ? "<span>" + esc(S.address) + "</span>" : "") + (hasVal(S.phone) ? "<span>" + esc(S.phone) + "</span>" : "") +
    '</div><div class="ttl"><b>' + title + "</b>" + (sub ? "<span>" + sub + "</span>" : "") + "</div></div>";
}
const printedOn = () => "Printed on " + fmtDate(today());

/* ================================================================
   WhatsApp helpers
   ================================================================ */
function waNumber(p) {
  let d = String(p || "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("0")) d = "92" + d.slice(1);
  else if (d.length === 10 && d.startsWith("3")) d = "92" + d;
  return d.length >= 11 ? d : "";
}
function waOpen(phone, msg) {
  const n = waNumber(phone);
  if (!n) { toast("No valid phone number. Add the parent's phone in Students & Fees."); return false; }
  window.open("https://wa.me/" + n + "?text=" + encodeURIComponent(msg), "_blank");
  return true;
}
const fillTpl = (t, v) => String(t || "").replace(/\{(\w+)\}/g, (m, k) => v[k] != null ? v[k] : m);
function phoneFor(rec) {
  if (hasVal(rec.phone)) return rec.phone;
  const s = state.rows.find(r => skey(r) === rec.skey); return s ? s.phone : "";
}

/* ================================================================
   PIN lock
   ================================================================ */
function pinHash(p) {
  let h1 = 0xdeadbeef ^ 7, h2 = 0x41c6ce57 ^ 7; const s = "fcg|" + p;
  for (let i = 0; i < s.length; i++) { const ch = s.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
let unlocked = false, pinThen = null;
const pinOk = () => !state.settings.pinHash || unlocked;
function askPin(then) {
  if (pinOk()) return then();
  pinThen = then; $("#pinInput").value = ""; $("#pinErr").textContent = ""; $("#pinDlg").showModal(); $("#pinInput").focus();
}
$("#pinForm").addEventListener("submit", e => {
  e.preventDefault();
  if (pinHash($("#pinInput").value.trim()) !== state.settings.pinHash) { $("#pinErr").textContent = "Wrong PIN. Please try again."; $("#pinInput").value = ""; $("#pinInput").focus(); return; }
  unlocked = true; $("#pinDlg").close(); updateLockBtn();
  const f = pinThen; pinThen = null; if (f) f();
});
function updateLockBtn() { $("#lockBtn").title = state.settings.pinHash ? "Lock the whole system now. A PIN is needed to open it again." : "Set a 4-digit PIN in Setup first, then use this button to lock the system."; }

/* ---------- Lock the whole system ---------- */
const LOCK_KEY = "so.locked";
let lockFails = 0, lockUntil = 0, lockTimer = null;
const isLockedNow = () => { try { return localStorage.getItem(LOCK_KEY) === "1"; } catch (e) { return false; } };
function showLockScreen() {
  const dlg = $("#lockDlg"); $("#lockInput").value = ""; $("#lockErr").textContent = "";
  if (!dlg.open) dlg.showModal();          /* opened last, so it sits on top of any other open window */
  setTimeout(() => $("#lockInput").focus(), 30);
}
function lockSystem() {
  if (!state.settings.pinHash) {
    toast("Set a 4-digit PIN first. Then this button locks the system.");
    showTab("settings"); const sub = document.querySelector('#panel-settings .subtab[data-sub="sec"]'); if (sub) sub.click();
    return;
  }
  unlocked = false;
  try { localStorage.setItem(LOCK_KEY, "1"); } catch (e) {}
  showLockScreen();
}
function unlockSystem() {
  try { localStorage.removeItem(LOCK_KEY); } catch (e) {}
  unlocked = true; lockFails = 0; clearInterval(lockTimer); lastActive = Date.now();
  $("#lockDlg").close(); updateLockBtn();
  const cur = document.querySelector(".tab.active"); if (cur && cur.dataset.tab === "home") showTab("home");
}
function lockInputChanged() {
  const v = $("#lockInput").value.trim();
  if (!state.settings.pinHash) return unlockSystem();
  if (v.length >= 4 && Date.now() >= lockUntil && pinHash(v) === state.settings.pinHash) unlockSystem();   /* opens as soon as the right PIN is typed */
}
$("#lockInput").addEventListener("input", lockInputChanged);
$("#lockForm").addEventListener("submit", e => {
  e.preventDefault();
  if (!state.settings.pinHash) return unlockSystem();
  if (Date.now() < lockUntil) return;
  const v = $("#lockInput").value.trim();
  if (pinHash(v) === state.settings.pinHash) return unlockSystem();
  lockFails++; $("#lockInput").value = "";
  if (lockFails >= 5) {                       /* slow down guessing: wait 30 seconds after 5 wrong tries */
    lockFails = 0; lockUntil = Date.now() + 30000; $("#lockInput").disabled = true; $("#lockGo").disabled = true;
    clearInterval(lockTimer);
    lockTimer = setInterval(() => {
      const left = Math.ceil((lockUntil - Date.now()) / 1000);
      if (left <= 0) { clearInterval(lockTimer); $("#lockInput").disabled = false; $("#lockGo").disabled = false; $("#lockErr").textContent = ""; $("#lockInput").focus(); }
      else $("#lockErr").textContent = "Too many wrong tries. Wait " + left + " seconds.";
    }, 500);
    $("#lockErr").textContent = "Too many wrong tries. Wait 30 seconds.";
  } else { $("#lockErr").textContent = "Wrong PIN. Please try again."; $("#lockInput").focus(); }
});
/* the lock screen cannot be dismissed with Escape or any other way except the PIN */
$("#lockDlg").addEventListener("cancel", e => e.preventDefault());
$("#lockDlg").addEventListener("close", () => { if (isLockedNow() && state.settings.pinHash) setTimeout(showLockScreen, 0); });
$("#lockBtn").onclick = lockSystem;
/* ---------- Automatic lock after no activity ---------- */
let lastActive = Date.now();
function autoLockDue() {
  const mins = Number(state.settings.autoLockMin), ms = (mins > 0 ? mins : 0) * 60000;
  return !!(ms && state.settings.pinHash && !isLockedNow() && Date.now() - lastActive >= ms);
}
function autoLockNow() {
  unlocked = false;
  try { localStorage.setItem(LOCK_KEY, "1"); } catch (e) {}
  showLockScreen();
}
/* Any activity restarts the clock. If the gap was already too long (e.g. the computer was asleep), the first touch locks instead. */
["mousemove", "mousedown", "keydown", "touchstart", "wheel", "scroll", "click"].forEach(t => window.addEventListener(t, e => {
  if (autoLockDue()) { autoLockNow(); e.stopPropagation(); if (e.cancelable) e.preventDefault(); return; }
  lastActive = Date.now();
}, true));
setInterval(() => { if (autoLockDue()) autoLockNow(); }, 15000);
document.addEventListener("visibilitychange", () => { if (!document.hidden && autoLockDue()) autoLockNow(); });
function restoreLockOnStart() {
  if (!isLockedNow()) return;
  if (state.settings.pinHash) showLockScreen(); else { try { localStorage.removeItem(LOCK_KEY); } catch (e) {} }
}
function renderPinBox() {
  const on = !!state.settings.pinHash;
  $("#pinBox").innerHTML = on
    ? '<p><span class="badge b-paid">PIN lock is on</span></p><div class="pin-box"><div class="field"><label>Current PIN</label><input type="password" id="pbCur" inputmode="numeric" class="pin-in" maxlength="8"></div>' +
      '<div class="field"><label>New PIN (4 digits, to change)</label><input type="password" id="pbNew" inputmode="numeric" class="pin-in" maxlength="4"></div>' +
      '<button class="btn primary" id="pbChange">Change PIN</button><button class="btn danger" id="pbOff">Turn off PIN</button></div>'
    : '<div class="pin-box"><div class="field"><label>New PIN (4 digits)</label><input type="password" id="pbNew" inputmode="numeric" class="pin-in" maxlength="4"></div>' +
      '<div class="field"><label>Type it again</label><input type="password" id="pbNew2" inputmode="numeric" class="pin-in" maxlength="4"></div><button class="btn primary" id="pbSet">Turn on PIN lock</button></div>' +
      '<p class="hint">Write the PIN down somewhere safe. If it is forgotten, the data can only be reached by restoring a backup made before the PIN was set.</p>';
}
$("#pinBox").addEventListener("click", e => {
  const id = e.target.id; if (!["pbSet", "pbChange", "pbOff"].includes(id)) return;
  const v = s => ($(s) || {}).value ? $(s).value.trim() : "";
  const valid = p => /^\d{4}$/.test(p);
  if (id === "pbSet") {
    if (!valid(v("#pbNew"))) return toast("The PIN must be exactly 4 digits.");
    if (v("#pbNew") !== v("#pbNew2")) return toast("The two PINs do not match.");
    state.settings.pinHash = pinHash(v("#pbNew")); unlocked = true; toast("PIN lock is now on.");
  } else {
    if (pinHash(v("#pbCur")) !== state.settings.pinHash) return toast("The current PIN is not correct.");
    if (id === "pbOff") { state.settings.pinHash = ""; try { localStorage.removeItem(LOCK_KEY); } catch (e) {} toast("PIN lock turned off."); }
    else { if (!valid(v("#pbNew"))) return toast("The new PIN must be exactly 4 digits."); state.settings.pinHash = pinHash(v("#pbNew")); toast("PIN changed."); }
  }
  save(); updateLockBtn(); renderPinBox();
});

/* ================================================================
   Backup, restore, reminder banner
   ================================================================ */
const LS_BK = "feeChallanGen.lastBackup", LS_BKNAME = "feeChallanGen.lastBackupName", BK_NAME = "School-Office-Backup.json";

/* The backup always goes to ONE file. In Chrome/Edge the user chooses that file once; the app
   remembers it and saves over it every time. Other browsers get a download with the same name. */
const BKDB = {
  open() { return new Promise((res, rej) => { const r = indexedDB.open("school-office-backup", 1); r.onupgradeneeded = () => r.result.createObjectStore("h"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); },
  async get() { try { const db = await this.open(); return await new Promise(res => { const q = db.transaction("h").objectStore("h").get("file"); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }); } catch (e) { return null; } },
  async set(h) { try { const db = await this.open(); await new Promise(res => { const tx = db.transaction("h", "readwrite"); tx.objectStore("h").put(h, "file"); tx.oncomplete = tx.onerror = tx.onabort = () => res(); }); } catch (e) {} }
};
const canPickBackupFile = () => typeof window.showSaveFilePicker === "function";
function backupBlob() { return new Blob([JSON.stringify(Store.snapshot())], { type: "application/json" }); }
async function bkPick() {
  const h = await window.showSaveFilePicker({ suggestedName: BK_NAME, id: "school-office-backup", startIn: "documents", types: [{ description: "School Office backup", accept: { "application/json": [".json"] } }] });
  await BKDB.set(h); return h;
}
async function bkAllowed(h) {
  const o = { mode: "readwrite" };
  try { return (await h.queryPermission(o)) === "granted" || (await h.requestPermission(o)) === "granted"; } catch (e) { return false; }
}
async function bkWrite(h, blob) {   /* the old content is replaced only when the new file is complete */
  const w = await h.createWritable();
  try { await w.write(blob); await w.close(); } catch (e) { try { await w.abort(); } catch (_) {} throw e; }
}
function bkDone(name, msg) {
  try { localStorage.setItem(LS_BK, String(Date.now())); localStorage.setItem(LS_BKNAME, name || ""); } catch (e) {}
  toast(msg); checkBackupBanner(); renderLastBackup();
}
async function bkDownloadFallback() {
  await Store.flush();
  download(backupBlob(), BK_NAME);
  bkDone("", "Backup downloaded as " + BK_NAME + ". Replace your old copy with it.");
  return true;
}
/* returns true when a backup was saved, false when the user cancelled */
async function doBackup(changeFile) {
  if (!canPickBackupFile()) return bkDownloadFallback();
  try {
    let h = changeFile ? null : await BKDB.get();
    if (h && !(await bkAllowed(h))) h = null;
    if (!h) h = await bkPick();
    await Store.flush();
    const blob = backupBlob();
    try { await bkWrite(h, blob); }
    catch (e) { if (changeFile) throw e; h = await bkPick(); await bkWrite(h, blob); }   /* file was moved or deleted: choose again */
    bkDone(h.name, "Backup saved to " + h.name + " (replaced the previous backup).");
    return true;
  } catch (e) {
    if (e && e.name === "AbortError") { toast("Backup was not saved."); return false; }
    console.error(e);
    return bkDownloadFallback();
  }
}
/* a one-off copy to keep somewhere else; does not touch the main backup file */
async function doBackupCopy() {
  await Store.flush();
  download(backupBlob(), "School-Office-Backup-copy-" + today() + ".json");
  toast("A copy was downloaded. Your main backup file was not changed.");
}
$$("[data-backup]").forEach(b => b.onclick = () => askPin(() => doBackup()));
$("#bkChange").onclick = () => askPin(() => doBackup(true));
$("#bkCopy").onclick = () => askPin(doBackupCopy);
$("#bkChange").hidden = !canPickBackupFile();
$$(".restoreInput").forEach(inp => inp.onchange = e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  askPin(async () => {
    try {
      const d = JSON.parse(await f.text());
      if (!d || !(d.app === "school-office" || d.app === "school-fee-challan-generator")) throw new Error("This is not a backup file from this app.");
      if (!confirm("Restore the backup from " + (d.savedAt ? new Date(d.savedAt).toLocaleString() : "file") + "?\n\nThis REPLACES all current data on this computer" + (Sync.signedIn() ? " and online" : "") + ".")) return;
      await Store.restore(d);
      logAct("Backup restored", "From file " + f.name);
      await Store.flush();
      try { localStorage.setItem(LS_BK, String(Date.now())); } catch (err) {}
      if (Sync.signedIn()) await Sync.syncNow();
      location.reload();
    } catch (err) { toast(err.message || "Could not restore this file."); }
  });
});
let bkSnoozed = false;
function lastBackupAt() { try { return +localStorage.getItem(LS_BK) || 0; } catch (e) { return 0; } }
function checkBackupBanner() {
  const days = num(state.settings.backupDays), last = lastBackupAt();
  const online = Sync.signedIn() && Sync.status() === "ok";
  const overdue = days > 0 && Store.hasData() && (!last || Date.now() - last > days * 864e5) && !(online && last);
  const due = overdue && !bkSnoozed;
  $("#bkBanner").hidden = !due;
  if (due) $("#bkText").textContent = last ? "Your last backup was " + Math.floor((Date.now() - last) / 864e5) + " days ago." : "You have not made a backup yet.";
  $("#backupBtn").classList.toggle("due", overdue);
  $("#backupBtn").title = "Back up now. This saves over your one backup file.\n" + (last ? "Last backup: " + new Date(last).toLocaleString() : "No backup made yet.");
}
function renderLastBackup() {
  const last = lastBackupAt(); let nm = ""; try { nm = localStorage.getItem(LS_BKNAME) || ""; } catch (e) {}
  $("#lastBackupTxt").textContent = last ? "Last backup saved on " + new Date(last).toLocaleString() + (nm ? " to the file \u201c" + nm + "\u201d." : ".") : "No backup made yet on this computer.";
  $("#backupBtn").title = "Back up now. This saves over your one backup file.\n" + (last ? "Last backup: " + new Date(last).toLocaleString() : "No backup made yet.");
}
$("#bkLater").onclick = () => { bkSnoozed = true; checkBackupBanner(); };

/* ================================================================
   Online sync: status pill and Setup screen
   ================================================================ */
const SYNC_TEXT = { local: "Local only", ok: "Synced", syncing: "Syncing...", offline: "Offline", error: "Sync problem", signin: "Sign in needed" };
function renderSyncPill() {
  const st = Sync.status(), p = $("#syncPill");
  p.className = "sync-pill " + st;
  let t = SYNC_TEXT[st] || st;
  if (st === "ok" && Sync.lastOk()) { const m = Math.round((Date.now() - Sync.lastOk()) / 60000); t = "Synced" + (m ? " " + m + " min ago" : ""); }
  p.querySelector("span").textContent = t;
  p.title = st === "local" ? "Data is kept on this computer only. Click to set up online sync." : (Sync.lastError() || "Online sync") + (Sync.email() ? "\nSigned in as " + Sync.email() : "");
  if ($("#panel-settings").classList.contains("active") && activeSub("panel-settings") === "sync") renderSyncBox();
}
Sync.onStatus(renderSyncPill);
setInterval(renderSyncPill, 30000);
$("#syncPill").onclick = () => { showTab("settings"); $('#panel-settings .subtab[data-sub="sync"]').click(); };
function syncNoteHtml() {
  return (Sync.fileProblem() ? '<p class="note">' + esc(Sync.fileProblem()) + "</p>" : "") +
    (Sync.lastError() ? '<p class="note" style="white-space:pre-wrap;user-select:text">' + esc(Sync.lastError()) + "</p>" : "");
}
function renderSyncBox() {
  const c = Sync.cfg(), box = $("#syncBox");
  const mode = Sync.signedIn() ? "in" : "form";
  /* The sign-in form must NOT be rebuilt while someone is typing in it (the status pill refreshes
     every 30 seconds and on every sync event). If the form is already on screen, only refresh the message under it. */
  if (mode === "form" && box.dataset.mode === "form" && $("#syForm")) { const n = $("#syNote"); if (n) n.innerHTML = syncNoteHtml(); return; }
  box.dataset.mode = mode;
  if (Sync.signedIn()) {
    box.innerHTML = '<div class="strip"><div><span>Status</span><b>' + esc(SYNC_TEXT[Sync.status()] || Sync.status()) + "</b></div><div><span>Signed in as</span><b>" + esc(Sync.email()) +
      "</b></div><div><span>Last synced</span><b>" + (Sync.lastOk() ? new Date(Sync.lastOk()).toLocaleTimeString() : "-") + "</b></div><div><span>Waiting to upload</span><b>" + Store.dirtyCount() + "</b></div></div>" +
      (Sync.lastError() ? '<p class="note" style="white-space:pre-wrap;user-select:text">' + esc(Sync.lastError()) + "</p>" : "") +
      '<div class="toolbar" style="margin-top:10px"><button class="btn primary" id="syNow">Sync now</button><button class="btn" id="syOut">Sign out</button></div>';
    return;
  }
  /* The Project URL and publishable key are never asked for here: the owner sets them once in config.js */
  const notSet = !Sync.fixed() && !(c.url && c.key);
  box.innerHTML = '<form id="syForm" class="ex-form">' +
    (notSet ? '<p class="note" style="grid-column:span 2;margin:0">Online sync has not been set up yet. The school owner needs to put the Supabase Project URL and publishable key in <b>config.js</b> and redeploy.</p>' :
      '<p class="status" style="grid-column:span 2;margin:0">Sign in with the email and password the school owner gave you.</p>') +
    '<div class="field"><label>Email</label><input id="syEmail" type="email" required value="' + esc(c.email) + '"></div>' +
    '<div class="field"><label>Password</label><input id="syPass" type="password" required></div>' +
    '<div class="ex-actions"><button class="btn primary" type="submit">Sign in &amp; sync</button></div></form>' +
    '<div id="syNote">' + syncNoteHtml() + "</div>";
}
$("#syncBox").addEventListener("click", async e => {
  if (e.target.id === "syNow") { await Sync.syncNow(); renderSyncBox(); }
  if (e.target.id === "syOut" && confirm("Sign out of online sync on this computer? The data stays on this computer.")) { await Sync.signOut(); renderSyncBox(); renderGate(); }
});
/* Sign in, then make this computer match the school's online data BEFORE it is allowed to upload anything. */
async function performSignIn(vUrl, vKey, vEmail, vPass) {
  await Sync.signIn(vUrl, vKey, vEmail, vPass);
  const remote = await Sync.remoteCount(), local = Store.hasData();
  if (remote && local) { askMerge(); return "merge"; }
  if (remote) {
    /* The school already has data online and this computer has none of its own. Download it, and throw away
       anything this computer holds (blank defaults or a stray edit) so it can never overwrite the school's setup. */
    await Store.wipe(); Sync.resetCursor(); await Sync.pull(); Sync.markBaseline();
    toast("Signed in. School data downloaded."); location.reload(); return "reload";
  }
  await Store.markAllDirty(); Sync.resetCursor(); Sync.markBaseline(); await Sync.syncNow(); Sync.start();
  toast("Signed in. This computer's data is being uploaded."); return "uploaded";
}

/* A computer that has no school data and has never signed in must connect to the internet and sign in first. */
function gateOn() { return Sync.configured() && !Sync.signedIn() && !Store.hasData(); }
function renderGate() {
  let g = document.getElementById("signInGate");
  if (!gateOn()) { if (g) g.remove(); return; }
  if (g) return;
  g = document.createElement("div"); g.id = "signInGate";
  g.style.cssText = "position:fixed;inset:0;z-index:9999;background:rgba(20,33,61,.96);display:flex;align-items:center;justify-content:center;padding:16px";
  g.innerHTML = '<form id="gateForm" style="background:#fff;border-radius:14px;padding:26px;max-width:420px;width:100%;box-shadow:0 10px 40px rgba(0,0,0,.35)">' +
    '<h2 style="margin:0 0 6px">Sign in to start</h2>' +
    '<p style="margin:0 0 14px;color:#555;line-height:1.45">This computer has no school data yet. Connect to the internet and sign in so it can first download the school\'s records. This keeps the school\'s information safe from being overwritten.</p>' +
    '<div class="field"><label>Email</label><input id="gateEmail" type="email" autocomplete="username" required></div>' +
    '<div class="field"><label>Password</label><input id="gatePass" type="password" autocomplete="current-password" required></div>' +
    '<p id="gateMsg" style="color:#b42318;white-space:pre-wrap;margin:10px 0 0;min-height:1.2em"></p>' +
    '<button class="btn primary" type="submit" style="margin-top:12px;width:100%">Sign in &amp; download</button></form>';
  document.body.appendChild(g);
  document.getElementById("gateForm").addEventListener("submit", async e => {
    e.preventDefault();
    const btn = e.target.querySelector("button"), msg = document.getElementById("gateMsg");
    const em = document.getElementById("gateEmail").value, pw = document.getElementById("gatePass").value;
    btn.disabled = true; btn.textContent = "Signing in..."; msg.textContent = "";
    try { await performSignIn(undefined, undefined, em, pw); }
    catch (err) { msg.textContent = err.offline ? "No internet connection. Please connect to the internet and try again." : "Could not sign in: " + err.message; }
    finally { btn.disabled = false; btn.innerHTML = "Sign in &amp; download"; renderGate(); }
  });
}
$("#syncBox").addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.target, btn = f.querySelector("button[type=submit]");
  const vUrl = (f.querySelector("#syUrl") || {}).value, vKey = (f.querySelector("#syKey") || {}).value;
  const vEmail = f.querySelector("#syEmail").value, vPass = f.querySelector("#syPass").value;
  btn.disabled = true; btn.textContent = "Signing in...";
  Sync.setError("");
  try {
    const how = await performSignIn(vUrl, vKey, vEmail, vPass);
    if (how !== "uploaded") return;
  } catch (err) {
    Sync.setError(err.offline ? "No internet connection. Please check this computer's internet and try again." : "Could not sign in: " + err.message);
    toast(err.offline ? "No internet connection." : "Could not sign in. Please read the message under the form.");
  }
  finally { if (btn.isConnected) { btn.disabled = false; btn.innerHTML = "Sign in &amp; sync"; } renderSyncBox(); renderSyncPill(); }
});
function askMerge() { $("#mergeDlg").showModal(); }
$$("[data-merge]").forEach(b => b.onclick = async () => {
  $("#mergeDlg").close();
  const v = b.dataset.merge;
  if (v === "cancel") { await Sync.signOut(); renderSyncBox(); return; }
  if (v === "remote") {
    if (!confirm("Replace this computer's data with the online data? Download a backup first if you are not sure.")) { await Sync.signOut(); renderSyncBox(); return; }
    await Store.wipe(); Sync.resetCursor(); await Sync.pull(); Sync.markBaseline(); location.reload(); return;
  }
  const typed = prompt("DANGER: this REPLACES ALL of the school's online data with what is on THIS computer (" + state.rows.length + " students, " + fin.records.length + " fee records, " + fin.staff.length + " staff). Every other computer will receive it too.\n\nIf you are not completely sure, Cancel and choose \"Use the online data\" instead.\n\nType REPLACE to continue.");
  if (typed !== "REPLACE") { await Sync.signOut(); renderSyncBox(); return; }
  try { Sync.markBaseline(); await Sync.replaceRemote(); Sync.start(); logAct("Online data replaced", "Uploaded this computer's data"); toast("This computer's data was uploaded."); }
  catch (err) { toast("Upload failed: " + err.message); }
  renderSyncBox();
});
