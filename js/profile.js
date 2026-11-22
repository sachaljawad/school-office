"use strict";
/* ================================================================
   Student profile and new admissions
   ================================================================ */
let pfRow = null, pfPhoto = "";
const pfIsNew = () => !pfRow;
function admissionCol() { return state.feeCols.find(c => /admission/i.test(c.name)); }
function openProfile(id) {
  pfRow = id ? rowById(id) : null;
  const r = pfRow || {};
  $("#profForm").reset();
  $$("#profForm [data-p]").forEach(el => { el.value = r[el.dataset.p] ?? ""; });
  if (!pfRow) { $('[data-p="admDate"]').value = today(); const cf = $("#classFilter").value; if (cf) $('[data-p="cls"]').value = cf; }
  $("#clsList").innerHTML = [...new Set(classList(true).concat(Object.keys(state.structure)))].sort(byClass).map(c => '<option value="' + esc(c) + '">').join("");
  $("#concList2").innerHTML = state.concessions.map(c => '<option value="' + esc(c.name) + '">').join("");
  pfPhoto = id ? (photos[id] || "") : ""; renderPfPhoto();
  $("#pfTitle").textContent = pfRow ? (r.name || "Student") : "New admission";
  $("#pfSub").innerHTML = pfRow ? "Class " + esc([r.cls, r.section].filter(hasVal).join("-")) + (hasVal(r.rollNo) ? " &middot; Roll / GR " + esc(r.rollNo) : "") + (r.admDate ? " &middot; admitted " + esc(fmtDate(r.admDate)) : "")
    : "Fill in the student's details. Fees are set from the fee structure of the class.";
  $("#pfBadges").innerHTML = pfRow && !isActive(r) ? '<span class="badge b-unpaid">Left school</span>' : "";
  $("#pfAdmission").style.display = pfRow ? "none" : "";
  $("#pfMore").style.display = pfRow ? "" : "none";
  $("#pfDelete").style.display = pfRow ? "" : "none";
  $("#pfSave").textContent = pfRow ? "Save" : "Admit student";
  if (pfRow) renderPfExtras(); else fillAdmFee();
  $("#profDlg").showModal();
}
function fillAdmFee() {
  const col = admissionCol(), k = structKey($('[data-p="cls"]').value);
  if (col && k && hasVal(state.structure[k][col.id]) && !hasVal($("#pfAdmFee").value)) $("#pfAdmFee").value = state.structure[k][col.id];
}
$('[data-p="cls"]').addEventListener("change", () => { if (pfIsNew()) fillAdmFee(); });
function renderPfPhoto() {
  $("#pfPhoto").innerHTML = pfPhoto ? '<img src="' + pfPhoto + '" alt="">' : "Add photo";
  $("#pfPhoto").title = pfPhoto ? "Click to change the photo" : "Click to add a photo";
}
$("#pfPhoto").onclick = () => $("#pfPhotoFile").click();
$("#pfPhotoFile").onchange = async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  try { pfPhoto = await readImage(f, 360, "image/jpeg"); renderPfPhoto(); } catch (err) { toast(err.message); }
};
function renderPfExtras() {
  const r = pfRow, k = skey(r), recs = fin.records.filter(x => x.skey === k);
  const due = recs.reduce((s, x) => s + rc(x).out, 0), paid = recs.reduce((s, x) => s + rc(x).paid, 0), credit = creditFor(k);
  if (!pinOk()) $("#pfFees").innerHTML = '<p class="muted" style="margin:0">Finance is locked.</p>';
  else { $("#pfFees").innerHTML = '<div class="mini-stat"><div><span class="muted">' + esc(curMonthLabel()) + '</span><b>' + money(rowTotal(r)) + '</b></div><div><span class="muted">Paid so far</span><b>' + money(paid) +
    '</b></div><div><span class="muted">Currently due</span><b' + (due > 0 ? ' style="color:var(--danger)"' : "") + ">" + money(due) + "</b></div>" + (credit > 0 ? '<div><span class="muted">Advance</span><b>' + money(credit) + "</b></div>" : "") + "</div>"; }
  const a = stuAttStats(r.id, state.settings.sessionStart, today());
  $("#pfAtt").innerHTML = a.days ? '<div class="mini-stat"><div><span class="muted">Present</span><b>' + a.P + '</b></div><div><span class="muted">Absent</span><b>' + a.A + '</b></div><div><span class="muted">Leave</span><b>' + a.L +
    '</b></div><div><span class="muted">Attendance</span><b>' + a.pct + "%</b></div></div>" : '<p class="muted" style="margin:0">No attendance marked yet.</p>';
  const plans = state.plans.filter(p => p.studentId === r.id);
  $("#pfPlans").innerHTML = plans.length ? '<table class="list"><tbody>' + plans.map(p => "<tr><td><b>" + esc(p.name) + "</b></td><td>" + money(num(p.total)) + " in " + p.count + ' instalments</td><td class="muted">' +
    ((p.billed || []).length ? "Charged: " + esc(p.billed.join(", ")) : "Not charged yet") + '</td><td class="acts"><button class="x-btn" type="button" data-plan="' + p.id + '" title="Remove plan">&times;</button></td></tr>').join("") + "</tbody></table>"
    : '<p class="muted" style="margin:0">No instalment plans. Use this to split a big fee (e.g. admission fee) over several months.</p>';
  const cs = certs.filter(c => c.studentId === r.id);
  $("#pfCerts").innerHTML = cs.length ? "Issued: " + cs.map(c => esc(c.title) + " No. " + esc(c.no) + " (" + esc(fmtDate(c.date)) + ")").join(" &middot; ") : "";
}
$("#pfPlans").addEventListener("click", e => {
  const b = e.target.closest("[data-plan]"); if (!b) return;
  const p = state.plans.find(x => x.id === b.dataset.plan); if (!p || !confirm("Remove the instalment plan for " + p.name + "?")) return;
  state.plans = state.plans.filter(x => x !== p); logAct("Instalment plan removed", pfRow.name + ": " + p.name); save(); renderPfExtras();
});
$("#plAdd").onclick = () => {
  const name = $("#plName").value.trim(), total = num($("#plTotal").value), count = +$("#plCount").value;
  if (!name || total <= 0) return toast("Enter the fee name and the total amount.");
  state.plans.push({ id: uid(), studentId: pfRow.id, name, total, count, billed: [] });
  logAct("Instalment plan added", pfRow.name + ": " + name + " " + money(total) + " in " + count + " months");
  $("#plName").value = ""; $("#plTotal").value = ""; save(); renderPfExtras(); toast("Plan added. The first instalment goes on the next challan.");
};
$("#profForm").addEventListener("submit", e => {
  e.preventDefault();
  const vals = {}; $$("#profForm [data-p]").forEach(el => vals[el.dataset.p] = el.value.trim());
  if (!vals.name || !vals.father || !vals.cls) return toast("Please fill in the name, father's name and class.");
  if (pfRow) {
    const r = pfRow, wasActive = isActive(r);
    if (vals.status === "left" && !vals.leftDate) vals.leftDate = today();
    const changedCls = key(r.cls) !== key(vals.cls);
    Object.assign(r, vals);
    if (changedCls) applyStructure(r, "blank");
    if (wasActive && !isActive(r)) logAct("Student left school", r.name + " (" + r.cls + "), " + (r.leftReason || "no reason given"));
    else if (!wasActive && isActive(r)) logAct("Student re-admitted", r.name);
    else logAct("Profile updated", r.name);
    setPhoto(r.id, pfPhoto);
    save(); $("#profDlg").close(); renderGrid(); toast("Saved.");
    return;
  }
  const r = newRow(); Object.assign(r, vals, { status: "" });
  applyStructure(r, "blank");
  const amt = num($("#pfAdmFee").value), inst = +$("#pfAdmInst").value;
  if (amt > 0) {
    if (inst > 1) state.plans.push({ id: uid(), studentId: r.id, name: "Admission Fee", total: amt, count: inst, billed: [] });
    else {
      let col = admissionCol();
      if (!col) { col = { id: uid(), name: "Admission Fee" }; state.feeCols.push(col); state.calendar[col.id] = { mode: "once", months: [] }; }
      setFee(r, col.id, String(amt));
    }
  }
  state.rows.push(r); setPhoto(r.id, pfPhoto);
  logAct("New admission", r.name + " s/o, d/o " + r.father + ", Class " + r.cls + (amt ? ", admission fee " + money(amt) + (inst > 1 ? " in " + inst + " instalments" : "") : ""));
  save(); $("#profDlg").close(); $("#statusFilter").value = ""; renderGrid();
  toast(r.name + " admitted to Class " + r.cls + ". Fees: " + money(rowTotal(r)) + " this month.");
});
function setPhoto(id, data) {
  if ((photos[id] || "") === (data || "")) return;
  if (data) photos[id] = data; else delete photos[id];
  Store.touch("photo");
}
$("#pfDelete").onclick = () => {
  const r = pfRow; if (!r) return;
  if (!confirm("Delete " + r.name + " completely?\n\nTip: to keep their record (for certificates and fee history), choose 'Left school' as the status instead.")) return;
  state.rows = state.rows.filter(x => x !== r); state.plans = state.plans.filter(p => p.studentId !== r.id); selected.delete(r.id); setPhoto(r.id, "");
  logAct("Student deleted", r.name + " (" + r.cls + ")"); save(); $("#profDlg").close(); renderGrid();
};
$$("[data-cert]").forEach(b => b.onclick = () => { if (pfRow) openCert(b.dataset.cert, pfRow); });
$("#pfIdCard").onclick = () => { if (pfRow) printIdCards([pfRow], "student"); };
$("#pfStmt").onclick = () => {
  if (!pfRow) return; const k = skey(pfRow);
  if (!fin.records.some(x => x.skey === k)) return toast("No challans recorded for this student yet.");
  askPin(() => { $("#profDlg").close(); openStatement(k); });
};
$("#admitBtn").onclick = () => openProfile(null);
