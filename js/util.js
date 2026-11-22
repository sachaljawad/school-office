"use strict";
/* ================================================================
   Small helpers used everywhere
   ================================================================ */
const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const num = v => { const n = parseFloat(String(v == null ? "" : v).replace(/[,\s]/g, "")); return isFinite(n) ? n : 0; };
const hasVal = v => String(v == null ? "" : v).trim() !== "";
const fmt = n => (Math.round(n * 100) / 100).toLocaleString("en-US", { maximumFractionDigits: 2 });
const key = s => String(s || "").toLowerCase().replace(/[^a-z0-9#]/g, "");
let uidCounter = 0;
const uid = () => Date.now().toString(36) + (uidCounter++ % 1296).toString(36).padStart(2, "0") + Math.random().toString(36).slice(2, 6);
const pad = n => String(n).padStart(2, "0");
const isoDate = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const today = () => isoDate(new Date());
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const ymOf = iso => String(iso || "").slice(0, 7);
const ymLabel = ym => { const [y, m] = String(ym).split("-"); return m ? MONTHS[+m - 1].slice(0, 3) + " " + y : ym; };
const ymLong = ym => { const [y, m] = String(ym).split("-"); return m ? MONTHS[+m - 1] + " " + y : ym; };
function shiftDay(iso, n) { const d = new Date(iso + "T00:00:00"); d.setDate(d.getDate() + n); return isoDate(d); }
function daysBetween(a, b) { return Math.round((new Date(b + "T00:00:00") - new Date(a + "T00:00:00")) / 864e5); }
function fmtDate(iso) {
  if (!iso) return "";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso); if (!m) return iso;
  return m[3] + "-" + MONTHS[+m[2] - 1].slice(0, 3) + "-" + m[1];
}
function inWords(n) {
  n = Math.round(Math.abs(n));
  if (n === 0) return "Zero";
  const a = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const b = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const two = x => x < 20 ? a[x] : b[Math.floor(x / 10)] + (x % 10 ? " " + a[x % 10] : "");
  const three = x => (x >= 100 ? a[Math.floor(x / 100)] + " Hundred" + (x % 100 ? " " : "") : "") + (x % 100 ? two(x % 100) : "");
  const parts = [];
  const crore = Math.floor(n / 1e7); n %= 1e7;
  const lakh = Math.floor(n / 1e5); n %= 1e5;
  const th = Math.floor(n / 1e3); n %= 1e3;
  if (crore) parts.push((crore >= 1000 ? inWords(crore) : three(crore)) + " Crore");
  if (lakh) parts.push(two(lakh) + " Lakh");
  if (th) parts.push(two(th) + " Thousand");
  if (n) parts.push(three(n));
  return parts.join(" ");
}
function dateInWords(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ""); if (!m) return "";
  const ord = ["", "First", "Second", "Third", "Fourth", "Fifth", "Sixth", "Seventh", "Eighth", "Ninth", "Tenth", "Eleventh", "Twelfth", "Thirteenth", "Fourteenth", "Fifteenth",
    "Sixteenth", "Seventeenth", "Eighteenth", "Nineteenth", "Twentieth", "Twenty First", "Twenty Second", "Twenty Third", "Twenty Fourth", "Twenty Fifth", "Twenty Sixth",
    "Twenty Seventh", "Twenty Eighth", "Twenty Ninth", "Thirtieth", "Thirty First"];
  const y = +m[1], yw = y >= 2000 && y < 2100 ? "Two Thousand" + (y % 100 ? " " + inWords(y % 100) : "") : inWords(y);
  return ord[+m[3]] + " " + MONTHS[+m[2] - 1] + " " + yw;
}
function classRank(c) {
  const k = key(c), pre = { playgroup: -5, pg: -5, nursery: -4, montessori: -3, prep: -2, kg: -2, kg1: -2, kg2: -1 };
  if (k in pre) return pre[k];
  const m = /\d+/.exec(String(c)); return m ? +m[0] : -6;
}
const byClass = (a, b) => classRank(a) - classRank(b) || String(a).localeCompare(String(b), undefined, { numeric: true });

let toastTimer;
function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), 3400);
}
function download(blob, name) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
/* Resize an image file to a small JPEG/PNG data URL (keeps storage small) */
function readImage(file, max, type) {
  return new Promise((res, rej) => {
    const rd = new FileReader();
    rd.onload = () => {
      const img = new Image();
      img.onload = () => {
        const s = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas"); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        const g = c.getContext("2d"); if (type !== "image/png") { g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); }
        g.drawImage(img, 0, 0, c.width, c.height);
        res(c.toDataURL(type || "image/jpeg", 0.82));
      };
      img.onerror = () => rej(new Error("This file is not a picture the browser can read."));
      img.src = rd.result;
    };
    rd.onerror = () => rej(rd.error);
    rd.readAsDataURL(file);
  });
}

/* ================================================================
   Labels for printouts: English, or English + Urdu
   ================================================================ */
const UR = {
  "Bank Copy": "بینک کاپی", "School Copy": "اسکول کاپی", "Student Copy": "طالب علم کاپی", "Parent Copy": "والدین کاپی", "Office copy": "دفتری کاپی", "Parent copy": "والدین کاپی",
  "Challan No.": "چالان نمبر", "Fee Month": "فیس کا مہینہ", "Issue Date": "تاریخ اجرا", "Due Date": "آخری تاریخ", "Student Name": "طالب علم کا نام",
  "Father Name": "والد کا نام", "Roll / GR No.": "رول / جی آر نمبر", "Class / Section": "جماعت / سیکشن", "Description": "تفصیل", "Amount": "رقم",
  "Total Payable": "کل قابل ادائیگی", "Net Payable": "خالص قابل ادائیگی", "In words": "الفاظ میں", "Payable after due date": "آخری تاریخ کے بعد", "Depositor": "جمع کنندہ",
  "Cashier / Bank Stamp": "کیشیئر / بینک مہر", "Bank": "بینک", "Branch": "برانچ", "A/C Title": "اکاؤنٹ ٹائٹل", "A/C No.": "اکاؤنٹ نمبر",
  "FEE RECEIPT": "فیس رسید", "Receipt No.": "رسید نمبر", "Date": "تاریخ", "Student": "طالب علم", "Father": "والد", "Paid by": "ادائیگی کا طریقہ",
  "Amount received": "وصول شدہ رقم", "Challan amount": "چالان کی رقم", "Paid before": "پہلے ادا شدہ", "This payment": "یہ ادائیگی", "Balance remaining": "بقایا رقم",
  "Parent / Depositor": "والدین / جمع کنندہ", "Received by (Accounts)": "وصول کنندہ (اکاؤنٹس)", "STATEMENT OF ACCOUNT": "فیس کا حساب",
  "RESULT CARD": "رزلٹ کارڈ", "Subject": "مضمون", "Total Marks": "کل نمبر", "Obtained": "حاصل کردہ", "Percentage": "فیصد", "Grade": "گریڈ", "Position": "پوزیشن",
  "Remarks": "ریمارکس", "Attendance": "حاضری", "Result": "نتیجہ", "Pass": "کامیاب", "Fail": "ناکام", "Class Teacher": "کلاس ٹیچر", "Principal": "پرنسپل",
  "Parent's Signature": "والدین کے دستخط", "Total": "کل", "Absent": "غیر حاضر", "Class": "جماعت", "Exam": "امتحان",
  "STUDENT ID CARD": "طالب علم کارڈ", "STAFF ID CARD": "اسٹاف کارڈ", "Valid till": "تاریخ تنسیخ", "Name": "نام", "Phone": "فون", "Designation": "عہدہ"
};
function T(en) {
  const ur = UR[en];
  return state.settings.printLang === "both" && ur ? en + ' <span class="ur">' + ur + "</span>" : en;
}
function anyDate(v) {
  const s = String(v == null ? "" : v).trim(); if (!s) return "";
  if (/^\d+(\.\d+)?$/.test(s) && +s > 20000 && +s < 80000) { const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(+s) * 864e5); return d.toISOString().slice(0, 10); }
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s); if (m) return m[1] + "-" + pad(m[2]) + "-" + pad(m[3]);
  m = /^(\d{1,2})[-/. ](\d{1,2}|[A-Za-z]{3,})[-/. ,]+(\d{2,4})$/.exec(s);
  if (m) {
    let mo = +m[2]; if (isNaN(mo)) mo = MONTHS.findIndex(x => x.slice(0, 3).toLowerCase() === m[2].slice(0, 3).toLowerCase()) + 1;
    let y = +m[3]; if (y < 100) y += 2000;
    if (mo >= 1 && mo <= 12) return y + "-" + pad(mo) + "-" + pad(m[1]);
  }
  const d = new Date(s); return isNaN(d) ? "" : isoDate(d);
}
