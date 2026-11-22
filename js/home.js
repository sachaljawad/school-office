"use strict";
/* ================================================================
   Home: today at a glance
   ================================================================ */
function renderHome() {
  const now = new Date(), d = today(), name = deviceUser();
  const h = now.getHours();
  $("#homeHello").textContent = "Assalam-o-Alaikum" + (name ? ", " + name.split(/[ (]/)[0] : "");
  $("#homeDate").textContent = now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" }) + " · " + (state.settings.schoolName || "");
  const act = activeRows(), cls = classList();
  // attendance today
  let pres = 0, marked = 0, absent = 0, clsMarked = 0;
  cls.forEach(c => { const doc = att.stu[d + "|" + c]; if (doc && !doc.holiday && Object.keys(doc.marks).length) { clsMarked++; Object.values(doc.marks).forEach(v => { marked++; if (v === "P" || v === "T") pres++; if (v === "A") absent++; }); } });
  const fOk = pinOk();
  const pays = []; fin.records.forEach(r => r.payments.forEach(p => { if (p.date === d && realPay(p)) pays.push({ r, p }); }));
  const coll = pays.reduce((s, x) => s + num(x.p.amount), 0);
  const outRecs = fin.records.filter(r => rc(r).out > 0), outAmt = outRecs.reduce((s, r) => s + rc(r).out, 0);
  const lockedK = (t) => '<div class="kpi locked"><span>' + t + '</span><b>Locked</b><small><a href="#" class="unlockLink">Unlock with PIN</a></small></div>';
  $("#homeKpis").innerHTML =
    '<div class="kpi"><span>Students studying</span><b>' + act.length + "</b><small>" + cls.length + " classes &middot; " + fin.staff.filter(s => s.active !== false).length + " staff</small></div>" +
    '<div class="kpi"><span>Attendance today</span><b>' + (marked ? Math.round(pres / marked * 100) + "%" : "-") + "</b><small>" + (cls.length ? clsMarked + " of " + cls.length + " classes marked" + (absent ? " &middot; " + absent + " absent" : "") : "No classes yet") + "</small></div>" +
    (fOk ? '<div class="kpi"><span>Fees received today</span><b>' + money(coll) + "</b><small>" + pays.length + " payment(s)</small></div>" +
      '<div class="kpi"><span>Fees outstanding</span><b>' + money(outAmt) + "</b><small>" + new Set(outRecs.map(r => r.skey)).size + " student(s) owe fees</small></div>"
      : lockedK("Fees received today") + lockedK("Fees outstanding"));
  // due soon & overdue
  if (!fOk) $("#homeDue").innerHTML = '<p class="muted">Finance is locked. <a href="#" class="unlockLink">Unlock with PIN</a> to see dues.</p>';
  else {
    const soon = shiftDay(d, 7), list = outRecs.filter(r => r.dueDate && r.dueDate <= soon).sort((a, b) => a.dueDate.localeCompare(b.dueDate) || rc(b).out - rc(a).out);
    $("#homeDue").innerHTML = list.length ? '<table class="list"><tbody>' + list.slice(0, 8).map(r => '<tr data-id="' + r.id + '"><td><b>' + esc(r.name) + '</b><div class="muted">Class ' + esc(r.cls) + " &middot; " + esc(r.month) +
      "</div></td><td>" + badge(rc(r).st) + '<div class="muted">due ' + esc(fmtDate(r.dueDate)) + '</div></td><td class="r"><b>' + fmt(rc(r).out) + '</b></td><td class="acts"><button class="btn sm primary hpay">Receive</button></td></tr>').join("") + "</tbody></table>" +
      (list.length > 8 ? '<p class="muted">and ' + (list.length - 8) + " more.</p>" : "")
      : '<p class="muted">' + (fin.records.length ? "Nothing due in the next 7 days." : "No challans recorded yet. Print challans to start tracking fees.") + "</p>";
  }
  // today list
  const items = [];
  const md = d.slice(5), bdays = act.filter(r => r.dob && r.dob.slice(5) === md);
  if (bdays.length) items.push(["Birthdays today", bdays.map(r => esc(r.name) + " (" + esc(r.cls) + ")").join(", ")]);
  const recM = curMonthLabel(), recN = fin.records.filter(r => r.month === recM).length;
  items.push(["Challans for " + esc(recM), recN ? recN + " of " + act.length + " recorded" : '<a href="#" data-goto2="preview">Not printed yet</a>']);
  if (fOk) {
    const sh = fin.payroll[ymOf(d)], unpaid = sh ? Object.values(sh.rows).filter(r => !r.paidDate) : [];
    items.push(["Salaries for " + ymLabel(ymOf(d)), !fin.staff.length ? "No staff added" : !sh ? '<a href="#" data-goto2="payroll">Sheet not created</a>' : unpaid.length ? unpaid.length + " unpaid (" + money(unpaid.reduce((s, r) => s + prNet(r), 0)) + ")" : "All paid"]);
    const exp = fin.expenses.filter(x => x.date === d).reduce((s, x) => s + num(x.amount), 0);
    items.push(["Expenses today", money(exp)]);
  }
  if (cls.length && clsMarked < cls.length) items.push(["Attendance", '<a href="#" data-goto2="attendance">' + (cls.length - clsMarked) + " class(es) not marked yet</a>"]);
  items.push(["Data", Sync.signedIn() ? "Online sync: " + esc(SYNC_TEXT[Sync.status()] || Sync.status()) : (lastBackupAt() ? "Last backup " + new Date(lastBackupAt()).toLocaleDateString() : '<a href="#" class="bkLink">No backup yet</a>')]);
  $("#homeToday").innerHTML = '<ul class="today-list">' + items.map(i => "<li><span>" + i[0] + "</span><span>" + i[1] + "</span></li>").join("") + "</ul>";
  // recent activity
  const recent = logs.slice(-8).reverse();
  $("#homeLog").innerHTML = recent.length ? recent.map(l => '<div class="log-line"><time>' + esc(new Date(l.ts).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })) +
    "</time><span><b>" + esc(l.action) + "</b> " + esc(l.detail) + ' <span class="muted">by ' + esc(l.user) + "</span></span></div>").join("") : '<p class="muted">Nothing yet. Changes and payments will appear here.</p>';
}
$("#panel-home").addEventListener("click", e => {
  const a = e.target.closest("a, button"); if (!a) return;
  if (a.classList.contains("unlockLink")) { e.preventDefault(); askPin(renderHome); }
  else if (a.dataset.goto2) { e.preventDefault(); showTab(a.dataset.goto2); }
  else if (a.classList.contains("bkLink")) { e.preventDefault(); askPin(doBackup); }
  else if (a.classList.contains("hpay")) { const rec = fin.records.find(r => r.id === a.closest("tr").dataset.id); if (rec) openPay(rec); }
  else if (a.dataset.hgo === "fees") showTab("finance"), showFtab("fees");
  else if (a.dataset.hgo === "log") { showTab("settings"); $('#panel-settings .subtab[data-sub="log"]').click(); }
});
$("#qPay").onclick = openQuickPay;
$("#qAdmit").onclick = () => { showTab("students"); openProfile(null); };
