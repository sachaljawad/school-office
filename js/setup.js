"use strict";
/* ================================================================
   Fee structure by class
   ================================================================ */
function structKey(cls) { return Object.keys(state.structure).find(k => key(k) === key(cls)); }
function applyStructure(row, mode) {
  const k = structKey(row.cls); if (!k) return 0;
  const s = state.structure[k]; let n = 0;
  state.feeCols.forEach(c => {
    const v = s[c.id];
    if (hasVal(v) && (mode === "all" || !hasVal(row.fees[c.id]))) { if (row.fees[c.id] !== v) { n++; setFee(row, c.id, v); } }
  });
  return n;
}
function renderStructure() {
  const classes = Object.keys(state.structure).sort((a, b) => classRank(a) - classRank(b) || a.localeCompare(b, undefined, { numeric: true }));
  if (!classes.length) {
    renderCalendar();
    $("#fsWrap").innerHTML = '<div class="empty"><h3>No classes yet</h3>Add your classes one by one above, or click "Add all classes from student list".</div>';
    return;
  }
  let h = '<table class="list"><thead><tr><th>Class</th>' + state.feeCols.map(c => '<th class="r">' + esc(c.name) + "</th>").join("") +
    '<th class="r">Monthly total</th><th class="r">Students</th><th></th></tr></thead><tbody>';
  classes.forEach(cl => {
    const s = state.structure[cl], n = activeRows().filter(r => key(r.cls) === key(cl)).length;
    h += '<tr data-cls="' + esc(cl) + '"><td><b>' + esc(cl) + "</b></td>" +
      state.feeCols.map(c => '<td class="r"><input class="cell" inputmode="decimal" data-col="' + c.id + '" value="' + esc(s[c.id] ?? "") + '"></td>').join("") +
      '<td class="r fs-tot"><b>' + fmt(state.feeCols.reduce((t, c) => t + num(s[c.id]), 0)) + '</b></td><td class="r">' + n +
      '</td><td class="acts"><button class="x-btn" title="Remove class from fee structure">&times;</button></td></tr>';
  });
  $("#fsWrap").innerHTML = h + "</tbody></table>";
  renderCalendar();
}
$("#fsWrap").addEventListener("input", e => {
  const t = e.target, tr = t.closest("tr[data-cls]"); if (!t.dataset.col || !tr) return;
  const s = state.structure[tr.dataset.cls]; s[t.dataset.col] = t.value.trim();
  tr.querySelector(".fs-tot b").textContent = fmt(state.feeCols.reduce((x, c) => x + num(s[c.id]), 0)); save();
});
$("#fsWrap").addEventListener("click", e => {
  const b = e.target.closest(".x-btn"); if (!b) return;
  const cl = b.closest("tr").dataset.cls;
  if (confirm('Remove class "' + cl + '" from the fee structure? (Students are not changed.)')) { delete state.structure[cl]; save(); renderStructure(); }
});
function addStructClass(name) {
  name = String(name || "").trim(); if (!name) return false;
  if (structKey(name)) return false;
  state.structure[name] = {}; return true;
}
$("#fsAddClass").onclick = () => {
  const v = $("#fsNewClass").value.trim(); if (!v) return $("#fsNewClass").focus();
  if (!addStructClass(v)) return toast('Class "' + v + '" is already in the list.');
  $("#fsNewClass").value = ""; save(); renderStructure(); $("#fsNewClass").focus();
};
$("#fsNewClass").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); $("#fsAddClass").click(); } });
$("#fsFromStudents").onclick = () => {
  let n = 0;
  classList().forEach(c => {
    if (addStructClass(c)) {
      n++;
      // start from the most common amounts already used by students of that class
      const rows = state.rows.filter(r => key(r.cls) === key(c));
      state.feeCols.forEach(col => {
        const counts = {}; rows.forEach(r => { const v = String(r.fees[col.id] ?? "").trim(); if (v && num(v)) counts[v] = (counts[v] || 0) + 1; });
        const best = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
        if (best && best[1] >= Math.max(2, rows.length / 2) && !/arrear/i.test(col.name)) state.structure[c][col.id] = best[0];
      });
    }
  });
  save(); renderStructure();
  toast(n ? n + " class(es) added. Amounts most students already pay were filled in; please check them." : "All classes from the student list are already here.");
};
$("#fsFillBlank").onclick = () => {
  let n = 0; activeRows().forEach(r => n += applyStructure(r, "blank"));
  save(); toast(n ? n + " blank fee cell(s) filled from the fee structure." : "Nothing to fill: no blank fee cells for listed classes.");
};
$("#fsApplyAll").onclick = () => {
  const cnt = activeRows().filter(r => structKey(r.cls)).length;
  if (!cnt) return toast("No students are in the classes listed here.");
  if (!confirm("Set the fees of " + cnt + " students from this fee structure?\nOnly fee items filled in above are changed; arrears and other blank items stay as they are.")) return;
  let n = 0; activeRows().forEach(r => n += applyStructure(r, "all")); logAct("Fee structure applied", n + " fee amount(s) updated for " + cnt + " students"); save(); toast(n + " fee amount(s) updated.");
};

/* ================================================================
   Concessions
   ================================================================ */
let ccEdit = null;
function ruleText(c) {
  const target = c.target === "__total" ? "the whole challan" : c.target;
  return (c.kind === "pct" ? num(c.value) + "% of " + target : money(num(c.value)) + " off " + target);
}
function renderConcessions() {
  const sel = $("#ccTarget"), cur = sel.value;
  sel.innerHTML = state.feeCols.map(c => "<option>" + esc(c.name) + "</option>").join("") + '<option value="__total">Whole challan total</option>';
  if (cur) sel.value = cur;
  sibCache = null;
  $("#ccList").innerHTML = state.concessions.length ? state.concessions.map((c, i) => {
    const n = activeRows().filter(r => ruleFor(r) === c).length;
    return '<div class="rule-row" data-i="' + i + '"><b>' + esc(c.name) + "</b><span>" + esc(ruleText(c)) + "</span>" +
      (c.auto === "sibling" ? '<span class="pill">Automatic for siblings</span>' : "") + '<span class="grow"></span><span class="muted">' + n + " student" + (n === 1 ? "" : "s") +
      '</span><button class="btn sm ed">Edit</button><button class="x-btn del" title="Delete">&times;</button></div>';
  }).join("") : '<p class="muted">No concession types yet.</p>';
}
$("#ccList").addEventListener("click", e => {
  const row = e.target.closest(".rule-row"); if (!row) return;
  const c = state.concessions[+row.dataset.i];
  if (e.target.closest(".del")) {
    if (!confirm('Delete the concession "' + c.name + '"? Students who have it will pay the full fee.')) return;
    state.concessions.splice(+row.dataset.i, 1); logAct("Concession deleted", c.name);
    state.rows.forEach(r => { if (key(r.concession) === key(c.name)) r.concession = ""; });
    save(); renderConcessions();
  } else if (e.target.closest(".ed")) {
    ccEdit = c; $("#ccName").value = c.name; $("#ccKind").value = c.kind; $("#ccValue").value = c.value; $("#ccTarget").value = c.target; $("#ccAuto").value = c.auto || "none";
    $("#ccSave").textContent = "Save changes"; $("#ccCancel").style.display = ""; $("#ccFormTitle").textContent = "Edit concession"; $("#ccName").focus();
  }
});
function ccReset() { ccEdit = null; $("#ccForm").reset(); $("#ccSave").textContent = "Add"; $("#ccCancel").style.display = "none"; $("#ccFormTitle").textContent = "Add a concession type"; renderConcessions(); }
$("#ccCancel").onclick = ccReset;
$("#ccForm").addEventListener("submit", e => {
  e.preventDefault();
  const name = $("#ccName").value.trim(), value = num($("#ccValue").value), kind = $("#ccKind").value;
  if (!name || value <= 0) return toast("Please enter a name and a value.");
  if (kind === "pct" && value > 100) return toast("A percentage cannot be more than 100.");
  const clash = state.concessions.find(c => key(c.name) === key(name) && c !== ccEdit);
  if (clash) return toast("A concession with this name already exists.");
  const auto = $("#ccAuto").value;
  if (auto === "sibling") state.concessions.forEach(c => { if (c !== ccEdit) c.auto = "none"; });
  const data = { name, kind, value, target: $("#ccTarget").value, auto };
  if (ccEdit) {
    const old = ccEdit.name; Object.assign(ccEdit, data);
    if (key(old) !== key(name)) state.rows.forEach(r => { if (key(r.concession) === key(old)) r.concession = name; });
  } else state.concessions.push(data);
  logAct("Concession " + (ccEdit ? "changed" : "added"), name + ": " + ruleText(data) + (auto === "sibling" ? ", automatic for siblings" : ""));
  save(); toast("Concession saved."); ccReset();
});


function renderSetup() {
  const s = activeSub("panel-settings");
  if (s === "structure") renderStructure();
  else if (s === "conc") renderConcessions();
  else if (s === "sec") { renderPinBox(); renderUndoPwBox(); renderLastBackup(); }
  else if (s === "sync") renderSyncBox();
  else if (s === "log") renderLog();
}

/* ================================================================
   Fee calendar: when each fee item is charged
   ================================================================ */
function renderCalendar() {
  if (!state.feeCols.length) { $("#calWrap").innerHTML = '<p class="muted">No fee items yet.</p>'; return; }
  const bm = billMonthNo();
  $("#calWrap").innerHTML = '<table class="list"><thead><tr><th>Fee item</th><th>Charged</th><th>Months</th><th>On ' + esc(curMonthLabel()) + ' challans?</th></tr></thead><tbody>' +
    state.feeCols.map(c => {
      const cal = calOf(c.id);
      const on = cal.mode === "every" || (cal.mode === "months" && (!bm || cal.months.includes(bm))) || cal.mode === "once";
      return '<tr data-col="' + c.id + '"><td><b>' + esc(c.name) + '</b></td><td><select class="calMode"><option value="every"' + (cal.mode === "every" ? " selected" : "") + '>Every month</option><option value="months"' +
        (cal.mode === "months" ? " selected" : "") + '>Only in selected months</option><option value="once"' + (cal.mode === "once" ? " selected" : "") + ">One time only</option></select></td><td>" +
        (cal.mode === "months" ? '<div class="month-chips">' + MONTHS.map((m, i) => '<label><input type="checkbox" value="' + (i + 1) + '"' + (cal.months.includes(i + 1) ? " checked" : "") + ">" + m.slice(0, 3) + "</label>").join("") + "</div>"
          : cal.mode === "once" ? '<span class="muted">Charged on the next challan, then not again (until the amount is changed)</span>' : '<span class="muted">-</span>') +
        "</td><td>" + (cal.mode === "once" ? '<span class="muted">If not charged yet</span>' : on ? '<span class="badge b-paid">Yes</span>' : '<span class="badge b-unpaid">No</span>') + "</td></tr>";
    }).join("") + "</tbody></table>";
}
$("#calWrap").addEventListener("change", e => {
  const tr = e.target.closest("tr[data-col]"); if (!tr) return;
  const id = tr.dataset.col, cal = { ...calOf(id), months: [...calOf(id).months] };
  if (e.target.classList.contains("calMode")) { cal.mode = e.target.value; if (cal.mode === "months" && !cal.months.length && billMonthNo()) cal.months = [billMonthNo()]; }
  else { cal.months = [...tr.querySelectorAll(".month-chips input:checked")].map(i => +i.value); }
  state.calendar[id] = cal;
  logAct("Fee calendar changed", (state.feeCols.find(c => c.id === id) || {}).name + ": " + (cal.mode === "every" ? "every month" : cal.mode === "once" ? "one time" : "only " + (calText(id) || "never")));
  save(); renderCalendar();
});

/* ================================================================
   Message wording in Urdu or English
   ================================================================ */
const MSG_UR = {
  waReminder: "السلام علیکم {father} صاحب،\n\nآپ کو یاد دہانی کرائی جاتی ہے کہ {name} (جماعت {class}) کی {months} کی فیس {amount} ابھی تک ادا نہیں ہوئی۔ آخری تاریخ {due} تھی۔\n\nبراہ کرم جلد از جلد فیس جمع کروا دیں۔ اگر آپ فیس ادا کر چکے ہیں تو اس پیغام کو نظر انداز کر دیں۔\n\nشکریہ\n{school}",
  waReceipt: "السلام علیکم {father} صاحب،\n\n{name} (جماعت {class}) کی {month} کی فیس {paid} مورخہ {date} کو وصول ہو گئی ہے۔\nرسید نمبر: {receipt}\n{balance}\n\nشکریہ\n{school}",
  waAbsent: "السلام علیکم {father} صاحب،\n\n{name} (جماعت {class}) آج مورخہ {date} اسکول سے غیر حاضر ہے۔ براہ کرم غیر حاضری کی وجہ سے آگاہ کریں۔\n\nشکریہ\n{school}",
  waResult: "السلام علیکم {father} صاحب،\n\n{exam} میں {name} (جماعت {class}) کا نتیجہ:\nحاصل کردہ نمبر: {obtained} / {total} ({percent}%)\nگریڈ: {grade}   پوزیشن: {position}\n\n{school}"
};
function useMessages(lang) {
  const d = defaultState().settings;
  ["waReminder", "waReceipt", "waAbsent", "waResult"].forEach(k => state.settings[k] = lang === "ur" ? MSG_UR[k] : d[k]);
  save(); bindSettings(); toast(lang === "ur" ? "Urdu messages are now used for WhatsApp." : "English messages are now used for WhatsApp.");
}
$("#msgUrdu").onclick = () => useMessages("ur");
$("#msgEnglish").onclick = () => useMessages("en");

/* ================================================================
   Change log viewer
   ================================================================ */
function logRows() {
  const q = $("#lgSearch").value.trim().toLowerCase(), m = $("#lgMonth").value;
  return logs.filter(l => (!m || l.ts.slice(0, 7) === m) && (!q || (l.action + " " + l.detail + " " + l.user).toLowerCase().includes(q))).slice().reverse();
}
const logById = id => logs.find(l => l.id === id);
const fmtTs = ts => new Date(ts).toLocaleString();
function logStatus(l) {
  if (l.undo) return '<span class="badge b-undo">Undo</span>';
  if (l.undoneBy) { const u = logById(l.undoneBy); return '<span class="badge b-undone">Undone</span>' + (u ? '<div class="muted">' + esc(fmtTs(u.ts)) + "</div>" : ""); }
  return "";
}
function renderLog() {
  const rows = logRows(), shown = rows.slice(0, 500);
  $("#lgWrap").innerHTML = rows.length ? '<table class="list"><thead><tr><th>Date &amp; time</th><th>Who</th><th>What</th><th>Details</th><th>Status</th><th></th></tr></thead><tbody>' +
    shown.map(l => '<tr data-id="' + esc(l.id) + '"' + (l.undoneBy ? ' class="undone"' : l.undo ? ' class="undo-row"' : "") + '><td class="nw">' + esc(fmtTs(l.ts)) + "</td><td>" + esc(l.user) + "</td><td><b>" + esc(l.action) + "</b></td><td>" + esc(l.detail) +
      "</td><td>" + logStatus(l) + '</td><td class="acts">' + (!l.undo && !l.undoneBy && Store.canUndo(l.id) ? '<button class="btn sm lgUndo" title="Undo this change and every change made after it">Undo to here</button>' : "") + "</td></tr>").join("") + "</tbody></table>" +
    (rows.length > 500 ? '<p class="muted" style="padding:8px">Showing the latest 500 of ' + rows.length + ". Export to Excel to see all.</p>" : "")
    : '<div class="empty">Nothing recorded' + ($("#lgSearch").value || $("#lgMonth").value ? " for this search" : " yet") + ".</div>";
  renderUndoHistory();
}
/* the separate record of every undo */
function renderUndoHistory() {
  const list = logs.filter(l => l.undo).slice().reverse();
  $("#lgUndoWrap").innerHTML = list.length ? '<table class="list"><thead><tr><th>Undone on</th><th>Who</th><th>Rolled back to just before</th><th class="r">Changes undone</th><th>What was undone</th></tr></thead><tbody>' +
    list.map(l => { const u = l.undo, en = u.entries || [];
      return '<tr><td class="nw">' + esc(fmtTs(l.ts)) + "</td><td>" + esc(l.user) + "</td><td><b>" + esc(u.toAction || "") + '</b><div class="muted">' + esc(u.toTs ? fmtTs(u.toTs) : "") + '</div></td><td class="r">' + en.length +
        "</td><td><details><summary>Show " + en.length + " change" + (en.length === 1 ? "" : "s") + '</summary><ul class="undo-list">' +
        en.map(e => "<li><span class=\"muted\">" + esc(fmtTs(e.ts)) + " &middot; " + esc(e.user) + "</span><br><b>" + esc(e.action) + "</b> " + esc(e.detail) + "</li>").join("") + "</ul></details></td></tr>"; }).join("") + "</tbody></table>"
    : '<p class="muted">Nothing has been undone.</p>';
}
$("#lgSearch").oninput = renderLog; $("#lgMonth").onchange = renderLog;
$("#lgExport").onclick = () => {
  const rows = logRows(); if (!rows.length) return toast("Nothing to export.");
  const st = l => { if (l.undo) return "Undo"; const u = l.undoneBy && logById(l.undoneBy); return u ? "Undone on " + fmtDate(isoDate(new Date(u.ts))) + " by " + u.user : ""; };
  download(buildXlsx([["Date", "Time", "Who", "What", "Details", "Status"], ...rows.map(l => { const d = new Date(l.ts); return [fmtDate(isoDate(d)), d.toLocaleTimeString(), l.user, l.action, l.detail, st(l)]; })],
    [13, 12, 22, 24, 70, 30], "Change Log"), "Change-Log-" + today() + ".xlsx");
};

/* ================================================================
   Undo password (separate from the 4-digit PIN)
   ================================================================ */
async function undoPwHashOf(pw, salt) {
  if (window.crypto && crypto.subtle && window.TextEncoder) {
    const enc = new TextEncoder(), k = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt: enc.encode("school-office-undo|" + salt), iterations: 150000, hash: "SHA-256" }, k, 256);
    return "p1:" + salt + ":" + [...new Uint8Array(bits)].map(b => b.toString(16).padStart(2, "0")).join("");
  }
  return "f1:" + salt + ":" + pinHash("undo|" + salt + "|" + pw);       /* very old browsers only */
}
async function undoPwMake(pw) { const salt = Math.random().toString(36).slice(2, 12) + Date.now().toString(36); return undoPwHashOf(pw, salt); }
async function undoPwCheck(pw) {
  const stored = state.settings.undoPwHash || "", [alg, salt] = stored.split(":");
  if (!stored || !salt) return false;
  if (alg === "p1" && !(window.crypto && crypto.subtle)) throw new Error("This browser can't check the undo password. Open the app in Chrome or Edge.");
  return (await undoPwHashOf(pw, salt)) === stored;
}
function renderUndoPwBox() {
  const on = !!state.settings.undoPwHash, pw = (id, lbl) => '<div class="field"><label>' + lbl + '</label><input type="password" id="' + id + '" autocomplete="new-password"></div>';
  $("#undoPwBox").innerHTML = (on ? '<p><span class="badge b-paid">Undo password is set</span></p><div class="pin-box">' + pw("upCur", "Current password") + pw("upNew", "New password") + pw("upNew2", "Type new password again") + '<button class="btn primary" id="upChange">Change password</button></div>'
    : '<p><span class="badge b-unpaid">Not set</span> Undo in the Change Log is not possible until a password is set.</p><div class="pin-box">' + pw("upNew", "New password (at least 6 characters)") + pw("upNew2", "Type it again") + '<button class="btn primary" id="upSet">Set undo password</button></div>') +
    '<p class="hint">Give this password only to the person who is allowed to undo changes (for example the principal or owner). If it is forgotten it cannot be recovered.</p>';
}
$("#undoPwBox").addEventListener("click", async e => {
  const id = e.target.id; if (id !== "upSet" && id !== "upChange") return;
  const v = s => ($(s) || {}).value || "";
  if (v("#upNew").length < 6) return toast("The password must be at least 6 characters.");
  if (v("#upNew") !== v("#upNew2")) return toast("The two passwords do not match.");
  e.target.disabled = true;
  try {
    if (id === "upChange" && !(await undoPwCheck(v("#upCur")))) { e.target.disabled = false; return toast("The current password is not correct."); }
    state.settings.undoPwHash = await undoPwMake(v("#upNew"));
    logAct(id === "upSet" ? "Undo password set" : "Undo password changed", "", { sec: true });
    save(); renderUndoPwBox(); toast(id === "upSet" ? "Undo password set." : "Undo password changed.");
  } catch (err) { e.target.disabled = false; toast(err.message); }
});

/* ================================================================
   Undo: roll everything back to just before a change-log entry
   ================================================================ */
let undoTarget = null, undoNet = "local", undoFails = 0, undoWaitUntil = 0;
$("#lgWrap").addEventListener("click", e => { const b = e.target.closest(".lgUndo"); if (b) openUndo(b.closest("tr").dataset.id); });
/* get the newest data and undo points from the other computers first */
async function syncForUndo() {
  if (typeof Sync === "undefined" || !Sync.signedIn()) return "local";
  for (let i = 0; i < 50 && Sync.status() === "syncing"; i++) await new Promise(r => setTimeout(r, 200));
  await Sync.syncNow(true);
  return Sync.status() === "ok" ? "ok" : "offline";
}
async function openUndo(id) {
  const btn = $$("#lgWrap .lgUndo").find(b => b.closest("tr").dataset.id === id);
  if (btn) { btn.disabled = true; btn.textContent = "Getting latest..."; }
  const net = await syncForUndo();
  if (btn) { btn.disabled = false; btn.textContent = "Undo to here"; }
  const target = logById(id), plan = Store.undoPlan(id);
  if (!target || !plan) { toast("This change can no longer be undone (it may have been undone already from another computer)."); return renderLog(); }
  undoTarget = id; undoNet = net;
  const set = new Set(plan.tags), list = logs.filter(l => set.has(l.id) && !l.undo).slice().reverse();
  $("#undoInfo").innerHTML = "Everything back to just before <b>" + esc(target.action) + "</b> (" + esc(fmtTs(target.ts)) + ") will be undone on every computer: <b>" + list.length + " change" + (list.length === 1 ? "" : "s") +
    "</b>, newest first below. The undo is recorded in the Change Log and in Undo history.";
  $("#undoList").innerHTML = list.map(l => '<div class="undo-item"><span class="muted">' + esc(fmtTs(l.ts)) + " &middot; " + esc(l.user) + "</span><br><b>" + esc(l.action) + "</b> " + esc(l.detail) + "</div>").join("");
  const warn = [];
  if (net === "offline") warn.push("This computer can't reach the online data right now. Changes made on other computers that haven't downloaded here yet won't be included. The undo will upload when the internet is back.");
  if (plan.unrecorded.length) warn.push(plan.unrecorded.length + " record" + (plan.unrecorded.length === 1 ? " was" : "s were") + " also changed by a computer running an older version of the app. " + (plan.unrecorded.length === 1 ? "It" : "They") + " will still go back to how " + (plan.unrecorded.length === 1 ? "it was" : "they were") + " at that point.");
  $("#undoWarn").innerHTML = warn.map(w => "<p>" + esc(w) + "</p>").join(""); $("#undoWarn").style.display = warn.length ? "" : "none";
  const noPw = !state.settings.undoPwHash;
  $("#undoPwWrap").style.display = noPw ? "none" : ""; $("#undoNoPw").style.display = noPw ? "" : "none";
  $("#undoGo").disabled = noPw;
  $("#undoPw").value = ""; $("#undoErr").textContent = "";
  $("#undoDlg").showModal(); if (!noPw) $("#undoPw").focus();
}
$("#undoSetPw").onclick = () => { $("#undoDlg").close(); document.querySelector('#panel-settings .subtab[data-sub=sec]').click(); setTimeout(() => { const f = $("#upNew"); if (f) { f.scrollIntoView({ block: "center" }); f.focus(); } }, 50); };
$("#undoForm").addEventListener("submit", async e => {
  e.preventDefault(); if (!undoTarget) return;
  if (Date.now() < undoWaitUntil) { $("#undoErr").textContent = "Too many wrong tries. Please wait " + Math.ceil((undoWaitUntil - Date.now()) / 1000) + " seconds."; return; }
  const btn = $("#undoGo"); btn.disabled = true; $("#undoErr").textContent = "Checking...";
  try {
    if (!(await undoPwCheck($("#undoPw").value))) {
      undoFails++; if (undoFails >= 5) { undoFails = 0; undoWaitUntil = Date.now() + 60000; }
      $("#undoErr").textContent = "Wrong password."; $("#undoPw").value = ""; $("#undoPw").focus(); btn.disabled = false; return;
    }
    undoFails = 0;
    $("#undoErr").textContent = "Undoing...";
    if (undoNet === "ok") await syncForUndo();          /* anything that arrived while the dialog was open */
    const target = logById(undoTarget);
    if (!target || !Store.canUndo(undoTarget)) throw new Error("This change was just undone from another computer.");
    const plan = await Store.undoTo(undoTarget);
    const set = new Set(plan.tags), undone = logs.filter(l => set.has(l.id) && !l.undo);
    const rec = logAct("Changes undone", undone.length + " change" + (undone.length === 1 ? "" : "s") + " undone, back to just before \u201c" + target.action + "\u201d of " + fmtTs(target.ts),
      { undo: { to: target.id, toTs: target.ts, toAction: target.action, records: plan.docs.length, entries: undone.map(l => ({ id: l.id, ts: l.ts, user: l.user, action: l.action, detail: l.detail })) } });
    undone.forEach(l => l.undoneBy = rec.id);
    Store.touch("log"); await Store.flush();
    if (typeof Sync !== "undefined" && Sync.signedIn()) Sync.syncNow(true);   /* send the undo to the other computers now */
    $("#undoDlg").close(); undoTarget = null;
    bindSettings(); renderLogo(); if (typeof updateLockBtn === "function") updateLockBtn();
    renderLog(); toast(undone.length + " change" + (undone.length === 1 ? "" : "s") + " undone.");
  } catch (err) { $("#undoErr").textContent = err.message || "Could not undo."; btn.disabled = false; }
});
