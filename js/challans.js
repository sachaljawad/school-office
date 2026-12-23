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

/* search box: every word typed must appear in the name, father, roll no., challan no., class, section or phone */
const chQuery = () => ($("#chSearch").value || "").trim().toLowerCase().split(/\s+/).filter(Boolean);
function chMatch(o, no) {
  const q = chQuery(); if (!q.length) return true;
  const hay = [o.name, o.father, o.rollNo, no, o.cls, o.section, o.phone, [o.cls, o.section].filter(hasVal).join("-")].map(v => String(v == null ? "" : v).toLowerCase()).join(" | ");
  return q.every(w => hay.includes(w));
}
let chTimer = null;
$("#chSearch").addEventListener("input", () => { clearTimeout(chTimer); chTimer = setTimeout(renderPreview, 180); });
$("#chSearch").addEventListener("keydown", e => { if (e.key === "Escape" && e.target.value) { e.target.value = ""; renderPreview(); } });
/* "Showing 3 of 120" line under the stats while searching */
function chSearchNote(shown, all) {
  const n = $("#chSearchNote"), q = ($("#chSearch").value || "").trim();
  n.hidden = !q; if (!q) return;
  n.innerHTML = "Search \u201c" + esc(q) + "\u201d: showing <b>" + shown + "</b> of " + all + ' challans. Printing and recording use only these. <a href="#" id="chSearchClear">Show all</a>';
}
document.addEventListener("click", e => { if (e.target.id === "chSearchClear") { e.preventDefault(); $("#chSearch").value = ""; renderPreview(); } });

function targetRows(all) {
  const v = $("#scope").value || "all";
  return state.rows.map((r, i) => ({ r, i })).filter(({ r }) => {
    if (!isActive(r) || (!hasVal(r.name) && !hasVal(r.rollNo))) return false;
    if (!all && !chMatch(r, challanNoOf(r))) return false;
    if (v === "selected") return selected.has(r.id);
    if (v.startsWith("class:")) return String(r.cls).trim() === v.slice(6);
    return true;
  });
}

function challanCopy(r, no, copyName, rec, opt) {
  opt = opt || {};
  const S0 = state.settings, cur = esc(S0.currency || "");
  /* a recorded challan of an earlier month is reprinted exactly as it was issued */
  const S = rec ? { ...S0, feeMonth: rec.month, issueDate: rec.issueDate, dueDate: rec.dueDate, lateFine: rec.fineMode === "fixed" ? rec.fine : 0 } : S0;
  if (rec) r = { name: rec.name, father: rec.father, rollNo: rec.rollNo, cls: rec.cls, section: rec.section };
  const lines = rec ? (rec.items || []).map(([label, amount]) => ({ label, amount: num(amount) })) : feeLines(r), total = rec ? num(rec.total) : rowTotal(r);
  const credit = rec ? Math.min(Math.max(0, total), rec.payments.filter(p => p.adj && num(p.amount) > 0).reduce((t, p) => t + num(p.amount), 0)) : challanCredit(r, total);
  const net = total - (credit > 0 ? credit : 0);
  const classSec = [r.cls, r.section].filter(hasVal).join(" - ");
  const bankLines = [["Bank", S.bankName], ["Branch", S.branch], ["A/C Title", S.accTitle], ["A/C No.", S.accNo]].filter(x => hasVal(x[1]));
  const n = lines.length + (credit > 0 ? 2 : 0);
  let h = '<div class="copy' + (n > 6 ? " dense" : "") + (n > 10 ? " xdense" : "") + '">';
  if (rec && !opt.revised && !opt.live) h += stampHtml(rec);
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
  if (opt.revised) h += '<div class="notes"><b>Revised challan</b> (issued ' + esc(fmtDate(today())) + "). This replaces the earlier copy of challan " + esc(no) + ".</div>";
  if (hasVal(S.notes)) h += '<div class="notes">' + esc(S.notes) + "</div>";
  h += '<div class="sign"><div>' + T("Depositor") + "</div><div>" + T("Cashier / Bank Stamp") + "</div></div>";
  return h + "</div>";
}
/* ---------- blank challan, filled in by hand when the computer or printer is not available ---------- */
function blankChallanCopy(copyName) {
  const S = state.settings, cur = esc(S.currency || ""), blank = '<b class="fill">&nbsp;</b>';
  const bankLines = [["Bank", S.bankName], ["Branch", S.branch], ["A/C Title", S.accTitle], ["A/C No.", S.accNo]].filter(x => hasVal(x[1]));
  /* every fee heading the school uses, plus two empty lines for anything else */
  const heads = state.feeCols.map(c => c.name).filter(hasVal);
  const rows = heads.length + 2;
  let h = '<div class="copy blank-copy' + (rows > 8 ? " dense" : "") + (rows > 11 ? " xdense" : "") + '">';
  if (copyName) h += '<div class="copy-tag">' + T(copyName) + "</div>";
  h += '<div class="sch">' + (logo ? '<img src="' + logo + '" alt="">' : "") + '<div class="t"><b>' + esc(S.schoolName) + "</b>" +
       (hasVal(S.address) ? "<span>" + esc(S.address) + "</span>" : "") + (hasVal(S.phone) ? "<span>" + esc(S.phone) + "</span>" : "") + "</div>" +
       (logo ? '<div style="width:13mm"></div>' : "") + "</div>";
  if (bankLines.length) h += '<div class="bank">' + bankLines.map(x => "<div><i>" + T(x[0]) + ":</i><b>" + esc(x[1]) + "</b></div>").join("") + "</div>";
  h += '<div class="kv">' +
       "<div><i>" + T("Challan No.") + "</i>" + blank + "</div><div><i>" + T("Fee Month") + "</i>" + blank + "</div>" +
       "<div><i>" + T("Issue Date") + "</i>" + blank + "</div><div><i>" + T("Due Date") + "</i>" + blank + "</div>" +
       '<div class="full"><i>' + T("Student Name") + "</i>" + blank + '</div><div class="full"><i>' + T("Father Name") + "</i>" + blank + "</div>" +
       "<div><i>" + T("Roll / GR No.") + "</i>" + blank + "</div><div><i>" + T("Class / Section") + "</i>" + blank + "</div></div>";
  h += '<table class="fees"><thead><tr><th class="sn">#</th><th>' + T("Description") + '</th><th class="a">' + T("Amount") + " (" + cur + ")</th></tr></thead><tbody>";
  heads.forEach((l, i) => h += '<tr><td class="sn">' + (i + 1) + "</td><td>" + esc(l) + '</td><td class="a"></td></tr>');
  for (let i = 0; i < 2; i++) h += '<tr><td class="sn">' + (heads.length + i + 1) + '</td><td></td><td class="a"></td></tr>';
  h += '<tr class="tot"><td></td><td>' + T("Total Payable") + '</td><td class="a"></td></tr></tbody></table>';
  h += '<div class="words"><b>' + T("In words") + ':</b> <span class="fill-line"></span></div>';
  if (num(S.lateFine)) h += '<div class="late">' + T("Payable after due date") + ': <span class="fill-line short"></span> ' + (S.fineMode === "daily" ? "+ " + esc(fineText()) + " fine" : "(incl. fine " + cur + " " + fmt(num(S.lateFine)) + ")") + "</div>";
  if (hasVal(S.notes)) h += '<div class="notes">' + esc(S.notes) + "</div>";
  h += '<div class="sign"><div>' + T("Depositor") + "</div><div>" + T("Cashier / Bank Stamp") + "</div></div>";
  return h + "</div>";
}
function printBlankChallans() {
  const copies = String(state.settings.copies || "").split(",").map(t => t.trim()).filter(Boolean).slice(0, 3); if (!copies.length) copies.push("");
  $("#printArea").innerHTML = '<div class="pages"><div class="page">' + copies.map(c => blankChallanCopy(c)).join('<div class="cut"></div>') + "</div></div>";
  document.body.classList.add("print-doc");
  $("#pageSize").textContent = "@page{size:A4 landscape;margin:0}";
  setTimeout(() => window.print(), 80);
}
$("#blankBtn").onclick = printBlankChallans;

/* advance money shown on the challan: already moved onto this month's record, or about to be */
function challanCredit(r, total) {
  const rec = fin.records.find(x => x.month === curMonthLabel() && x.skey === skey(r));
  const amt = rec ? rec.payments.filter(p => p.adj && num(p.amount) > 0).reduce((s, p) => s + num(p.amount), 0) : creditFor(skey(r));
  return Math.min(Math.max(0, total), amt);
}

/* ---------- earlier months: reprint recorded challans with a PAID / CARRIED FORWARD stamp ---------- */
function recMonths() {
  const m = new Map();
  fin.records.forEach(r => { if (isAdv(r)) return; if (!m.has(r.month) || r.created > m.get(r.month)) m.set(r.month, r.created); });
  return [...m.entries()].sort((a, b) => b[1] - a[1]).map(x => x[0]);
}
function renderMonthPick() {
  const sel = $("#chMonth"), cur = sel.value, live = curMonthLabel();
  sel.innerHTML = '<option value="">' + esc(live || "Current month") + " (new challans)</option>" +
    recMonths().filter(m => m !== live).map(m => '<option value="' + esc(m) + '">' + esc(m) + " (issued)</option>").join("");
  sel.value = [...sel.options].some(o => o.value === cur) ? cur : "";
}
$("#chMonth").onchange = () => renderPreview();
/* where a carried balance went: the student's next challan after it was carried */
function carriedTo(rec) {
  const nxt = fin.records.filter(n => n.skey === rec.skey && n !== rec && !isAdv(n) && n.created > (rec.carriedAt || rec.created)).sort((a, b) => a.created - b.created)[0];
  if (nxt) return nxt.month;
  const live = curMonthLabel();             /* next month's challans not printed yet */
  return live && live !== rec.month ? live : "";
}
function stampHtml(rec) {
  const x = rc(rec), cur = state.settings.currency || "";
  const lastPay = rec.payments.filter(p => !p.adj || num(p.amount) > 0).map(p => p.date).filter(Boolean).sort().pop();
  if (x.st === "paid") return '<div class="stamp st-paid"><b>PAID</b><span>' + esc(cur + " " + fmt(x.paid)) + (lastPay ? " &middot; " + esc(fmtDate(lastPay)) : "") + "</span></div>";
  if (x.st === "carried") { const to = carriedTo(rec);
    return '<div class="stamp st-carried"><b>CARRIED FORWARD</b><span>' + (x.paid > 0 ? "Paid " + esc(fmt(x.paid)) + " &middot; " : "") + esc(cur + " " + fmt(x.bal)) + " to " + esc(to || "next challan") + "</span></div>"; }
  return '<div class="stamp st-unpaid"><b>' + (x.paid > 0 ? "PARTLY PAID" : "UNPAID") + "</b><span>" + esc(cur + " " + fmt(Math.max(0, x.bal))) + " due</span></div>";
}
function pastRecords(month, all) {
  const v = $("#scope").value || "all", byId = new Map(state.rows.map(r => [r.id, r]));
  return fin.records.filter(rec => rec.month === month && (all || chMatch(rec, rec.challanNo)) && (v === "all" || (v === "selected" ? selected.has(rec.studentId) : v.startsWith("class:") ? String(rec.cls).trim() === v.slice(6) : true)))
    .sort((a, b) => String(a.challanNo).localeCompare(String(b.challanNo), undefined, { numeric: true }));
}
function renderPast(month) {
  const recs = pastRecords(month);
  const copies = String(state.settings.copies || "").split(",").map(t => t.trim()).filter(Boolean).slice(0, 3); if (!copies.length) copies.push("");
  const cnt = st => recs.filter(r => rc(r).st === st).length;
  chSearchNote(recs.length, pastRecords(month, true).length);
  $("#stats").innerHTML = '<div class="stat"><b>' + recs.length + "</b><span>challans issued for " + esc(month) + "</span></div>" +
    '<div class="stat"><b>' + cnt("paid") + "</b><span>stamped PAID</span></div>" +
    '<div class="stat"><b>' + cnt("carried") + "</b><span>stamped CARRIED FORWARD</span></div>" +
    '<div class="stat"><b>' + (recs.length - cnt("paid") - cnt("carried")) + "</b><span>still open</span></div>";
  $("#printBtn").disabled = !recs.length; $("#recOnlyBtn").disabled = true; $("#recFin").disabled = true;
  $("#pastNote").hidden = false; $("#pastNote").innerHTML = "Showing the challans <b>issued for " + esc(month) + "</b> exactly as recorded. Printing these does not create new challans.";
  $("#pages").innerHTML = recs.length ? recs.map(rec => '<div class="page">' + copies.map(c => challanCopy(null, rec.challanNo, c, rec)).join('<div class="cut"></div>') + "</div>").join("")
    : '<div class="card empty no-print" style="width:100%"><h3>No challans</h3>No challans were issued for ' + esc(month) + " in this selection.</div>";
  fitCopies();
}

function renderPreview() {
  renderMonthPick();
  const pm = $("#chMonth").value;
  if (pm) return renderPast(pm);
  $("#recOnlyBtn").disabled = false; $("#recFin").disabled = false; $("#pastNote").hidden = true;
  const list = targetRows();
  const copies = String(state.settings.copies || "").split(",").map(s => s.trim()).filter(Boolean).slice(0, 3);
  if (!copies.length) copies.push("");
  /* challans of this month that were corrected in Finance are shown exactly as corrected */
  const fixed = new Map(); list.forEach(({ r }) => { const rec = correctedRec(r); if (rec) fixed.set(r.id, rec); });
  const total = list.reduce((s, x) => s + (fixed.has(x.r.id) ? num(fixed.get(x.r.id).total) : rowTotal(x.r)), 0);
  $("#stats").innerHTML =
    '<div class="stat"><b>' + list.length + "</b><span>challans</span></div>" +
    (chSearchNote(list.length, targetRows(true).length) || "") +
    '<div class="stat"><b>' + list.length + "</b><span>A4 pages (" + copies.length + " cop" + (copies.length > 1 ? "ies" : "y") + " each)</span></div>" +
    '<div class="stat"><b>' + esc(state.settings.currency) + " " + fmt(total) + "</b><span>total fee for " + esc(curMonthLabel()) + "</span></div>" +
    '<div class="stat"><b>' + esc(fmtDate(state.settings.dueDate)) + "</b><span>due date</span></div>";
  $("#printBtn").disabled = !list.length;
  if (!list.length) { $("#pages").innerHTML = chQuery().length ? '<div class="card empty no-print" style="width:100%"><h3>No challans match your search</h3>Check the spelling, or search by roll number or challan number.</div>'
    : '<div class="card empty no-print" style="width:100%"><h3>Nothing to print yet</h3>Add students first.</div>'; return; }
  if (fixed.size) { $("#pastNote").hidden = false; $("#pastNote").innerHTML = "<b>" + fixed.size + " challan" + (fixed.size === 1 ? " was" : "s were") + " corrected in Finance</b> and " + (fixed.size === 1 ? "is" : "are") + " shown with the corrected amounts: " +
    esc([...fixed.values()].map(x => x.name).join(", ")) + ". To change " + (fixed.size === 1 ? "it" : "them") + " again, use Edit fees in Finance &gt; Fee Collection."; }
  $("#pages").innerHTML = list.map(({ r }) => { const rec = fixed.get(r.id);
    return '<div class="page">' + copies.map(c => rec ? challanCopy(null, rec.challanNo, c, rec, { live: true }) : challanCopy(r, challanNoOf(r), c)).join('<div class="cut"></div>') + "</div>"; }).join("");
  fitCopies();
}
/* this month's recorded challan for a student, if its fees were corrected in Finance */
function correctedRec(r) {
  const rec = fin.records.find(x => x.month === curMonthLabel() && x.skey === skey(r));
  return rec && rec.corrected ? rec : null;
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
      tableLines: lines.map(l => [l.label, l.amount]),     /* what the student table said when recorded */
      fine: num(S.lateFine), fineMode: S.fineMode, fineCap: num(S.fineCap)
    };
    let rec = fin.records.find(x => x.month === month && x.skey === k);
    if (rec && rec.corrected) {     /* corrected in Finance: keep its corrected amounts */
      const { items, total, ...rest } = data; Object.assign(rec, rest); updated++;
    }
    else if (rec) { Object.assign(rec, data); updated++; }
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
$("#printBtn").onclick = () => { if ($("#recFin").checked && !$("#chMonth").value) recordAndTell(); renderPreview(); setTimeout(() => window.print(), 60); };

/* print recorded challans straight away (e.g. a revised challan after a correction) */
function printRecordChallans(recs, opt) {
  const copies = String(state.settings.copies || "").split(",").map(t => t.trim()).filter(Boolean).slice(0, 3); if (!copies.length) copies.push("");
  $("#printArea").innerHTML = '<div class="pages">' + recs.map(rec => '<div class="page">' + copies.map(c => challanCopy(null, rec.challanNo, c, rec, opt)).join('<div class="cut"></div>') + "</div>").join("") + "</div>";
  document.body.classList.add("print-doc");
  $("#pageSize").textContent = "@page{size:A4 landscape;margin:0}";
  setTimeout(() => window.print(), 80);
}
