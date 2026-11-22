"use strict";
/* ================================================================
   Exams: subjects, marks entry, results, result cards
   exm.marks["examId|class"] = { examId, cls, subjects:[{name,total}], marks:{ studentId:{ subject: "45" | "A" } }, remarks:{} }
   ================================================================ */
function renderExams() {
  const s = activeSub("panel-exams");
  if (s === "results") renderResults(); else if (s === "exams") renderExamList(); else if (s === "subjects") renderSubjects(); else renderMarks();
}
const examById = id => exm.exams.find(x => x.id === id);
function subjectsFor(cls) {
  const k = Object.keys(exm.subjects).find(c => key(c) === key(cls));
  return (k ? exm.subjects[k] : DEFAULT_SUBJECTS.map(n => ({ name: n, total: 100 }))).map(s => ({ ...s }));
}
function examSelects(exSel, clSel) {
  const e = $(exSel), c = $(clSel), ce = e.value, cc = c.value;
  const ex = exm.exams.slice().sort((a, b) => (b.created || 0) - (a.created || 0));
  e.innerHTML = ex.map(x => '<option value="' + x.id + '">' + esc(x.name) + "</option>").join("") || '<option value="">No exams yet</option>';
  if (ce && ex.some(x => x.id === ce)) e.value = ce;
  c.innerHTML = classList().map(x => "<option" + (x === cc ? " selected" : "") + ">" + esc(x) + "</option>").join("") || '<option value="">No classes</option>';
  return { examId: e.value, cls: c.value };
}
function marksDoc(examId, cls, create) {
  const k = examId + "|" + cls;
  if (!exm.marks[k] && create) exm.marks[k] = { examId, cls, subjects: subjectsFor(cls), marks: {}, remarks: {} };
  return exm.marks[k];
}
const studentsOf = cls => activeRows().filter(r => String(r.cls).trim() === cls).sort(rollSort);

/* ---------- Marks entry ---------- */
function renderMarks() {
  const { examId, cls } = examSelects("#mkExam", "#mkClass");
  const wrap = $("#mkWrap");
  if (!examId) { wrap.innerHTML = '<div class="empty"><h3>No exams yet</h3>Create an exam first.<div class="actions"><button class="btn primary" onclick="document.querySelector(\'#panel-exams .subtab[data-sub=exams]\').click()">Create an exam</button></div></div>'; return; }
  const list = studentsOf(cls); if (!list.length) { wrap.innerHTML = '<div class="empty">No students in this class.</div>'; return; }
  const doc = marksDoc(examId, cls, false), subs = doc ? doc.subjects : subjectsFor(cls), mk = doc ? doc.marks : {};
  let h = '<table class="list"><thead><tr><th>Roll</th><th>Student</th>' + subs.map((s, i) => '<th class="c">' + esc(s.name) + '<br><input class="tm" data-si="' + i + '" value="' + esc(s.total) + '" title="Total marks"></th>').join("") +
    '<th class="r">Total</th><th class="r">%</th></tr></thead><tbody>';
  list.forEach(r => {
    const m = mk[r.id] || {};
    h += '<tr data-id="' + r.id + '"><td class="muted">' + esc(r.rollNo) + "</td><td><b>" + esc(r.name) + "</b></td>" +
      subs.map((s, i) => '<td class="c"><input class="cell mk" data-si="' + i + '" value="' + esc(m[s.name] ?? "") + '"></td>').join("") + '<td class="r tot"></td><td class="r pct"></td></tr>';
  });
  wrap.innerHTML = h + "</tbody></table>";
  list.forEach(r => updateMarkRow(r.id));
  $("#mkSaved").textContent = doc ? "Saved automatically" : "";
}
function rowScore(doc, id) {
  const m = (doc.marks || {})[id] || {}; let ob = 0, tot = 0, any = false, fail = false, absent = 0;
  const pass = num(state.settings.passPct) / 100;
  doc.subjects.forEach(s => {
    const v = String(m[s.name] ?? "").trim(); if (!v) return;
    any = true; tot += num(s.total);
    if (/^a/i.test(v)) { absent++; fail = true; return; }
    ob += num(v); if (num(v) < num(s.total) * pass) fail = true;
  });
  return { ob, tot, any, fail, absent, pct: tot ? Math.round(ob / tot * 1000) / 10 : 0 };
}
function updateMarkRow(id) {
  const doc = marksDoc($("#mkExam").value, $("#mkClass").value, false), tr = $('#mkWrap tr[data-id="' + id + '"]'); if (!tr) return;
  const s = doc ? rowScore(doc, id) : { any: false };
  tr.querySelector(".tot").textContent = s.any ? fmt(s.ob) + " / " + fmt(s.tot) : "";
  tr.querySelector(".pct").innerHTML = s.any ? (s.fail ? '<span style="color:var(--danger)">' + s.pct + "</span>" : s.pct) : "";
}
$("#mkWrap").addEventListener("input", e => {
  const t = e.target, doc = marksDoc($("#mkExam").value, $("#mkClass").value, true);
  if (t.classList.contains("tm")) { doc.subjects[+t.dataset.si].total = num(t.value) || 0; saveExam(); $$("#mkWrap tr[data-id]").forEach(tr => updateMarkRow(tr.dataset.id)); return; }
  if (!t.classList.contains("mk")) return;
  const id = t.closest("tr").dataset.id, sub = doc.subjects[+t.dataset.si];
  const v = t.value.trim();
  if (v && !/^a$/i.test(v) && (isNaN(+v) || +v < 0)) { t.style.color = "var(--danger)"; return; }
  t.style.color = num(v) > num(sub.total) ? "var(--danger)" : "";
  doc.marks[id] = doc.marks[id] || {}; if (v) doc.marks[id][sub.name] = /^a$/i.test(v) ? "A" : v; else delete doc.marks[id][sub.name];
  saveExam(); updateMarkRow(id); $("#mkSaved").textContent = "Saved automatically";
});
$("#mkWrap").addEventListener("keydown", e => {
  const t = e.target; if (e.key !== "Enter" || !t.classList.contains("mk")) return; e.preventDefault();
  const tr = t.closest("tr")[e.shiftKey ? "previousElementSibling" : "nextElementSibling"]; if (tr) { const i = tr.querySelector('.mk[data-si="' + t.dataset.si + '"]'); if (i) { i.focus(); i.select(); } }
});
$("#mkExam").onchange = renderMarks; $("#mkClass").onchange = renderMarks;

/* ---------- Results ---------- */
function gradeOf(pct) { const g = exm.grading.slice().sort((a, b) => b.min - a.min).find(x => pct >= num(x.min)); return g || { grade: "-", remark: "" }; }
function computeResults(examId, cls) {
  const doc = marksDoc(examId, cls, false); if (!doc) return { doc: null, rows: [] };
  const rows = state.rows.filter(r => doc.marks[r.id] && (isActive(r) ? String(r.cls).trim() === cls : true)).sort(rollSort).map(r => ({ r, ...rowScore(doc, r.id) })).filter(x => x.any);
  rows.forEach(x => { const g = gradeOf(x.pct); x.grade = x.fail ? "F" : g.grade; x.remark = doc.remarks[x.r.id] || (x.fail ? "Needs to work harder; failed in one or more subjects" : g.remark); });
  const sorted = rows.slice().sort((a, b) => b.pct - a.pct);
  sorted.forEach((x, i) => { x.position = i && sorted[i - 1].pct === x.pct ? sorted[i - 1].position : i + 1; });
  return { doc, rows };
}
const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
function renderResults() {
  const { examId, cls } = examSelects("#rsExam", "#rsClass");
  const { doc, rows } = examId ? computeResults(examId, cls) : { rows: [] };
  if (!rows.length) { $("#rsSummary").innerHTML = ""; $("#rsWrap").innerHTML = '<div class="empty">No marks entered for this class yet. Use Marks Entry first.</div>'; return; }
  const passN = rows.filter(x => !x.fail).length, avg = Math.round(rows.reduce((s, x) => s + x.pct, 0) / rows.length * 10) / 10;
  $("#rsSummary").innerHTML = "<div><span>Students</span><b>" + rows.length + "</b></div><div><span>Passed</span><b>" + passN + "</b></div><div><span>Failed</span><b>" + (rows.length - passN) +
    "</b></div><div><span>Class average</span><b>" + avg + "%</b></div><div><span>Top</span><b>" + esc(rows.slice().sort((a, b) => a.position - b.position)[0].r.name) + "</b></div>";
  let h = '<table class="list"><thead><tr><th class="c">Pos.</th><th>Student</th>' + doc.subjects.map(s => '<th class="c">' + esc(s.name) + "</th>").join("") +
    '<th class="r">Obtained</th><th class="r">%</th><th class="c">Grade</th><th>Remarks</th></tr></thead><tbody>';
  rows.slice().sort((a, b) => a.position - b.position).forEach(x => {
    const m = doc.marks[x.r.id] || {};
    h += '<tr data-id="' + x.r.id + '"><td class="c"><b>' + ordinal(x.position) + "</b></td><td><b>" + esc(x.r.name) + '</b><div class="muted">Roll ' + esc(x.r.rollNo) + "</div></td>" +
      doc.subjects.map(s => { const v = m[s.name]; const bad = v && (/^a/i.test(v) || num(v) < num(s.total) * num(state.settings.passPct) / 100); return '<td class="c"' + (bad ? ' style="color:var(--danger)"' : "") + ">" + esc(v ?? "") + "</td>"; }).join("") +
      '<td class="r">' + fmt(x.ob) + " / " + fmt(x.tot) + '</td><td class="r">' + x.pct + '</td><td class="c">' + (x.fail ? '<span class="badge b-overdue">F</span>' : '<span class="badge b-paid">' + esc(x.grade) + "</span>") +
      '</td><td><input class="cell rmk" value="' + esc(x.remark) + '"></td></tr>';
  });
  $("#rsWrap").innerHTML = h + "</tbody></table>";
}
$("#rsExam").onchange = renderResults; $("#rsClass").onchange = renderResults;
$("#rsWrap").addEventListener("change", e => {
  if (!e.target.classList.contains("rmk")) return;
  const doc = marksDoc($("#rsExam").value, $("#rsClass").value, false); if (!doc) return;
  doc.remarks[e.target.closest("tr").dataset.id] = e.target.value.trim(); saveExam();
});
function resultCardHTML(ex, doc, x) {
  const r = x.r, m = doc.marks[r.id] || {}, a = stuAttStats(r.id, state.settings.sessionStart, ex.date || today()), ph = photos[r.id];
  let h = '<div class="rcard">' + docHead(T("RESULT CARD"), esc(ex.name)) +
    '<div style="display:flex;gap:12px"><div class="kvd" style="flex:1"><div><i>' + T("Student") + "</i><b>" + esc(r.name) + "</b></div><div><i>" + T("Father") + "</i><b>" + esc(r.father) +
    "</b></div><div><i>" + T("Class / Section") + "</i><b>" + esc([r.cls, r.section].filter(hasVal).join(" - ")) + "</b></div><div><i>" + T("Roll / GR No.") + "</i><b>" + esc(r.rollNo) + "</b></div></div>" +
    (ph ? '<img src="' + ph + '" style="width:24mm;height:29mm;object-fit:cover;border:1px solid #555">' : "") + "</div>";
  h += '<table class="dt"><tr><th>' + T("Subject") + '</th><th class="c">' + T("Total Marks") + '</th><th class="c">' + T("Obtained") + '</th><th class="c">' + T("Percentage") + '</th><th class="c">' + T("Grade") + "</th></tr>";
  doc.subjects.forEach(s => {
    const v = m[s.name]; if (v == null || v === "") return;
    const ab = /^a/i.test(v), p = ab ? 0 : Math.round(num(v) / num(s.total) * 100), fail = ab || p < num(state.settings.passPct);
    h += "<tr><td>" + esc(s.name) + '</td><td class="c">' + fmt(num(s.total)) + '</td><td class="c' + (fail ? " fail" : "") + '">' + (ab ? T("Absent") : fmt(num(v))) + '</td><td class="c">' + (ab ? "-" : p + "%") +
      '</td><td class="c">' + (fail ? "F" : esc(gradeOf(p).grade)) + "</td></tr>";
  });
  h += '<tr class="tot"><td>' + T("Total") + '</td><td class="c">' + fmt(x.tot) + '</td><td class="c">' + fmt(x.ob) + '</td><td class="c">' + x.pct + '%</td><td class="c">' + esc(x.grade) + "</td></tr></table>";
  h += '<div class="boxes"><div><span>' + T("Percentage") + "</span><b>" + x.pct + "%</b></div><div><span>" + T("Grade") + '</span><b class="grade-big">' + esc(x.grade) + "</b></div><div><span>" + T("Position") + "</span><b>" +
    ordinal(x.position) + "</b></div><div><span>" + T("Result") + '</span><b class="' + (x.fail ? "fail" : "") + '">' + (x.fail ? T("Fail") : T("Pass")) + "</b></div><div><span>" + T("Attendance") + "</span><b>" + (a.days ? a.pct + "%" : "-") + "</b></div></div>";
  h += '<p><b>' + T("Remarks") + ":</b> " + esc(x.remark) + "</p>";
  h += '<div class="sig" style="margin-top:auto"><div>' + T("Class Teacher") + "</div><div>" + T("Principal") + "</div><div>" + T("Parent's Signature") + "</div></div></div>";
  return h;
}
$("#rsCards").onclick = () => {
  const ex = examById($("#rsExam").value), { doc, rows } = ex ? computeResults(ex.id, $("#rsClass").value) : { rows: [] };
  if (!rows.length) return toast("No results to print.");
  printDoc(rows.slice().sort((a, b) => rollSort(a.r, b.r)).map((x, i, arr) => resultCardHTML(ex, doc, x) + (i < arr.length - 1 ? '<div class="pb"></div>' : "")).join(""), "portrait");
};
$("#rsSheet").onclick = () => {
  const ex = examById($("#rsExam").value), cls = $("#rsClass").value, { doc, rows } = ex ? computeResults(ex.id, cls) : { rows: [] };
  if (!rows.length) return toast("No results to print.");
  let h = docHead("RESULT SHEET", esc(ex.name) + " &middot; Class " + esc(cls)) + '<table class="dt"><tr><th>Pos.</th><th>Roll</th><th>Student</th>' + doc.subjects.map(s => '<th class="c">' + esc(s.name) + "<br>(" + fmt(num(s.total)) + ")</th>").join("") +
    '<th class="c">Total</th><th class="c">%</th><th class="c">Grade</th><th class="c">Result</th></tr>';
  rows.slice().sort((a, b) => a.position - b.position).forEach(x => {
    const m = doc.marks[x.r.id] || {};
    h += "<tr><td>" + ordinal(x.position) + "</td><td>" + esc(x.r.rollNo) + "</td><td>" + esc(x.r.name) + "</td>" + doc.subjects.map(s => '<td class="c">' + esc(m[s.name] ?? "") + "</td>").join("") +
      '<td class="c">' + fmt(x.ob) + '</td><td class="c">' + x.pct + '</td><td class="c">' + esc(x.grade) + '</td><td class="c' + (x.fail ? " fail" : "") + '">' + (x.fail ? "Fail" : "Pass") + "</td></tr>";
  });
  printDoc(h + '</table><p class="muted">' + printedOn() + '</p><div class="sig"><div>Class Teacher</div><div>Exam Incharge</div><div>Principal</div></div>', "landscape");
};
$("#rsWa").onclick = () => {
  const ex = examById($("#rsExam").value), { rows } = ex ? computeResults(ex.id, $("#rsClass").value) : { rows: [] };
  if (!rows.length) return toast("No results to send.");
  openSend("Results: " + ex.name, rows.length + " student(s) in class " + $("#rsClass").value + ".", rows.map(x => ({
    name: x.r.name, sub: esc(x.r.father) + " &middot; " + x.pct + "% &middot; " + esc(x.grade), phone: x.r.phone, key: "res" + ex.id + x.r.id,
    msg: fillTpl(state.settings.waResult, { father: x.r.father, name: x.r.name, class: [x.r.cls, x.r.section].filter(hasVal).join("-"), exam: ex.name, obtained: fmt(x.ob), total: fmt(x.tot),
      percent: x.pct, grade: x.grade, position: ordinal(x.position), school: state.settings.schoolName })
  })));
};

/* ---------- Exams list ---------- */
function renderExamList() {
  if (!$("#exmDate").value) $("#exmDate").value = today();
  const ex = exm.exams.slice().sort((a, b) => (b.created || 0) - (a.created || 0));
  $("#exmList").innerHTML = ex.length ? '<table class="list"><thead><tr><th>Exam</th><th>Date</th><th>Classes with marks</th><th></th></tr></thead><tbody>' + ex.map(x => {
    const cls = Object.values(exm.marks).filter(m => m.examId === x.id && Object.keys(m.marks).length).map(m => m.cls).sort(byClass);
    return '<tr data-id="' + x.id + '"><td><b>' + esc(x.name) + "</b></td><td>" + esc(fmtDate(x.date)) + "</td><td>" + (cls.length ? esc(cls.join(", ")) : '<span class="muted">None yet</span>') +
      '</td><td class="acts"><button class="btn sm go">Enter marks</button><button class="x-btn del" title="Delete exam">&times;</button></td></tr>';
  }).join("") + "</tbody></table>" : '<p class="muted">No exams yet.</p>';
}
$("#exmForm").addEventListener("submit", e => {
  e.preventDefault();
  const name = $("#exmName").value.trim(); if (!name) return;
  const x = { id: uid(), name, date: $("#exmDate").value || today(), created: Date.now() };
  exm.exams.push(x); logAct("Exam created", name); saveExam(); $("#exmName").value = ""; renderExamList();
  toast('"' + name + '" created. Now enter marks class by class.');
});
$("#exmList").addEventListener("click", e => {
  const tr = e.target.closest("tr[data-id]"); if (!tr) return; const x = examById(tr.dataset.id); if (!x) return;
  if (e.target.closest(".go")) { $("#mkExam").value = x.id; document.querySelector('#panel-exams .subtab[data-sub="marks"]').click(); }
  else if (e.target.closest(".del")) {
    if (!confirm('Delete "' + x.name + '" and all marks entered for it?')) return;
    exm.exams = exm.exams.filter(v => v !== x); Object.keys(exm.marks).forEach(k => { if (exm.marks[k].examId === x.id) delete exm.marks[k]; });
    logAct("Exam deleted", x.name); saveExam(); renderExamList();
  }
});

/* ---------- Subjects & grades ---------- */
function renderSubjects() {
  const sel = $("#sbClass"), cur = sel.value, cls = classList();
  sel.innerHTML = cls.map(c => "<option" + (c === cur ? " selected" : "") + ">" + esc(c) + "</option>").join("") || '<option value="">No classes</option>';
  const c = sel.value, subs = subjectsFor(c);
  $("#sbList").innerHTML = subs.map((s, i) => '<div class="sb-row" data-i="' + i + '"><b>' + esc(s.name) + '</b><span class="muted">Total</span><input value="' + esc(s.total) + '"><button class="x-btn" title="Remove">&times;</button></div>').join("") ||
    '<p class="muted">No subjects.</p>';
  $("#grList").innerHTML = '<div class="gr-row muted"><span>From %</span><span>Grade</span><span>Remarks</span><span></span></div>' + exm.grading.map((g, i) =>
    '<div class="gr-row" data-i="' + i + '"><input data-f="min" value="' + esc(g.min) + '"><input data-f="grade" value="' + esc(g.grade) + '"><input data-f="remark" value="' + esc(g.remark) + '"><button class="x-btn" title="Remove">&times;</button></div>').join("") +
    '<button class="btn sm" id="grAdd" type="button">+ Add grade</button>';
}
function setSubjects(cls, subs) { const k = Object.keys(exm.subjects).find(c => key(c) === key(cls)) || cls; exm.subjects[k] = subs; saveExam(); }
$("#sbClass").onchange = renderSubjects;
$("#sbList").addEventListener("change", e => { const row = e.target.closest(".sb-row"); if (!row) return; const subs = subjectsFor($("#sbClass").value); subs[+row.dataset.i].total = num(e.target.value); setSubjects($("#sbClass").value, subs); });
$("#sbList").addEventListener("click", e => { if (!e.target.closest(".x-btn")) return; const subs = subjectsFor($("#sbClass").value); subs.splice(+e.target.closest(".sb-row").dataset.i, 1); setSubjects($("#sbClass").value, subs); renderSubjects(); });
$("#sbAdd").onclick = () => {
  const n = $("#sbNew").value.trim(); if (!n || !$("#sbClass").value) return;
  const subs = subjectsFor($("#sbClass").value); if (subs.some(s => key(s.name) === key(n))) return toast("This subject is already in the list.");
  subs.push({ name: n, total: num($("#sbNewTotal").value) || 100 }); setSubjects($("#sbClass").value, subs); $("#sbNew").value = ""; renderSubjects();
};
$("#sbCopyAll").onclick = () => {
  const c = $("#sbClass").value; if (!c) return;
  if (!confirm("Give every class the same subjects as class " + c + "?")) return;
  const subs = subjectsFor(c); classList().forEach(x => setSubjects(x, subs.map(s => ({ ...s })))); toast("Subjects copied to all classes.");
};
$("#grList").addEventListener("change", e => { const row = e.target.closest(".gr-row[data-i]"); if (!row || !e.target.dataset.f) return; const g = exm.grading[+row.dataset.i]; g[e.target.dataset.f] = e.target.dataset.f === "min" ? num(e.target.value) : e.target.value; exm.grading.sort((a, b) => b.min - a.min); saveExam(); renderSubjects(); });
$("#grList").addEventListener("click", e => {
  if (e.target.id === "grAdd") { exm.grading.push({ min: 0, grade: "", remark: "" }); saveExam(); renderSubjects(); return; }
  if (e.target.closest(".x-btn")) { exm.grading.splice(+e.target.closest(".gr-row").dataset.i, 1); saveExam(); renderSubjects(); }
});
