"use strict";
/* ================================================================
   STAFF & PAYROLL
   ================================================================ */
const ymNow = () => ymOf(today());
const staffById = id => fin.staff.find(s => s.id === id);
/* Net payable this month. "arrears" is salary left unpaid in an earlier month and carried into this one. */
const prNet = r => num(r.basic) + num(r.allow) + num(r.bonus) + num(r.arrears) - num(r.deduct) - num(r.advRec);
/* what was actually handed over (older records without paidAmt were paid in full) */
const prPaid = r => !r.paidDate ? 0 : (r.paidAmt === undefined || r.paidAmt === "" ? prNet(r) : num(r.paidAmt));
/* unpaid part of a paid row, moved to the next month's salary */
const prCarry = r => r.paidDate ? Math.max(0, prNet(r) - prPaid(r)) : 0;
const ymShift = (ym, d) => { const [y, m] = ym.split("-").map(Number), t = y * 12 + (m - 1) + d; return Math.floor(t / 12) + "-" + String(t % 12 + 1).padStart(2, "0"); };
const ymNext = ym => ymShift(ym, 1), ymPrev = ym => ymShift(ym, -1);
/* amount carried into month ym for a staff member from the month before */
function carryInto(ym, sid) { const p = fin.payroll[ymPrev(ym)], r = p && p.rows[sid]; return r ? prCarry(r) : 0; }
function advBalance(sid) {
  const given = fin.advances.filter(a => a.staffId === sid).reduce((s, a) => s + num(a.amount), 0);
  let back = 0; Object.values(fin.payroll).forEach(sh => { const r = sh.rows[sid]; if (r && r.paidDate) back += num(r.advRec); });
  return given - back;
}
function renderPayroll() {
  const s = activeSub("panel-payroll");
  if (s === "staff") renderStaff(); else if (s === "adv") renderAdvances(); else renderSheet();
}
function sheetRows(ym) {
  const sh = fin.payroll[ym]; if (!sh) return [];
  const order = fin.staff.map(s => s.id);
  return Object.keys(sh.rows).sort((a, b) => order.indexOf(a) - order.indexOf(b)).map(id => ({ sid: id, s: staffById(id) || { name: "(removed)", desig: "" }, r: sh.rows[id] }));
}
function newSheetRow(s, ym) {
  const c = ym ? carryInto(ym, s.id) : 0;
  return { basic: String(num(s.basic)), allow: String(num(s.allow) || ""), bonus: "", arrears: c ? String(c) : "", arrearsFrom: c ? ymPrev(ym) : "", deduct: "", advRec: "", paidDate: "", method: "", expId: "" };
}
/* staff who should be on a new sheet: everyone working, plus anyone who left but is still owed a carried amount */
const sheetStaff = ym => fin.staff.filter(s => s.active !== false || carryInto(ym, s.id) > 0);
function renderSheet() {
  if (!$("#psMonth").value) $("#psMonth").value = ymNow();
  const ym = $("#psMonth").value, sh = fin.payroll[ym], wrap = $("#psWrap");
  if (!fin.staff.length) {
    $("#psSummary").innerHTML = "";
    wrap.innerHTML = '<div class="empty"><h3>No staff added yet</h3>Add your staff and their salaries first.<div class="actions"><button class="btn primary" onclick="document.querySelector(\'#panel-payroll .subtab[data-sub=staff]\').click()">Add staff</button></div></div>';
    return;
  }
  if (!sh) {
    $("#psSummary").innerHTML = "";
    wrap.innerHTML = '<div class="empty"><h3>No salary sheet for ' + ymLabel(ym) + ' yet</h3>It will list all working staff with their salaries, ready to adjust and pay.<div class="actions"><button class="btn primary" id="psCreate">Create salary sheet for ' + ymLabel(ym) + "</button></div></div>";
    return;
  }
  const rows = sheetRows(ym);
  let tot = 0, paid = 0, carried = 0, nPaid = 0;
  rows.forEach(x => { tot += prNet(x.r); if (x.r.paidDate) { paid += prPaid(x.r); carried += prCarry(x.r); nPaid++; } });
  $("#psSummary").innerHTML = "<div><span>Staff</span><b>" + rows.length + "</b></div><div><span>Total payable</span><b>" + money(tot) + "</b></div><div><span>Paid</span><b>" + money(paid) +
    "</b></div>" + (carried ? '<div><span>Carried to ' + ymLabel(ymNext(ym)) + '</span><b style="color:#8a5a00">' + money(carried) + "</b></div>" : "") +
    "<div><span>Still to pay</span><b>" + money(tot - paid - carried) + '</b></div><div class="prog"><span>' + nPaid + " of " + rows.length + ' paid</span><div class="bar"><i style="width:' + (rows.length ? nPaid / rows.length * 100 : 0) + '%"></i></div></div>';
  const cell = (x, f) => '<td class="r"><input class="cell" inputmode="decimal" data-f="' + f + '" value="' + esc(x.r[f] ?? "") + '"' + (x.r.paidDate ? " disabled" : "") + "></td>";
  let h = '<table class="list"><thead><tr><th>Staff member</th><th class="r">Basic</th><th class="r">Allowances</th><th class="r">Bonus</th><th class="r" title="Salary left unpaid last month and carried into this month">Arrears b/f</th><th class="r">Deductions</th><th class="r">Advance recovery</th><th class="r">Net payable</th><th class="r">Paid</th><th>Status</th><th></th></tr></thead><tbody>';
  rows.forEach(x => {
    const ab = advBalance(x.sid);
    h += '<tr data-sid="' + x.sid + '"' + (x.r.paidDate ? ' class="done"' : "") + "><td><b>" + esc(x.s.name) + '</b><div class="muted">' + esc(x.s.desig) + "</div></td>" + cell(x, "basic") + cell(x, "allow") + cell(x, "bonus") +
      cell(x, "arrears").replace(/<\/td>$/, (num(x.r.arrears) && x.r.arrearsFrom ? '<div class="muted">from ' + esc(ymLabel(x.r.arrearsFrom)) + "</div>" : "") + "</td>") + cell(x, "deduct") +
      '<td class="r"><input class="cell" inputmode="decimal" data-f="advRec" value="' + esc(x.r.advRec ?? "") + '"' + (x.r.paidDate ? " disabled" : "") + ">" + (ab > 0 ? '<div class="muted">' + (x.r.paidDate ? "Still to recover: " : "Advance due: ") + fmt(ab) + "</div>" : "") +
      '</td><td class="r net"><b>' + fmt(prNet(x.r)) + '</b></td><td class="r">' + (x.r.paidDate ? "<b>" + fmt(prPaid(x.r)) + "</b>" + (prCarry(x.r) ? '<div class="carry-note">' + fmt(prCarry(x.r)) + " carried to " + esc(ymLabel(ymNext(ym))) + "</div>" : "") : '<span class="muted">-</span>') +
      "</td><td>" + (x.r.paidDate ? (prCarry(x.r) ? '<span class="badge b-partial">Part paid</span>' : '<span class="badge b-paid">Paid</span>') + '<div class="muted">' + esc(fmtDate(x.r.paidDate)) + " &middot; " + esc(x.r.method) + "</div>" + (x.r.payNote ? '<div class="muted">' + esc(x.r.payNote) + "</div>" : "") : '<span class="badge b-unpaid">Unpaid</span>') +
      '</td><td class="acts">' + (x.r.paidDate ? '<button class="btn sm slip">Payslip</button><button class="btn sm undo">Undo</button>' : '<button class="btn sm primary pay">Pay</button><button class="btn sm slip">Payslip</button><button class="x-btn rm" title="Remove from this month">&times;</button>') + "</td></tr>";
  });
  wrap.innerHTML = h + '</tbody><tfoot><tr><td colspan="7"><b>Total</b></td><td class="r"><b>' + fmt(tot) + '</b></td><td class="r"><b>' + fmt(paid) + "</b></td><td colspan=\"2\"></td></tr></tfoot></table>";
}
$("#psMonth").onchange = renderSheet;
$("#psWrap").addEventListener("input", e => {
  const t = e.target, tr = t.closest("tr[data-sid]"); if (!t.dataset.f || !tr) return;
  const r = fin.payroll[$("#psMonth").value].rows[tr.dataset.sid]; r[t.dataset.f] = t.value.trim();
  if (t.dataset.f === "arrears") r.arrearsFrom = "";   /* typed by hand, e.g. dues from before the app was used */
  tr.querySelector(".net b").textContent = fmt(prNet(r)); saveFin();
});
$("#psWrap").addEventListener("change", e => { if (e.target.dataset.f) renderSheet(); });
/* Pay a salary. amount (optional) is what is handed over now; anything less than the net payable
   is carried forward and added to the next month's salary as "Arrears b/f". */
function paySalary(ym, sid, method, amount, date, note) {
  const r = fin.payroll[ym].rows[sid], s = staffById(sid) || { name: "Staff" }, net = prNet(r);
  if (net < 0) { toast("Net salary of " + s.name + " is negative. Please check the deductions."); return false; }
  const amt = amount === undefined ? net : Math.round(num(amount) * 100) / 100;
  if (amt < 0) { toast("The amount paid cannot be negative."); return false; }
  if (amt > net) { toast("The amount paid (" + money(amt) + ") is more than the net payable (" + money(net) + "). Add the extra as a Bonus instead."); return false; }
  const carry = Math.round((net - amt) * 100) / 100, nym = ymNext(ym), nr = fin.payroll[nym] && fin.payroll[nym].rows[sid];
  if (carry > 0 && nr && nr.paidDate) { toast(s.name + "'s salary for " + ymLabel(nym) + " is already paid, so the balance can't be carried there. Undo that payment first."); return false; }
  r.paidDate = date || today(); r.method = method; r.paidAmt = String(amt); r.payNote = String(note || "").trim();
  if (carry > 0) {
    logAct(amt ? "Salary part-paid" : "Salary deferred", s.name + ", " + ymLabel(ym) + ": paid " + money(amt) + " of " + money(net) + " (" + method + "). " + money(carry) + " carried to " + ymLabel(nym) + (r.payNote ? ". Reason: " + r.payNote : ""));
    if (nr) { nr.arrears = String(carry); nr.arrearsFrom = ym; }   /* next sheet already exists: put the balance on it now */
  } else logAct("Salary paid", s.name + ", " + ymLabel(ym) + ": " + money(amt) + " (" + method + ")" + (r.payNote ? ". Note: " + r.payNote : ""));
  if (amt > 0) {
    const x = { id: uid(), created: Date.now(), date: r.paidDate, cat: "Salaries", desc: "Salary " + ymLabel(ym) + " - " + s.name + (hasVal(s.desig) ? " (" + s.desig + ")" : "") + (carry > 0 ? " - part payment, " + fmt(carry) + " carried to " + ymLabel(nym) : ""),
      to: s.name, amount: amt, method, ref: "", link: "pay:" + ym + ":" + sid };
    fin.expenses.push(x); r.expId = x.id;
    if (!fin.cats.some(c => key(c) === "salaries")) fin.cats.push("Salaries");
  }
  return true;
}
/* clear a payment; also takes the carried balance back off next month's sheet */
function clearSalaryPayment(ym, sid) {
  const r = fin.payroll[ym].rows[sid], nr = fin.payroll[ymNext(ym)] && fin.payroll[ymNext(ym)].rows[sid];
  if (nr && !nr.paidDate && nr.arrearsFrom === ym) { nr.arrears = ""; nr.arrearsFrom = ""; }
  r.paidDate = ""; r.method = ""; r.expId = ""; r.paidAmt = ""; r.payNote = "";
}
/* a payment can't be undone while next month's paid salary already includes its carried balance */
function carryLocked(ym, sid) {
  const r = fin.payroll[ym].rows[sid], nr = fin.payroll[ymNext(ym)] && fin.payroll[ymNext(ym)].rows[sid];
  return prCarry(r) > 0 && nr && nr.paidDate && nr.arrearsFrom === ym;
}

/* ---------- Pay one salary (full or part) ---------- */
let salCtx = null;
function openSalaryDialog(ym, sid) {
  const r = fin.payroll[ym].rows[sid], s = staffById(sid) || { name: "Staff", desig: "" }, net = prNet(r);
  if (net < 0) return toast("Net salary of " + s.name + " is negative. Please check the deductions.");
  salCtx = { ym, sid, net };
  const line = (a, b, neg) => num(b) ? "<div><span>" + a + "</span><b>" + (neg ? "- " : "") + fmt(num(b)) + "</b></div>" : "";
  $("#salInfo").innerHTML = "<b>" + esc(s.name) + "</b>" + (s.desig ? " (" + esc(s.desig) + ")" : "") + " &middot; salary for " + esc(ymLabel(ym));
  $("#salSum").innerHTML = line("Basic + allowances", num(r.basic) + num(r.allow)) + line("Bonus", r.bonus) + line("Arrears from " + (r.arrearsFrom ? ymLabel(r.arrearsFrom) : "earlier"), r.arrears) +
    line("Deductions", r.deduct, true) + line("Advance recovery", r.advRec, true) + '<div class="tot"><span>Net payable</span><b>' + money(net) + "</b></div>";
  $("#salAmt").value = String(net); $("#salDate").value = today(); $("#salMethod").value = $("#psMethod").value; $("#salNote").value = "";
  salHint(); $("#salDlg").showModal(); $("#salAmt").select();
}
function salHint() {
  if (!salCtx) return;
  const v = $("#salAmt").value.trim(), amt = num(v), carry = salCtx.net - amt, h = $("#salHint");
  $("#salNoteWrap").style.display = carry > 0 ? "" : "none";
  if (v === "" || !isFinite(parseFloat(v.replace(/[,\s]/g, "")))) { h.className = "sal-hint bad"; h.textContent = "Enter the amount being paid now (0 if nothing can be paid this month)."; return; }
  if (amt < 0) { h.className = "sal-hint bad"; h.textContent = "The amount cannot be negative."; return; }
  if (carry < 0) { h.className = "sal-hint bad"; h.textContent = "This is more than the net payable. Add the extra as a Bonus in the sheet instead."; return; }
  if (carry === 0) { h.className = "sal-hint ok"; h.textContent = "Full salary paid. Nothing is carried forward."; return; }
  h.className = "sal-hint part";
  h.innerHTML = "<b>" + money(carry) + "</b> will be carried forward and added to " + esc(ymLabel(ymNext(salCtx.ym))) + "'s salary as arrears. This is recorded on the salary sheet, the payslip and the change log.";
}
$("#salAmt").addEventListener("input", salHint);
$("#salFull").onclick = () => { if (salCtx) { $("#salAmt").value = String(salCtx.net); salHint(); } };
$("#salForm").addEventListener("submit", e => {
  e.preventDefault(); if (!salCtx) return;
  const { ym, sid, net } = salCtx, v = $("#salAmt").value.trim();
  if (v === "" || !isFinite(parseFloat(v.replace(/[,\s]/g, "")))) return salHint();
  const amt = num(v);
  if (amt === 0 && !confirm("Nothing will be paid for " + ymLabel(ym) + ". The whole " + money(net) + " will be carried to " + ymLabel(ymNext(ym)) + ". Continue?")) return;
  if (paySalary(ym, sid, $("#salMethod").value, amt, $("#salDate").value || today(), $("#salNote").value)) {
    $("#salDlg").close(); salCtx = null; saveFin(); renderSheet();
    toast(amt < net ? money(amt) + " paid. " + money(net - amt) + " carried to " + ymLabel(ymNext(ym)) + "." : "Salary paid and added to expenses.");
  }
});
$("#psWrap").addEventListener("click", e => {
  if (e.target.id === "psCreate") {
    const ym = $("#psMonth").value; fin.payroll[ym] = { rows: {} };
    sheetStaff(ym).forEach(s => fin.payroll[ym].rows[s.id] = newSheetRow(s, ym));
    saveFin(); renderSheet(); return;
  }
  const tr = e.target.closest("tr[data-sid]"); if (!tr) return;
  const ym = $("#psMonth").value, sid = tr.dataset.sid, r = fin.payroll[ym].rows[sid];
  if (e.target.closest(".pay")) openSalaryDialog(ym, sid);
  else if (e.target.closest(".undo")) {
    const name = (staffById(sid) || {}).name || "Staff", carry = prCarry(r);
    if (carryLocked(ym, sid)) return toast(name + "'s " + ymLabel(ymNext(ym)) + " salary (which includes the " + money(carry) + " carried from " + ymLabel(ym) + ") is already paid. Undo that payment first.");
    if (!confirm("Undo this salary payment? It will also be removed from Expenses." + (carry ? "\nThe " + money(carry) + " carried to " + ymLabel(ymNext(ym)) + " will be taken off that month too." : ""))) return;
    logAct("Salary payment undone", name + ", " + ymLabel(ym) + ": " + money(prPaid(r)) + (carry ? " paid, " + money(carry) + " carried forward" : ""));
    fin.expenses = fin.expenses.filter(x => x.id !== r.expId); clearSalaryPayment(ym, sid); saveFin(); renderSheet();
  }
  else if (e.target.closest(".rm")) {
    if (num(r.arrears) && !confirm("This row has " + money(num(r.arrears)) + " of arrears carried from an earlier month. Remove it from " + ymLabel(ym) + " anyway?")) return;
    delete fin.payroll[ym].rows[sid]; saveFin(); renderSheet();
  }
  else if (e.target.closest(".slip")) printPayslips(ym, [sid]);
});
$("#psAddMissing").onclick = () => {
  const ym = $("#psMonth").value || ymNow(); if (!fin.payroll[ym]) fin.payroll[ym] = { rows: {} };
  let n = 0; sheetStaff(ym).forEach(s => { if (!fin.payroll[ym].rows[s.id]) { fin.payroll[ym].rows[s.id] = newSheetRow(s, ym); n++; } });
  saveFin(); renderSheet(); toast(n ? n + " staff member(s) added to the sheet." : "Everyone is already on the sheet.");
};
$("#psPayAll").onclick = () => {
  const ym = $("#psMonth").value, rows = sheetRows(ym).filter(x => !x.r.paidDate);
  if (!rows.length) return toast("Nothing left to pay for this month.");
  const tot = rows.reduce((s, x) => s + Math.max(0, prNet(x.r)), 0);
  if (!confirm("Pay " + rows.length + " salaries (" + money(tot) + ") by " + $("#psMethod").value + " today?")) return;
  let n = 0; rows.forEach(x => { if (paySalary(ym, x.sid, $("#psMethod").value)) n++; });
  saveFin(); renderSheet(); toast(n + " salaries paid and added to expenses.");
};
$("#psPrint").onclick = () => {
  const ym = $("#psMonth").value, rows = sheetRows(ym); if (!rows.length) return toast("There is no salary sheet for this month.");
  let tot = 0, tp = 0, tc = 0;
  const body = rows.map((x, i) => { const n = prNet(x.r), p = prPaid(x.r), c = prCarry(x.r); tot += n; tp += p; tc += c; return "<tr><td>" + (i + 1) + "</td><td>" + esc(x.s.name) + "</td><td>" + esc(x.s.desig) + '</td><td class="r">' + fmt(num(x.r.basic)) + '</td><td class="r">' + fmt(num(x.r.allow)) +
    '</td><td class="r">' + fmt(num(x.r.bonus)) + '</td><td class="r">' + fmt(num(x.r.arrears)) + '</td><td class="r">' + fmt(num(x.r.deduct)) + '</td><td class="r">' + fmt(num(x.r.advRec)) + '</td><td class="r"><b>' + fmt(n) + '</b></td><td class="r">' + (x.r.paidDate ? fmt(p) : "") +
    '</td><td class="r">' + (c ? fmt(c) : "") + "</td><td>" + (x.r.paidDate ? esc(fmtDate(x.r.paidDate)) : "") + '</td><td style="width:28mm"></td></tr>'; }).join("");
  printDoc(docHead("SALARY SHEET", ymLabel(ym)) + '<table class="dt"><tr><th>#</th><th>Name</th><th>Designation</th><th class="r">Basic</th><th class="r">Allowances</th><th class="r">Bonus</th><th class="r">Arrears b/f</th><th class="r">Deductions</th><th class="r">Advance rec.</th><th class="r">Net payable</th><th class="r">Paid</th><th class="r">Carried to ' + esc(ymLabel(ymNext(ym))) + "</th><th>Paid on</th><th>Signature</th></tr>" +
    body + '<tr class="tot"><td colspan="9">Total</td><td class="r">' + fmt(tot) + '</td><td class="r">' + fmt(tp) + '</td><td class="r">' + fmt(tc) + '</td><td colspan="2"></td></tr></table><p class="muted">' + printedOn() + '</p><div class="sig"><div>Prepared by</div><div>Checked by</div><div>Principal</div></div>', "landscape");
};
function payslipHTML(ym, x) {
  const r = x.r, gross = num(r.basic) + num(r.allow) + num(r.bonus) + num(r.arrears), ded = num(r.deduct) + num(r.advRec), net = prNet(r), paid = prPaid(r), carry = prCarry(r);
  const line = (a, b) => "<tr><td>" + a + '</td><td class="r">' + fmt(num(b)) + "</td></tr>";
  return '<div class="half">' + docHead("SALARY SLIP", ymLabel(ym)) +
    '<div class="kvd"><div><i>Name</i><b>' + esc(x.s.name) + "</b></div><div><i>Designation</i><b>" + esc(x.s.desig) + "</b></div><div><i>Phone</i><b>" + esc(x.s.phone || "") +
    "</b></div><div><i>Bank account</i><b>" + esc(x.s.bank || "") + "</b></div><div><i>Paid on</i><b>" + (r.paidDate ? esc(fmtDate(r.paidDate)) + " (" + esc(r.method) + ")" : "Not paid yet") + "</b></div><div><i>Advance balance</i><b>" + fmt(Math.max(0, advBalance(x.sid))) + "</b></div></div>" +
    '<div class="two"><table class="dt"><tr><th colspan="2">Earnings</th></tr>' + line("Basic salary", r.basic) + line("Allowances", r.allow) + line("Bonus", r.bonus) + (num(r.arrears) ? line("Arrears from " + (r.arrearsFrom ? ymLabel(r.arrearsFrom) : "earlier months"), r.arrears) : "") + '<tr class="tot"><td>Gross</td><td class="r">' + fmt(gross) + "</td></tr></table>" +
    '<table class="dt"><tr><th colspan="2">Deductions</th></tr>' + line("Deductions / leave", r.deduct) + line("Advance recovery", r.advRec) + (num(r.arrears) ? "<tr><td>&nbsp;</td><td></td></tr>" : "") + '<tr><td>&nbsp;</td><td></td></tr><tr class="tot"><td>Total deductions</td><td class="r">' + fmt(ded) + "</td></tr></table></div>" +
    (r.paidDate && carry > 0
      ? '<table class="dt"><tr><td>Net payable for ' + esc(ymLabel(ym)) + '</td><td class="r">' + fmt(net) + '</td></tr><tr><td><b>Paid now</b></td><td class="r"><b>' + fmt(paid) + "</b></td></tr><tr><td><b>Balance carried to " + esc(ymLabel(ymNext(ym))) + '</b></td><td class="r"><b>' + fmt(carry) + "</b></td></tr></table>" +
        (r.payNote ? '<div class="muted">Reason: ' + esc(r.payNote) + "</div>" : "") +
        '<div class="bigamt"><span>Amount paid</span><b>' + money(paid) + '</b></div><div class="muted">In words: ' + esc(state.settings.currency) + " " + inWords(paid) + " Only</div>"
      : '<div class="bigamt"><span>Net salary</span><b>' + money(net) + '</b></div><div class="muted">In words: ' + esc(state.settings.currency) + " " + inWords(net) + " Only</div>") +
    '<div class="sig"><div>Employee signature</div><div>Principal / Accounts</div></div></div>';
}
function printPayslips(ym, ids) {
  const rows = sheetRows(ym).filter(x => !ids || ids.includes(x.sid)); if (!rows.length) return toast("There is no salary sheet for this month.");
  printDoc(rows.map((x, i) => payslipHTML(ym, x) + (i % 2 === 0 && i < rows.length - 1 ? '<div class="cutline"></div>' : (i < rows.length - 1 ? '<div class="pb"></div>' : ""))).join(""), "portrait");
}
$("#psSlips").onclick = () => printPayslips($("#psMonth").value);

/* ---------- Staff list ---------- */
let stEdit = null;
function renderStaff() {
  const list = fin.staff;
  $("#stWrap").innerHTML = list.length ? '<table class="list"><thead><tr><th>Name</th><th>Designation</th><th>Phone</th><th class="r">Basic</th><th class="r">Allowances</th><th>Joined</th><th>Status</th><th></th></tr></thead><tbody>' +
    list.map(s => '<tr data-id="' + s.id + '"' + (stEdit === s.id ? ' class="editing"' : "") + "><td><b>" + esc(s.name) + "</b></td><td>" + esc(s.desig) + "</td><td>" + esc(s.phone) + '</td><td class="r">' + fmt(num(s.basic)) +
      '</td><td class="r">' + fmt(num(s.allow)) + "</td><td>" + esc(fmtDate(s.join)) + "</td><td>" + (s.active === false ? '<span class="badge b-unpaid">Left</span>' : '<span class="badge b-paid">Working</span>') +
      '</td><td class="acts"><button class="btn sm ed">Edit</button><button class="x-btn del" title="Delete">&times;</button></td></tr>').join("") +
    '</tbody><tfoot><tr><td colspan="3"><b>Monthly salary bill (working staff)</b></td><td class="r" colspan="2"><b>' + money(list.filter(s => s.active !== false).reduce((t, s) => t + num(s.basic) + num(s.allow), 0)) + '</b></td><td colspan="3"></td></tr></tfoot></table>'
    : '<div class="empty"><h3>No staff yet</h3>Add your first staff member with the form above.</div>';
}
function stReset() {
  stEdit = null; $("#stForm").reset(); $("#stSave").textContent = "Add staff"; $("#stCancel").style.display = "none"; $("#stFormTitle").textContent = "Add a staff member";
}
$("#stCancel").onclick = () => { stReset(); renderStaff(); };
$("#stForm").addEventListener("submit", async e => {
  e.preventDefault();
  const data = { name: $("#stName").value.trim(), desig: $("#stDesig").value.trim(), phone: $("#stPhone").value.trim(), basic: num($("#stBasic").value), allow: num($("#stAllow").value),
    bank: $("#stBank").value.trim(), join: $("#stJoin").value, active: $("#stActive").value === "1" };
  if (!data.name) return;
  if (stEdit) { const old = staffById(stEdit); if (num(old.basic) !== data.basic || num(old.allow) !== data.allow) logAct("Salary changed", data.name + ": " + money(num(old.basic) + num(old.allow)) + " -> " + money(data.basic + data.allow)); if ((old.active !== false) !== data.active) logAct("Staff status changed", data.name + ": " + (data.active ? "working" : "left")); Object.assign(old, data); toast("Staff details updated. New salary applies to salary sheets created from now on."); }
  else { fin.staff.push({ id: uid(), seq: Date.now(), ...data }); logAct("Staff added", data.name + (data.desig ? " (" + data.desig + ")" : "") + ", salary " + money(data.basic + data.allow)); toast(data.name + " added."); }
  const pf = $("#stPhoto").files[0], sid = stEdit || fin.staff[fin.staff.length - 1].id;
  if (pf) { try { setPhoto("staff:" + sid, await readImage(pf, 360, "image/jpeg")); } catch (err) { toast(err.message); } }
  stReset(); saveFin(); renderStaff(); $("#stName").focus();
});
$("#stWrap").addEventListener("click", e => {
  const tr = e.target.closest("tr[data-id]"); if (!tr) return;
  const s = staffById(tr.dataset.id); if (!s) return;
  if (e.target.closest(".ed")) {
    stEdit = s.id; $("#stName").value = s.name; $("#stDesig").value = s.desig; $("#stPhone").value = s.phone || ""; $("#stBasic").value = s.basic; $("#stAllow").value = s.allow || "";
    $("#stBank").value = s.bank || ""; $("#stJoin").value = s.join || ""; $("#stActive").value = s.active === false ? "0" : "1";
    $("#stSave").textContent = "Save changes"; $("#stCancel").style.display = ""; $("#stFormTitle").textContent = "Edit staff member"; renderStaff(); window.scrollTo({ top: 0, behavior: "smooth" });
  } else if (e.target.closest(".del")) {
    const used = Object.values(fin.payroll).some(sh => sh.rows[s.id]) || fin.advances.some(a => a.staffId === s.id);
    if (used) { if (confirm(s.name + " has salary or advance records, so they can't be deleted. Mark as 'Left' instead?")) { s.active = false; saveFin(); renderStaff(); } return; }
    if (confirm("Delete " + s.name + "?")) { fin.staff = fin.staff.filter(x => x !== s); setPhoto("staff:" + s.id, ""); logAct("Staff deleted", s.name); saveFin(); renderStaff(); }
  }
});

/* ---------- Advances ---------- */
function renderAdvances() {
  $("#advStaff").innerHTML = fin.staff.filter(s => s.active !== false).map(s => '<option value="' + s.id + '">' + esc(s.name) + (s.desig ? " (" + esc(s.desig) + ")" : "") + "</option>").join("") || '<option value="">Add staff first</option>';
  if (!$("#advDate").value) $("#advDate").value = today();
  const list = fin.advances.slice().sort((a, b) => b.date.localeCompare(a.date));
  $("#advWrap").innerHTML = list.length ? '<table class="list"><thead><tr><th>Date</th><th>Staff</th><th>Note</th><th class="r">Amount</th><th></th></tr></thead><tbody>' +
    list.map(a => '<tr data-id="' + a.id + '"><td class="nw">' + esc(fmtDate(a.date)) + "</td><td>" + esc((staffById(a.staffId) || {}).name || "-") + "</td><td>" + esc(a.note) + '</td><td class="r">' + fmt(num(a.amount)) +
      '</td><td><button class="x-btn del" title="Delete">&times;</button></td></tr>').join("") + "</tbody></table>" : '<p class="muted">No advances given.</p>';
  const bal = fin.staff.map(s => ({ s, b: advBalance(s.id) })).filter(x => x.b > 0);
  $("#advBal").innerHTML = bal.length ? '<table class="list"><tbody>' + bal.map(x => "<tr><td><b>" + esc(x.s.name) + '</b></td><td class="r">' + money(x.b) + "</td></tr>").join("") +
    '</tbody><tfoot><tr><td><b>Total</b></td><td class="r"><b>' + money(bal.reduce((t, x) => t + x.b, 0)) + "</b></td></tr></tfoot></table>" : '<p class="muted">Nothing to recover.</p>';
}
$("#advForm").addEventListener("submit", e => {
  e.preventDefault();
  const s = staffById($("#advStaff").value), amt = num($("#advAmt").value);
  if (!s || amt <= 0) return toast("Choose a staff member and enter the amount.");
  const a = { id: uid(), staffId: s.id, date: $("#advDate").value || today(), amount: amt, method: $("#advMethod").value, note: $("#advNote").value.trim() };
  const x = { id: uid(), created: Date.now(), date: a.date, cat: "Staff Advances", desc: "Advance to " + s.name + (a.note ? " - " + a.note : ""), to: s.name, amount: amt, method: a.method, ref: "", link: "adv:" + a.id };
  a.expId = x.id; fin.advances.push(a); fin.expenses.push(x);
  logAct("Advance given", s.name + ": " + money(amt) + (a.note ? " (" + a.note + ")" : ""));
  if (!fin.cats.some(c => key(c) === key("Staff Advances"))) fin.cats.push("Staff Advances");
  $("#advAmt").value = ""; $("#advNote").value = ""; saveFin(); renderAdvances(); toast("Advance of " + money(amt) + " to " + s.name + " recorded.");
});
$("#advWrap").addEventListener("click", e => {
  if (!e.target.closest(".del")) return;
  const a = fin.advances.find(v => v.id === e.target.closest("tr").dataset.id);
  if (!a || !confirm("Delete this advance? It will also be removed from Expenses.")) return;
  logAct("Advance deleted", ((staffById(a.staffId) || {}).name || "Staff") + ": " + money(num(a.amount)));
  fin.advances = fin.advances.filter(v => v !== a); fin.expenses = fin.expenses.filter(x => x.id !== a.expId); saveFin(); renderAdvances();
});
/* keep payroll in step when a linked expense is deleted from the Expenses list */
function unlinkExpense(x) {
  if (!x.link) return;
  const [kind, a, b] = x.link.split(":");
  if (kind === "pay" && fin.payroll[a] && fin.payroll[a].rows[b]) clearSalaryPayment(a, b);
  if (kind === "adv") fin.advances = fin.advances.filter(v => v.id !== a);
}

$("#duesList").addEventListener("click", e => { const a = e.target.closest(".stmt"); if (a) { e.preventDefault(); openStatement(a.dataset.k); } });

/* ---------- Deductions from staff attendance ---------- */
$("#psAtt").onclick = () => {
  const ym = $("#psMonth").value || ymNow(), sh = fin.payroll[ym];
  if (!sh) return toast("Create the salary sheet for this month first.");
  const days = num(state.settings.salaryDays) || 30, rows = sheetRows(ym).filter(x => !x.r.paidDate);
  if (!rows.length) return toast("All salaries for this month are already paid.");
  const calc = rows.map(x => { const a = staffAttStats(x.sid, ym + "-01", ym + "-31"); const lost = a.A + a.H * 0.5; return { x, a, lost, amt: Math.round((num(x.r.basic) + num(x.r.allow)) / days * lost) }; });
  const marked = calc.filter(c => c.a.days > 0);
  if (!marked.length) return toast("No staff attendance has been marked for " + ymLabel(ym) + ".");
  const list = calc.filter(c => c.lost > 0).map(c => c.x.s.name + ": " + c.lost + " day(s) = " + money(c.amt)).join("\n");
  if (!confirm("Set the Deductions column from staff attendance for " + ymLabel(ym) + "?\nOne day = monthly salary / " + days + ". Absent = 1 day, half day = 0.5. Paid leave is not deducted.\n\n" + (list || "Nobody was absent."))) return;
  calc.forEach(c => { c.x.r.deduct = c.amt ? String(c.amt) : ""; });
  logAct("Attendance deductions applied", ymLabel(ym) + ": " + calc.filter(c => c.amt).length + " staff");
  saveFin(); renderSheet();
};
$("#stIdBtn").onclick = () => { const list = fin.staff.filter(s => s.active !== false); if (!list.length) return toast("Add staff first."); printIdCards(list, "staff"); };
