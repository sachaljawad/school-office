"use strict";
/* ================================================================
   Students spreadsheet
   ================================================================ */
const editableKeys = () => INFO_COLS.map(c => c.k).concat(state.feeCols.map(c => "fee:" + c.id));

function visibleRows() {
  const q = $("#search").value.trim().toLowerCase(), cf = $("#classFilter").value, sf = $("#statusFilter").value;
  return state.rows.filter(r => {
    if (sf === "" && !isActive(r)) return false;
    if (sf === "left" && isActive(r)) return false;
    if (cf && String(r.cls).trim() !== cf) return false;
    if (!q) return true;
    return [r.name, r.father, r.rollNo, r.challanNo, r.cls, r.section].some(v => String(v).toLowerCase().includes(q));
  });
}
function renderClassFilter() {
  const sel = $("#classFilter"), cur = sel.value, cls = classList(true);
  sel.innerHTML = '<option value="">All classes</option>' + cls.map(c => '<option' + (c === cur ? " selected" : "") + ">" + esc(c) + "</option>").join("");
  if (cur && !cls.includes(cur)) sel.value = "";
}

function renderGrid() {
  renderClassFilter();
  const wrap = $("#gridWrap");
  for (const id of [...selected]) if (!rowById(id)) selected.delete(id);
  if (!state.rows.length) {
    wrap.innerHTML = '<div class="empty"><h3>No students yet</h3>Import your Excel sheet, or download the blank template, fill it in Excel and import it back.<br>You can also type students directly here.' +
      '<div class="actions"><button class="btn primary" onclick="document.getElementById(\'importFile\').click()">Import Excel / CSV</button>' +
      '<button class="btn" onclick="downloadTemplate()">Download blank template</button>' +
      '<button class="btn" onclick="openProfile(null)">+ New admission</button>' +
      '<button class="btn" onclick="loadSample()">Load sample data</button></div></div>';
    updateStatus(); return;
  }
  const rows = visibleRows();
  const allSel = rows.length && rows.every(r => selected.has(r.id));
  let h = '<table class="grid"><thead><tr><th style="width:34px"><input type="checkbox" id="selAll"' + (allSel ? " checked" : "") + ' title="Select all shown"></th><th>#</th>';
  INFO_COLS.forEach(c => h += '<th style="min-width:' + c.w + 'px">' + c.label + "</th>");
  state.feeCols.forEach(c => { const ct = calText(c.id); h += '<th class="fee" style="min-width:95px">' + esc(c.name) + '<button class="x" data-delcol="' + c.id + '" title="Remove this fee item">&times;</button>' + (ct ? '<div class="muted" style="font-weight:400">' + esc(ct) + "</div>" : "") + "</th>"; });
  h += '<th style="min-width:95px;text-align:right">This month</th><th></th></tr></thead><tbody>';
  rows.forEach(r => {
    const i = state.rows.indexOf(r);
    h += '<tr data-id="' + r.id + '"' + (selected.has(r.id) ? ' class="sel"' : "") + '><td class="c"><input type="checkbox" class="rsel"' + (selected.has(r.id) ? " checked" : "") + '></td><td class="c">' + (i + 1) + "</td>";
    INFO_COLS.forEach(c => h += '<td><input size="4" data-k="' + c.k + '" value="' + esc(r[c.k]) + '"' + (c.k === "challanNo" ? ' placeholder="' + autoNo(i) + '"' : "") +
      (c.k === "concession" ? ' list="concList"' + (!hasVal(r.concession) && ruleFor(r) ? ' placeholder="' + esc(ruleFor(r).name) + ' (auto)"' : "") : "") + (c.k === "phone" ? ' inputmode="tel"' : "") + "></td>");
    state.feeCols.forEach(c => { const off = num(r.fees[c.id]) && !billable(r, c);
      h += '<td class="num"><input size="4" inputmode="decimal" data-k="fee:' + c.id + '" value="' + esc(r.fees[c.id] ?? "") + '"' + (off ? ' class="off" title="Not charged this month (' + esc(r.onceDone && r.onceDone[c.id] ? "already charged in " + r.onceDone[c.id] : calText(c.id)) + ')"' : "") + "></td>"; });
    const disc = concessionOf(r);
    h += '<td class="total"' + (disc ? ' title="' + esc(disc.label + ": -" + fmt(disc.amount)) + '"' : "") + ">" + fmt(rowTotal(r)) + (disc ? '<div class="muted">-' + fmt(disc.amount) + " off</div>" : "") +
      '</td><td class="c nw"><button class="btn sm prof">Profile</button>' + (isActive(r) ? "" : ' <span class="badge b-unpaid">Left</span>') + '<button class="del" title="Delete student">&times;</button></td></tr>';
  });
  h += "</tbody></table>";
  h += '<datalist id="concList">' + state.concessions.map(c => '<option value="' + esc(c.name) + '">').join("") + "</datalist>";
  if (!rows.length) h += '<div class="empty">No students match your search.</div>';
  const st = wrap.scrollTop, sl = wrap.scrollLeft;
  wrap.innerHTML = h; wrap.scrollTop = st; wrap.scrollLeft = sl;
  updateStatus();
}
function updateStatus() {
  const act = activeRows(), n = act.length, v = visibleRows().length, left = state.rows.length - n;
  const tot = act.reduce((s, r) => s + rowTotal(r), 0);
  $("#gridStatus").textContent = state.rows.length ? (n + " students studying" + (left ? " (" + left + " left school)" : "") + " · " + v + " shown · " + selected.size + " selected · " + curMonthLabel() + " fee: " + state.settings.currency + " " + fmt(tot)) : "";
}

const DATE_KEYS = new Set(PROFILE_COLS.filter(c => c.date).map(c => c.k));
function setVal(row, k, v) {
  if (k.startsWith("fee:")) setFee(row, k.slice(4), v);
  else if (k === "status") row.status = /left|passed|struck|withdrawn/i.test(v) ? "left" : "";
  else if (DATE_KEYS.has(k)) row[k] = anyDate(v) || v;
  else row[k] = v;
}

const gw = $("#gridWrap");
let focusVal = null;
gw.addEventListener("focusin", e => { if (e.target.dataset && e.target.dataset.k) focusVal = e.target.value; });
gw.addEventListener("input", e => {
  const t = e.target, tr = t.closest("tr"); if (!t.dataset.k || !tr) return;
  const row = rowById(tr.dataset.id); if (!row) return;
  setVal(row, t.dataset.k, t.value);
  if (/^(fee:|concession|phone|father|cls)/.test(t.dataset.k)) { sibCache = null; refreshTotals(); }
  save();
});
function refreshTotals() {
  gw.querySelectorAll("tr[data-id]").forEach(tr => {
    const r = rowById(tr.dataset.id); if (!r) return;
    const d = concessionOf(r), cell = tr.querySelector(".total");
    cell.innerHTML = fmt(rowTotal(r)) + (d ? '<div class="muted">-' + fmt(d.amount) + " off</div>" : "");
    cell.title = d ? d.label + ": -" + fmt(d.amount) : "";
  });
  updateStatus();
}
gw.addEventListener("change", e => {
  const t = e.target;
  if (t.dataset.k && focusVal !== null && focusVal !== t.value) {
    const row = rowById(t.closest("tr").dataset.id), k = t.dataset.k;
    if (row && (k.startsWith("fee:") || k === "concession" || k === "cls" || k === "name")) {
      const label = k.startsWith("fee:") ? ((state.feeCols.find(c => c.id === k.slice(4)) || {}).name || "Fee") : (INFO_COLS.find(c => c.k === k) || {}).label;
      logAct("Student changed", (row.name || "New student") + ": " + label + " " + (focusVal || "(blank)") + " -> " + (t.value || "(blank)"));
    }
    focusVal = t.value;
  }
  if (t.id === "selAll") { visibleRows().forEach(r => t.checked ? selected.add(r.id) : selected.delete(r.id)); renderGrid(); return; }
  if (t.classList.contains("rsel")) {
    const tr = t.closest("tr"); t.checked ? selected.add(tr.dataset.id) : selected.delete(tr.dataset.id);
    tr.classList.toggle("sel", t.checked); updateStatus(); return;
  }
  if (t.dataset.k === "cls") {
    renderClassFilter();
    const tr = t.closest("tr"), row = tr && rowById(tr.dataset.id);
    if (row && applyStructure(row, "blank")) {
      state.feeCols.forEach(c => { const inp = tr.querySelector('[data-k="fee:' + c.id + '"]'); if (inp) inp.value = row.fees[c.id] ?? ""; });
      refreshTotals(); save(); toast("Fees for class " + row.cls + " filled in from the fee structure.");
    }
  }
});
gw.addEventListener("click", e => {
  const del = e.target.closest(".del");
  if (del) {
    const id = del.closest("tr").dataset.id, r = rowById(id);
    if (r && hasVal(r.name) && !confirm("Delete " + r.name + "? (To keep their record, open Profile and mark them as 'Left school' instead.)")) return;
    state.rows = state.rows.filter(x => x.id !== id); selected.delete(id);
    if (r && hasVal(r.name)) logAct("Student deleted", r.name + " (" + r.cls + ")");
    save(); renderGrid(); return;
  }
  const pb = e.target.closest(".prof"); if (pb) { openProfile(pb.closest("tr").dataset.id); return; }
  const dc = e.target.closest("[data-delcol]");
  if (dc) {
    const col = state.feeCols.find(c => c.id === dc.dataset.delcol);
    if (col && confirm('Remove the fee item "' + col.name + '" and its amounts for all students?')) {
      state.feeCols = state.feeCols.filter(c => c !== col);
      state.rows.forEach(r => delete r.fees[col.id]); logAct("Fee item removed", col.name); save(); renderGrid();
    }
  }
});
gw.addEventListener("keydown", e => {
  const t = e.target; if (!t.dataset.k || e.key !== "Enter") return;
  e.preventDefault();
  let tr = t.closest("tr")[e.shiftKey ? "previousElementSibling" : "nextElementSibling"];
  if (!tr && !e.shiftKey) { addRow(true); tr = gw.querySelector("tbody tr:last-child"); }
  if (tr) { const inp = tr.querySelector('[data-k="' + t.dataset.k + '"]'); if (inp) { inp.focus(); inp.select(); } }
});
gw.addEventListener("paste", e => {
  const t = e.target, tr = t.closest && t.closest("tr"); if (!t.dataset || !t.dataset.k || !tr) return;
  let text = (e.clipboardData || window.clipboardData).getData("text/plain");
  text = text.replace(/\r/g, "").replace(/\n+$/, "");
  if (!/[\t\n]/.test(text)) return;
  e.preventDefault();
  const lines = text.split("\n").map(l => l.split("\t"));
  const cols = editableKeys(), c0 = cols.indexOf(t.dataset.k);
  const vis = visibleRows(), r0 = vis.findIndex(r => r.id === tr.dataset.id);
  lines.forEach((cells, i) => {
    let row = vis[r0 + i];
    if (!row) { row = newRow(); state.rows.push(row); vis.push(row); }
    cells.forEach((v, j) => { const k = cols[c0 + j]; if (k) setVal(row, k, v.trim()); });
  });
  save(); renderGrid(); toast("Pasted " + lines.length + " row(s).");
});
$("#search").oninput = () => renderGrid();
$("#classFilter").onchange = () => renderGrid();
$("#statusFilter").onchange = () => renderGrid();

function addRow(silent) {
  const r = newRow(); const cf = $("#classFilter").value; if (cf) { r.cls = cf; applyStructure(r, "blank"); }
  state.rows.push(r); save(); renderGrid();
  if (!silent) { const inp = gw.querySelector('tr[data-id="' + r.id + '"] [data-k="rollNo"]'); if (inp) { inp.focus(); inp.scrollIntoView({ block: "nearest" }); } }
}
$("#addRowBtn").onclick = () => { $("#search").value = ""; addRow(); };
$("#delSelBtn").onclick = () => {
  if (!selected.size) return toast("Tick the students you want to delete first.");
  if (!confirm("Delete " + selected.size + " selected student(s)?")) return;
  logAct("Students deleted", selected.size + " student(s): " + state.rows.filter(r => selected.has(r.id)).map(r => r.name).join(", "));
  state.rows = state.rows.filter(r => !selected.has(r.id)); selected.clear(); save(); renderGrid();
};
$("#clearAllBtn").onclick = () => {
  if (!state.rows.length) return;
  if (!confirm("Remove ALL students from the list? (Settings are kept.) Export to Excel first if you need a copy.")) return;
  logAct("All students removed", state.rows.length + " student(s)");
  state.rows = []; selected.clear(); save(); renderGrid();
};

/* ---------- Fee item dialog ---------- */
const feeDlg = $("#feeDlg");
$("#feeBtn").onclick = () => {
  const sel = $("#feeItemSel");
  sel.innerHTML = '<option value="__new">+ New fee item...</option>' + state.feeCols.map(c => '<option value="' + c.id + '">' + esc(c.name) + "</option>").join("");
  $("#feeName").value = ""; $("#feeAmt").value = "";
  $("#feeSelCount").textContent = selected.size;
  const cls = classList(), cf = $("#classFilter").value;
  $("#feeClass").innerHTML = cls.length ? cls.map(c => "<option" + (c === cf ? " selected" : "") + ">" + esc(c) + "</option>").join("") : "<option value=''>(none)</option>";
  feeDlg.querySelector('[name=feeScope][value="' + (selected.size ? "selected" : (cf ? "class" : "all")) + '"]').checked = true;
  $("#feeNameWrap").style.display = ""; feeDlg.showModal(); $("#feeName").focus();
};
$("#feeItemSel").onchange = e => { $("#feeNameWrap").style.display = e.target.value === "__new" ? "" : "none"; };
$("#feeClass").onfocus = () => { feeDlg.querySelector('[name=feeScope][value="class"]').checked = true; };
$("#feeForm").addEventListener("submit", e => {
  e.preventDefault();
  let colId = $("#feeItemSel").value, col;
  if (colId === "__new") {
    const name = $("#feeName").value.trim();
    if (!name) { $("#feeName").focus(); return toast("Please type a name for the new fee item."); }
    col = state.feeCols.find(c => key(c.name) === key(name));
    if (!col) { col = { id: uid(), name }; state.feeCols.push(col); }
  } else col = state.feeCols.find(c => c.id === colId);
  const amt = $("#feeAmt").value.trim();
  let count = 0;
  if (amt !== "") {
    const scope = feeDlg.querySelector("[name=feeScope]:checked").value, cls = $("#feeClass").value;
    activeRows().forEach(r => {
      const ok = scope === "all" || (scope === "selected" && selected.has(r.id)) ||
                 (scope === "class" && String(r.cls).trim() === cls) || (scope === "empty" && !hasVal(r.fees[col.id]));
      if (ok) { setFee(r, col.id, amt); count++; }
    });
  }
  feeDlg.close(); save(); renderGrid();
  if (amt !== "") logAct("Fee set", col.name + " = " + amt + " for " + count + " student(s)");
  toast(amt === "" ? '"' + col.name + '" column added.' : '"' + col.name + '" set to ' + amt + " for " + count + " student(s).");
});

/* ================================================================
   Import / export
   ================================================================ */
/* Turn a 2D grid into student rows. Unrecognised columns become fee items. */
function gridToStudents(grid) {
  grid = grid.filter(r => r && r.some(c => String(c).trim() !== ""));
  if (!grid.length) throw new Error("The sheet is empty.");
  // header row = first row (within the first 10) that contains a name-like column
  let hi = grid.slice(0, 10).findIndex(r => r.some(c => ALIAS_MAP[key(c)] === "name"));
  if (hi < 0) hi = 0;
  const header = grid[hi];
  const map = []; const feeCols = [...state.feeCols]; const newCols = [];
  const used = new Set();
  header.forEach((h, i) => {
    const k = key(h);
    if (!k || IGNORE_SET.has(k)) { map[i] = null; return; }
    const info = ALIAS_MAP[k];
    if (info && !used.has(info)) { map[i] = info; used.add(info); return; }
    let col = feeCols.find(c => key(c.name) === k);
    if (!col) { col = { id: uid(), name: String(h).trim() }; feeCols.push(col); newCols.push(col.name); }
    map[i] = "fee:" + col.id;
  });
  if (!used.has("name")) throw new Error('Could not find a "Student Name" column. Make sure the first row has headings like: Roll No, Student Name, Father Name, Class, Tuition Fee...');
  const rows = grid.slice(hi + 1).map(cells => {
    const r = newRow();
    map.forEach((k, i) => { if (k) setVal(r, k, String(cells[i] ?? "").trim()); });
    return r;
  }).filter(r => hasVal(r.name) || hasVal(r.rollNo) || Object.values(r.fees).some(hasVal));
  return { rows, feeCols, newCols };
}

let pendingImport = null;
$("#importFile").onchange = async e => {
  const f = e.target.files[0]; e.target.value = ""; if (!f) return;
  try {
    let grid;
    if (/\.csv$/i.test(f.name)) grid = parseCSV(await f.text());
    else if (/\.xls$/i.test(f.name)) throw new Error("Old .xls files aren't supported. In Excel use File > Save As > Excel Workbook (.xlsx), then import that.");
    else grid = await readXlsx(await f.arrayBuffer());
    const res = gridToStudents(grid);
    if (!res.rows.length) throw new Error("No student rows found under the header row.");
    pendingImport = res;
    if (!state.rows.length) return applyImport("replace");
    $("#impMsg").innerHTML = "Found <b>" + res.rows.length + "</b> students in <b>" + esc(f.name) + "</b>." +
      (res.newCols.length ? "<br>New fee items: " + res.newCols.map(esc).join(", ") + "." : "") +
      "<br>You already have " + state.rows.length + " students in the app.";
    $("#impDlg").showModal();
  } catch (err) { toast(err.message || "Could not read this file."); console.error(err); }
};
document.querySelectorAll("[data-imp]").forEach(b => b.onclick = () => {
  $("#impDlg").close(); const v = b.dataset.imp;
  if (v === "replace" || v === "append") applyImport(v); else pendingImport = null;
});
function applyImport(mode) {
  const res = pendingImport; pendingImport = null; if (!res) return;
  state.feeCols = res.feeCols;
  state.rows = mode === "append" ? state.rows.concat(res.rows) : res.rows;
  if (mode === "replace") selected.clear();
  $("#search").value = ""; $("#classFilter").value = "";
  save(); logAct("Students imported", res.rows.length + " student(s), " + (mode === "append" ? "added to the list" : "replaced the list")); showTab("students");
  toast("Imported " + res.rows.length + " students." + (res.newCols.length ? " New fee items: " + res.newCols.join(", ") : ""));
}

$("#exportBtn").onclick = () => {
  if (!state.rows.length) return toast("There are no students to export yet.");
  const head = INFO_COLS.map(c => c.label).concat(state.feeCols.map(c => c.name), ["This month total"], PROFILE_COLS.map(c => c.label));
  const data = state.rows.map(r => INFO_COLS.map(c => cellOut(r[c.k])).concat(state.feeCols.map(c => cellOut(r.fees[c.id])), [rowTotal(r)],
    PROFILE_COLS.map(c => c.k === "status" ? (isActive(r) ? "Studying" : "Left") : c.date ? fmtDate(r[c.k]) : (r[c.k] || ""))));
  const widths = INFO_COLS.map(c => c.xw).concat(state.feeCols.map(() => 14), [12], PROFILE_COLS.map(() => 14));
  const month = (state.settings.feeMonth || "students").replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-");
  download(buildXlsx([head, ...data], widths, "Students"), "Students-Fees-" + month + ".xlsx");
};
function downloadTemplate() {
  const head = INFO_COLS.map(c => c.label).concat(state.feeCols.map(c => c.name));
  const widths = INFO_COLS.map(c => c.xw).concat(state.feeCols.map(() => 14));
  download(buildXlsx([head], widths, "Students"), "Students-Template.xlsx");
}
$("#templateBtn").onclick = downloadTemplate;

function loadSample() {
  const fc = state.feeCols; const id = n => (fc.find(c => key(c.name) === key(n)) || {}).id;
  const S = [
    ["101", "Ayesha Khan", "Imran Khan", "5", "A", 4500, 0, 0, 1200],
    ["102", "Muhammad Ali", "Tariq Mehmood", "5", "A", 4500, 2000, 0, 1200],
    ["103", "Fatima Zahra", "Asif Raza", "6", "B", 5000, 0, 3000, 1500],
    ["104", "Hamza Siddiqui", "Kamran Siddiqui", "6", "B", 5000, 0, 0, 1500],
    ["105", "Zainab Noor", "Shahid Noor", "7", "A", 5500, 1500, 0, 0]
  ];
  S.forEach(s => {
    const r = newRow(); [r.rollNo, r.name, r.father, r.cls, r.section] = s.slice(0, 5);
    ["Tuition Fee", "Arrears", "Security", "Stationary"].forEach((n, i) => { const cid = id(n); if (cid && s[5 + i]) r.fees[cid] = String(s[5 + i]); });
    state.rows.push(r);
  });
  save(); renderGrid(); toast("Sample students added. Replace them with your own anytime.");
}
/* ================================================================
   Year-end promotion
   ================================================================ */
function nextClass(c) {
  const s = String(c).trim(), k = key(s);
  const named = { playgroup: "Nursery", pg: "Nursery", nursery: "Prep", prep: "1", kg: "1", kg1: "KG-2", kg2: "1", montessori: "1" };
  if (named[k]) return named[k];
  const m = /^(.*?)(\d+)(\D*)$/.exec(s);
  if (m) return m[1] + (+m[2] + 1) + m[3];
  return s;
}
$("#promoBtn").onclick = () => {
  const classes = classList();
  if (!classes.length) return toast("Add students with classes first.");
  $("#promoList").innerHTML = '<div class="promo-row muted"><span>Current class</span><span></span><span>Promote to</span><span>Leaving school</span></div>' +
    classes.map(c => '<div class="promo-row" data-c="' + esc(c) + '"><span><b>Class ' + esc(c) + '</b> <span class="muted">(' + activeRows().filter(r => String(r.cls).trim() === c).length +
      ' students)</span></span><span>&rarr;</span><input type="text" value="' + esc(nextClass(c)) + '"><label class="check"><input type="checkbox"> Passed out</label></div>').join("");
  $("#promoCols").innerHTML = '<span class="muted" style="width:100%">Apply the increase to:</span>' + state.feeCols.filter(c => !/arrear/i.test(c.name)).map(c =>
    '<label><input type="checkbox" value="' + c.id + '"' + (/tuition|monthly/i.test(c.name) ? " checked" : "") + "> " + esc(c.name) + "</label>").join("");
  $("#promoPct").value = "";
  $("#promoStruct").parentNode.style.display = Object.keys(state.structure).length ? "" : "none";
  $("#promoDlg").showModal();
};
$("#promoForm").addEventListener("submit", async e => {
  e.preventDefault();
  const map = {}, leaving = new Set();
  $("#promoList").querySelectorAll(".promo-row[data-c]").forEach(r => {
    map[r.dataset.c] = r.querySelector("input[type=text]").value.trim() || r.dataset.c;
    if (r.querySelector("input[type=checkbox]").checked) leaving.add(r.dataset.c);
  });
  const pct = num($("#promoPct").value), cols = [...$("#promoCols").querySelectorAll("input:checked")].map(i => i.value);
  const useStruct = $("#promoStruct").checked && Object.keys(state.structure).length;
  const act = activeRows(), nLeave = act.filter(r => leaving.has(String(r.cls).trim())).length;
  if (!confirm("Promote " + (act.length - nLeave) + " students" + (nLeave ? " and mark " + nLeave + " passed-out students as 'Left school'" : "") + (pct ? ", with a " + pct + "% fee increase" : "") +
    "?\n\nYour backup file will be updated first.")) return;
  if (!(await doBackup())) return toast("Promotion was not done, because the backup was not saved.");
  const up = v => hasVal(v) && num(v) ? String(Math.round(num(v) * (1 + pct / 100) / 10) * 10) : v;
  if (pct) Object.values(state.structure).forEach(s => cols.forEach(id => { if (hasVal(s[id])) s[id] = up(s[id]); }));
  act.forEach(r => {
    const c = String(r.cls).trim();
    if (leaving.has(c)) { r.status = "left"; r.leftDate = today(); r.leftReason = r.leftReason || "Passed out"; return; }
    if (map[c]) r.cls = map[c];
    if (useStruct && structKey(r.cls)) applyStructure(r, "all");
    else if (pct) cols.forEach(id => setFee(r, id, up(r.fees[id])));
  });
  logAct("Year-end promotion", (act.length - nLeave) + " promoted" + (nLeave ? ", " + nLeave + " passed out" : "") + (pct ? ", fees +" + pct + "%" : ""));
  selected.clear(); $("#promoDlg").close(); $("#classFilter").value = ""; save(); renderGrid();
  toast("Promotion done." + (nLeave ? " " + nLeave + " passed-out students marked as left." : "") + " Remember to set the new fee month in Setup.");
});
