"use strict";
/* ================================================================
   Data model: everything the app remembers lives in these objects.
   store.js saves them to this computer; sync.js copies them online.
   ================================================================ */
const INFO_COLS = [
  { k: "challanNo",  label: "Challan No", w: 95, xw: 13 },
  { k: "rollNo",     label: "Roll / GR No", w: 95, xw: 14 },
  { k: "name",       label: "Student Name", w: 180, xw: 26 },
  { k: "father",     label: "Father Name", w: 170, xw: 24 },
  { k: "cls",        label: "Class", w: 75, xw: 10 },
  { k: "section",    label: "Section", w: 70, xw: 10 },
  { k: "phone",      label: "Parent Phone", w: 125, xw: 16 },
  { k: "concession", label: "Concession", w: 150, xw: 16 }
];
/* Extra student details kept in the profile (not shown as grid columns) */
const PROFILE_COLS = [
  { k: "gender", label: "Gender" }, { k: "dob", label: "Date of Birth", date: true }, { k: "bform", label: "B-Form / CNIC" },
  { k: "admDate", label: "Admission Date", date: true }, { k: "admClass", label: "Admitted in Class" }, { k: "prevSchool", label: "Previous School" },
  { k: "address", label: "Address" }, { k: "fatherCnic", label: "Father CNIC" }, { k: "blood", label: "Blood Group" },
  { k: "status", label: "Status" }, { k: "leftDate", label: "Leaving Date", date: true }, { k: "leftReason", label: "Reason for Leaving" }, { k: "conduct", label: "Conduct" }
];
const ALIASES = {
  challanNo: ["challan no", "challan", "challan number", "challan #", "voucher no", "voucher", "voucher number", "invoice no", "challan id"],
  rollNo: ["roll no", "roll", "roll number", "gr no", "gr", "gr number", "reg no", "registration no", "registration number", "registration", "admission no", "adm no", "student id", "id", "enrollment no"],
  name: ["student name", "name", "student", "name of student", "student's name"],
  father: ["father name", "father's name", "fathers name", "father", "guardian", "guardian name", "parent name", "f name", "father/guardian name", "father / guardian"],
  cls: ["class", "grade", "class name", "standard"],
  section: ["section", "sec"],
  phone: ["parent phone", "phone", "phone no", "mobile", "mobile no", "mobile number", "contact", "contact no", "cell", "cell no", "whatsapp", "whatsapp no", "father phone", "father mobile", "father contact", "guardian phone", "parent mobile", "parent contact"],
  concession: ["concession", "discount", "scholarship", "fee concession", "discount type"],
  gender: ["gender", "sex"], dob: ["date of birth", "dob", "birth date", "d.o.b"], bform: ["b-form", "bform", "b form", "b-form no", "cnic", "student cnic"],
  admDate: ["admission date", "date of admission", "adm date"], admClass: ["admitted in class", "admission class"], prevSchool: ["previous school", "last school"],
  address: ["address", "home address", "residential address"], fatherCnic: ["father cnic", "father's cnic", "guardian cnic"], blood: ["blood group", "blood"],
  status: ["status"], leftDate: ["leaving date", "date of leaving", "left on"], leftReason: ["reason for leaving", "leaving reason"], conduct: ["conduct", "character"]
};
const IGNORE_HEADERS = ["total", "total amount", "grand total", "total fee", "total fees", "net total", "payable", "amount payable", "sr", "sr no", "s no", "s#", "sr#", "#", "serial", "serial no", "no"];
const ALIAS_MAP = {};
for (const k in ALIASES) ALIASES[k].forEach(a => ALIAS_MAP[key(a)] = k);
const IGNORE_SET = new Set(IGNORE_HEADERS.map(key));

function sessionStartGuess() { const d = new Date(); const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; return y + "-04-01"; }
function defaultState() {
  const now = new Date(), due = new Date(now.getTime() + 10 * 864e5);
  return {
    settings: {
      schoolName: "Your School Name", address: "School address, City", phone: "",
      bankName: "", branch: "", accTitle: "", accNo: "",
      feeMonth: MONTHS[now.getMonth()] + " " + now.getFullYear(),
      issueDate: isoDate(now), dueDate: isoDate(due),
      lateFine: "0", fineMode: "fixed", fineCap: "", startNo: "1001", currency: "Rs.",
      copies: "Bank Copy, School Copy, Student Copy",
      notes: "1. Fee must be paid on or before the due date.\n2. A fine will be charged after the due date.\n3. Please keep the student copy for your record.",
      showZero: false, showConcession: false, recordOnPrint: true, printLang: "en",
      receiptPrefix: "R-", receiptNext: "1", certNext: "1", backupDays: "7", pinHash: "", autoLockMin: "15",
      sessionStart: sessionStartGuess(), passPct: "33", salaryDays: "30", idValid: (now.getFullYear() + 1) + "-03-31",
      waReminder: "Assalam-o-Alaikum {father},\n\nThis is a reminder that the school fee of {name} (Class {class}) amounting to {amount} for {months} is still unpaid. The due date was {due}.\n\nPlease pay at your earliest convenience. If you have already paid, kindly ignore this message.\n\nThank you,\n{school}",
      waReceipt: "Assalam-o-Alaikum {father},\n\nWe have received {paid} for {name} (Class {class}) for {month} on {date}.\nReceipt No: {receipt}\n{balance}\n\nThank you,\n{school}",
      waAbsent: "Assalam-o-Alaikum {father},\n\n{name} (Class {class}) is absent from school today, {date}. Please let us know the reason.\n\nThank you,\n{school}",
      waResult: "Assalam-o-Alaikum {father},\n\nResult of {name} (Class {class}) in {exam}:\nMarks: {obtained} out of {total} ({percent}%)\nGrade: {grade}  Position: {position}\n\n{school}"
    },
    structure: {},
    calendar: {},
    concessions: [
      { name: "Sibling Discount", kind: "pct", value: 10, target: "Tuition Fee", auto: "none" },
      { name: "Staff Child", kind: "pct", value: 50, target: "Tuition Fee", auto: "none" }
    ],
    feeCols: ["Tuition Fee", "Arrears", "Security", "Stationary"].map(n => ({ id: uid(), name: n })),
    rows: [],
    plans: []
  };
}
const DEFAULT_CATS = ["Salaries", "Rent", "Utilities", "Stationery & Supplies", "Maintenance & Repairs", "Transport", "Events & Activities", "Staff Advances", "Miscellaneous"];
const DEFAULT_GRADING = [
  { min: 80, grade: "A+", remark: "Excellent" }, { min: 70, grade: "A", remark: "Very Good" }, { min: 60, grade: "B", remark: "Good" },
  { min: 50, grade: "C", remark: "Fair" }, { min: 40, grade: "D", remark: "Needs improvement" }, { min: 33, grade: "E", remark: "Weak, work harder" }, { min: 0, grade: "F", remark: "Failed" }
];
const DEFAULT_SUBJECTS = ["English", "Urdu", "Mathematics", "Science", "Islamiat", "Social Studies", "Computer"];

let state = defaultState();
let fin = { records: [], expenses: [], cats: DEFAULT_CATS.slice(), staff: [], payroll: {}, advances: [] };
let att = { stu: {}, staff: {} };
let exm = { subjects: {}, exams: [], marks: {}, grading: DEFAULT_GRADING.slice() };
let certs = [], logs = [], photos = {};
let logo = "";

/* ---- saving: each area tells the store which parts changed ---- */
function save() { sibCache = null; if (typeof syncRecordsFromTable === "function") syncRecordsFromTable(); Store.touch("school"); }
function saveFin() { Store.touch("fin"); }
function saveAtt() { Store.touch("att"); }
function saveExam() { Store.touch("exam"); }

/* ================================================================
   Change log
   ================================================================ */
function deviceUser() { try { return localStorage.getItem("fcg.user") || ""; } catch (e) { return ""; } }
function currentUser() { return (typeof Sync !== "undefined" && Sync.email()) || deviceUser() || "Admin"; }
function logAct(action, detail, extra) {
  const l = { id: uid(), ts: new Date().toISOString(), user: currentUser(), action, detail: String(detail || ""), ...(extra || {}) };
  logs.push(l);
  if (!l.undo && !l.sec) Store.tag(l.id);    /* the changes saved with this entry can be undone later */
  Store.touch("log");
  return l;
}

/* ================================================================
   Students and fees
   ================================================================ */
const selected = new Set();
let seqCounter = 0;
const newRow = () => ({ id: uid(), seq: Date.now() * 100 + (seqCounter++ % 100), challanNo: "", rollNo: "", name: "", father: "", cls: "", section: "", phone: "", concession: "", fees: {} });
const rowById = id => state.rows.find(r => r.id === id);
const isActive = r => r.status !== "left";
const activeRows = () => state.rows.filter(isActive);
const findFeeCol = name => state.feeCols.find(c => key(c.name) === key(name));
function setFee(r, colId, v) {
  r.fees[colId] = v;
  if (r.onceDone && r.onceDone[colId]) delete r.onceDone[colId];
}
function classList(all) {
  return [...new Set((all ? state.rows : activeRows()).map(r => String(r.cls).trim()).filter(Boolean))].sort(byClass);
}

/* ---- fee calendar: which items are charged in the current fee month ---- */
function billMonthNo() {
  const t = String(state.settings.feeMonth || "").toLowerCase();
  const i = MONTHS.findIndex(m => t.includes(m.toLowerCase()) || new RegExp("\\b" + m.slice(0, 3).toLowerCase() + "\\b").test(t));
  return i + 1;
}
const curMonthLabel = () => String(state.settings.feeMonth || "").trim();
function calOf(colId) { return state.calendar[colId] || { mode: "every", months: [] }; }
function calText(colId) {
  const c = calOf(colId);
  if (c.mode === "once") return "One time";
  if (c.mode === "months") return c.months.length ? c.months.slice().sort((a, b) => a - b).map(m => MONTHS[m - 1].slice(0, 3)).join(", ") : "Never";
  return "";
}
function billable(r, col) {
  const v = num(r.fees[col.id]); if (!v) return 0;
  const c = calOf(col.id);
  if (c.mode === "months") { const m = billMonthNo(); return !m || c.months.includes(m) ? v : 0; }
  if (c.mode === "once") { const done = (r.onceDone || {})[col.id]; return !done || done === curMonthLabel() ? v : 0; }
  return v;
}
/* ---- instalment plans ---- */
function planLines(r) {
  const cur = curMonthLabel(), out = [];
  state.plans.filter(p => p.studentId === r.id).forEach(p => {
    const billed = p.billed || [];
    let n = billed.indexOf(cur) + 1;
    if (!n) { if (billed.length >= p.count) return; n = billed.length + 1; }
    const each = Math.round(num(p.total) / p.count), amt = n === p.count ? num(p.total) - each * (p.count - 1) : each;
    out.push({ label: p.name + " (instalment " + n + " of " + p.count + ")", amount: amt, plan: p.id });
  });
  return out;
}
/* ---- concessions & automatic sibling discount ---- */
function famKey(r) {
  const p = String(r.phone || "").replace(/\D/g, "").slice(-10);
  return hasVal(r.father) && p.length >= 7 ? key(r.father) + "|" + p : "";
}
let sibCache = null;
function youngerSiblings() {
  if (sibCache) return sibCache;
  const fam = new Map(), out = new Set();
  activeRows().forEach(r => { const k = famKey(r); if (k) { if (!fam.has(k)) fam.set(k, []); fam.get(k).push(r); } });
  fam.forEach(list => { if (list.length > 1) list.slice().sort((a, b) => classRank(b.cls) - classRank(a.cls)).slice(1).forEach(r => out.add(r.id)); });
  return (sibCache = out);
}
function ruleFor(r) {
  const v = String(r.concession || "").trim();
  if (v) {
    const named = state.concessions.find(c => key(c.name) === key(v)); if (named) return named;
    const tuition = (findFeeCol("Tuition Fee") || state.feeCols[0] || {}).name;
    const m = /^(\d+(?:\.\d+)?)\s*%$/.exec(v);
    if (m) return { name: "Concession", kind: "pct", value: +m[1], target: tuition };
    if (num(v) > 0) return { name: "Concession", kind: "amt", value: num(v), target: "__total" };
    return null;
  }
  const auto = state.concessions.find(c => c.auto === "sibling");
  return auto && youngerSiblings().has(r.id) ? auto : null;
}
const feeGross = r => state.feeCols.reduce((s, c) => s + billable(r, c), 0);
function concessionOf(r) {
  const rule = ruleFor(r); if (!rule) return null;
  const col = rule.target === "__total" ? null : findFeeCol(rule.target);
  const base = rule.target === "__total" ? feeGross(r) : col ? billable(r, col) : 0;
  if (base <= 0) return null;
  const amt = rule.kind === "pct" ? Math.round(base * num(rule.value) / 100) : Math.min(num(rule.value), base);
  if (amt <= 0) return null;
  return { label: "Less: " + rule.name + (rule.kind === "pct" ? " (" + num(rule.value) + "% of " + (col ? col.name : "total") + ")" : ""), amount: amt, target: col ? col.name : "" };
}
const rowGross = r => feeGross(r) + planLines(r).reduce((s, p) => s + p.amount, 0);
const rowTotal = r => { const d = concessionOf(r); return rowGross(r) - (d ? d.amount : 0); };
/* All lines that appear on this month's challan */
function feeLines(r) {
  const S = state.settings, out = [];
  state.feeCols.forEach(c => { const v = billable(r, c); if (v || (S.showZero && calOf(c.id).mode === "every")) out.push({ label: c.name, amount: v, blank: !hasVal(r.fees[c.id]), col: true }); });
  planLines(r).forEach(p => out.push({ label: p.label, amount: p.amount }));
  const d = concessionOf(r);
  if (d && S.showConcession) out.push({ label: d.label, amount: -d.amount, disc: true });
  else if (d) foldConcession(out, d);          /* default: show only the fee after concession, no separate row */
  return out;
}
/* Take the concession off the fee itself (the item it applies to, then Tuition Fee, then the other fee items),
   so the challan shows the discounted fee and the total stays exactly the same. */
function foldConcession(lines, d) {
  let left = d.amount;
  const tuition = (findFeeCol("Tuition Fee") || state.feeCols[0] || {}).name;
  const order = [d.target, tuition].concat(state.feeCols.map(c => c.name)).filter(Boolean);
  order.forEach(name => {
    if (left <= 0) return;
    const l = lines.find(x => x.col && x.label === name && x.amount > 0);
    if (!l) return;
    const take = Math.min(left, l.amount); l.amount -= take; left -= take;
  });
}

/* ================================================================
   Finance helpers shared by several screens
   ================================================================ */
const skey = r => hasVal(r.rollNo) ? "r:" + key(r.rollNo) + "|" + key(r.name) : "n:" + key(r.name) + "|" + key(r.father);
const money = n => (state.settings.currency || "") + " " + fmt(n);
const isAdv = r => r.kind === "advance";   // an advance received with no challan (not a challan itself)
const realPay = p => !p.adj;   // advance adjustments are book entries, not cash
function rc(rec) {
  const paid = rec.payments.reduce((s, p) => s + num(p.amount), 0);
  const due = num(rec.total) + num(rec.fineCharged);
  const bal = due - paid;
  let st;
  if (bal <= 0) st = "paid";
  else if (rec.carried) st = "carried";
  else if (paid > 0) st = "partial";
  else if (rec.dueDate && today() > rec.dueDate) st = "overdue";
  else st = "unpaid";
  return { paid, due, bal, st, out: st === "carried" || st === "paid" ? 0 : bal };
}
/* Money a family has paid in advance (more than their challans so far) */
function creditFor(k) {
  return fin.records.filter(r => r.skey === k).reduce((s, r) => s + Math.max(0, -rc(r).bal), 0);
}
/* Late fine for a challan paid on a given date */
function fineFor(rec, payDate) {
  const f = num(rec.fine); if (!f || !rec.dueDate || !(payDate > rec.dueDate)) return 0;
  if (rec.fineMode === "daily") { const d = daysBetween(rec.dueDate, payDate), cap = num(rec.fineCap); const v = d * f; return cap > 0 ? Math.min(cap, v) : v; }
  return f;
}
function fineText() {
  const S = state.settings, f = num(S.lateFine), cur = S.currency || "";
  if (!f) return "";
  return S.fineMode === "daily" ? cur + " " + fmt(f) + " per day" + (num(S.fineCap) ? " (maximum " + cur + " " + fmt(num(S.fineCap)) + ")" : "") : cur + " " + fmt(f);
}
