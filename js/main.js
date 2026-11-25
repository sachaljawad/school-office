"use strict";
/* ================================================================
   Start the app: load saved data, then show the Home screen
   ================================================================ */
wireSubtabs("panel-settings", renderSetup);
wireSubtabs("panel-payroll", renderPayroll);
wireSubtabs("panel-attendance", renderAttendance);
wireSubtabs("panel-exams", renderExams);

(async function boot() {
  try {
    await Store.load();
  } catch (e) {
    console.error(e);
    toast("Could not open the saved data on this computer. " + (e.message || ""));
  }
  await Sync.restoreCfg().catch(() => {});
  bindSettings(); renderLogo(); updateLockBtn();
  if (Store.usingFallback()) toast("This browser is using limited storage. Please use Chrome or Edge.");
  showTab("home");
  renderSyncPill();
  Sync.start();
  renderGate();
  restoreLockOnStart();
  document.body.classList.remove("loading");
})();
