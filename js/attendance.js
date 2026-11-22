"use strict";
/* ================================================================
   Attendance: students (by class) and staff, marked day by day
   att.stu["2026-11-21|5"] = { date, cls, holiday, marks: { studentId: "P" | "A" | "L" | "T" } }
   att.staff["2026-11-21"] = { date, holiday, marks: { staffId: "P" | "A" | "H" | "L" | "T" } }
   ================================================================ */
const ATT_NAMES = { P: "Present", A: "Absent", L: "Leave", T: "Late", H: "Half day" };
function renderAttendance() {
  const s = activeSub("panel-attendance");
  if (s === "staff") renderStaffAtt(); else if (s === "reg") renderRegister(); else renderStuAtt();
}
const rollSort = (a, b) => (num(a.rollNo) - num(b.rollNo)) || String(a.rollNo).localeCompare(String(b.rollNo), undefined, { numeric: true }) || String(a.name).localeCompare(String(b.name));
function stuAttStats(id, from, to) {
  const o = { P: 0, A: 0, L: 0, T: 0, days: 0, pct: 0 };
  Object.values(att.stu).forEach(d => { if (d.holiday || d.date < from || d.date > to) return; const v = d.marks[id]; if (v) { o[v]++; o.days++; } });
  o.pct = o.days ? Math.round((o.P + o.T) / o.days * 100) : 0;
  return o;
}
function staffAttStats(id, from, to) {
  const o = { P: 0, A: 0, L: 0, T: 0, H: 0, days: 0 };
  Object.values(att.staff).forEach(d => { if (d.holiday || d.date < from || d.date > to) return; const v = d.marks[id]; if (v) { o[v]++; o.days++; } });
  return o;
}
function segHTML(id, cur, codes) {
  return '<div class="seg" data-id="' + id + '">' + codes.map(c => '<button type="button" data-v="' + c + '" class="' + (cur === c ? "on" : "") + '" title="' + ATT_NAMES[c] + '">' + c + "</button>").join("") + "</div>";
}
function dayNav(prefix, render) {
  $("#" + prefix + "Date").onchange = render;
  $("#" + prefix + "Prev").onclick = () => { $("#" + prefix + "Date").value = shiftDay($("#" + prefix + "Date").value || today(), -1); render(); };
  $("#" + prefix + "Next").onclick = () => { $("#" + prefix + "Date").value = shiftDay($("#" + prefix + "Date").value || today(), 1); render(); };
  $("#" + prefix + "Today").onclick = () => { $("#" + prefix + "Date").value = today(); render(); };
}

/* ---------- Students ---------- */
function atClassFill() {
  const sel = $("#atClass"), cur = sel.value, cls = classList();
  sel.innerHTML = cls.map(c => "<option" + (c === cur ? " selected" : "") + ">" + esc(c) + "</option>").join("") || '<option value="">No classes</option>';
}
function atDoc(create) {
  const d = $("#atDate").value || today(), c = $("#atClass").value, k = d + "|" + c;
  if (!att.stu[k] && create) att.stu[k] = { date: d, cls: c, holiday: false, marks: {} };
  return att.stu[k];
}
const atStudents = () => activeRows().filter(r => String(r.cls).trim() === $("#atClass").value).sort(rollSort);
function renderStuAtt() {
  if (!$("#atDate").value) $("#atDate").value = today();
  atClassFill();
  const list = atStudents(), doc = atDoc(false), d = $("#atDate").value;
  const dayName = new Date(d + "T00:00:00").toLocaleDateString(undefined, { weekday: "long" });
  if (!list.length) { $("#atSummary").innerHTML = ""; $("#atList").innerHTML = '<div class="empty">No students in this class.</div>'; return; }
  if (doc && doc.holiday) {
    $("#atSummary").innerHTML = "<div><span>" + esc(dayName) + "</span><b>Holiday</b></div>";
    $("#atList").innerHTML = '<div class="holiday-note">This day is marked as a holiday for class ' + esc(doc.cls) + '. <button class="btn sm" id="atUnhol">Undo holiday</button></div>'; return;
  }
  const m = doc ? doc.marks : {}, cnt = { P: 0, A: 0, L: 0, T: 0 };
  list.forEach(r => { const v = m[r.id]; if (v) cnt[v]++; });
  const marked = cnt.P + cnt.A + cnt.L + cnt.T;
  $("#atSummary").innerHTML = "<div><span>" + esc(dayName) + "</span><b>" + esc(fmtDate(d)) + "</b></div><div><span>Students</span><b>" + list.length + "</b></div><div><span>Present</span><b>" + (cnt.P + cnt.T) +
    "</b></div><div><span>Absent</span><b" + (cnt.A ? ' style="color:var(--danger)"' : "") + ">" + cnt.A + "</b></div><div><span>Leave</span><b>" + cnt.L + '</b></div><div class="prog"><span>' +
    (marked < list.length ? (marked ? marked + " of " + list.length + " marked" : "Not marked yet") : "All marked") + '</span><div class="bar"><i style="width:' + (marked / list.length * 100) + '%"></i></div></div>';
  $("#atList").innerHTML = list.map(r => '<div class="att-row"><span class="muted">' + esc(r.rollNo || "") + '</span><span class="nm"><b>' + esc(r.name) + '</b> <span class="muted">' + esc(r.father) + "</span></span>" + segHTML(r.id, m[r.id], ["P", "A", "L", "T"]) + "</div>").join("");
}
$("#atList").addEventListener("click", e => {
  if (e.target.id === "atUnhol") { const d = atDoc(false); if (d) { d.holiday = false; saveAtt(); renderStuAtt(); } return; }
  const b = e.target.closest(".seg button"); if (!b) return;
  const doc = atDoc(true), id = b.closest(".seg").dataset.id;
  if (!Object.keys(doc.marks).length) atStudents().forEach(r => doc.marks[r.id] = "P");   // first click: everyone else present
  doc.marks[id] = b.dataset.v; saveAtt(); renderStuAtt();
});
$("#atClass").onchange = renderStuAtt;
dayNav("at", renderStuAtt);
$("#atAllP").onclick = () => { const doc = atDoc(true); doc.holiday = false; atStudents().forEach(r => doc.marks[r.id] = "P"); saveAtt(); renderStuAtt(); };
$("#atHoliday").onclick = () => {
  const d = $("#atDate").value || today();
  if (!confirm("Mark " + fmtDate(d) + " as a holiday for ALL classes?")) return;
  classList().forEach(c => { const k = d + "|" + c; att.stu[k] = att.stu[k] || { date: d, cls: c, marks: {} }; att.stu[k].holiday = true; });
  logAct("Holiday marked", fmtDate(d)); saveAtt(); renderStuAtt();
};
$("#atWa").onclick = () => {
  const d = $("#atDate").value || today(), items = [];
  Object.values(att.stu).filter(x => x.date === d && !x.holiday).forEach(doc => Object.entries(doc.marks).forEach(([id, v]) => {
    const r = rowById(id); if (v !== "A" || !r) return;
    items.push({ name: r.name, sub: r.father + " &middot; Class " + esc(r.cls), phone: r.phone, key: "abs" + d + id,
      msg: fillTpl(state.settings.waAbsent, { father: r.father, name: r.name, class: [r.cls, r.section].filter(hasVal).join("-"), date: fmtDate(d), school: state.settings.schoolName }) });
  }));
  if (!items.length) return toast("Nobody is marked absent on " + fmtDate(d) + ".");
  openSend("Absent students, " + fmtDate(d), items.length + " student(s) absent in all classes.", items);
};

/* ---------- Staff ---------- */
const saStaff = () => fin.staff.filter(s => s.active !== false);
function saDoc(create) { const d = $("#saDate").value || today(); if (!att.staff[d] && create) att.staff[d] = { date: d, holiday: false, marks: {} }; return att.staff[d]; }
function renderStaffAtt() {
  if (!$("#saDate").value) $("#saDate").value = today();
  const list = saStaff(), doc = saDoc(false), m = doc ? doc.marks : {}, d = $("#saDate").value;
  if (!list.length) { $("#saSummary").innerHTML = ""; $("#saList").innerHTML = '<div class="empty">Add staff in Payroll &gt; Staff first.</div>'; return; }
  const cnt = { P: 0, A: 0, H: 0, L: 0, T: 0 }; list.forEach(s => { if (m[s.id]) cnt[m[s.id]]++; });
  $("#saSummary").innerHTML = "<div><span>" + esc(new Date(d + "T00:00:00").toLocaleDateString(undefined, { weekday: "long" })) + "</span><b>" + esc(fmtDate(d)) + "</b></div><div><span>Staff</span><b>" + list.length +
    "</b></div><div><span>Present</span><b>" + (cnt.P + cnt.T) + "</b></div><div><span>Absent</span><b>" + cnt.A + "</b></div><div><span>Half day</span><b>" + cnt.H + "</b></div><div><span>Leave</span><b>" + cnt.L + "</b></div>";
  $("#saList").innerHTML = list.map(s => '<div class="att-row"><span class="muted">' + esc(s.desig || "") + '</span><span class="nm"><b>' + esc(s.name) + "</b></span>" + segHTML(s.id, m[s.id], ["P", "A", "H", "L", "T"]) + "</div>").join("");
}
$("#saList").addEventListener("click", e => {
  const b = e.target.closest(".seg button"); if (!b) return;
  const doc = saDoc(true);
  if (!Object.keys(doc.marks).length) saStaff().forEach(s => doc.marks[s.id] = "P");
  doc.marks[b.closest(".seg").dataset.id] = b.dataset.v; saveAtt(); renderStaffAtt();
});
dayNav("sa", renderStaffAtt);
$("#saAllP").onclick = () => { const doc = saDoc(true); saStaff().forEach(s => doc.marks[s.id] = "P"); saveAtt(); renderStaffAtt(); };

/* ---------- Monthly register ---------- */
function regData() {
  const ym = $("#rgMonth").value || ymOf(today()), who = $("#rgWho").value;
  const [y, m] = ym.split("-").map(Number), n = new Date(y, m, 0).getDate();
  const days = Array.from({ length: n }, (_, i) => ym + "-" + pad(i + 1));
  let people, docOf;
  if (who === "__staff") { people = fin.staff.filter(s => s.active !== false).map(s => ({ id: s.id, name: s.name, sub: s.desig })); docOf = d => att.staff[d]; }
  else { people = activeRows().filter(r => String(r.cls).trim() === who).sort(rollSort).map(r => ({ id: r.id, name: r.name, sub: r.rollNo })); docOf = d => att.stu[d + "|" + who]; }
  return { ym, who, days, people, docOf };
}
function regTable(forPrint) {
  const { days, people, docOf } = regData();
  let h = '<table class="' + (forPrint ? "dt reg-p" : "reg") + '"><thead><tr><th style="text-align:left">Name</th>' + days.map(d => "<th>" + (+d.slice(8)) + "</th>").join("") +
    "<th>P</th><th>A</th><th>L</th><th>%</th></tr></thead><tbody>";
  people.forEach(p => {
    const c = { P: 0, A: 0, L: 0, T: 0, H: 0 };
    h += '<tr><td class="nm">' + esc(p.name) + (p.sub ? ' <span class="muted">' + esc(p.sub) + "</span>" : "") + "</td>";
    days.forEach(d => { const doc = docOf(d); if (doc && doc.holiday) { h += '<td class="hol">-</td>'; return; } const v = doc && doc.marks[p.id]; if (v) c[v]++; h += '<td class="' + (v || "") + '">' + (v === "P" ? (forPrint ? "P" : "&middot;") : v || "") + "</td>"; });
    const tot = c.P + c.A + c.L + c.T + c.H;
    h += "<td>" + (c.P + c.T + c.H * 0.5) + "</td><td>" + (c.A + c.H * 0.5) + "</td><td>" + c.L + "</td><td>" + (tot ? Math.round((c.P + c.T + c.H * 0.5) / tot * 100) : "") + "</td></tr>";
  });
  return h + "</tbody></table>";
}
function renderRegister() {
  if (!$("#rgMonth").value) $("#rgMonth").value = ymOf(today());
  const sel = $("#rgWho"), cur = sel.value;
  sel.innerHTML = classList().map(c => '<option value="' + esc(c) + '">Class ' + esc(c) + "</option>").join("") + '<option value="__staff">Staff</option>';
  if (cur && [...sel.options].some(o => o.value === cur)) sel.value = cur;
  const { people } = regData();
  $("#rgWrap").innerHTML = people.length ? regTable(false) : '<div class="empty">Nobody to show.</div>';
}
$("#rgMonth").onchange = renderRegister; $("#rgWho").onchange = renderRegister;
$("#rgPrint").onclick = () => {
  const { ym, who, people } = regData(); if (!people.length) return;
  printDoc(docHead("ATTENDANCE REGISTER", (who === "__staff" ? "Staff" : "Class " + esc(who)) + " &middot; " + ymLong(ym)) + regTable(true) +
    '<p class="muted">P present, A absent, L leave, T late, H half day, - holiday. ' + printedOn() + '</p><div class="sig"><div>Class Teacher</div><div>Principal</div></div>', "landscape");
};
document.addEventListener("keydown", e => {
  if (curTab !== "attendance" || /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || "") || $$("dialog").some(d => d.open)) return;
  const s = activeSub("panel-attendance"); if (s === "reg") return;
  if (e.key === "ArrowLeft") $("#" + (s === "staff" ? "sa" : "at") + "Prev").click();
  if (e.key === "ArrowRight") $("#" + (s === "staff" ? "sa" : "at") + "Next").click();
});

/* ================================================================
   Generic "send on WhatsApp" list (absentees, results)
   ================================================================ */
const sentKeys = new Set();
function openSend(title, info, items) {
  $("#sdTitle").textContent = title;
  const noPhone = items.filter(i => !waNumber(i.phone)).length;
  $("#sdInfo").innerHTML = esc(info) + (noPhone ? ' <span style="color:var(--danger)">' + noPhone + (noPhone === 1 ? " has" : " have") + " no phone number.</span>" : "");
  $("#sdList").innerHTML = '<table class="list"><tbody>' + items.map((it, i) => {
    const ok = waNumber(it.phone), sent = sentKeys.has(it.key);
    return '<tr data-i="' + i + '"><td><b>' + esc(it.name) + '</b><div class="muted">' + it.sub + '</div></td><td class="muted">' + (ok ? esc(it.phone) : "No phone") + '</td><td class="acts">' +
      (ok ? '<button class="btn sm wa-btn' + (sent ? " sent" : "") + '">' + (sent ? "Sent &#10003;" : "Send") + "</button>" : "") + "</td></tr>";
  }).join("") + "</tbody></table>";
  $("#sdList")._items = items;
  if (!$("#sendDlg").open) $("#sendDlg").showModal();
}
$("#sdList").addEventListener("click", e => {
  const b = e.target.closest(".wa-btn"); if (!b) return;
  const it = $("#sdList")._items[+b.closest("tr").dataset.i];
  if (waOpen(it.phone, it.msg)) { sentKeys.add(it.key); b.classList.add("sent"); b.innerHTML = "Sent &#10003;"; }
});
