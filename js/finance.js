"use strict";
/* ================================================================
   FINANCE: fee collection ledger, expenses, overview
   ================================================================ */
const short = n => {
  const a = Math.abs(n), s = n < 0 ? "-" : "";
  if (a >= 1e7) return s + +(a / 1e7).toFixed(1) + " Cr";
  if (a >= 1e5) return s + +(a / 1e5).toFixed(1) + " L";
  if (a >= 1e3) return s + +(a / 1e3).toFixed(1) + "k";
  return s + Math.round(a);
};
const ST_LABEL = { paid: "Paid", partial: "Partly paid", unpaid: "Unpaid", overdue: "Overdue", carried: "Carried forward" };
const badge = st => '<span class="badge b-' + st + '">' + ST_LABEL[st] + "</span>";
function finMonths() {
  const m = new Map();
  fin.records.forEach(r => { if (!m.has(r.month) || m.get(r.month) > r.created) m.set(r.month, r.created); });
  return [...m.entries()].sort((a, b) => b[1] - a[1]).map(x => x[0]);
}

/* ---------- Sub-tabs ---------- */
let ftab = "overview";
function showFtab(name) {
  ftab = name;
  document.querySelectorAll("#panel-finance .subtab").forEach(b => b.classList.toggle("active", b.dataset.ftab === name));
  document.querySelectorAll("#panel-finance .fpanel").forEach(p => p.classList.toggle("active", p.id === "fp-" + name));
  renderFinance();
}
document.querySelectorAll("#panel-finance .subtab").forEach(b => b.onclick = () => showFtab(b.dataset.ftab));
document.querySelectorAll("[data-fgo]").forEach(b => b.onclick = () => { $("#fcStatus").value = "due"; $("#fcMonth").value = "__all"; showFtab(b.dataset.fgo); });
function renderFinance() {
  if (ftab === "overview") renderOverview();
  else if (ftab === "fees") renderFees();
  else if (ftab === "cash") renderCash();
  else renderExpenses();
}

/* ================================================================
   Fee collection
   ================================================================ */
const fcSel = new Set();
function fcFill() {
  const months = finMonths(), mSel = $("#fcMonth"), cur = mSel.value;
  mSel.innerHTML = months.map(m => "<option>" + esc(m) + "</option>").join("") + '<option value="__all">All months</option>';
  if (cur && [...mSel.options].some(o => o.value === cur)) mSel.value = cur;
  const cls = [...new Set(fin.records.map(r => String(r.cls).trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const cSel = $("#fcClass"), cc = cSel.value;
  cSel.innerHTML = '<option value="">All classes</option>' + cls.map(c => "<option" + (c === cc ? " selected" : "") + ">" + esc(c) + "</option>").join("");
}
function fcRows() {
  const m = $("#fcMonth").value, c = $("#fcClass").value, s = $("#fcStatus").value, q = $("#fcSearch").value.trim().toLowerCase();
  return fin.records.filter(r => {
    if (m && m !== "__all" && r.month !== m) return false;
    if (c && String(r.cls).trim() !== c) return false;
    if (s) { const st = rc(r).st; if (s === "due" ? !["unpaid", "partial", "overdue"].includes(st) : st !== s) return false; }
    if (q && ![r.name, r.father, r.rollNo, r.challanNo].some(v => String(v).toLowerCase().includes(q))) return false;
    return true;
  }).sort((a, b) => a.month === b.month ? String(a.challanNo).localeCompare(String(b.challanNo), undefined, { numeric: true }) : b.created - a.created);
}
function renderFees() {
  fcFill();
  for (const id of [...fcSel]) if (!fin.records.some(r => r.id === id)) fcSel.delete(id);
  const wrap = $("#fcWrap");
  if (!fin.records.length) {
    $("#fcSummary").innerHTML = "";
    wrap.innerHTML = '<div class="empty"><h3>No challans recorded yet</h3>When you print challans in step 3 (Generate &amp; Print) they are recorded here,<br>so you can mark them as paid and see who still owes fees.' +
      '<div class="actions"><button class="btn primary" onclick="showTab(\'preview\')">Go to Generate &amp; Print</button></div></div>';
    return;
  }
  const rows = fcRows(), all = $("#fcMonth").value === "__all";
  let billed = 0, paid = 0, out = 0, nPaid = 0;
  rows.forEach(r => { const x = rc(r); billed += x.due; paid += x.paid; out += x.out; if (x.st === "paid") nPaid++; });
  const pct = billed ? Math.round(paid / billed * 100) : 0;
  $("#fcSummary").innerHTML =
    "<div><span>Challans</span><b>" + rows.length + "</b></div>" +
    "<div><span>Billed</span><b>" + money(billed) + "</b></div>" +
    "<div><span>Collected</span><b>" + money(paid) + "</b></div>" +
    "<div><span>Still due</span><b>" + money(out) + "</b></div>" +
    '<div class="prog"><span>' + nPaid + " of " + rows.length + " paid &middot; " + pct + "% of amount collected</span>" +
    '<div class="bar"><i style="width:' + Math.min(100, pct) + '%"></i></div></div>';
  const allSel = rows.length && rows.every(r => fcSel.has(r.id));
  let h = '<table class="list"><thead><tr><th style="width:34px"><input type="checkbox" id="fcAll"' + (allSel ? " checked" : "") + "></th>" +
    (all ? "<th>Month</th>" : "") + '<th>Challan</th><th>Roll / GR</th><th>Student</th><th>Class</th><th class="r">Amount due</th><th class="r">Paid</th><th class="r">Balance</th><th>Status</th><th>Last payment</th><th></th></tr></thead><tbody>';
  rows.forEach(r => {
    const x = rc(r), last = r.payments[r.payments.length - 1];
    h += '<tr data-id="' + r.id + '"><td><input type="checkbox" class="fcs"' + (fcSel.has(r.id) ? " checked" : "") + "></td>" +
      (all ? "<td>" + esc(r.month) + "</td>" : "") +
      "<td>" + esc(r.challanNo) + "</td><td>" + esc(r.rollNo) + '</td><td><a href="#" class="stmt" title="Open account statement"><b>' + esc(r.name) + '</b></a><div class="muted">' + esc(r.father) + "</div></td>" +
      "<td>" + esc([r.cls, r.section].filter(hasVal).join(" - ")) + '</td><td class="r">' + fmt(x.due) + (num(r.fineCharged) ? '<div class="muted">incl. fine</div>' : "") + "</td>" +
      '<td class="r"><a href="#" class="hist">' + fmt(x.paid) + '</a></td><td class="r"><b>' + (x.bal > 0 ? fmt(x.bal) : x.bal < 0 ? "Advance " + fmt(-x.bal) : "-") + "</b></td>" +
      "<td>" + badge(x.st) + "</td><td>" + (last ? esc(fmtDate(last.date)) + '<div class="muted">' + esc(last.method) + "</div>" : '<span class="muted">-</span>') + "</td>" +
      '<td class="acts">' + (x.bal > 0 && !r.carried ? '<button class="btn sm primary pay">Receive</button>' : '<button class="btn sm hist">Details</button>') + "</td></tr>";
  });
  h += "</tbody></table>";
  if (!rows.length) h += '<div class="empty">No challans match these filters.</div>';
  wrap.innerHTML = h;
}
["#fcMonth", "#fcClass", "#fcStatus"].forEach(s => $(s).onchange = renderFees);
$("#fcSearch").oninput = renderFees;
$("#fcWrap").addEventListener("change", e => {
  const t = e.target;
  if (t.id === "fcAll") { fcRows().forEach(r => t.checked ? fcSel.add(r.id) : fcSel.delete(r.id)); renderFees(); }
  else if (t.classList.contains("fcs")) { const id = t.closest("tr").dataset.id; t.checked ? fcSel.add(id) : fcSel.delete(id); }
});
$("#fcWrap").addEventListener("click", e => {
  const tr = e.target.closest("tr[data-id]"); if (!tr) return;
  const rec = fin.records.find(r => r.id === tr.dataset.id); if (!rec) return;
  if (e.target.closest(".stmt")) { e.preventDefault(); openStatement(rec.skey); }
  else if (e.target.closest(".pay")) openPay(rec);
  else if (e.target.closest(".hist")) { e.preventDefault(); openHist(rec); }
});

/* ---------- Receive payment ---------- */
let payRec = null;
function openPay(rec) {
  payRec = rec;
  const x = rc(rec), overdue = rec.dueDate && today() > rec.dueDate;
  $("#payInfo").innerHTML = "<b>" + esc(rec.name) + "</b> &middot; Challan " + esc(rec.challanNo) + " &middot; " + esc(rec.month) +
    (overdue ? ' &middot; <span style="color:var(--danger)">due date ' + esc(fmtDate(rec.dueDate)) + " has passed</span>" : "");
  $("#paySum").innerHTML = "<div><span>Amount due</span><b>" + fmt(x.due) + "</b></div><div><span>Paid so far</span><b>" + fmt(x.paid) + "</b></div><div><span>Balance</span><b>" + fmt(Math.max(0, x.bal)) + "</b></div>";
  $("#payDate").value = today(); $("#payRef").value = "";
  $("#payFine").checked = !!overdue;
  $("#payWaBtn").style.display = waNumber(phoneFor(rec)) ? "" : "none";
  updatePayFine(true);
  $("#payDlg").showModal(); $("#payAmt").select();
}
function payFineAmt() { return num(payRec.fineCharged) ? 0 : fineFor(payRec, $("#payDate").value || today()); }
function updatePayFine(setAmount) {
  const rec = payRec, x = rc(rec), f = payFineAmt();
  $("#payFineWrap").style.display = f > 0 ? "" : "none";
  $("#payFineLbl").textContent = "Add late payment fine (" + money(f) + (rec.fineMode === "daily" ? ", " + daysBetween(rec.dueDate, $("#payDate").value || today()) + " days late" : "") + ")";
  if (setAmount) $("#payAmt").value = String(Math.max(0, x.bal) + ($("#payFine").checked && f > 0 ? f : 0));
  payHint();
}
function payHint() {
  const x = rc(payRec), f = $("#payFine").checked ? payFineAmt() : 0, extra = num($("#payAmt").value) - Math.max(0, x.bal) - f;
  const st = state.rows.find(r => skey(r) === payRec.skey), monthly = st ? rowTotal(st) : 0;
  $("#payHint").innerHTML = extra > 0 ? "The extra <b>" + money(extra) + "</b> will be kept as advance and taken off the next challan(s)." :
    (monthly > 0 ? '<a href="#" id="payMore">+ Also pay next month in advance (' + money(monthly) + ")</a>" : "");
}
$("#payFine").onchange = () => updatePayFine(true);
$("#payDate").onchange = () => updatePayFine(true);
$("#payAmt").oninput = payHint;
$("#payHint").addEventListener("click", e => {
  if (e.target.id !== "payMore") return; e.preventDefault();
  const st = state.rows.find(r => skey(r) === payRec.skey); if (st) $("#payAmt").value = String(num($("#payAmt").value) + rowTotal(st)); payHint();
});
$("#payForm").addEventListener("submit", e => {
  e.preventDefault();
  const rec = payRec; if (!rec) return;
  const amt = num($("#payAmt").value);
  if (amt <= 0) { $("#payAmt").focus(); return toast("Please enter the amount received."); }
  const f = $("#payFine").checked ? payFineAmt() : 0;
  if (f > 0) rec.fineCharged = f;
  const pay = addPayment(rec, { date: $("#payDate").value || today(), amount: amt, method: $("#payMethod").value, ref: $("#payRef").value.trim() });
  logAct("Payment received", money(amt) + " from " + rec.name + " for " + rec.month + " (receipt " + pay.rno + ", " + pay.method + ")" + (f ? ", fine " + money(f) : ""));
  $("#payDlg").close(); saveFin(); renderFinance(); if (curTab === "home") renderHome();
  toast("Payment of " + money(amt) + " saved for " + rec.name + " (receipt " + pay.rno + ").");
  const act = e.submitter && e.submitter.value;
  if (act === "print") printReceipt(rec, pay);
  else if (act === "wa") waReceipt(rec, pay);
});
$("#fcBulkPaid").onclick = () => {
  const recs = fin.records.filter(r => fcSel.has(r.id) && rc(r).bal > 0 && !r.carried);
  if (!recs.length) return toast("Tick the unpaid challans you want to mark as paid.");
  const total = recs.reduce((s, r) => s + rc(r).bal, 0);
  if (!confirm("Mark " + recs.length + " challan(s) as fully paid today (" + money(total) + ", cash)?\nLate fines are not added. Use 'Receive' for individual payments with a fine or a different method.")) return;
  recs.forEach(r => addPayment(r, { date: today(), amount: rc(r).bal, method: "Cash", ref: "" }));
  logAct("Marked as paid", recs.length + " challan(s), total " + money(total) + ": " + recs.map(r => r.name).join(", "));
  fcSel.clear(); saveFin(); renderFees(); toast(recs.length + " challan(s) marked as paid.");
};

/* ---------- History / record details ---------- */
let histRec = null;
function openHist(rec) {
  if (histRec !== rec) { histEffects = null; feeEdit = false; }
  histRec = rec; $("#histInfo").innerHTML = isAdv(rec) ? "<b>" + esc(rec.name) + "</b> &middot; Advance received " + esc(fmtDate(rec.issueDate)) + (rec.note ? " &middot; for " + esc(rec.note) : "")
    : "<b>" + esc(rec.name) + "</b> &middot; Challan " + esc(rec.challanNo) + " &middot; " + esc(rec.month) + " &middot; due " + esc(fmtDate(rec.dueDate));
  renderHist(); if (!$("#histDlg").open) $("#histDlg").showModal();
}
let feeEdit = false;
function renderHist() {
  const rec = histRec, x = rc(rec);
  if (feeEdit) { $("#histBody").innerHTML = feeEditHtml(rec); return; }
  if (isAdv(rec)) { $("#histBody").innerHTML = advHistHtml(rec); return; }
  let h = '<div style="display:flex;justify-content:flex-end;margin:-4px 0 4px"><a href="#" data-h="editfees" title="Correct the fee amounts on this challan">Edit fees</a></div>' +
    '<table class="list"><tbody>' + rec.items.map(it => "<tr><td>" + esc(it[0]) + '</td><td class="r">' + fmt(it[1]) + "</td></tr>").join("");
  if (num(rec.fineCharged)) h += '<tr><td>Late fine <a href="#" data-h="unfine" class="muted">(remove)</a></td><td class="r">' + fmt(rec.fineCharged) + "</td></tr>";
  h += '<tr><td><b>Amount due</b></td><td class="r"><b>' + fmt(x.due) + "</b></td></tr></tbody></table>";
  h += '<h4 style="margin:14px 0 6px">Payments</h4>';
  if (!rec.payments.length) h += '<p class="muted" style="margin:0">No payments yet.</p>';
  else h += '<table class="list"><thead><tr><th>Receipt</th><th>Date</th><th>Method</th><th class="r">Amount</th><th></th></tr></thead><tbody>' +
    rec.payments.map(p => p.adj ? '<tr><td class="muted">-</td><td>' + esc(fmtDate(p.date)) + '</td><td class="muted">' + esc(p.method) + '</td><td class="r">' + fmt(p.amount) + "</td><td></td></tr>" : "<tr><td>" + esc(p.rno || "-") + "</td><td>" + esc(fmtDate(p.date)) + "</td><td>" + esc(p.method) + (hasVal(p.ref) ? '<div class="muted">' + esc(p.ref) + "</div>" : "") + '</td><td class="r">' + fmt(p.amount) +
      '</td><td class="acts"><button class="btn sm" data-h="rcpt" data-pid="' + p.id + '">Receipt</button>' + (waNumber(phoneFor(rec)) ? '<button class="btn sm wa-btn" data-h="warc" data-pid="' + p.id + '">WhatsApp</button>' : "") +
      '<button class="btn sm" data-h="editpay" data-pid="' + p.id + '" title="Correct a wrong amount, date or method">Correct</button>' +
      '<button class="x-btn" data-h="delpay" data-pid="' + p.id + '" title="Delete this payment">&times;</button></td></tr>').join("") + "</tbody></table>";
  h += '<p style="margin:10px 0 0">Balance: <b>' + money(Math.max(0, x.bal)) + "</b> " + badge(x.st) + ' &nbsp; <a href="#" data-h="stmt">Full account statement</a></p>';
  if (rec.carried && x.bal > 0) h += '<p class="note">This balance was moved to the Arrears column for the next challan, so it is collected there. <a href="#" data-h="uncarry">Undo carry forward</a></p>';
  else if (x.bal > 0) h += '<div style="margin-top:10px"><button class="btn primary sm" data-h="pay">Receive payment</button></div>';
  if (recsOf(rec.skey).some(r => r.payments.some(q => q.adj)))
    h += '<p class="muted" style="margin:8px 0 0;font-size:12px">Advance shown wrong after an earlier fix? <a href="#" data-h="rebal">Recalculate advances for ' + esc(rec.name) + "</a></p>";
  const ac = arrearsCheck(rec);
  if (ac) h += '<div class="fix-note"><b>Arrears don\'t match</b><p style="margin:4px 0 0">' + esc(ac.tgt.month) + "'s challan has <b>" + money(ac.actual) + "</b> arrears, but " +
    (ac.from ? "the unpaid balance carried into it is <b>" + money(ac.expected) + "</b> (" + esc(ac.from.map(x => x.month + " " + fmt(Math.max(0, rc(x).bal))).join(", ")) + ")"
             : esc(ac.open.map(x => x.month).join(", ")) + " is not marked as carried there and is still being collected separately") +
    ". " + (ac.open && ac.openSum === ac.actual ? '<a href="#" data-h="recarry">Mark ' + esc(ac.open.map(x => x.month).join(", ")) + " as carried into " + esc(ac.tgt.month) + "</a> (collect it on " + esc(ac.tgt.month) + "'s challan) or " : "") +
    '<a href="#" data-h="fixarrears">Set ' + esc(ac.tgt.month) + " arrears to " + money(ac.expected) + "</a>" + (ac.open ? " (collect it separately)" : "") + "</p></div>";
  h += effectsHtml(rec);
  $("#histBody").innerHTML = h;
}
$("#histBody").addEventListener("click", e => {
  const a = e.target.closest("[data-h]"); if (!a) return; e.preventDefault();
  const rec = histRec, act = a.dataset.h;
  if (act === "delpay") {
    const p = rec.payments.find(q => q.id === a.dataset.pid); if (!p || !confirm("Delete this payment of " + money(num(p.amount)) + "?")) return;
    const snap = finSnap(rec.skey);
    logAct("Payment deleted", money(num(p.amount)) + " of " + rec.name + " for " + rec.month + " (receipt " + (p.rno || "-") + ")");
    rec.payments = rec.payments.filter(q => q !== p);
    rebalanceAdvances(rec.skey); syncCarried(rec.skey, snap); histEffects = finEffects(rec.skey, snap);
  }
  else if (act === "editpay") { const p = rec.payments.find(q => q.id === a.dataset.pid); if (p) openPayEdit(rec, p); return; }
  else if (act === "reprint") { const r2 = fin.records.find(q => q.id === a.dataset.rid); if (r2) printRecordChallans([r2], { revised: true }); return; }
  else if (act === "toarrears") { addShortfallToLater(rec, a.dataset.rid); }
  else if (act === "editfees") { feeEdit = true; renderHist(); return; }
  else if (act === "feecancel") { feeEdit = false; renderHist(); return; }
  else if (act === "feeadd") { const tb = $("#feItems"); tb.insertAdjacentHTML("beforeend", feeLineHtml("", "")); tb.lastElementChild.querySelector("input").focus(); return; }
  else if (act === "feerm") { a.closest("tr").remove(); feeEditTotal(); return; }
  else if (act === "feesave") { if (!saveFeeEdit(rec)) return; }
  else if (act === "applylater") { applyFeeChangeLater(rec, a.dataset.rid); }
  else if (act === "rebal") {
    const snap = finSnap(rec.skey); rebalanceAdvances(rec.skey); histEffects = finEffects(rec.skey, snap);   /* advances only; arrears are checked separately */
    if (!histEffects.length) { toast("Advances for " + rec.name + " were already correct."); return; }
    logAct("Advances recalculated", rec.name + ": " + histEffects.map(e => { const r = fin.records.find(q => q.id === e.id); return (r ? r.month : "") + " advance " + fmt(e.advFrom) + " \u2192 " + fmt(e.advTo); }).join(", "));
  }
  else if (act === "unfine") { logAct("Late fine removed", money(num(rec.fineCharged)) + " for " + rec.name + ", " + rec.month); rec.fineCharged = 0; }
  else if (act === "uncarry") {
    const snap = finSnap(rec.skey), tgt = carryTarget(rec);
    logAct("Carry forward undone", rec.name + ", " + rec.month + (tgt ? ": " + money(Math.max(0, rc(rec).bal)) + " taken off the Arrears of " + tgt.month : ""));
    rec.carried = false; syncCarried(rec.skey, snap); histEffects = finEffects(rec.skey, snap);
  }
  else if (act === "recarry") {
    const c = arrearsCheck(rec); if (!c || !c.open) return renderHist();
    logAct("Carry forward restored", rec.name + ": " + c.open.map(x => x.month + " " + money(rc(x).bal)).join(", ") + " marked as carried into " + c.tgt.month);
    c.open.forEach(x => { x.carried = true; x.carriedAt = c.tgt.created - 1; }); histEffects = null;
  }
  else if (act === "fixarrears") {
    const c = arrearsCheck(rec); if (!c) return renderHist();
    const snap = finSnap(rec.skey), d = c.expected - c.actual;
    logAct("Arrears corrected", rec.name + ", " + c.tgt.month + " (challan " + c.tgt.challanNo + "): Arrears " + fmt(c.actual) + " \u2192 " + fmt(c.expected) + " to match the balance carried from earlier months");
    addArrears(c.tgt, d); if (c.tgt.month === curMonthLabel()) addArrearsColumn(c.tgt, d);
    rebalanceAdvances(rec.skey); histEffects = finEffects(rec.skey, snap);
  }
  else if (act === "pay") { $("#histDlg").close(); return openPay(rec); }
  else if (act === "rcpt" || act === "warc") { const p = rec.payments.find(q => q.id === a.dataset.pid); if (p) (act === "rcpt" ? printReceipt : waReceipt)(rec, p); return; }
  else if (act === "stmt") { $("#histDlg").close(); return openStatement(rec.skey); }
  saveFin(); renderHist(); renderFinance();
});
$("#histDelete").onclick = () => {
  if (!histRec || !confirm("Delete this challan record and its payments from Finance?")) return;
  logAct("Challan record deleted", histRec.name + ", " + histRec.month + " (" + money(rc(histRec).due) + ")");
  fin.records = fin.records.filter(r => r !== histRec); rebalanceAdvances(histRec.skey); $("#histDlg").close(); saveFin(); renderFinance();
};
$("#fcDelMonth").onclick = () => {
  const m = $("#fcMonth").value;
  if (!m || m === "__all") return toast("Choose a single month first.");
  const n = fin.records.filter(r => r.month === m).length;
  if (!confirm('Delete all ' + n + ' challan records for "' + m + '" (including their payments)? This cannot be undone.')) return;
  fin.records = fin.records.filter(r => r.month !== m); logAct("Month's records deleted", n + " challan record(s) for " + m); saveFin(); $("#fcMonth").value = ""; renderFees();
};

/* ---------- Correcting a wrong payment, also after the month has moved on ---------- */
/* Advance (overpaid) money is moved onto later challans as book entries when they are recorded.
   After a payment is corrected those moves are worked out again for that student, oldest first. */
const recsOf = k => fin.records.filter(r => r.skey === k).sort((a, b) => a.created - b.created);
const advIn = rec => rec.payments.filter(p => p.adj && num(p.amount) > 0).reduce((t, p) => t + num(p.amount), 0);
function rebalanceAdvances(k) {
  const recs = recsOf(k);
  recs.forEach(r => r.payments = r.payments.filter(p => !p.adj));
  recs.forEach((rec, i) => {
    if (!i || num(rec.total) <= 0) return;
    let left = Math.min(num(rec.total), recs.slice(0, i).reduce((t, x) => t + Math.max(0, -rc(x).bal), 0)); if (left <= 0) return;
    const want = left, date = rec.issueDate || isoDate(new Date(rec.created));
    recs.slice(0, i).forEach(x => {
      if (left <= 0) return; const over = -rc(x).bal; if (over <= 0) return;
      const take = Math.min(over, left); left -= take;
      x.payments.push({ id: uid(), adj: true, date, amount: -take, method: "Advance moved to " + rec.month, ref: "" });
    });
    rec.payments.push({ id: uid(), adj: true, date, amount: want - left, method: "Advance adjusted", ref: "" });
  });
}
const finSnap = k => new Map(recsOf(k).map(r => [r.id, { adv: advIn(r), bal: rc(r).bal, carried: !!r.carried }]));
/* After anything changes an earlier challan, keep the balance carried from it into a later challan's Arrears in step:
   the later challan's Arrears goes up or down by exactly the change in the carried amount. Oldest first, so a change
   to December that alters January is passed on to February too if January was carried as well. */
function syncCarried(k, snap) {
  const cur = curMonthLabel();
  recsOf(k).forEach(rec => {
    const o = snap.get(rec.id); if (!o) return;
    if (!o.carried && rec.carried) return;                 /* newly carried: the caller has added it already */
    const bal = rc(rec).bal, oldAmt = o.carried ? Math.max(0, o.bal) : 0, newAmt = rec.carried ? Math.max(0, bal) : 0, d = Math.round((newAmt - oldAmt) * 100) / 100;
    if (d) { const tgt = carryTarget(rec);
      if (tgt) { addArrears(tgt, d); if (tgt.month === cur) addArrearsColumn(rec, d); }
      else addArrearsColumn(rec, d); }                     /* next challan not printed yet: it is in the Arrears column */
    if (rec.carried && bal <= 0) rec.carried = false;
  });
  rebalanceAdvances(k);
}
/* Arrears on a later challan that don't match the balances carried into it (e.g. changed before this fix) */
function arrearsCheck(rec) {
  /* look at the challan this one was carried into, this one itself, and the student's next challan */
  if (isAdv(rec)) return null;
  const next = recsOf(rec.skey).find(x => x.created > rec.created && !isAdv(x));
  for (const t of [rec.carried ? carryTarget(rec) : null, rec, next]) { const c = t && arrearsCheckOn(t); if (c) return c; }
  return null;
}
function arrearsCheckOn(tgt) {
  const from = recsOf(tgt.skey).filter(x => x !== tgt && x.carried && carryTarget(x) === tgt);
  const expected = Math.round(from.reduce((t, x) => t + Math.max(0, rc(x).bal), 0) * 100) / 100;
  const actual = num((tgt.items.find(i => key(i[0]) === "arrears") || [0, 0])[1]);
  if (!from.length) {
    /* arrears on this challan, but the earlier balance is no longer marked as carried here */
    const open = recsOf(tgt.skey).filter(x => x.created < tgt.created && !x.carried && !isAdv(x) && rc(x).bal > 0);
    const openSum = Math.round(open.reduce((t, x) => t + rc(x).bal, 0) * 100) / 100;
    return actual > 0 && open.length ? { tgt, expected: 0, actual, open, openSum } : null;
  }
  return expected !== actual ? { tgt, expected, actual, from } : null;
}
/* what a correction changed on the student's other challans */
function finEffects(k, snap) {
  return recsOf(k).map(r => { const o = snap.get(r.id); return o && (o.adv !== advIn(r) || o.bal !== rc(r).bal) ? { id: r.id, advFrom: o.adv, advTo: advIn(r), balFrom: o.bal, balTo: rc(r).bal } : null; }).filter(Boolean);
}
let histEffects = null;
function effectsHtml(rec) {
  const eff = (histEffects || []).filter(e => e.id !== rec.id && !e.self), h = [];
  if ((histEffects || []).some(e => e.self && e.id === rec.id))
    h.push("<li>This challan's fees were corrected. <a href=\"#\" data-h=\"reprint\" data-rid=\"" + rec.id + "\">Print revised " + esc(rec.month) + " challan</a></li>");
  laterWithSameMistake(rec).forEach(r => h.push("<li><b>" + esc(r.month) + "</b> (challan " + esc(r.challanNo) + ") still has the old amount. <a href=\"#\" data-h=\"applylater\" data-rid=\"" + r.id + "\">Correct it the same way</a></li>"));
  eff.forEach(e => { const r = fin.records.find(q => q.id === e.id); if (!r) return;
    h.push("<li><b>" + esc(r.month) + "</b> (challan " + esc(r.challanNo) + "): " + (e.advFrom !== e.advTo ? "advance taken off changed from " + fmt(e.advFrom) + " to " + fmt(e.advTo) + ". " : "") +
      "Balance now <b>" + money(Math.max(0, e.balTo)) + "</b>" + (e.balTo < 0 ? " (advance " + fmt(-e.balTo) + ")" : "") + '. <a href="#" data-h="reprint" data-rid="' + r.id + '">Print revised ' + esc(r.month) + " challan</a></li>"); });
  /* this challan now has money owing, but a later challan has already been issued */
  const x = rc(rec), later = recsOf(rec.skey).filter(r => r.created > rec.created && !isAdv(r)).pop();
  if (x.bal > 0 && !rec.carried && later && !arrearsCheck(rec))
    h.push("<li>" + esc(rec.month) + " now has <b>" + money(x.bal) + "</b> unpaid. " + '<a href="#" data-h="toarrears" data-rid="' + later.id + '">Add it to the ' + esc(later.month) + " challan as arrears</a>, or leave it here to collect separately.</li>");
  return h.length ? '<div class="fix-note"><b>Effect on other challans</b><ul>' + h.join("") + "</ul></div>" : "";
}
function addShortfallToLater(rec, laterId) {
  const later = fin.records.find(r => r.id === laterId), amt = rc(rec).bal; if (!later || amt <= 0) return;
  if (!confirm("Add " + money(amt) + " unpaid from " + rec.month + " to " + rec.name + "'s " + later.month + " challan as arrears?")) return;
  logAct("Balance moved to later challan", rec.name + ": " + money(amt) + " from " + rec.month + " added to " + later.month + " (challan " + later.challanNo + ") as arrears");
  const snap = finSnap(rec.skey);
  rec.carried = true; rec.carriedAt = later.created - 1;
  const it = later.items.find(i => key(i[0]) === "arrears");
  if (it) it[1] = num(it[1]) + amt; else later.items.push(["Arrears", amt]);
  later.total = num(later.total) + amt; later.corrected = true;
  /* keep the student's Arrears column in step if that is the month being worked on now */
  const st = state.rows.find(r => skey(r) === rec.skey), col = state.feeCols.find(c => key(c.name) === "arrears");
  if (st && col && later.month === curMonthLabel()) { setFee(st, col.id, String(num(st.fees[col.id]) + amt)); resnap(st); save(); }
  rebalanceAdvances(rec.skey);
  histEffects = finEffects(rec.skey, snap);
}
let pcCtx = null;
function openPayEdit(rec, p) {
  pcCtx = { rec, p };
  $("#pcInfo").innerHTML = "<b>" + esc(rec.name) + "</b> &middot; " + esc(rec.month) + " &middot; receipt " + esc(p.rno || "-") + " &middot; challan amount " + money(rc(rec).due);
  $("#pcAmt").value = String(num(p.amount)); $("#pcDate").value = p.date || today(); $("#pcMethod").value = p.method; $("#pcRef").value = p.ref || ""; $("#pcWhy").value = "";
  if ($("#pcMethod").value !== p.method) $("#pcMethod").value = "Cash";
  $("#pcDlg").showModal(); $("#pcAmt").select();
}
$("#pcForm").addEventListener("submit", e => {
  e.preventDefault(); if (!pcCtx) return;
  const { rec, p } = pcCtx, amt = num($("#pcAmt").value), why = $("#pcWhy").value.trim();
  if (amt <= 0) return toast("Enter the amount actually received. To remove the payment completely, use the \u00d7 button instead.");
  const old = { amount: num(p.amount), date: p.date, method: p.method, ref: p.ref || "" };
  const nw = { amount: amt, date: $("#pcDate").value || p.date, method: $("#pcMethod").value, ref: $("#pcRef").value.trim() };
  const ch = [];
  if (old.amount !== nw.amount) ch.push("amount " + money(old.amount) + " \u2192 " + money(nw.amount));
  if (old.date !== nw.date) ch.push("date " + fmtDate(old.date) + " \u2192 " + fmtDate(nw.date));
  if (old.method !== nw.method) ch.push("method " + old.method + " \u2192 " + nw.method);
  if (old.ref !== nw.ref) ch.push("ref " + (old.ref || "-") + " \u2192 " + (nw.ref || "-"));
  if (!ch.length) { $("#pcDlg").close(); return; }
  const snap = finSnap(rec.skey);
  logAct("Payment corrected", rec.name + ", " + rec.month + " (receipt " + (p.rno || "-") + "): " + ch.join(", ") + (why ? ". Reason: " + why : ""));
  Object.assign(p, nw, { corrected: { at: new Date().toISOString(), by: currentUser(), from: old, why } });
  rebalanceAdvances(rec.skey); syncCarried(rec.skey, snap);
  histEffects = finEffects(rec.skey, snap);
  $("#pcDlg").close(); pcCtx = null; saveFin(); renderHist(); renderFinance();
  toast("Payment corrected." + (histEffects.some(x => x.id !== rec.id) ? " Later challans were updated, see below." : ""));
});

/* ---------- Student table -> this month's Finance records ----------
   When a student's details or fees change in the student table, that student's challan for the
   current fee month (already recorded in Finance) is updated too. Only the difference since the
   record was last updated from the table is applied, so corrections made in Finance stay. */
const tableLinesOf = st => feeLines(st).filter(l => l.amount !== 0).map(l => [l.label, Math.round(l.amount * 100) / 100]);
const ID_FIELDS = ["rollNo", "name", "father", "cls", "section", "phone"];
function curRecOf(st) { const m = curMonthLabel(); return fin.records.find(x => x.month === m && (x.studentId === st.id || (!x.studentId && x.skey === skey(st)))); }
/* Finance changed the table itself: take the table as it is now as the new starting point */
function resnap(st) { const rec = st && curRecOf(st); if (rec) rec.tableLines = tableLinesOf(st); }
let syncNote = new Map(), syncNoteTimer = null;
function syncRecordsFromTable() {
  const m = curMonthLabel(); if (!m || !fin.records.length) return;
  let touched = false; const rebal = new Set();
  fin.records.forEach(rec => {
    if (rec.month !== m) return;
    const st = state.rows.find(r => r.id === rec.studentId) || (!rec.studentId && state.rows.find(r => skey(r) === rec.skey)); if (!st) return;
    const now = tableLinesOf(st);
    if (!rec.tableLines) { rec.tableLines = now; touched = true; return; }   /* first time: just remember */
    /* name, father, class... (and keep the student's earlier months grouped with this one) */
    ID_FIELDS.forEach(f => { const v = st[f] == null ? "" : st[f]; if ((rec[f] == null ? "" : rec[f]) !== v) { rec[f] = v; touched = true; } });
    const nk = skey(st);
    if (rec.skey !== nk) { const ok = rec.skey; fin.records.forEach(x => { if (x.skey === ok && (!x.studentId || x.studentId === st.id)) x.skey = nk; }); touched = true; }
    if (JSON.stringify(now) === JSON.stringify(rec.tableLines)) return;
    const prev = new Map(rec.tableLines.map(([l, a]) => [l, num(a)])), cur = new Map(now), before = num(rec.total);
    new Set([...prev.keys(), ...cur.keys()]).forEach(l => {
      const d = (cur.get(l) || 0) - (prev.get(l) || 0); if (!d) return;
      const it = rec.items.find(i => key(i[0]) === key(l));
      if (it) it[1] = Math.round((num(it[1]) + d) * 100) / 100; else rec.items.push([l, d]);
    });
    rec.items = rec.items.filter(i => num(i[1]) !== 0);
    rec.total = rec.items.reduce((t, i) => t + num(i[1]), 0); rec.tableLines = now; touched = true;
    if (rec.total !== before) { rebal.add(rec.skey); syncNote.set(rec.id, { name: rec.name, month: m, from: (syncNote.get(rec.id) || {}).from ?? before, to: rec.total }); }
  });
  rebal.forEach(k => rebalanceAdvances(k));
  if (touched) saveFin();
  if (syncNote.size) { clearTimeout(syncNoteTimer); syncNoteTimer = setTimeout(() => {
    const list = [...syncNote.values()].filter(x => x.from !== x.to); syncNote = new Map(); if (!list.length) return;
    toast(list[0].month + " challan" + (list.length > 1 ? "s" : "") + " updated in Finance: " + list.slice(0, 3).map(x => x.name + " " + fmt(x.from) + " \u2192 " + fmt(x.to)).join(", ") + (list.length > 3 ? " and " + (list.length - 3) + " more" : ""));
    if (typeof renderFinance === "function" && curTab === "finance") renderFinance();
  }, 900); }
}

/* ---------- Editing the fees of an issued challan (any month) ---------- */
const feeLineHtml = (label, amt) => '<tr><td><input class="fe-l" value="' + esc(label) + '" placeholder="Description"></td><td class="r"><input class="fe-a" inputmode="decimal" style="width:110px;text-align:right" value="' + esc(amt) + '"></td><td><button class="x-btn" data-h="feerm" title="Remove this line">&times;</button></td></tr>';
function feeEditHtml(rec) {
  const st = studentOf(rec);
  return '<p class="muted" style="margin:0 0 8px">Correct the amounts exactly as they should have been on this challan. Payments stay as they are; balances, advances and arrears on later challans are worked out again.</p>' +
    '<table class="list"><thead><tr><th>Description</th><th class="r">Amount</th><th></th></tr></thead><tbody id="feItems">' + rec.items.map(it => feeLineHtml(it[0], String(it[1]))).join("") + "</tbody>" +
    '<tfoot><tr><td><a href="#" data-h="feeadd">+ Add a line</a></td><td class="r"><b id="feTotal"></b></td><td></td></tr></tfoot></table>' +
    '<div class="field" style="margin-top:10px"><label>Reason for correction</label><input id="feWhy" placeholder="e.g. Tuition fee was changed by mistake"></div>' +
    (st ? '<label class="check" style="margin-top:8px"><input type="checkbox" id="feStudent" checked> Also correct ' + esc(st.name) + "'s fees in the student table, so the next challans use the right amounts</label>" : "") +
    '<div class="dlg-actions" style="margin-top:12px"><button class="btn" type="button" data-h="feecancel">Cancel</button><button class="btn primary" type="button" data-h="feesave">Save corrected fees</button></div>';
}
const studentOf = rec => state.rows.find(r => r.id === rec.studentId) || state.rows.find(r => skey(r) === rec.skey);
function feeEditRead() {
  return $$("#feItems tr").map(tr => [tr.querySelector(".fe-l").value.trim(), tr.querySelector(".fe-a").value.trim()]).filter(([l, a]) => l || a);
}
function feeEditTotal() { const t = $("#feTotal"); if (t) t.textContent = "Total " + fmt(feeEditRead().reduce((s, [, a]) => s + num(a), 0)); }
$("#histBody").addEventListener("input", e => { if (e.target.classList.contains("fe-a")) feeEditTotal(); });
/* the record whose Arrears line holds this challan's carried balance (or null if not printed yet) */
function carryTarget(rec) {
  return fin.records.filter(n => n.skey === rec.skey && n !== rec && !isAdv(n) && n.created > (rec.carriedAt || rec.created)).sort((a, b) => a.created - b.created)[0] || null;
}
function addArrears(rec, amt) {        /* add (or take off, if negative) an amount on a challan's Arrears line */
  let it = rec.items.find(i => key(i[0]) === "arrears");
  if (!it) { if (amt <= 0) return; it = ["Arrears", 0]; rec.items.push(it); }
  it[1] = Math.round((num(it[1]) + amt) * 100) / 100;
  if (it[1] <= 0) rec.items = rec.items.filter(i => i !== it);
  rec.total = rec.items.reduce((t, i) => t + num(i[1]), 0); rec.corrected = true;
}
function addArrearsColumn(rec, amt) {   /* same for the student's Arrears column used for the next challans */
  const st = studentOf(rec), col = state.feeCols.find(c => key(c.name) === "arrears"); if (!st || !col || !amt) return;
  const v = Math.round((num(st.fees[col.id]) + amt) * 100) / 100; setFee(st, col.id, v > 0 ? String(v) : ""); resnap(st); save();
}
let lastFeeEdit = null;
function saveFeeEdit(rec) {
  const lines = feeEditRead();
  if (lines.some(([l]) => !l)) { toast("Every line needs a description."); return false; }
  if (lines.some(([, a]) => a === "" || !isFinite(parseFloat(a.replace(/[,\s]/g, ""))))) { toast("Every line needs an amount."); return false; }
  const items = lines.map(([l, a]) => [l, Math.round(num(a) * 100) / 100]), total = items.reduce((t, i) => t + i[1], 0);
  const oldItems = rec.items.map(i => [i[0], num(i[1])]);
  if (JSON.stringify(items) === JSON.stringify(oldItems)) { feeEdit = false; renderHist(); return true; }
  const why = ($("#feWhy").value || "").trim(), toStudent = $("#feStudent") && $("#feStudent").checked;
  const snap = finSnap(rec.skey), oldBal = rc(rec).bal, oldTotal = num(rec.total);
  /* describe the change line by line for the Change Log */
  const old = new Map(oldItems), nw = new Map(items), diff = [];
  new Set([...old.keys(), ...nw.keys()]).forEach(l => { const a = old.get(l), b = nw.get(l);
    if (a === undefined) diff.push(l + " added " + fmt(b)); else if (b === undefined) diff.push(l + " removed (" + fmt(a) + ")"); else if (a !== b) diff.push(l + " " + fmt(a) + " \u2192 " + fmt(b)); });
  logAct("Challan fees corrected", rec.name + ", " + rec.month + " (challan " + rec.challanNo + "): " + diff.join(", ") + ". Total " + money(oldTotal) + " \u2192 " + money(total) + (why ? ". Reason: " + why : ""));
  rec.items = items; rec.total = total; rec.corrected = true; rec.feesCorrected = { at: new Date().toISOString(), by: currentUser(), from: oldItems, why };
  /* this challan's unpaid balance was already carried into a later challan's Arrears: keep that in step */
  syncCarried(rec.skey, snap);
  /* correct the student's own fees so the next challans are right */
  if (toStudent) { const st = studentOf(rec);
    if (st) items.forEach(([l, a]) => { const col = state.feeCols.find(c => key(c.name) === key(l) && key(c.name) !== "arrears"); if (col && old.get(l) !== a && num(st.fees[col.id]) === old.get(l)) setFee(st, col.id, String(a)); });
    if (rec.month === curMonthLabel()) resnap(st);    /* this record already has the new amounts */
    save(); }
  rebalanceAdvances(rec.skey);
  histEffects = finEffects(rec.skey, snap).concat([{ id: rec.id, self: true }]);
  lastFeeEdit = { recId: rec.id, changes: items.filter(([l, a]) => old.has(l) && old.get(l) !== a).map(([l, a]) => [l, old.get(l), a]) };
  feeEdit = false; saveFin();
  toast("Fees corrected for " + rec.name + ", " + rec.month + ".");
  return true;
}
/* later challans that still have the same wrong amount */
function laterWithSameMistake(rec) {
  if (!lastFeeEdit || lastFeeEdit.recId !== rec.id || !lastFeeEdit.changes.length) return [];
  return recsOf(rec.skey).filter(r => r.created > rec.created && lastFeeEdit.changes.some(([l, a]) => r.items.some(i => key(i[0]) === key(l) && num(i[1]) === a)));
}
function applyFeeChangeLater(rec, laterId) {
  const later = fin.records.find(r => r.id === laterId); if (!later || !lastFeeEdit) return;
  const snap = finSnap(rec.skey), oldTotal = num(later.total), d = [];
  lastFeeEdit.changes.forEach(([l, a, b]) => { const it = later.items.find(i => key(i[0]) === key(l) && num(i[1]) === a); if (it) { it[1] = b; d.push(l + " " + fmt(a) + " \u2192 " + fmt(b)); } });
  later.total = later.items.reduce((t, i) => t + num(i[1]), 0); later.corrected = true;
  syncCarried(rec.skey, snap);
  logAct("Challan fees corrected", later.name + ", " + later.month + " (challan " + later.challanNo + "): " + d.join(", ") + ". Total " + money(oldTotal) + " \u2192 " + money(later.total) + ". Same correction as " + rec.month);
  rebalanceAdvances(rec.skey);
  const prev = (histEffects || []).filter(e => e.self);
  histEffects = finEffects(rec.skey, snap).concat(prev);
}

/* ---------- Start next month: carry unpaid balances into Arrears and move the fee month ---------- */
/* "December 2026" -> { m: 12, y: 2026 } (also understands "Dec 2026", "Dec-26") */
function parseFeeMonth(t) {
  t = String(t || "").toLowerCase();
  const i = MONTHS.findIndex(m => t.includes(m.toLowerCase()) || new RegExp("\\b" + m.slice(0, 3).toLowerCase() + "\\b").test(t));
  if (i < 0) return null;
  let y = (/\b(20\d{2}|19\d{2})\b/.exec(t) || [])[1];
  if (!y) { const yy = /\b[-' ]?(\d{2})\s*$/.exec(t); y = yy ? 2000 + +yy[1] : new Date().getFullYear(); }
  return { m: i + 1, y: +y };
}
const nextFeeMonthLabel = t => { const p = parseFeeMonth(t); if (!p) return ""; const n = p.m === 12 ? { m: 1, y: p.y + 1 } : { m: p.m + 1, y: p.y }; return MONTHS[n.m - 1] + " " + n.y; };
/* same day next month (31 Jan -> 28/29 Feb) */
function addMonthIso(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || "")) return iso || "";
  let [y, m, d] = iso.split("-").map(Number); m++; if (m > 12) { m = 1; y++; }
  d = Math.min(d, new Date(y, m, 0).getDate());
  return y + "-" + String(m).padStart(2, "0") + "-" + String(d).padStart(2, "0");
}
/* what each student still owes: unpaid challans, plus balances already carried but not yet put on a new challan
   (so running this twice never wipes the arrears) */
function duesForCarry() {
  const dues = new Map(), has = new Set(), add = (k, v) => dues.set(k, (dues.get(k) || 0) + v);
  fin.records.forEach(r => {
    if (isAdv(r)) return;
    has.add(r.skey); const x = rc(r);
    if (x.out > 0) add(r.skey, x.out);
    else if (x.st === "carried" && x.bal > 0 && !fin.records.some(n => n.skey === r.skey && n !== r && !isAdv(n) && n.created > (r.carriedAt || 0))) add(r.skey, x.bal);
  });
  return { dues, has };
}
let nmPlan = null;
function openNextMonth() {
  const S = state.settings, cur = curMonthLabel();
  const { dues, has } = duesForCarry();
  const targets = activeRows().filter(r => has.has(skey(r)));
  const withDues = targets.filter(r => dues.get(skey(r)) > 0), total = withDues.reduce((t, r) => t + dues.get(skey(r)), 0);
  const recordedNow = fin.records.filter(r => r.month === cur).length;
  nmPlan = { dues, targets, withDues, total };
  $("#nmCur").textContent = cur || "(not set)";
  $("#nmMonth").value = nextFeeMonthLabel(cur);
  $("#nmIssue").value = addMonthIso(S.issueDate); $("#nmDue").value = addMonthIso(S.dueDate);
  const warn = [];
  if (S.movedTo && S.movedTo === cur && !recordedNow)
    warn.push("You already moved to " + cur + " and its challans have not been printed yet. Print " + cur + "'s challans first, otherwise you would skip a month.");
  else if (!recordedNow && fin.records.length)
    warn.push("No challans have been printed (recorded) for " + (cur || "the current month") + " yet. Arrears will be worked out from the challans recorded so far.");
  $("#nmWarn").innerHTML = warn.map(w => "<p>" + esc(w) + "</p>").join(""); $("#nmWarn").style.display = warn.length ? "" : "none";
  $("#nmSum").innerHTML = "<div><span>Students with unpaid fees</span><b>" + withDues.length + "</b></div><div><span>Total added as arrears</span><b>" + money(total) + "</b></div>" +
    "<div><span>Students fully paid (arrears cleared)</span><b>" + (targets.length - withDues.length) + "</b></div>";
  $("#nmList").innerHTML = withDues.length ? withDues.slice().sort((a, b) => dues.get(skey(b)) - dues.get(skey(a))).map(r =>
    '<div class="undo-item" style="display:flex;justify-content:space-between;gap:10px"><span><b>' + esc(r.name) + '</b> <span class="muted">' + esc(r.father) + " &middot; Class " + esc(r.cls) + "</span></span><b>" + fmt(dues.get(skey(r))) + "</b></div>").join("")
    : '<p class="muted" style="margin:6px 0">Nobody has unpaid fees. Arrears will be cleared for everyone.</p>';
  $("#nmGo").disabled = !!(S.movedTo && S.movedTo === cur && !recordedNow);
  $("#nmDlg").showModal();
}
$("#fcCarry").onclick = openNextMonth;
$("#nmOpen").onclick = openNextMonth;
$("#nmForm").addEventListener("submit", e => {
  e.preventDefault(); if (!nmPlan) return;
  const S = state.settings, from = curMonthLabel(), to = $("#nmMonth").value.trim();
  if (!to) return toast("Type the new fee month, e.g. January 2027.");
  if (to.toLowerCase() === from.toLowerCase()) return toast("The new fee month is the same as the current one.");
  const { dues, targets, withDues, total } = nmPlan;
  logAct("Moved to next month", from + " \u2192 " + to + ": " + withDues.length + " student(s) with unpaid fees, " + money(total) + " added as arrears");
  let col = state.feeCols.find(c => key(c.name) === "arrears");
  if (!col) { col = { id: uid(), name: "Arrears" }; state.feeCols.push(col); }
  targets.forEach(r => { const d = dues.get(skey(r)) || 0; setFee(r, col.id, d > 0 ? String(Math.round(d * 100) / 100) : ""); });
  const keys = new Set(targets.map(skey)), now = Date.now();
  fin.records.forEach(r => { if (keys.has(r.skey) && rc(r).out > 0) { r.carried = true; r.carriedAt = now; } });
  S.feeMonth = to; S.movedTo = to;
  if ($("#nmIssue").value) S.issueDate = $("#nmIssue").value;
  if ($("#nmDue").value) S.dueDate = $("#nmDue").value;
  save(); saveFin(); bindSettings(); $("#nmDlg").close(); nmPlan = null;
  renderFees(); if (typeof renderPreview === "function") renderPreview();
  toast("Ready for " + to + ": unpaid fees added as Arrears. Go to Challans and print.");
});
$("#fcExport").onclick = () => {
  const rows = fcRows(); if (!rows.length) return toast("Nothing to export.");
  const head = ["Month", "Challan No", "Roll / GR No", "Student Name", "Father Name", "Class", "Section", "Fee Amount", "Late Fine", "Amount Due", "Paid", "Balance", "Status", "Last Payment Date", "Method"];
  const data = rows.map(r => { const x = rc(r), l = r.payments[r.payments.length - 1] || {};
    return [r.month, cellOut(r.challanNo), cellOut(r.rollNo), r.name, r.father, cellOut(r.cls), r.section, num(r.total), num(r.fineCharged), x.due, x.paid, Math.max(0, x.bal), ST_LABEL[x.st], l.date ? fmtDate(l.date) : "", l.method || ""]; });
  const m = $("#fcMonth").value;
  download(buildXlsx([head, ...data], [14, 11, 12, 24, 22, 8, 8, 12, 10, 12, 12, 12, 15, 16, 14], "Fee Collection"),
    "Fee-Collection-" + (m && m !== "__all" ? m : "All").replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-") + ".xlsx");
};

/* ================================================================
   Expenses
   ================================================================ */
let exEdit = null;
function catOptions() {
  const set = new Set(fin.cats); fin.expenses.forEach(x => set.add(x.cat));
  return [...set].filter(Boolean);
}
function renderExpenses() {
  $("#catList").innerHTML = catOptions().map(c => '<option value="' + esc(c) + '">').join("");
  const fc = $("#exFCat"), cur = fc.value;
  fc.innerHTML = '<option value="">All categories</option>' + catOptions().map(c => "<option" + (c === cur ? " selected" : "") + ">" + esc(c) + "</option>").join("");
  if (!$("#exDate").value) $("#exDate").value = today();
  const m = $("#exMonth").value, q = $("#exSearch").value.trim().toLowerCase(), cat = fc.value;
  const rows = fin.expenses.filter(x => (!m || ymOf(x.date) === m) && (!cat || x.cat === cat) &&
    (!q || [x.cat, x.desc, x.to, x.ref].some(v => String(v).toLowerCase().includes(q)))).sort((a, b) => b.date.localeCompare(a.date) || b.created - a.created);
  const total = rows.reduce((s, x) => s + num(x.amount), 0);
  let h;
  if (!fin.expenses.length) h = '<div class="empty"><h3>No expenses yet</h3>Add your first expense with the form above, or import an Excel sheet with columns like Date, Category, Description, Paid To, Amount.</div>';
  else {
    h = '<table class="list"><thead><tr><th>Date</th><th>Category</th><th>Description</th><th>Paid to</th><th>Paid by</th><th class="r">Amount</th><th></th></tr></thead><tbody>';
    rows.forEach(x => h += '<tr data-id="' + x.id + '"' + (exEdit === x.id ? ' class="editing"' : "") + '><td class="nw">' + esc(fmtDate(x.date)) + "</td><td>" + esc(x.cat) + "</td><td>" + esc(x.desc) +
      (hasVal(x.ref) ? '<div class="muted">Ref: ' + esc(x.ref) + "</div>" : "") + "</td><td>" + esc(x.to) + "</td><td>" + esc(x.method) + '</td><td class="r">' + fmt(num(x.amount)) +
      '</td><td class="acts"><button class="btn sm ed">Edit</button><button class="x-btn del" title="Delete">&times;</button></td></tr>');
    h += '</tbody><tfoot><tr><td colspan="5"><b>Total (' + rows.length + " expense" + (rows.length === 1 ? "" : "s") + ')</b></td><td class="r"><b>' + money(total) + "</b></td><td></td></tr></tfoot></table>";
    if (!rows.length) h += '<div class="empty">No expenses match these filters.</div>';
  }
  $("#exWrap").innerHTML = h;
  $("#exCatSub").textContent = (m ? ymLabel(m) : "All dates") + (cat ? " · " + cat : "");
  $("#exCatTotals").innerHTML = catBarsHTML(rows) || '<p class="muted">No expenses in this period.</p>';
}
function catBarsHTML(rows) {
  const by = new Map(); rows.forEach(x => by.set(x.cat, (by.get(x.cat) || 0) + num(x.amount)));
  const list = [...by.entries()].sort((a, b) => b[1] - a[1]); if (!list.length) return "";
  const max = list[0][1] || 1, tot = list.reduce((s, x) => s + x[1], 0);
  return list.map(([c, v]) => '<div class="hbar" data-tip="' + esc(c + ": " + money(v) + " (" + Math.round(v / tot * 100) + "% of expenses)") + '"><div class="hl"><span>' + esc(c) + "</span><b>" + money(v) +
    '</b></div><div class="track"><i style="width:' + Math.max(1.5, v / max * 100) + '%"></i></div></div>').join("");
}
["#exMonth", "#exFCat"].forEach(s => $(s).onchange = renderExpenses);
$("#exSearch").oninput = renderExpenses;
$("#exForm").addEventListener("submit", e => {
  e.preventDefault();
  const amt = num($("#exAmt").value), cat = $("#exCat").value.trim();
  if (amt <= 0) { $("#exAmt").focus(); return toast("Please enter the amount."); }
  const data = { date: $("#exDate").value || today(), cat, desc: $("#exDesc").value.trim(), to: $("#exTo").value.trim(), amount: amt, method: $("#exMethod").value, ref: $("#exRef").value.trim() };
  if (!fin.cats.some(c => key(c) === key(cat))) fin.cats.push(cat);
  if (exEdit) { const old = fin.expenses.find(x => x.id === exEdit) || {}; logAct("Expense changed", old.cat + " " + money(num(old.amount)) + " -> " + cat + " " + money(amt) + " (" + data.desc + ")"); Object.assign(old, data); toast("Expense updated."); }
  else { fin.expenses.push({ id: uid(), created: Date.now(), ...data }); logAct("Expense added", cat + ": " + money(amt) + (data.desc ? " (" + data.desc + ")" : "")); toast("Expense of " + money(amt) + " added."); }
  exResetForm(true); saveFin(); renderExpenses();
});
function exResetForm(keepDate) {
  exEdit = null; ["#exDesc", "#exTo", "#exAmt", "#exRef"].forEach(s => $(s).value = "");
  if (!keepDate) $("#exDate").value = today();
  $("#exSave").textContent = "Add expense"; $("#exCancel").style.display = "none"; $("#exFormTitle").textContent = "Add an expense";
}
$("#exCancel").onclick = () => { exResetForm(); $("#exCat").value = ""; renderExpenses(); };
$("#exWrap").addEventListener("click", e => {
  const tr = e.target.closest("tr[data-id]"); if (!tr) return;
  const x = fin.expenses.find(v => v.id === tr.dataset.id); if (!x) return;
  if (e.target.closest(".del")) {
    if (!confirm("Delete this expense (" + x.cat + ", " + money(num(x.amount)) + ")?")) return;
    fin.expenses = fin.expenses.filter(v => v !== x); unlinkExpense(x); logAct("Expense deleted", x.cat + ": " + money(num(x.amount)) + " (" + x.desc + ", " + fmtDate(x.date) + ")"); if (exEdit === x.id) exResetForm(); saveFin(); renderExpenses();
  } else if (e.target.closest(".ed")) {
    exEdit = x.id; $("#exDate").value = x.date; $("#exCat").value = x.cat; $("#exDesc").value = x.desc; $("#exTo").value = x.to;
    $("#exAmt").value = x.amount; $("#exMethod").value = x.method; $("#exRef").value = x.ref || "";
    $("#exSave").textContent = "Save changes"; $("#exCancel").style.display = ""; $("#exFormTitle").textContent = "Edit expense";
    renderExpenses(); window.scrollTo({ top: 0, behavior: "smooth" }); $("#exAmt").focus();
  }
});
$("#exImport").onchange = async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  try {
    const grid = (/\.csv$/i.test(f.name) ? parseCSV(await f.text()) : await readXlsx(await f.arrayBuffer())).filter(r => r && r.some(c => String(c).trim()));
    const A = { date: ["date", "expense date", "paid on"], cat: ["category", "head", "expense head", "type", "account"], desc: ["description", "details", "particulars", "detail", "narration", "item"],
      to: ["paid to", "payee", "vendor", "to", "name"], amount: ["amount", "amount rs", "rs", "cost", "total", "expense"], method: ["method", "paid by", "mode", "payment method", "payment mode"], ref: ["ref", "reference", "receipt", "receipt no", "ref no", "voucher no", "bill no"] };
    const hi = Math.max(0, grid.slice(0, 10).findIndex(r => r.some(c => A.amount.map(key).includes(key(c)))));
    const map = {}; grid[hi].forEach((h, i) => { for (const k in A) if (map[k] == null && A[k].map(key).includes(key(h))) map[k] = i; });
    if (map.amount == null) throw new Error('Could not find an "Amount" column in this file.');
    let n = 0;
    grid.slice(hi + 1).forEach(r => {
      const g = k => map[k] == null ? "" : String(r[map[k]] ?? "").trim(), amt = num(g("amount"));
      if (!amt) return;
      const cat = g("cat") || "Miscellaneous";
      if (!fin.cats.some(c => key(c) === key(cat))) fin.cats.push(cat);
      fin.expenses.push({ id: uid(), created: Date.now(), date: anyDate(g("date")) || today(), cat, desc: g("desc"), to: g("to"), amount: amt, method: g("method") || "Cash", ref: g("ref") }); n++;
    });
    saveFin(); $("#exMonth").value = ""; renderExpenses(); toast("Imported " + n + " expenses.");
  } catch (err) { toast(err.message || "Could not read this file."); console.error(err); }
};
$("#exExport").onclick = () => {
  const m = $("#exMonth").value, cat = $("#exFCat").value;
  const rows = fin.expenses.filter(x => (!m || ymOf(x.date) === m) && (!cat || x.cat === cat)).sort((a, b) => a.date.localeCompare(b.date));
  if (!rows.length) return toast("Nothing to export.");
  const head = ["Date", "Category", "Description", "Paid To", "Paid By", "Receipt / Ref", "Amount"];
  const data = rows.map(x => [fmtDate(x.date), x.cat, x.desc, x.to, x.method, x.ref || "", num(x.amount)]);
  data.push(["", "", "", "", "", "Total", rows.reduce((s, x) => s + num(x.amount), 0)]);
  download(buildXlsx([head, ...data], [13, 20, 34, 20, 14, 14, 12], "Expenses"), "Expenses-" + (m || "All") + ".xlsx");
};

/* ================================================================
   Overview
   ================================================================ */
function periods() {
  const now = new Date(), out = [];
  for (let i = 0; i < 12; i++) { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); const ym = d.getFullYear() + "-" + pad(d.getMonth() + 1); out.push([ym, MONTHS[d.getMonth()] + " " + d.getFullYear() + (i === 0 ? " (this month)" : "")]); }
  out.push(["y:" + now.getFullYear(), "Year " + now.getFullYear()], ["y:" + (now.getFullYear() - 1), "Year " + (now.getFullYear() - 1)], ["all", "All time"]);
  return out;
}
const inPeriod = (iso, p) => p === "all" ? true : p.startsWith("y:") ? String(iso).slice(0, 4) === p.slice(2) : ymOf(iso) === p;
function allPayments() { const o = []; fin.records.forEach(r => r.payments.forEach(p => { if (realPay(p)) o.push(p); })); return o; }
function renderOverview() {
  const sel = $("#ovPeriod"), cur = sel.value;
  sel.innerHTML = periods().map(([v, l]) => '<option value="' + v + '">' + l + "</option>").join("");
  if (cur) sel.value = cur;
  const p = sel.value || "all", pays = allPayments();
  const coll = pays.filter(x => inPeriod(x.date, p)).reduce((s, x) => s + num(x.amount), 0);
  const exps = fin.expenses.filter(x => inPeriod(x.date, p));
  const spent = exps.reduce((s, x) => s + num(x.amount), 0), net = coll - spent;
  const dues = new Map();
  fin.records.forEach(r => { const o = rc(r).out; if (o > 0) { const d = dues.get(r.skey) || { r, amt: 0, n: 0 }; d.amt += o; d.n++; d.r = r.created > d.r.created ? r : d.r; dues.set(r.skey, d); } });
  const outTotal = [...dues.values()].reduce((s, d) => s + d.amt, 0);
  // carried balances whose next challan has not been recorded yet are still money owed
  const pending = fin.records.filter(r => rc(r).st === "carried" && !fin.records.some(n => n.skey === r.skey && !isAdv(n) && n.created > (r.carriedAt || 0)))
    .reduce((s, r) => s + rc(r).bal, 0);
  $("#kpis").innerHTML =
    '<div class="kpi"><span>Fees collected</span><b>' + money(coll) + "</b><small>" + pays.filter(x => inPeriod(x.date, p)).length + " payments received</small></div>" +
    '<div class="kpi"><span>Expenses</span><b>' + money(spent) + "</b><small>" + exps.length + " expenses recorded</small></div>" +
    '<div class="kpi"><span>Net balance</span><b class="' + (net < 0 ? "neg" : "pos") + '">' + (net < 0 ? "&minus; " : "") + money(Math.abs(net)) + "</b><small>" + (net < 0 ? "Deficit: spent more than collected" : "Surplus: collected minus expenses") + "</small></div>" +
    '<div class="kpi"><span>Outstanding fees (all months)</span><b>' + money(outTotal) + "</b><small>" + dues.size + " student" + (dues.size === 1 ? "" : "s") + " with unpaid balance" +
    (pending > 0 ? "<br>+ " + money(pending) + " moved to Arrears for the next challans" : "") + "</small></div>";
  // monthly chart: 6 months ending at selected month (or current)
  const endYm = /^\d{4}-\d{2}$/.test(p) ? p : ymOf(today());
  const [ey, em] = endYm.split("-").map(Number), months = [];
  for (let i = 5; i >= 0; i--) { const d = new Date(ey, em - 1 - i, 1); months.push(d.getFullYear() + "-" + pad(d.getMonth() + 1)); }
  const series = months.map(ym => ({ ym, a: pays.filter(x => ymOf(x.date) === ym).reduce((s, x) => s + num(x.amount), 0), b: fin.expenses.filter(x => ymOf(x.date) === ym).reduce((s, x) => s + num(x.amount), 0) }));
  $("#chartMonthly").innerHTML = monthlySVG(series);
  $("#monthlyTable").innerHTML = '<thead><tr><th>Month</th><th class="r">Fees collected</th><th class="r">Expenses</th><th class="r">Net</th></tr></thead><tbody>' +
    series.map(s => "<tr><td>" + ymLabel(s.ym) + '</td><td class="r">' + fmt(s.a) + '</td><td class="r">' + fmt(s.b) + '</td><td class="r">' + (s.a - s.b < 0 ? "&minus;" : "") + fmt(Math.abs(s.a - s.b)) + "</td></tr>").join("") + "</tbody>";
  $("#catSub").textContent = (sel.options[sel.selectedIndex] || {}).text || "";
  $("#catBars").innerHTML = catBarsHTML(exps) || '<p class="muted">No expenses in this period. Add them in the Expenses tab.</p>';
  const top = [...dues.values()].sort((a, b) => b.amt - a.amt);
  $("#duesList").innerHTML = top.length ? '<table class="list"><thead><tr><th>Student</th><th>Roll / GR</th><th>Class</th><th>Unpaid challans</th><th class="r">Amount due</th></tr></thead><tbody>' +
    top.slice(0, 15).map(d => '<tr><td><a href="#" class="stmt" data-k="' + esc(d.r.skey) + '"><b>' + esc(d.r.name) + '</b></a><div class="muted">' + esc(d.r.father) + "</div></td><td>" + esc(d.r.rollNo) + "</td><td>" + esc([d.r.cls, d.r.section].filter(hasVal).join(" - ")) +
      "</td><td>" + d.n + '</td><td class="r"><b>' + fmt(d.amt) + "</b></td></tr>").join("") + "</tbody></table>" +
    (top.length > 15 ? '<p class="muted">and ' + (top.length - 15) + " more. See Fee Collection for the full list.</p>" : "")
    : '<p class="muted">' + (fin.records.length ? "No outstanding dues. Every recorded challan is paid." : "No challans recorded yet. Print challans in step 3 to start tracking fees.") + "</p>";
}
$("#ovPeriod").onchange = renderOverview;

function monthlySVG(series) {
  const W = 620, H = 230, L = 52, R = 10, T = 12, B = 28, pw = W - L - R, ph = H - T - B;
  const maxV = Math.max(1, ...series.flatMap(s => [s.a, s.b]));
  const step = (() => { const raw = maxV / 4, mag = Math.pow(10, Math.floor(Math.log10(raw))); return [1, 2, 2.5, 5, 10].map(f => f * mag).find(v => v >= raw); })();
  const top = step * 4, y = v => T + ph - v / top * ph;
  let g = "";
  for (let i = 0; i <= 4; i++) { const v = step * i, yy = y(v); g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + yy + '" y2="' + yy + '" class="gl' + (i ? "" : " base") + '"/><text x="' + (L - 8) + '" y="' + (yy + 4) + '" class="ax" text-anchor="end">' + short(v) + "</text>"; }
  const gw = pw / series.length, bw = Math.min(26, (gw - 18) / 2);
  const bar = (x, v, cls, tip) => { const h = Math.max(0, y(0) - y(v)); if (h <= 0) return ""; const r = Math.min(4, bw / 2, h), yy = y(v);
    return '<path class="' + cls + '" d="M' + x + "," + y(0) + "V" + (yy + r) + "Q" + x + "," + yy + " " + (x + r) + "," + yy + "H" + (x + bw - r) + "Q" + (x + bw) + "," + yy + " " + (x + bw) + "," + (yy + r) + "V" + y(0) + 'Z" data-tip="' + esc(tip) + '"/>'; };
  series.forEach((s, i) => {
    const cx = L + gw * i + gw / 2, lbl = ymLabel(s.ym);
    g += '<rect class="hit" x="' + (L + gw * i) + '" y="' + T + '" width="' + gw + '" height="' + ph + '" data-tip="' + esc(lbl + "\nFees collected: " + money(s.a) + "\nExpenses: " + money(s.b) + "\nNet: " + (s.a - s.b < 0 ? "-" : "") + money(Math.abs(s.a - s.b))) + '"/>';
    g += bar(cx - bw - 1, s.a, "s1", lbl + "\nFees collected: " + money(s.a)) + bar(cx + 1, s.b, "s2", lbl + "\nExpenses: " + money(s.b));
    g += '<text x="' + cx + '" y="' + (H - 8) + '" class="ax" text-anchor="middle">' + lbl + "</text>";
  });
  return '<svg viewBox="0 0 ' + W + " " + H + '" class="chart" role="img" aria-label="Fees collected and expenses for the last six months">' + g + "</svg>";
}

/* ---------- Hover tooltips for charts ---------- */
const tip = $("#tip");
document.addEventListener("mousemove", e => {
  const t = e.target.closest && e.target.closest("#panel-finance [data-tip]");
  if (!t) { tip.style.opacity = 0; return; }
  tip.textContent = t.dataset.tip; tip.style.opacity = 1;
  const x = Math.min(e.clientX + 14, window.innerWidth - tip.offsetWidth - 8);
  tip.style.left = x + "px"; tip.style.top = (e.clientY + 14) + "px";
});



/* ================================================================
   Receipts
   ================================================================ */
function nextReceiptNo() {
  const S = state.settings; const n = parseInt(S.receiptNext, 10) || 1;
  S.receiptNext = String(n + 1); save();
  const inp = document.querySelector('[data-s="receiptNext"]'); if (inp) inp.value = S.receiptNext;
  return (S.receiptPrefix || "") + n;
}
function addPayment(rec, p) {
  const pay = { id: uid(), rno: nextReceiptNo(), ...p };
  rec.payments.push(pay); return pay;
}
function receiptHTML(rec, p, copy) {
  if (isAdv(rec)) return advReceiptHTML(rec, p, copy);
  const idx = rec.payments.indexOf(p), x = rc(rec);
  const before = rec.payments.slice(0, idx).reduce((s, q) => s + num(q.amount), 0);
  const after = x.due - before - num(p.amount);
  if (!p.rno) { p.rno = nextReceiptNo(); saveFin(); }
  return '<div class="half"><div style="text-align:right"><span class="copylbl">' + T(copy) + "</span></div>" + docHead(T("FEE RECEIPT"), T("Receipt No.") + " <b>" + esc(p.rno) + "</b>") +
    '<div class="kvd"><div><i>' + T("Date") + "</i><b>" + esc(fmtDate(p.date)) + "</b></div><div><i>" + T("Fee Month") + "</i><b>" + esc(rec.month) + "</b></div>" +
    "<div><i>" + T("Student") + "</i><b>" + esc(rec.name) + "</b></div><div><i>" + T("Father") + "</i><b>" + esc(rec.father) + "</b></div>" +
    "<div><i>" + T("Class / Section") + "</i><b>" + esc([rec.cls, rec.section].filter(hasVal).join(" - ")) + "</b></div><div><i>" + T("Roll / GR No.") + "</i><b>" + esc(rec.rollNo) + "</b></div>" +
    "<div><i>" + T("Challan No.") + "</i><b>" + esc(rec.challanNo) + "</b></div><div><i>" + T("Paid by") + "</i><b>" + esc(p.method) + (hasVal(p.ref) ? " (" + esc(p.ref) + ")" : "") + "</b></div></div>" +
    '<div class="bigamt"><span>' + T("Amount received") + "</span><b>" + money(num(p.amount)) + "</b></div>" +
    '<div class="muted" style="margin-bottom:6px">' + T("In words") + ": " + esc(state.settings.currency) + " " + inWords(num(p.amount)) + " Only</div>" +
    '<table class="dt"><tr><th>' + T("Challan amount") + (num(rec.fineCharged) ? " (incl. fine)" : "") + "</th><th>" + T("Paid before") + "</th><th>" + T("This payment") + "</th><th>" + T("Balance remaining") + '</th></tr><tr><td class="r">' +
    fmt(x.due) + '</td><td class="r">' + fmt(before) + '</td><td class="r"><b>' + fmt(num(p.amount)) + '</b></td><td class="r"><b>' + (after > 0 ? fmt(after) : "Nil") + "</b></td></tr></table>" +
    '<div class="sig"><div>' + T("Parent / Depositor") + "</div><div>" + T("Received by (Accounts)") + "</div></div></div>";
}
function printReceipt(rec, p) {
  printDoc(receiptHTML(rec, p, "Office copy") + '<div class="cutline"></div>' + receiptHTML(rec, p, "Parent copy"), "portrait");
}
function waReceipt(rec, p) {
  const idx = rec.payments.indexOf(p), x = rc(rec);
  const after = x.due - rec.payments.slice(0, idx + 1).reduce((s, q) => s + num(q.amount), 0);
  if (!p.rno) { p.rno = nextReceiptNo(); saveFin(); }
  return waOpen(phoneFor(rec), fillTpl(state.settings.waReceipt, {
    father: rec.father, name: rec.name, class: [rec.cls, rec.section].filter(hasVal).join("-"), paid: money(num(p.amount)), date: fmtDate(p.date),
    receipt: p.rno, month: isAdv(rec) ? "advance" + (rec.note ? " (" + rec.note + ")" : "") : rec.month,
    balance: isAdv(rec) ? "It will be adjusted in the coming challans. Total advance held: " + money(creditFor(rec.skey)) + "." : after > 0 ? "Remaining balance: " + money(after) + "." : "The fee for " + rec.month + " is now fully paid.", school: state.settings.schoolName
  }));
}

/* ================================================================
   WhatsApp reminders
   ================================================================ */
const waSent = new Set();
function dueByStudent(recs) {
  const m = new Map();
  recs.forEach(r => {
    const o = rc(r).out; if (o <= 0) return;
    const d = m.get(r.skey) || { r, amt: 0, months: [], due: "" };
    d.amt += o; d.months.push(r.month); if (r.created >= d.r.created) d.r = r; if (!d.due || r.dueDate > d.due) d.due = r.dueDate;
    m.set(r.skey, d);
  });
  return [...m.values()];
}
function openReminders() {
  const keys = new Set(fcRows().filter(r => rc(r).out > 0).map(r => r.skey));
  const list = dueByStudent(fin.records.filter(r => keys.has(r.skey))).sort((a, b) => b.amt - a.amt);
  if (!list.length) return toast("No unpaid challans in the current list. Change the filters to see students with dues.");
  const noPhone = list.filter(d => !waNumber(phoneFor(d.r))).length;
  $("#waInfo").innerHTML = "<b>" + list.length + "</b> student(s) with unpaid fees, total <b>" + money(list.reduce((s, d) => s + d.amt, 0)) + "</b>." +
    (noPhone ? ' <span style="color:var(--danger)">' + noPhone + (noPhone === 1 ? " has" : " have") + " no phone number.</span>" : "");
  $("#waList").innerHTML = '<table class="list"><tbody>' + list.map(d => {
    const ph = phoneFor(d.r), ok = waNumber(ph), sent = waSent.has(d.r.skey);
    return '<tr data-k="' + esc(d.r.skey) + '"><td><b>' + esc(d.r.name) + '</b><div class="muted">' + esc(d.r.father) + " &middot; Class " + esc(d.r.cls) + "</div></td><td>" +
      esc(d.months.join(", ")) + '</td><td class="r"><b>' + fmt(d.amt) + '</b></td><td class="muted">' + (ok ? esc(ph) : "No phone") + '</td><td class="acts">' +
      (ok ? '<button class="btn sm wa-btn' + (sent ? " sent" : "") + '">' + (sent ? "Sent &#10003;" : "Send") + "</button>" : "") + "</td></tr>";
  }).join("") + "</tbody></table>";
  $("#waList")._list = list;
  if (!$("#waDlg").open) $("#waDlg").showModal();
}
$("#waList").addEventListener("click", e => {
  const b = e.target.closest(".wa-btn"); if (!b) return;
  const k = b.closest("tr").dataset.k, d = $("#waList")._list.find(x => x.r.skey === k); if (!d) return;
  const msg = fillTpl(state.settings.waReminder, { father: d.r.father, name: d.r.name, class: [d.r.cls, d.r.section].filter(hasVal).join("-"), amount: money(d.amt),
    months: d.months.join(", "), due: fmtDate(d.due), school: state.settings.schoolName, phone: state.settings.phone });
  if (waOpen(phoneFor(d.r), msg)) { waSent.add(k); b.classList.add("sent"); b.innerHTML = "Sent &#10003;"; }
});
$("#fcWa").onclick = openReminders;

/* ================================================================
   Student statement
   ================================================================ */
let stmtKey = null;
function stmtData(k) {
  const recs = fin.records.filter(r => r.skey === k).sort((a, b) => a.created - b.created);
  const paid = recs.reduce((s, r) => s + rc(r).paid, 0), due = recs.reduce((s, r) => s + rc(r).out, 0);
  return { recs, paid, due, last: recs[recs.length - 1] };
}
function stmtTable(recs, forPrint) {
  const cls = forPrint ? "dt" : "list";
  let h = '<table class="' + cls + '"><thead><tr><th>Month</th><th>Challan</th><th class="r">Amount due</th><th class="r">Paid</th><th class="r">Balance</th><th>Status</th></tr></thead><tbody>';
  recs.forEach(r => { const x = rc(r); h += "<tr><td>" + esc(r.month) + "</td><td>" + esc(r.challanNo) + '</td><td class="r">' + fmt(x.due) + '</td><td class="r">' + fmt(x.paid) +
    '</td><td class="r">' + (x.bal > 0 ? fmt(x.bal) : "-") + "</td><td>" + (forPrint ? ST_LABEL[x.st] : badge(x.st)) + "</td></tr>"; });
  h += "</tbody></table>";
  const pays = []; recs.forEach(r => r.payments.forEach(p => { if (realPay(p) || num(p.amount) > 0) pays.push({ r, p }); }));
  pays.sort((a, b) => a.p.date.localeCompare(b.p.date));
  h += (forPrint ? "<h2>Payments received</h2>" : '<h4 style="margin:12px 0 6px">Payments received</h4>');
  h += pays.length ? '<table class="' + cls + '"><thead><tr><th>Date</th><th>Receipt</th><th>For month</th><th>Method</th><th class="r">Amount</th></tr></thead><tbody>' +
    pays.map(({ r, p }) => "<tr><td>" + esc(fmtDate(p.date)) + "</td><td>" + esc(p.rno || (p.adj ? "Adjusted" : "-")) + "</td><td>" + esc(r.month) + "</td><td>" + esc(p.method) + '</td><td class="r">' + fmt(num(p.amount)) + "</td></tr>").join("") +
    "</tbody></table>" : '<p class="muted">No payments yet.</p>';
  return h;
}
function openStatement(k) {
  stmtKey = k; const d = stmtData(k); if (!d.recs.length) return;
  const r = d.last;
  $("#stmtInfo").innerHTML = "<b>" + esc(r.name) + "</b> &middot; " + esc(r.father) + " &middot; Class " + esc([r.cls, r.section].filter(hasVal).join("-")) + " &middot; Roll " + esc(r.rollNo) +
    "<br>Total paid: <b>" + money(d.paid) + "</b> &middot; Currently due: <b>" + money(d.due) + "</b>";
  $("#stmtBody").innerHTML = stmtTable(d.recs, false);
  $("#stmtWa").style.display = waNumber(phoneFor(r)) ? "" : "none";
  if (!$("#stmtDlg").open) $("#stmtDlg").showModal();
}
$("#stmtPrint").onclick = () => {
  const d = stmtData(stmtKey), r = d.last;
  printDoc(docHead(T("STATEMENT OF ACCOUNT"), "As of " + fmtDate(today())) +
    '<div class="kvd"><div><i>Student</i><b>' + esc(r.name) + "</b></div><div><i>Father</i><b>" + esc(r.father) + "</b></div><div><i>Class / Section</i><b>" +
    esc([r.cls, r.section].filter(hasVal).join(" - ")) + "</b></div><div><i>Roll / GR No.</i><b>" + esc(r.rollNo) + "</b></div></div>" +
    '<div class="boxes" style="grid-template-columns:repeat(3,1fr)"><div><span>Challans</span><b>' + d.recs.length + "</b></div><div><span>Total paid</span><b>" + money(d.paid) +
    "</b></div><div><span>Amount currently due</span><b>" + money(d.due) + "</b></div></div><h2>Challans</h2>" + stmtTable(d.recs, true) +
    '<p class="muted">Balances marked "Carried forward" were added to a later challan as arrears.</p><div class="sig"><div>Accounts Office</div><div>Principal</div></div>', "portrait");
};
$("#stmtWa").onclick = () => {
  const d = stmtData(stmtKey), r = d.last;
  const lines = d.recs.map(x => { const c = rc(x); return "- " + x.month + ": " + (c.st === "paid" ? "Paid" : c.st === "carried" ? "Moved to arrears" : "Due " + money(c.out)); });
  waOpen(phoneFor(r), "Assalam-o-Alaikum " + r.father + ",\n\nFee statement of " + r.name + " (Class " + r.cls + "):\n" + lines.join("\n") +
    "\n\nTotal paid: " + money(d.paid) + "\nAmount currently due: " + money(d.due) + "\n\n" + state.settings.schoolName);
};

/* ================================================================
   Daily cash closing
   ================================================================ */
function dayData(day) {
  const pays = []; fin.records.forEach(r => r.payments.forEach(p => { if (p.date === day && realPay(p)) pays.push({ r, p }); }));
  pays.sort((a, b) => String(a.p.rno).localeCompare(String(b.p.rno), undefined, { numeric: true }));
  const exps = fin.expenses.filter(x => x.date === day);
  const sum = a => a.reduce((s, v) => s + v, 0);
  const isCash = m => /cash/i.test(m || "");
  const feeTot = sum(pays.map(x => num(x.p.amount))), feeCash = sum(pays.filter(x => isCash(x.p.method)).map(x => num(x.p.amount)));
  const expTot = sum(exps.map(x => num(x.amount))), expCash = sum(exps.filter(x => isCash(x.method)).map(x => num(x.amount)));
  const byMethod = new Map();
  pays.forEach(x => { const m = x.p.method || "Other"; const v = byMethod.get(m) || [0, 0]; v[0] += num(x.p.amount); byMethod.set(m, v); });
  exps.forEach(x => { const m = x.method || "Other"; const v = byMethod.get(m) || [0, 0]; v[1] += num(x.amount); byMethod.set(m, v); });
  return { pays, exps, feeTot, feeCash, expTot, expCash, hand: feeCash - expCash, byMethod };
}
function renderCash() {
  if (!$("#cashDate").value) $("#cashDate").value = today();
  const day = $("#cashDate").value, d = dayData(day);
  $("#cashKpis").innerHTML =
    '<div class="kpi"><span>Fees received</span><b>' + money(d.feeTot) + "</b><small>" + d.pays.length + " receipt(s) &middot; " + money(d.feeCash) + " in cash</small></div>" +
    '<div class="kpi"><span>Expenses paid</span><b>' + money(d.expTot) + "</b><small>" + d.exps.length + " expense(s) &middot; " + money(d.expCash) + " in cash</small></div>" +
    '<div class="kpi"><span>Cash to hand over</span><b class="' + (d.hand < 0 ? "neg" : "pos") + '">' + (d.hand < 0 ? "&minus; " : "") + money(Math.abs(d.hand)) + "</b><small>" + (d.hand < 0 ? "More cash was paid out than received today" : "Cash fees minus cash expenses") + "</small></div>" +
    '<div class="kpi"><span>Received in bank / online</span><b>' + money(d.feeTot - d.feeCash) + "</b><small>Not part of the cash in hand</small></div>";
  $("#cashFeeSub").textContent = fmtDate(day);
  $("#cashExpSub").textContent = fmtDate(day);
  $("#cashFees").innerHTML = d.pays.length ? '<table class="list"><thead><tr><th>Receipt</th><th>Student</th><th>Month</th><th>Method</th><th class="r">Amount</th></tr></thead><tbody>' +
    d.pays.map(({ r, p }) => "<tr><td>" + esc(p.rno || "-") + "</td><td><b>" + esc(r.name) + '</b><div class="muted">Class ' + esc(r.cls) + "</div></td><td>" + esc(r.month) + "</td><td>" + esc(p.method) +
      '</td><td class="r">' + fmt(num(p.amount)) + "</td></tr>").join("") + '</tbody><tfoot><tr><td colspan="4"><b>Total</b></td><td class="r"><b>' + fmt(d.feeTot) + "</b></td></tr></tfoot></table>"
    : '<p class="muted">No fee payments recorded on this day.</p>';
  $("#cashExps").innerHTML = d.exps.length ? '<table class="list"><thead><tr><th>Category</th><th>Details</th><th>Method</th><th class="r">Amount</th></tr></thead><tbody>' +
    d.exps.map(x => "<tr><td>" + esc(x.cat) + "</td><td>" + esc(x.desc) + (hasVal(x.to) ? '<div class="muted">' + esc(x.to) + "</div>" : "") + "</td><td>" + esc(x.method) + '</td><td class="r">' + fmt(num(x.amount)) + "</td></tr>").join("") +
    '</tbody><tfoot><tr><td colspan="3"><b>Total</b></td><td class="r"><b>' + fmt(d.expTot) + "</b></td></tr></tfoot></table>"
    : '<p class="muted">No expenses recorded on this day.</p>';
}
$("#cashDate").onchange = renderCash;
$("#cashPrev").onclick = () => { $("#cashDate").value = shiftDay($("#cashDate").value || today(), -1); renderCash(); };
$("#cashNext").onclick = () => { $("#cashDate").value = shiftDay($("#cashDate").value || today(), 1); renderCash(); };
$("#cashToday").onclick = () => { $("#cashDate").value = today(); renderCash(); };
$("#cashPrint").onclick = () => {
  const day = $("#cashDate").value || today(), d = dayData(day);
  let h = docHead("DAILY CASH CLOSING", fmtDate(day)) +
    '<div class="boxes"><div><span>Fees received</span><b>' + money(d.feeTot) + "</b></div><div><span>Fees in cash</span><b>" + money(d.feeCash) +
    "</b></div><div><span>Cash expenses</span><b>" + money(d.expCash) + "</b></div><div><span>Cash to hand over</span><b>" + money(d.hand) + "</b></div></div>";
  h += "<h2>Summary by payment method</h2><table class=\"dt\"><tr><th>Method</th><th class=\"r\">Fees received</th><th class=\"r\">Expenses paid</th></tr>" +
    [...d.byMethod.entries()].map(([m, v]) => "<tr><td>" + esc(m) + '</td><td class="r">' + fmt(v[0]) + '</td><td class="r">' + fmt(v[1]) + "</td></tr>").join("") +
    '<tr class="tot"><td>Total</td><td class="r">' + fmt(d.feeTot) + '</td><td class="r">' + fmt(d.expTot) + "</td></tr></table>";
  h += "<h2>Fee receipts (" + d.pays.length + ")</h2>" + (d.pays.length ? '<table class="dt"><tr><th>Receipt</th><th>Student</th><th>Class</th><th>Month</th><th>Method</th><th class="r">Amount</th></tr>' +
    d.pays.map(({ r, p }) => "<tr><td>" + esc(p.rno || "-") + "</td><td>" + esc(r.name) + "</td><td>" + esc(r.cls) + "</td><td>" + esc(r.month) + "</td><td>" + esc(p.method) + '</td><td class="r">' + fmt(num(p.amount)) + "</td></tr>").join("") +
    '<tr class="tot"><td colspan="5">Total</td><td class="r">' + fmt(d.feeTot) + "</td></tr></table>" : '<p class="muted">None</p>');
  h += "<h2>Expenses (" + d.exps.length + ")</h2>" + (d.exps.length ? '<table class="dt"><tr><th>Category</th><th>Details</th><th>Paid to</th><th>Method</th><th class="r">Amount</th></tr>' +
    d.exps.map(x => "<tr><td>" + esc(x.cat) + "</td><td>" + esc(x.desc) + "</td><td>" + esc(x.to) + "</td><td>" + esc(x.method) + '</td><td class="r">' + fmt(num(x.amount)) + "</td></tr>").join("") +
    '<tr class="tot"><td colspan="4">Total</td><td class="r">' + fmt(d.expTot) + "</td></tr></table>" : '<p class="muted">None</p>');
  h += '<div class="sig"><div>Prepared by</div><div>Cash received by</div><div>Principal</div></div>';
  printDoc(h, "portrait");
};

/* ================================================================
   Monthly report (from Overview)
   ================================================================ */
$("#ovReport").onclick = () => {
  const sel = $("#ovPeriod"), p = sel.value || "all", label = (sel.options[sel.selectedIndex] || {}).text || "";
  const pays = []; fin.records.forEach(r => r.payments.forEach(x => { if (inPeriod(x.date, p) && realPay(x)) pays.push({ r, p: x }); }));
  const exps = fin.expenses.filter(x => inPeriod(x.date, p));
  const coll = pays.reduce((s, x) => s + num(x.p.amount), 0), spent = exps.reduce((s, x) => s + num(x.amount), 0);
  const dues = dueByStudent(fin.records), outTot = dues.reduce((s, d) => s + d.amt, 0);
  const byClass = new Map(); pays.forEach(({ r, p: x }) => { const c = String(r.cls || "-"); const v = byClass.get(c) || [0, 0]; v[0]++; v[1] += num(x.amount); byClass.set(c, v); });
  const outClass = new Map(); dues.forEach(d => { const c = String(d.r.cls || "-"); const v = outClass.get(c) || [0, 0]; v[0]++; v[1] += d.amt; outClass.set(c, v); });
  const classes = [...new Set([...byClass.keys(), ...outClass.keys()])].sort((a, b) => classRank(a) - classRank(b) || a.localeCompare(b, undefined, { numeric: true }));
  const byCat = new Map(); exps.forEach(x => byCat.set(x.cat, (byCat.get(x.cat) || 0) + num(x.amount)));
  let h = docHead("FINANCIAL REPORT", esc(label.replace(" (this month)", ""))) +
    '<div class="boxes"><div><span>Fees collected</span><b>' + money(coll) + "</b></div><div><span>Expenses</span><b>" + money(spent) + "</b></div><div><span>" + (coll - spent < 0 ? "Deficit" : "Surplus") +
    "</span><b>" + money(Math.abs(coll - spent)) + "</b></div><div><span>Outstanding fees (all months)</span><b>" + money(outTot) + "</b></div></div>";
  h += "<h2>Fees by class</h2><table class=\"dt\"><tr><th>Class</th><th class=\"r\">Payments</th><th class=\"r\">Collected</th><th class=\"r\">Students with dues</th><th class=\"r\">Outstanding</th></tr>" +
    classes.map(c => { const a = byClass.get(c) || [0, 0], b = outClass.get(c) || [0, 0]; return "<tr><td>" + esc(c) + '</td><td class="r">' + a[0] + '</td><td class="r">' + fmt(a[1]) + '</td><td class="r">' + b[0] + '</td><td class="r">' + fmt(b[1]) + "</td></tr>"; }).join("") +
    '<tr class="tot"><td>Total</td><td class="r">' + pays.length + '</td><td class="r">' + fmt(coll) + '</td><td class="r">' + dues.length + '</td><td class="r">' + fmt(outTot) + "</td></tr></table>";
  h += "<h2>Expenses by category</h2>" + (byCat.size ? '<table class="dt"><tr><th>Category</th><th class="r">Amount</th><th class="r">Share</th></tr>' +
    [...byCat.entries()].sort((a, b) => b[1] - a[1]).map(([c, v]) => "<tr><td>" + esc(c) + '</td><td class="r">' + fmt(v) + '</td><td class="r">' + (spent ? Math.round(v / spent * 100) : 0) + "%</td></tr>").join("") +
    '<tr class="tot"><td>Total</td><td class="r">' + fmt(spent) + '</td><td class="r">100%</td></tr></table>' : '<p class="muted">No expenses in this period.</p>');
  const top = dues.sort((a, b) => b.amt - a.amt).slice(0, 25);
  h += "<h2>Students with outstanding fees" + (dues.length > 25 ? " (top 25 of " + dues.length + ")" : "") + "</h2>" + (top.length ? '<table class="dt"><tr><th>Student</th><th>Father</th><th>Class</th><th>Months</th><th class="r">Due</th></tr>' +
    top.map(d => "<tr><td>" + esc(d.r.name) + "</td><td>" + esc(d.r.father) + "</td><td>" + esc(d.r.cls) + "</td><td>" + esc(d.months.join(", ")) + '</td><td class="r">' + fmt(d.amt) + "</td></tr>").join("") + "</table>"
    : '<p class="muted">No outstanding fees.</p>');
  h += '<p class="muted">' + printedOn() + '</p><div class="sig"><div>Prepared by (Accounts)</div><div>Principal</div></div>';
  printDoc(h, "portrait");
};

/* ================================================================
   Quick payment: find a student and receive their fee
   ================================================================ */
function openQuickPay() { askPin(() => { $("#qpSearch").value = ""; renderQuickPay(); $("#qpDlg").showModal(); $("#qpSearch").focus(); }); }
function renderQuickPay() {
  const q = $("#qpSearch").value.trim().toLowerCase();
  const recs = fin.records.filter(r => rc(r).out > 0 && (!q || [r.name, r.father, r.rollNo, r.challanNo, r.cls].some(v => String(v).toLowerCase().includes(q))));
  const by = new Map(); recs.forEach(r => { if (!by.has(r.skey)) by.set(r.skey, []); by.get(r.skey).push(r); });
  const list = [...by.values()].slice(0, 40);
  $("#qpList").innerHTML = list.length ? list.map(rs => rs.sort((a, b) => a.created - b.created).map(r =>
    '<div class="qp-item" data-id="' + r.id + '"><div><b>' + esc(r.name) + '</b> <span class="muted">' + esc(r.father) + " &middot; Class " + esc(r.cls) + " &middot; Challan " + esc(r.challanNo) + "</span><div class=\"muted\">" + esc(r.month) + " " + badge(rc(r).st) +
    '</div></div><b>' + money(rc(r).out) + "</b></div>").join("")).join("")
    : '<p class="muted" style="padding:10px">' + (fin.records.length ? "No unpaid challans" + (q ? " match this search." : ".") : "No challans recorded yet. Print challans first.") + "</p>";
}
$("#qpSearch").oninput = renderQuickPay;
$("#qpList").addEventListener("click", e => {
  const it = e.target.closest(".qp-item"); if (!it) return;
  const rec = fin.records.find(r => r.id === it.dataset.id); if (!rec) return;
  $("#qpDlg").close(); openPay(rec);
});
$("#fcFind").onclick = openQuickPay;

/* ================================================================
   Advance payments: money received before a challan is issued
   (kept as its own entry and taken off the student's next challans)
   ================================================================ */
const ADV_MONTH = "Advance payments";
/* the student's usual monthly fee, without arrears */
const monthlyFee = st => feeLines(st).filter(l => key(l.label) !== "arrears").reduce((t, l) => t + l.amount, 0);
let advSt = null;
function openAdvance(st) { askPin(() => { advSt = null; $("#faSearch").value = ""; advPick(st || null); $("#faDlg").showModal(); if (!st) $("#faSearch").focus(); }); }
function renderAdvList() {
  const q = $("#faSearch").value.trim().toLowerCase();
  const list = activeRows().filter(r => hasVal(r.name) && (!q || [r.name, r.father, r.rollNo, r.cls].some(v => String(v).toLowerCase().includes(q)))).slice(0, 40);
  $("#faList").innerHTML = list.length ? list.map(r => '<div class="qp-item" data-id="' + r.id + '"><div><b>' + esc(r.name) + '</b> <span class="muted">' + esc(r.father) + " &middot; Class " + esc(r.cls) +
    (hasVal(r.rollNo) ? " &middot; Roll " + esc(r.rollNo) : "") + "</span></div><span class=\"muted\">" + money(monthlyFee(r)) + " / month</span></div>").join("")
    : '<p class="muted" style="padding:10px">No student matches this search.</p>';
}
function advPick(st) {
  advSt = st; $("#faPickWrap").hidden = !!st; $("#faForm").hidden = !st;
  if (!st) return renderAdvList();
  const k = skey(st), mf = monthlyFee(st), open = fin.records.filter(r => r.skey === k && !isAdv(r) && rc(r).out > 0), dues = open.reduce((t, r) => t + rc(r).out, 0);
  $("#faWho").innerHTML = "<b>" + esc(st.name) + "</b> " + esc(st.father) + " &middot; Class " + esc([st.cls, st.section].filter(hasVal).join("-")) + ' &middot; <a href="#" id="faChange">change</a>';
  $("#faSum").innerHTML = "<div><span>Monthly fee</span><b>" + money(mf) + "</b></div><div><span>Advance already held</span><b>" + money(creditFor(k)) + "</b></div>" +
    (dues > 0 ? '<div><span>Still due on challans</span><b style="color:var(--danger)">' + money(dues) + "</b></div>" : "");
  $("#faDues").hidden = !(dues > 0);
  if (dues > 0) $("#faDues").innerHTML = esc(st.name) + " still owes <b>" + money(dues) + "</b> (" + esc(open.map(r => r.month).join(", ")) + "). An advance is only taken off challans issued after today, so collect the dues first: " +
    '<a href="#" id="faPayDue">Receive on the ' + esc(open[0].month) + " challan</a> (anything extra is kept as advance).";
  $("#faMonths").innerHTML = mf > 0 ? [1, 2, 3, 6].map(n => '<button class="btn sm" type="button" data-n="' + n + '">' + n + " month" + (n > 1 ? "s" : "") + " (" + fmt(n * mf) + ")</button>").join("") : "";
  $("#faAmt").value = ""; $("#faDate").value = today(); $("#faRef").value = ""; $("#faNote").value = "";
  setTimeout(() => $("#faAmt").focus(), 30);
}
/* "February 2027", "February–March 2027"... from the current fee month */
function advMonthsLabel(n) {
  const p = parseFeeMonth(curMonthLabel()); if (!p) return "";
  const at = i => { const t = p.y * 12 + p.m - 1 + i; return { m: t % 12, y: Math.floor(t / 12) }; }, a = at(1), b = at(n);
  return n === 1 ? MONTHS[a.m] + " " + a.y : MONTHS[a.m] + (a.y !== b.y ? " " + a.y : "") + " \u2013 " + MONTHS[b.m] + " " + b.y;
}
$("#faSearch").oninput = renderAdvList;
$("#faList").addEventListener("click", e => { const it = e.target.closest(".qp-item"); if (it) advPick(rowById(it.dataset.id)); });
$("#faDlg").addEventListener("click", e => {
  if (e.target.id === "faChange") { e.preventDefault(); advPick(null); $("#faSearch").focus(); }
  else if (e.target.id === "faPayDue") { e.preventDefault(); const rec = fin.records.filter(r => r.skey === skey(advSt) && !isAdv(r) && rc(r).out > 0).sort((a, b) => a.created - b.created)[0]; $("#faDlg").close(); if (rec) openPay(rec); }
  else if (e.target.closest("#faMonths [data-n]")) { const n = +e.target.closest("[data-n]").dataset.n; $("#faAmt").value = String(n * monthlyFee(advSt)); $("#faNote").value = advMonthsLabel(n); }
});
$("#faForm").addEventListener("submit", e => {
  e.preventDefault(); if (!advSt) return;
  const st = advSt, amt = num($("#faAmt").value);
  if (amt <= 0) { $("#faAmt").focus(); return toast("Enter the amount received."); }
  const note = $("#faNote").value.trim();
  const rec = { id: uid(), kind: "advance", month: ADV_MONTH, skey: skey(st), studentId: st.id, created: Date.now(), challanNo: "-",
    rollNo: st.rollNo, name: st.name, father: st.father, cls: st.cls, section: st.section, phone: st.phone || "",
    items: [], total: 0, issueDate: $("#faDate").value || today(), dueDate: "", fine: 0, fineMode: "", fineCap: 0, fineCharged: 0, carried: false, note, payments: [] };
  fin.records.push(rec);
  const pay = addPayment(rec, { date: rec.issueDate, amount: amt, method: $("#faMethod").value, ref: $("#faRef").value.trim() });
  pay.heldAfter = creditFor(rec.skey);     /* shown on the receipt, even when reprinted later */
  logAct("Advance received", money(amt) + " from " + st.name + (note ? " for " + note : "") + " (receipt " + pay.rno + ", " + pay.method + ")");
  $("#faDlg").close(); saveFin(); renderFinance(); if (curTab === "home") renderHome();
  toast("Advance of " + money(amt) + " saved for " + st.name + ". It will be taken off the next challan(s).");
  const act = e.submitter && e.submitter.value;
  if (act === "print") printReceipt(rec, pay); else if (act === "wa") waReceipt(rec, pay);
});
$("#fcAdv").onclick = () => openAdvance();
$("#qpAdv").onclick = e => { e.preventDefault(); $("#qpDlg").close(); openAdvance(); };

function advHistHtml(rec) {
  const k = rec.skey, used = -rec.payments.filter(p => p.adj).reduce((t, p) => t + num(p.amount), 0), cash = rec.payments.filter(p => !p.adj).reduce((t, p) => t + num(p.amount), 0);
  let h = '<table class="list"><tbody><tr><td>Advance received</td><td class="r"><b>' + fmt(cash) + "</b></td></tr>" +
    rec.payments.filter(p => p.adj).map(p => "<tr><td>" + esc(p.method) + ' <span class="muted">' + esc(fmtDate(p.date)) + '</span></td><td class="r">' + fmt(num(p.amount)) + "</td></tr>").join("") +
    '<tr><td><b>Advance not used yet</b></td><td class="r"><b>' + fmt(Math.max(0, cash - used)) + "</b></td></tr></tbody></table>";
  h += '<h4 style="margin:14px 0 6px">Payment</h4><table class="list"><thead><tr><th>Receipt</th><th>Date</th><th>Method</th><th class="r">Amount</th><th></th></tr></thead><tbody>' +
    rec.payments.filter(p => !p.adj).map(p => "<tr><td>" + esc(p.rno || "-") + "</td><td>" + esc(fmtDate(p.date)) + "</td><td>" + esc(p.method) + (hasVal(p.ref) ? '<div class="muted">' + esc(p.ref) + "</div>" : "") + '</td><td class="r">' + fmt(num(p.amount)) +
      '</td><td class="acts"><button class="btn sm" data-h="rcpt" data-pid="' + p.id + '">Receipt</button>' + (waNumber(phoneFor(rec)) ? '<button class="btn sm wa-btn" data-h="warc" data-pid="' + p.id + '">WhatsApp</button>' : "") +
      '<button class="btn sm" data-h="editpay" data-pid="' + p.id + '">Correct</button><button class="x-btn" data-h="delpay" data-pid="' + p.id + '" title="Delete this payment">&times;</button></td></tr>').join("") + "</tbody></table>";
  h += '<p style="margin:10px 0 0">Total advance held by ' + esc(rec.name) + ": <b>" + money(creditFor(k)) + '</b> &nbsp; <a href="#" data-h="stmt">Full account statement</a></p>';
  h += '<p class="muted" style="margin:6px 0 0;font-size:12px">It is taken off the next challans automatically when they are printed.</p>';
  return h + effectsHtml(rec);
}
function advReceiptHTML(rec, p, copy) {
  return '<div class="half"><div style="text-align:right"><span class="copylbl">' + T(copy) + "</span></div>" + docHead(T("ADVANCE FEE RECEIPT"), T("Receipt No.") + " <b>" + esc(p.rno) + "</b>") +
    '<div class="kvd"><div><i>' + T("Date") + "</i><b>" + esc(fmtDate(p.date)) + "</b></div><div><i>" + T("Advance for") + "</i><b>" + esc(rec.note || "Coming months") + "</b></div>" +
    "<div><i>" + T("Student") + "</i><b>" + esc(rec.name) + "</b></div><div><i>" + T("Father") + "</i><b>" + esc(rec.father) + "</b></div>" +
    "<div><i>" + T("Class / Section") + "</i><b>" + esc([rec.cls, rec.section].filter(hasVal).join(" - ")) + "</b></div><div><i>" + T("Roll / GR No.") + "</i><b>" + esc(rec.rollNo) + "</b></div>" +
    "<div><i>" + T("Paid by") + "</i><b>" + esc(p.method) + (hasVal(p.ref) ? " (" + esc(p.ref) + ")" : "") + "</b></div><div><i>" + T("Total advance held") + "</i><b>" + money(p.heldAfter != null ? p.heldAfter : creditFor(rec.skey)) + "</b></div></div>" +
    '<div class="bigamt"><span>' + T("Advance received") + "</span><b>" + money(num(p.amount)) + "</b></div>" +
    '<div class="muted" style="margin-bottom:6px">' + T("In words") + ": " + esc(state.settings.currency) + " " + inWords(num(p.amount)) + " Only</div>" +
    '<p class="muted">This amount will be adjusted against the fee challans issued after this date.</p>' +
    '<div class="sig"><div>' + T("Parent / Depositor") + "</div><div>" + T("Received by (Accounts)") + "</div></div></div>";
}
