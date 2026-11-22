"use strict";
/* ================================================================
   Challans: preview, print, and record in Finance
   ================================================================ */
const autoNo = i => String((parseInt(state.settings.startNo, 10) || 1) + i);
function challanNoOf(r) { const i = state.rows.indexOf(r); return hasVal(r.challanNo) ? String(r.challanNo).trim() : autoNo(i < 0 ? 0 : i); }

function renderScope() {
  const sel = $("#scope"), cur = sel.value, act = activeRows();
  let h = '<option value="all">All students (' + act.length + ")</option>";
  h += '<option value="selected"' + (selected.size ? "" : " disabled") + ">Selected students (" + selected.size + ")</option>";
  classList().forEach(c => h += '<option value="class:' + esc(c) + '">Class ' + esc(c) + " (" + act.filter(r => String(r.cls).trim() === c).length + ")</option>");
  sel.innerHTML = h;
  if ([...sel.options].some(o => o.value === cur && !o.disabled)) sel.value = cur;
}
$("#scope").onchange = () => renderPreview();

function targetRows() {
  const v = $("#scope").value || "all";
  return state.rows.map((r, i) => ({ r, i })).filter(({ r }) => {
    if (!isActive(r) || (!hasVal(r.name) && !hasVal(r.rollNo))) return false;
    if (v === "selected") return selected.has(r.id);
    if (v.startsWith("class:")) return String(r.cls).trim() === v.slice(6);
    return true;
  });
}

function challanCopy(r, no, copyName) {
  const S = state.settings, cur = esc(S.currency || "");
  const lines = feeLines(r), total = rowTotal(r);
  const credit = challanCredit(r, total);
  const net = total - (credit > 0 ? credit : 0);
  const classSec = [r.cls, r.section].filter(hasVal).join(" - ");
  const bankLines = [["Bank", S.bankName], ["Branch", S.branch], ["A/C Title", S.accTitle], ["A/C No.", S.accNo]].filter(x => hasVal(x[1]));
  const n = lines.length + (credit > 0 ? 2 : 0);
  let h = '<div class="copy' + (n > 6 ? " dense" : "") + (n > 10 ? " xdense" : "") + '">';
  if (copyName) h += '<div class="copy-tag">' + T(copyName) + "</div>";
  h += '<div class="sch">' + (logo ? '<img src="' + logo + '" alt="">' : "") + '<div class="t"><b>' + esc(S.schoolName) + "</b>" +
       (hasVal(S.address) ? "<span>" + esc(S.address) + "</span>" : "") + (hasVal(S.phone) ? "<span>" + esc(S.phone) + "</span>" : "") + "</div>" +
       (logo ? '<div style="width:13mm"></div>' : "") + "</div>";
  if (bankLines.length) h += '<div class="bank">' + bankLines.map(x => "<div><i>" + T(x[0]) + ":</i><b>" + esc(x[1]) + "</b></div>").join("") + "</div>";
  h += '<div class="kv">' +
       "<div><i>" + T("Challan No.") + "</i><b>" + esc(no) + "</b></div>" +
       "<div><i>" + T("Fee Month") + "</i><b>" + esc(S.feeMonth) + "</b></div>" +
       "<div><i>" + T("Issue Date") + "</i><b>" + esc(fmtDate(S.issueDate)) + "</b></div>" +
       "<div><i>" + T("Due Date") + "</i><b>" + esc(fmtDate(S.dueDate)) + "</b></div>" +
       '<div class="full"><i>' + T("Student Name") + "</i><b>" + esc(r.name) + "</b></div>" +
       '<div class="full"><i>' + T("Father Name") + "</i><b>" + esc(r.father) + "</b></div>" +
       "<div><i>" + T("Roll / GR No.") + "</i><b>" + esc(r.rollNo) + "</b></div>" +
       "<div><i>" + T("Class / Section") + "</i><b>" + esc(classSec) + "</b></div>" +
       "</div>";
  h += '<table class="fees"><thead><tr><th class="sn">#</th><th>' + T("Description") + '</th><th class="a">' + T("Amount") + " (" + cur + ")</th></tr></thead><tbody>";
  if (!lines.length) h += '<tr><td class="sn">-</td><td>No fee items</td><td class="a">0</td></tr>';
  let sn = 0;
  lines.forEach(l => h += '<tr><td class="sn">' + (l.disc ? "" : ++sn) + "</td><td>" + esc(l.label) + '</td><td class="a">' + (l.blank ? "-" : (l.amount < 0 ? "-" : "") + fmt(Math.abs(l.amount))) + "</td></tr>");
  h += '<tr class="tot"><td></td><td>' + T("Total Payable") + '</td><td class="a">' + fmt(total) + "</td></tr>";
  if (credit > 0) h += '<tr><td></td><td>Less: Advance already paid</td><td class="a">-' + fmt(credit) + '</td></tr><tr class="tot"><td></td><td>' + T("Net Payable") + '</td><td class="a">' + fmt(net) + "</td></tr>";
  h += "</tbody></table>";
  h += '<div class="words"><b>' + T("In words") + ":</b> " + cur + " " + (net < 0 ? "Minus " : "") + inWords(net) + " Only</div>";
  const fine = num(S.lateFine);
  if (fine && net > 0) h += '<div class="late">' + T("Payable after due date") + ": <b>" +
    (S.fineMode === "daily" ? cur + " " + fmt(net) + " + " + esc(fineText()) + " fine" : cur + " " + fmt(net + fine) + "</b> (incl. fine " + cur + " " + fmt(fine) + ")<b>") + "</b></div>";
  if (hasVal(S.notes)) h += '<div class="notes">' + esc(S.notes) + "</div>";
  h += '<div class="sign"><div>' + T("Depositor") + "</div><div>" + T("Cashier / Bank Stamp") + "</div></div>";
  return h + "</div>";
}
/* advance money shown on the challan: already moved onto this month's record, or about to be */
function challanCredit(r, total) {
  const rec = fin.records.find(x => x.month === curMonthLabel() && x.skey === skey(r));
  const amt = rec ? rec.payments.filter(p => p.adj && num(p.amount) > 0).reduce((s, p) => s + num(p.amount), 0) : creditFor(skey(r));
  return Math.min(Math.max(0, total), amt);
}

function renderPreview() {
  const list = targetRows();
  const copies = String(state.settings.copies || "").split(",").map(s => s.trim()).filter(Boolean).slice(0, 3);
  if (!copies.length) copies.push("");
  const total = list.reduce((s, x) => s + rowTotal(x.r), 0);
  $("#stats").innerHTML =
    '<div class="stat"><b>' + list.length + "</b><span>challans</span></div>" +
    '<div class="stat"><b>' + list.length + "</b><span>A4 pages (" + copies.length + " cop" + (copies.length > 1 ? "ies" : "y") + " each)</span></div>" +
    '<div class="stat"><b>' + esc(state.settings.currency) + " " + fmt(total) + "</b><span>total fee for " + esc(curMonthLabel()) + "</span></div>" +
    '<div class="stat"><b>' + esc(fmtDate(state.settings.dueDate)) + "</b><span>due date</span></div>";
  $("#printBtn").disabled = !list.length;
  if (!list.length) { $("#pages").innerHTML = '<div class="card empty no-print" style="width:100%"><h3>Nothing to print yet</h3>Add students first.</div>'; return; }
  $("#pages").innerHTML = list.map(({ r }) => '<div class="page">' + copies.map(c => challanCopy(r, challanNoOf(r), c)).join('<div class="cut"></div>') + "</div>").join("");
  fitCopies();
}
/* Shrink the text of any challan whose content would not fit on the page */
function fitCopies() {
  if (!$("#panel-preview").classList.contains("active")) return;
  $$("#pages .copy").forEach(c => {
    let fs = 8.6;
    while (c.scrollHeight > c.clientHeight + 1 && fs > 5.5) { fs -= 0.3; c.style.fontSize = fs + "pt"; }
  });
}

/* ---------- record printed challans in Finance ---------- */
function recordChallans(list) {
  const S = state.settings, month = curMonthLabel() || "(No month)";
  let added = 0, updated = 0;
  list.forEach(({ r }) => {
    const k = skey(r);
    const lines = feeLines(r).filter(l => l.amount !== 0);
    const data = {
      challanNo: challanNoOf(r), studentId: r.id,
      rollNo: r.rollNo, name: r.name, father: r.father, cls: r.cls, section: r.section, phone: r.phone || "",
      items: lines.map(l => [l.label, l.amount]), total: rowTotal(r), issueDate: S.issueDate, dueDate: S.dueDate,
      fine: num(S.lateFine), fineMode: S.fineMode, fineCap: num(S.fineCap)
    };
    let rec = fin.records.find(x => x.month === month && x.skey === k);
    if (rec) { Object.assign(rec, data); updated++; }
    else {
      const credit = creditFor(k);
      rec = { id: uid(), month, skey: k, created: Date.now(), fineCharged: 0, carried: false, payments: [], ...data };
      fin.records.push(rec); added++;
      if (credit > 0 && data.total > 0) moveCredit(k, rec, Math.min(credit, data.total));
    }
    // one-time fees and instalments are now charged for this month
    state.feeCols.forEach(c => { if (calOf(c.id).mode === "once" && num(r.fees[c.id])) { r.onceDone = r.onceDone || {}; if (!r.onceDone[c.id]) r.onceDone[c.id] = month; } });
    planLines(r).forEach(p => { const pl = state.plans.find(x => x.id === p.plan); if (pl) { pl.billed = pl.billed || []; if (!pl.billed.includes(month)) pl.billed.push(month); } });
  });
  saveFin(); save();
  if (added) logAct("Challans recorded", added + " new challan(s) for " + month + (updated ? ", " + updated + " updated" : ""));
  return { added, updated, month };
}
/* move advance money from older over-paid challans onto a new challan (book entry, not cash) */
function moveCredit(k, rec, amount) {
  let left = amount;
  fin.records.filter(x => x.skey === k && x !== rec).sort((a, b) => a.created - b.created).forEach(x => {
    if (left <= 0) return; const over = -rc(x).bal; if (over <= 0) return;
    const take = Math.min(over, left); left -= take;
    x.payments.push({ id: uid(), adj: true, date: today(), amount: -take, method: "Advance moved to " + rec.month, ref: "" });
  });
  const used = amount - left;
  if (used > 0) rec.payments.push({ id: uid(), adj: true, date: today(), amount: used, method: "Advance adjusted", ref: "" });
}
function recordAndTell() {
  const list = targetRows(); if (!list.length) return;
  const res = recordChallans(list);
  toast(res.added + " new" + (res.updated ? ", " + res.updated + " updated" : "") + ' challan(s) recorded in Finance for "' + res.month + '".');
}
$("#recFin").onchange = e => { state.settings.recordOnPrint = e.target.checked; save(); };
$("#recOnlyBtn").onclick = () => { if (!targetRows().length) return toast("There are no challans to record."); recordAndTell(); renderPreview(); };
$("#printBtn").onclick = () => { if ($("#recFin").checked) recordAndTell(); renderPreview(); setTimeout(() => window.print(), 60); };
