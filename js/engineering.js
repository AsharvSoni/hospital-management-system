/* The Engineering lens: for every screen, the requirements it satisfies, the design it follows,
   the tests that verify it and a live sequence diagram of the last request.
   Source: Software Engineering Lab file, Experiments 1–14. */
(function (global) {
  "use strict";

  const FR = {
    "FR-01": "Verify login credentials and enforce role-based access control.",
    "FR-02": "Register patients and generate a unique UHID.",
    "FR-03": "Search doctors by department or specialty and see open OPD slots.",
    "FR-04": "Book a 15-minute slot and prevent double-booking.",
    "FR-05": "Check in arriving patients and issue a sequential queue token.",
    "FR-06": "Record vitals, symptoms and diagnosis in the EMR.",
    "FR-07": "Issue a digital prescription: drug, dose, timing, days.",
    "FR-08": "Fetch prescriptions by UHID, dispense and deduct batch stock.",
    "FR-09": "Alert when stock is below reorder level or within 30 days of expiry.",
    "FR-10": "Itemised invoice of consultation, medicine and lab charges; record payment.",
    "FR-11": "SMS confirmation on booking and a reminder 2 hours before the slot.",
    "FR-12": "Administrator manages rosters, tariffs, staff accounts and reports.",
  };
  const NFR = {
    "NFR-01": "Performance: search and EMR load within 2.0 s.",
    "NFR-02": "Security: hashed passwords; medical notes visible only to doctors.",
    "NFR-03": "Session control: terminals auto-lock after 10 minutes idle.",
    "NFR-04": "Availability: 99.5% uptime during OPD hours.",
    "NFR-05": "Reliability: all-or-nothing transactions and backups.",
    "NFR-06": "Usability: register a patient and print a token in ≤ 4 clicks.",
    "NFR-07": "Scalability: 200,000 patients, 1,000 visits a day.",
    "NFR-08": "Portability: responsive on desktop browsers and tablets.",
  };
  const UC = {
    "UC-01": "Login & authenticate", "UC-02": "Register patient (UHID)", "UC-03": "Book OPD appointment", "UC-04": "Check doctor slot «include»",
    "UC-05": "Generate queue token", "UC-06": "Conduct consultation", "UC-07": "Issue e-Prescription «include»", "UC-08": "Order lab test «extend»",
    "UC-09": "Dispense medicines", "UC-10": "Update batch inventory «include»", "UC-11": "Generate & pay bill", "UC-12": "Apply insurance discount «extend»",
    "UC-13": "Send SMS/email alert", "UC-14": "Manage rosters & reports",
  };

  const SCREENS = {
    login: { release: "All releases", reqs: ["FR-01", "NFR-02", "NFR-03"], ucs: ["UC-01"], dfd: "1.0 Registration & Auth → D1", classes: ["User «abstract»", "Patient", "Doctor"],
      concepts: [
        "Passwords are stored only as salted SHA-256 hashes (stand-in for bcrypt). Open the Engineering lens after signing in to see the comparison step in the trace.",
        "Three wrong passwords lock the account for 30 s: the mitigation for risk R-01 (EMR breach, RE = 15).",
        "User is abstract in the class diagram: nobody signs in as a plain user, only as one of five roles.",
      ], tests: ["TC-01", "TC-11", "TC-12"] },
    dashboard: { release: "Release 1–3", reqs: ["FR-05", "FR-09", "FR-11"], ucs: ["UC-05", "UC-10", "UC-13"], dfd: "Reads D3 Appts, D5 Inventory, D6 Bills", classes: ["Appointment", "Medicine", "Bill"],
      concepts: [
        "Each role lands on the same summary, but the sidebar only lists what its RBAC rule allows (Layer 2, API & security).",
        "Stock alerts are computed, not stored: one rule in stockAlerts() serves the dashboard and the pharmacy.",
      ], tests: ["TC-02", "TC-16"] },
    reception: { release: "Release 1 · week 4", reqs: ["FR-02", "FR-03", "FR-04", "FR-05", "FR-11", "NFR-06"], ucs: ["UC-02", "UC-03", "UC-04", "UC-05", "UC-13"], dfd: "1.0 Registration, 2.0 OPD Slot & Token → D1, D2, D3", classes: ["Patient", "Doctor", "Department ◇", "Appointment"],
      concepts: [
        "Phone validation is the boundary-value case from Experiment 9: 9 digits rejected (TC-04), 10 accepted (TC-03).",
        "bookSlot() has exactly three predicates (valid UHID, doctor on duty, slot free), so V(G) = 4 and four basis paths BP-1…BP-4 cover it.",
        "Booking includes Check Doctor Slot (UC-04), drawn as greyed slots. When a day is full, the alternate flow 2a suggests the next free slot.",
        "Registration to printed token takes 4 clicks, meeting NFR-06.",
      ], tests: ["TC-03", "TC-04", "TC-05", "TC-06", "TC-13", "TC-14", "BP-1", "BP-2", "BP-3", "BP-4"] },
    queue: { release: "Release 1 · week 4", reqs: ["FR-05"], ucs: ["UC-05"], dfd: "2.0 OPD Slot & Token reads D3", classes: ["Appointment"],
      concepts: ["The waiting-hall display shows first names only, so no medical record leaves the role boundary (NFR-02).", "Tokens are issued in sequence at check-in and called by the doctor."],
      tests: ["MP-02"] },
    doctor: { release: "Release 2 · week 8", reqs: ["FR-06", "FR-07", "NFR-01", "NFR-02"], ucs: ["UC-06", "UC-07", "UC-08"], dfd: "3.0 Consultation & e-Rx → D1, D4", classes: ["Consultation ◆ Prescription", "Doctor", "Patient"],
      concepts: [
        "Consultation «include» Issue e-Prescription, and Order Lab Test «extend»s it: the lab checkboxes are optional, the prescription block is always there.",
        "Composition (filled diamond): a prescription is created inside saveConsultation() and can't exist without it.",
        "Signing follows the sequence diagram of Experiment 6: fetchPatientEMR → saveDiagnosisAndRx → commitEncounter.",
      ], tests: ["TC-07", "TC-15"] },
    lab: { release: "Release 2 · week 8", reqs: ["FR-06"], ucs: ["UC-08"], dfd: "3.0 Consultation & e-Rx → D4", classes: ["Consultation", "LabTest"],
      concepts: ["Lab orders are the «extend» use case UC-08: they exist only when the doctor ticks a test.", "Results flow back into the EMR timeline and the patient portal, and an SMS goes out through the gateway."],
      tests: ["TC-15"] },
    records: { release: "Release 2 · week 8", reqs: ["FR-06", "NFR-01", "NFR-02"], ucs: ["UC-06"], dfd: "3.0 reads D1, D4, D6", classes: ["Patient", "Consultation", "Prescription", "Bill"],
      concepts: ["Only doctors and the administrator can open this screen; reception and pharmacy get a 403. That is NFR-02 enforced at the route guard.", "The timeline is the object diagram of Experiment 5 drawn live: p1 → apt1 → con1 → rx1 → bill1."],
      tests: ["TC-02"] },
    pharmacy: { release: "Release 3 · week 12", reqs: ["FR-08", "FR-09", "NFR-05"], ucs: ["UC-09", "UC-10"], dfd: "4.0 Pharmacy Dispensing → D5, reads D4", classes: ["Prescription", "Medicine"],
      concepts: [
        "deductStock() is PharmacyService.deduct_stock() from Experiment 10, with the same unit tests (UT-1, UT-3).",
        "Dispensing is all-or-nothing (NFR-05): every line is checked before any stock moves, so a short batch never leaves half an order deducted.",
        "Dispense «include»s Update Batch Inventory (UC-10); every movement lands in the stock ledger.",
      ], tests: ["TC-08", "TC-09", "TC-18", "UT-1", "UT-3", "IT-1"] },
    billing: { release: "Release 3 · week 12", reqs: ["FR-10", "NFR-05"], ucs: ["UC-11", "UC-12"], dfd: "5.0 Unified Billing reads D3, D4, D5 → D6", classes: ["Bill ◆ BillItem"],
      concepts: [
        "calculateTotal() is BillingService.calculate_total() from Experiment 10; a 10% discount on ₹680 gives ₹612 (UT-2).",
        "Insurance discount is the «extend» use case UC-12, capped at 50% by the same validation the unit test checks.",
        "'Simulate a declined payment' runs the alt [Payment Declined] branch of the sequence diagram.",
      ], tests: ["TC-10", "UT-2", "IT-1", "MP-03"] },
    notify: { release: "Release 2 · week 8", reqs: ["FR-11"], ucs: ["UC-13"], dfd: "External entity: SMS gateway", classes: [],
      concepts: ["The SMS gateway sits outside the system boundary in the context diagram, so the app only queues messages through one notify() interface.", "Reminders are scheduled 2 hours before each slot and dispatched in batches."],
      tests: ["TC-14"] },
    admin: { release: "Release 3 · week 12", reqs: ["FR-12", "FR-01", "NFR-03", "NFR-05"], ucs: ["UC-14"], dfd: "Admin & SMS gateway entity → D2 Roster", classes: ["Doctor", "Department ◇ Doctor", "User"],
      concepts: [
        "Tariffs and duty days feed straight into booking: put a doctor on leave and their slots close.",
        "Backup and restore is the contingency plan for risk R-05 (server failure).",
        "The audit log is the early-warning indicator from the risk monitoring table of Experiment 13.",
      ], tests: ["TC-16"] },
    portal: { release: "Release 1–3", reqs: ["FR-02", "FR-03", "FR-04", "FR-10"], ucs: ["UC-03", "UC-11"], dfd: "Patient external entity ↔ 1.0, 2.0, 5.0", classes: ["Patient"],
      concepts: ["A patient can book and pay only for their own UHID. The gateway checks ownership as well as role.", "Online payment goes through the same payBill() as the counter."],
      tests: ["TC-05", "TC-10"] },
    tests: { release: "Quality", reqs: Object.keys(FR), ucs: [], dfd: "", classes: [],
      concepts: ["Black-box cases use equivalence partitioning and boundary values (Experiment 9).", "Unit and integration tests mirror the Python unittest suite (Experiment 10).", "Every case runs on a fresh copy of the seed data, so your demo is untouched."],
      tests: [] },
    quality: { release: "Quality", reqs: [], ucs: [], dfd: "", classes: [],
      concepts: ["Cyclomatic complexity here is measured from the running code, not typed in.", "Risk indicators are counted from the audit log the app writes as you use it."],
      tests: [] },
  };

  /* Experiment 11 · count decision points in a function's source: V(G) = decisions + 1 */
  function analyse(fn) {
    let src = fn.toString();
    src = src.replace(/`(?:\\[\s\S]|\$\{[^}]*\}|[^`\\])*`|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g, '""');
    src = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "");
    const decisions = (src.match(/\bif\s*\(|\bfor\s*\(|\bwhile\s*\(|\bcase\b|\bcatch\b|&&|\|\||\?\?|\?(?![.:?])/g) || []).length;
    const loc = src.split("\n").filter(l => l.trim() && l.trim() !== "}" ).length;
    return { vg: decisions + 1, loc };
  }

  global.HMSEng = { FR, NFR, UC, SCREENS, analyse };
})(window);
