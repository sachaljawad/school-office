"use strict";
/* ================================================================
   Certificates (leaving, character, fee clearance, bonafide) and ID cards
   ================================================================ */
const CERT_TITLES = {
  slc: ["SCHOOL LEAVING CERTIFICATE", "اسکول چھوڑنے کا سرٹیفکیٹ"],
  char: ["CHARACTER CERTIFICATE", "کریکٹر سرٹیفکیٹ"],
  clear: ["FEE CLEARANCE CERTIFICATE", "فیس کلیئرنس سرٹیفکیٹ"],
  bona: ["BONAFIDE CERTIFICATE", "تصدیقی سرٹیفکیٹ"]
};
const CONDUCT_UR = { excellent: "بہترین", verygood: "بہت اچھا", good: "اچھا", satisfactory: "تسلی بخش" };
let ctType = "", ctRow = null;
function studentDues(r) { return fin.records.filter(x => x.skey === skey(r)).reduce((s, x) => s + rc(x).out, 0); }
function openCert(type, r) {
  ctType = type; ctRow = r;
  $("#ctTitle").textContent = CERT_TITLES[type][0].charAt(0) + CERT_TITLES[type][0].slice(1).toLowerCase();
  $("#ctInfo").innerHTML = "<b>" + esc(r.name) + "</b> &middot; " + esc(r.father) + " &middot; Class " + esc(r.cls);
  $("#ctLang").value = "en"; $("#ctDate").value = today();
  $("#ctClass").value = r.cls || ""; $("#ctLeft").value = r.leftDate || today(); $("#ctReason").value = r.leftReason || "";
  $("#ctConduct").value = r.conduct || "Good"; $("#ctRemarks").value = "";
  $$(".ct-slc").forEach(el => el.style.display = type === "slc" ? "" : "none");
  const dues = studentDues(r);
  $("#ctWarn").style.display = (type === "slc" || type === "clear") && dues > 0 ? "" : "none";
  $("#ctWarn").textContent = "This student still owes " + money(dues) + ". " + (type === "clear" ? "A fee clearance certificate should only be issued after payment." : "The certificate will show the outstanding dues.");
  $("#certDlg").showModal();
}
$("#certForm").addEventListener("submit", e => {
  e.preventDefault();
  const r = ctRow, o = { lang: $("#ctLang").value, date: $("#ctDate").value || today(), cls: $("#ctClass").value.trim(), left: $("#ctLeft").value,
    reason: $("#ctReason").value.trim(), conduct: $("#ctConduct").value.trim() || "Good", remarks: $("#ctRemarks").value.trim() };
  if (ctType === "clear" && studentDues(r) > 0 && !confirm("This student still owes " + money(studentDues(r)) + ". Print the fee clearance certificate anyway?")) return;
  const no = parseInt(state.settings.certNext, 10) || 1; state.settings.certNext = String(no + 1);
  certs.push({ id: uid(), no: String(no), type: ctType, title: CERT_TITLES[ctType][0], studentId: r.id, name: r.name, date: o.date, created: Date.now(), by: currentUser() });
  if (ctType === "slc") {
    r.conduct = o.conduct;
    if (isActive(r) && confirm("Also mark " + r.name + " as 'Left school' on " + fmtDate(o.left) + "?")) { r.status = "left"; r.leftDate = o.left; r.leftReason = o.reason; }
  }
  logAct("Certificate issued", CERT_TITLES[ctType][0] + " No. " + no + " for " + r.name);
  save(); Store.touch("cert"); $("#certDlg").close();
  if ($("#profDlg").open) renderPfExtras();
  printDoc(certHTML(ctType, r, o, no), "portrait");
});
function certHTML(type, r, o, no) {
  const S = state.settings, ur = o.lang === "ur", girl = /^f/i.test(r.gender || "");
  const he = girl ? "she" : "he", He = girl ? "She" : "He", his = girl ? "her" : "his", His = girl ? "Her" : "His", him = girl ? "her" : "him", rel = girl ? "daughter" : "son";
  const bd = s => "<bdi>" + esc(s || "-") + "</bdi>", cls = [o.cls || r.cls, r.section].filter(hasVal).join(" - ");
  const dues = studentDues(r), lastMonth = (fin.records.filter(x => x.skey === skey(r)).sort((a, b) => b.created - a.created)[0] || {}).month || "";
  const conductUr = CONDUCT_UR[key(o.conduct)] || o.conduct;
  let h = '<div class="cert">' + docHead("", "") + '<div class="ctitle' + (ur ? " ur" : "") + '">' + (ur ? CERT_TITLES[type][1] : CERT_TITLES[type][0]) + "</div>" +
    '<div class="cno"><span>' + (ur ? '<span class="ur">سرٹیفکیٹ نمبر</span>' : "Certificate No.") + " <b>" + esc(no) + "</b></span><span>" + (ur ? '<span class="ur">تاریخ</span>' : "Date:") + " <b>" + esc(fmtDate(o.date)) + "</b></span></div>";
  if (photos[r.id] && type !== "clear") h += '<img class="photo" src="' + photos[r.id] + '" alt="">';
  if (type === "slc") {
    const rows = ur ? [["طالب علم کا نام", bd(r.name)], ["والد کا نام", bd(r.father)], ["تاریخ پیدائش", bd(fmtDate(r.dob))], ["داخلہ / جی آر نمبر", bd(r.rollNo)],
      ["تاریخ داخلہ", bd(fmtDate(r.admDate))], ["داخلے کے وقت جماعت", bd(r.admClass)], ["اسکول چھوڑتے وقت جماعت", bd(o.cls)], ["اسکول چھوڑنے کی تاریخ", bd(fmtDate(o.left))],
      ["اسکول چھوڑنے کی وجہ", bd(o.reason)], ["کردار", conductUr], ["واجبات", dues > 0 ? "بقایا " + bd(money(dues)) : "تمام واجبات ادا شدہ"], ["ریمارکس", bd(o.remarks)]]
      : [["Name of student", esc(r.name)], [(girl ? "Daughter" : "Son") + " of", esc(r.father)], ["Date of birth (in figures)", esc(fmtDate(r.dob) || "-")], ["Date of birth (in words)", esc(dateInWords(r.dob) || "-")],
      ["Admission / GR No.", esc(r.rollNo || "-")], ["Date of admission", esc(fmtDate(r.admDate) || "-")], ["Class at admission", esc(r.admClass || "-")], ["Class at leaving", esc(o.cls || "-")],
      ["Date of leaving", esc(fmtDate(o.left) || "-")], ["Reason for leaving", esc(o.reason || "-")], ["Conduct", esc(o.conduct)], ["School dues", dues > 0 ? "Outstanding: " + esc(money(dues)) : "All dues cleared"], ["Remarks", esc(o.remarks || "-")]];
    h += '<table class="fields' + (ur ? " ur" : "") + '" style="width:100%;border-collapse:collapse' + (ur ? ";direction:rtl" : "") + '">' + rows.map(x => "<tr><td>" + x[0] + "</td><td><b>" + x[1] + "</b></td></tr>").join("") + "</table>";
    h += ur ? '<p class="ur-body ur">تصدیق کی جاتی ہے کہ مندرجہ بالا معلومات اسکول کے داخلہ رجسٹر کے مطابق درست ہیں۔</p>'
      : '<p class="body">Certified that the above information is correct according to the admission register of the school.</p>';
  } else {
    let t;
    if (ur) {
      const of = girl ? "بنت" : "ولد";
      if (type === "char") t = "تصدیق کی جاتی ہے کہ " + bd(r.name) + " " + of + " " + bd(r.father) + (girl ? " اس اسکول کی باقاعدہ طالبہ رہی ہے" : " اس اسکول کا باقاعدہ طالب علم رہا ہے") +
        " اور جماعت " + bd(cls) + " تک تعلیم حاصل کی ہے۔ اسکول میں قیام کے دوران اس کا اخلاق اور کردار " + esc(conductUr) + " رہا۔ ہمارے علم کے مطابق وہ اچھے کردار " + (girl ? "کی" : "کا") + " مالک ہے۔ ہم اس کی کامیابی کے لیے دعا گو ہیں۔";
      else if (type === "clear") t = "تصدیق کی جاتی ہے کہ " + bd(r.name) + " " + of + " " + bd(r.father) + "، جماعت " + bd(cls) + "، رول / جی آر نمبر " + bd(r.rollNo) + " نے " + (lastMonth ? bd(lastMonth) + " تک " : "") +
        "اسکول کے تمام واجبات ادا کر دیے ہیں۔ مورخہ " + bd(fmtDate(o.date)) + " تک اس کے ذمے کوئی رقم واجب الادا نہیں ہے۔";
      else t = "تصدیق کی جاتی ہے کہ " + bd(r.name) + " " + of + " " + bd(r.father) + (girl ? " اس اسکول کی باقاعدہ طالبہ ہے" : " اس اسکول کا باقاعدہ طالب علم ہے") + " اور جماعت " + bd(cls) +
        " میں زیر تعلیم ہے۔ اس کا رول / جی آر نمبر " + bd(r.rollNo) + " ہے" + (r.dob ? " اور اسکول ریکارڈ کے مطابق اس کی تاریخ پیدائش " + bd(fmtDate(r.dob)) + " ہے" : "") + "۔" + (o.remarks ? " " + esc(o.remarks) : "");
      h += '<p class="ur-body ur" style="margin-top:14mm">' + t + "</p>";
    } else {
      const span = r.admDate ? (isActive(r) ? " since " + fmtDate(r.admDate) : " from " + fmtDate(r.admDate) + " to " + fmtDate(r.leftDate || o.date)) : "";
      if (type === "char") t = "This is to certify that <b>" + esc(r.name) + "</b>, " + rel + " of <b>" + esc(r.father) + "</b>, has been a bonafide student of this school" + esc(span) +
        " and studied up to Class <b>" + esc(cls) + "</b>. During " + his + " time at the school, " + he + " showed <b>" + esc(o.conduct.toLowerCase()) + "</b> conduct and behaviour. To the best of our knowledge, " +
        he + " bears a good moral character. We wish " + him + " every success in life.";
      else if (type === "clear") t = "This is to certify that <b>" + esc(r.name) + "</b>, " + rel + " of <b>" + esc(r.father) + "</b>, Class <b>" + esc(cls) + "</b>, Roll / GR No. <b>" + esc(r.rollNo || "-") +
        "</b>, has paid all school dues" + (lastMonth ? " up to <b>" + esc(lastMonth) + "</b>" : "") + ". Nothing is outstanding against " + him + " as of " + esc(fmtDate(o.date)) + ".";
      else t = "This is to certify that <b>" + esc(r.name) + "</b>, " + rel + " of <b>" + esc(r.father) + "</b>, is a bonafide student of this school, studying in Class <b>" + esc(cls) + "</b>, Roll / GR No. <b>" +
        esc(r.rollNo || "-") + "</b>." + (r.dob ? " " + His + " date of birth according to the school record is <b>" + esc(fmtDate(r.dob)) + "</b> (" + esc(dateInWords(r.dob)) + ")." : "") +
        " This certificate is issued on the request of the parent" + (o.remarks ? " for " + esc(o.remarks) : "") + ".";
      h += '<p class="body" style="margin-top:14mm">' + t + "</p>";
      if (o.remarks && type !== "bona") h += '<p class="body">Remarks: ' + esc(o.remarks) + "</p>";
    }
  }
  h += '<div class="sig"><div>' + (ur ? '<span class="ur">دفتر</span>' : "Office / Clerk") + "</div><div>" + (ur ? '<span class="ur">پرنسپل (مہر و دستخط)</span>' : "Principal (Signature &amp; Stamp)") + "</div></div></div>";
  return h;
}

/* ---------- ID cards ---------- */
function initials(n) { return String(n || "?").split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase(); }
function idCard(p, type) {
  const S = state.settings, ph = photos[type === "staff" ? "staff:" + p.id : p.id];
  const rows = type === "staff"
    ? [["Designation", p.desig], ["Phone", p.phone], ["Joined", fmtDate(p.join)]]
    : [["Father", p.father], ["Class", [p.cls, p.section].filter(hasVal).join(" - ")], ["Roll / GR", p.rollNo], ["Blood", p.blood], ["Emergency", p.phone]];
  return '<div class="idc"><div class="ih">' + (logo ? '<img src="' + logo + '" alt="">' : "") + "<div><b>" + esc(S.schoolName) + "</b><span>" + esc(S.address) + "</span></div></div>" +
    '<div class="ib">' + (ph ? '<img class="ph" src="' + ph + '" alt="">' : '<div class="ph">' + esc(initials(p.name)) + "</div>") +
    '<div class="if"><div class="nm">' + esc(p.name) + "</div>" + rows.filter(x => hasVal(x[1])).map(x => "<div><i>" + x[0] + "</i> " + esc(x[1]) + "</div>").join("") + "</div></div>" +
    '<div class="ifoot"><span>' + (type === "staff" ? esc(S.phone) : "Valid till " + esc(fmtDate(S.idValid))) + '</span><span class="tag">' + (type === "staff" ? "STAFF" : "STUDENT") + "</span></div></div>";
}
function printIdCards(list, type) {
  if (!list.length) return toast("Nobody to print.");
  const pages = []; for (let i = 0; i < list.length; i += 10) pages.push(list.slice(i, i + 10));
  printDoc(pages.map((pg, i) => '<div class="idgrid">' + pg.map(p => idCard(p, type)).join("") + "</div>" + (i < pages.length - 1 ? '<div class="pb"></div>' : "")).join(""), "portrait");
  logAct("ID cards printed", list.length + " " + type + " card(s)");
}
$("#idBtn").onclick = () => {
  const sel = $("#idWho"), act = activeRows();
  sel.innerHTML = (selected.size ? '<option value="selected">Selected students (' + selected.size + ")</option>" : "") + '<option value="all">All students (' + act.length + ")</option>" +
    classList().map(c => '<option value="class:' + esc(c) + '">Class ' + esc(c) + " (" + act.filter(r => String(r.cls).trim() === c).length + ")</option>").join("");
  bindSettings(); $("#idDlg").showModal();
};
$("#idForm").addEventListener("submit", e => {
  e.preventDefault();
  const v = $("#idWho").value;
  const list = activeRows().filter(r => v === "all" || (v === "selected" && selected.has(r.id)) || (v.startsWith("class:") && String(r.cls).trim() === v.slice(6))).sort((a, b) => byClass(a.cls, b.cls) || rollSort(a, b));
  $("#idDlg").close(); printIdCards(list, "student");
});
