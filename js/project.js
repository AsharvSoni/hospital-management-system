/* "Project file" screen: the lab-file artefacts (Experiments 1–14) shown next to the working app. */
(function () {
  "use strict";
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const table = (head, rows, opts = {}) => `<div class="table-wrap"><table class="${opts.cls || ""}"><thead><tr>${head.map(h => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr class="${r.hl ? "hl" : ""}">${(r.cells || r).map(c => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;

  const TABS = [
    { id: "sdlc", label: "SDLC model", exp: "Exp 1" },
    { id: "req", label: "Requirements", exp: "Exp 2–3" },
    { id: "uml", label: "UML design", exp: "Exp 4–6" },
    { id: "arch", label: "DFD & architecture", exp: "Exp 7–8" },
    { id: "metrics", label: "Metrics", exp: "Exp 11" },
    { id: "risk", label: "Risk & plan", exp: "Exp 13" },
    { id: "git", label: "Version control", exp: "Exp 12" },
    { id: "mini", label: "Mini project", exp: "Exp 9, 10, 14" },
  ];

  function sdlc() {
    const crit = [
      ["Early delivery of core OPD booking module", 1, 4, 5, 3, 5],
      ["Alignment with independent hospital departments", 2, 3, 5, 3, 4],
      ["Incorporating doctor/receptionist feedback per phase", 1, 4, 4, 4, 5],
      ["Cost efficiency & manageable team overhead", 5, 3, 4, 1, 3],
      ["Predictable schedule & formal audit documentation", 4, 3, 4, 3, 2],
    ];
    const totals = [1, 2, 3, 4, 5].map(i => crit.reduce((t, r) => t + r[i], 0));
    const models = ["Waterfall", "Iterative", "Incremental", "Spiral", "Agile"];
    return `<p class="lede">Five SDLC models were scored out of 5 on five criteria for a 150-bed hospital. The Incremental model won with 22/25, so this app is organised as three releases.</p>
      ${table(["Criterion", ...models], [...crit.map(r => r.map(String)), { hl: true, cells: ["<b>Total (out of 25)</b>", ...totals.map(t => `<b>${t}</b>`)] }], { cls: "score" })}
      <div class="score-bars">${models.map((m, i) => `<div class="bar-row"><span>${m}</span><span class="bar"><i style="width:${totals[i] / 25 * 100}%" class="${totals[i] === 22 ? "win" : ""}"></i></span><b>${totals[i]}</b></div>`).join("")}</div>
      <h3>Three increments, as built here</h3>
      <ol class="releases">
        <li><b>Release 1 · week 4</b> Patient UHID registry, doctor roster, slot booking, queue tokens → <a href="#/reception">Reception</a></li>
        <li><b>Release 2 · week 8</b> Vitals, EMR history, digital e-Rx, lab orders → <a href="#/doctor">Consultation</a></li>
        <li><b>Release 3 · week 12</b> Batch inventory, expiry alerts, unified billing, reports → <a href="#/pharmacy">Pharmacy</a>, <a href="#/billing">Billing</a>, <a href="#/admin">Administration</a></li>
      </ol>`;
  }

  function req() {
    const fr = [
      ["FR-01", "Role authentication", "Verify login credentials and enforce role-based access control", "High", "Inc 1", "Sign-in screen, 403 page"],
      ["FR-02", "Patient registration", "Capture demographics and issue a unique permanent UHID", "High", "Inc 1", "Reception"],
      ["FR-03", "Doctor search", "Filter doctors by department and available OPD dates", "High", "Inc 1", "Booking form"],
      ["FR-04", "Appointment booking", "Reserve a 15-minute slot and prevent double-booking", "High", "Inc 1", "Slot grid"],
      ["FR-05", "OPD queue token", "Check in arriving patients and generate a numbered token", "High", "Inc 1", "Check in, token slip"],
      ["FR-06", "EMR & vitals", "Record BP, temperature, symptoms and diagnosis", "High", "Inc 2", "Consultation"],
      ["FR-07", "e-Prescription", "Issue digital prescriptions with drug, dose, timing, days", "High", "Inc 2", "Consultation"],
      ["FR-08", "Pharmacy dispensing", "Retrieve prescription by UHID and deduct batch stock", "Medium", "Inc 3", "Pharmacy"],
      ["FR-09", "Stock & expiry alert", "Alert when stock is below reorder level or near expiry", "Medium", "Inc 3", "Pharmacy, Today"],
      ["FR-10", "Invoice & payment", "Calculate consultation + medicine charges and issue a receipt", "High", "Inc 3", "Billing"],
      ["FR-11", "Automated reminders", "Send SMS/email on booking", "Medium", "Inc 2", "Activity & SMS log"],
      ["FR-12", "Admin & reports", "Configure tariffs and rosters, export OPD reports", "Low", "Inc 3", "Administration"],
    ];
    const nfr = [
      ["NFR-01", "Performance", "Search and EMR load ≤ 2.0 s under 300 users", "High"],
      ["NFR-02", "Security", "bcrypt passwords; EMR fields AES-256 at rest", "High"],
      ["NFR-03", "Session control", "Terminals auto-lock after 10 minutes idle", "High"],
      ["NFR-04", "Availability", "≥ 99.5% uptime during OPD hours (07:00–22:00)", "High"],
      ["NFR-05", "Reliability", "ACID billing transactions, nightly backups", "High"],
      ["NFR-06", "Usability", "Register a patient and print a token in ≤ 4 clicks", "Medium"],
      ["NFR-07", "Scalability", "200,000 patient records and 1,000 daily visits", "Medium"],
      ["NFR-08", "Portability", "Responsive on Chrome, Firefox, Edge and clinical tablets", "Low"],
    ];
    const rtm = [
      ["FR-01", "Authentication & RBAC", "UC-01 Login", "TC-01, TC-02"],
      ["FR-02", "Patient registration", "UC-02 Register patient", "TC-03, TC-04, MP-01"],
      ["FR-03, FR-04", "OPD scheduling", "UC-03, UC-04 Book slot", "TC-05, TC-06, BP-1…4"],
      ["FR-05", "Reception queue", "UC-05 Generate token", "MP-02"],
      ["FR-06, FR-07", "Clinical consultation", "UC-06, UC-07 EMR & e-Rx", "TC-07"],
      ["FR-08, FR-09", "Pharmacy management", "UC-09, UC-10 Dispense", "TC-08, TC-09, UT-1, UT-3"],
      ["FR-10", "Billing & payments", "UC-11 Generate bill", "TC-10, UT-2, IT-1, MP-03"],
    ];
    return `<p class="lede">SRS v1.0 (IEEE 830 / ISO/IEC/IEEE 29148): 12 functional and 8 non-functional requirements, each traced to a use case and a test you can run in the <a href="#/tests">Test suite</a>.</p>
      <h3>Functional requirements</h3>${table(["ID", "Feature", "Requirement", "Priority", "Release", "Where in this app"], fr)}
      <h3>Non-functional requirements</h3>${table(["ID", "Category", "Specification", "Priority"], nfr)}
      <h3>Requirements traceability matrix</h3>${table(["Req.", "Module", "Use case", "Verified by"], rtm)}`;
  }

  function uml() {
    const uc = [["UC-01", "Login & authenticate", "All primary actors"], ["UC-02", "Register patient (UHID)", "Patient, Receptionist"], ["UC-03", "Book OPD appointment", "Patient, Receptionist · «include» UC-04"], ["UC-04", "Check doctor slot", "Included"], ["UC-05", "Generate queue token", "Receptionist"], ["UC-06", "Conduct consultation", "Doctor · «include» UC-07"], ["UC-07", "Issue e-Prescription", "Doctor"], ["UC-08", "Order lab test", "Doctor · «extend» UC-06"], ["UC-09", "Dispense medicines", "Pharmacist · «include» UC-10"], ["UC-10", "Update batch inventory", "Included"], ["UC-11", "Generate & pay bill", "Receptionist, Patient, Payment gateway"], ["UC-12", "Apply insurance discount", "«extend» UC-11"], ["UC-13", "Send SMS/email alert", "SMS gateway"], ["UC-14", "Manage rosters & reports", "Administrator"]];
    const classes = [
      ["User «abstract»", "# userId, # name, # email, # phone", "+ login(), + logout()"],
      ["Patient ▷ User", "− uhid, − bloodGroup, − allergies", "+ bookSlot(), + viewEMR()"],
      ["Doctor ▷ User", "− specialization, − licenseNo, − consultationFee", "+ addDiagnosis(), + createRx()"],
      ["Department ◇ Doctor 1..*", "− deptId, − deptName", "+ getDoctors()"],
      ["Appointment", "− apptId, − slotTime, − tokenNo", "+ confirm(), + cancel()"],
      ["Consultation ◆ Prescription 0..1", "− consultId, − vitals, − diagnosis", "+ saveEMR(), + orderLab()"],
      ["Prescription", "− rxId, − medicines, − dispensed", "+ dispense()"],
      ["Bill ◆ BillItem 1..*", "− billId, − totalAmt, − status", "+ payBill()"],
    ];
    const seq = ["DoctorUI → HMSController: fetchPatientEMR(uhid)", "HMSController → EMRDatabase: selectHistory(uhid)", "EMRDatabase ⇢ HMSController: emrHistoryPayload", "DoctorUI → HMSController: saveDiagnosisAndRx()", "HMSController → EMRDatabase: commitEncounter(rxId)", "HMSController → PharmacySvc: dispenseMedicinesAndDeductBatch(rxId)", "PharmacySvc ⇢ HMSController: pharmacyLineItems & total", "HMSController → PaymentGW: initiatePayment(billId, amount)", "alt [approved] authSuccess → updateInvoicePaid() & generateReceipt()", "alt [declined] authFailed → logFailure & promptCounterCashRetry()"];
    return `<p class="lede">The use cases became screens, the classes became the records in <code>js/data.js</code>, and the sequence diagram is the path a visit takes from Consultation through Pharmacy to Billing (try “Simulate a declined gateway payment” for the <code>alt</code> branch).</p>
      <h3>Use cases</h3>${table(["ID", "Use case", "Actors / relationship"], uc)}
      <h3>Classes</h3>${table(["Class", "Attributes", "Operations"], classes)}
      <h3>Sequence: consultation → pharmacy → payment</h3>
      <ol class="seq">${seq.map(s => `<li>${esc(s)}</li>`).join("")}</ol>
      <h3>Activity swimlanes</h3>
      <div class="lanes">
        <div><b>Patient</b><span>Book / arrive at OPD</span><span>Pay & collect receipt</span></div>
        <div><b>Receptionist</b><span>UHID exists? No → create UHID</span><span>Assign OPD token</span></div>
        <div><b>Doctor</b><span>Record vitals, EMR & sign e-Rx</span><span class="fork">fork</span></div>
        <div><b>Pharmacy & billing</b><span>Pack & deduct stock ∥ compute invoice</span><span class="fork">join</span></div>
      </div>`;
  }

  function arch() {
    const dfd = [["1.0 Registration & auth", "Demographics, login", "Session, UHID", "D1 Patient DB"], ["2.0 OPD slot & token", "Specialty, date, check-in", "Confirmed slot, token", "D2 Roster, D3 Appts"], ["3.0 Consultation & e-Rx", "UHID, vitals, diagnosis, drugs", "Updated EMR, signed e-Rx", "D1, D4 EMR/Rx"], ["4.0 Pharmacy dispensing", "Active e-Rx, batch", "Dispensed drugs, expiry alert", "D5 Inventory, D4"], ["5.0 Unified billing", "Fees, drug cost, payment auth", "Invoice, receipt", "D3, D4, D5 → D6 Bills"]];
    const layers = [
      ["1 · Presentation", "Patient portal, Reception desk, Doctor workbench, Pharmacy counter", "js/app.js"],
      ["2 · API & security", "RBAC middleware, request validation", "HMS.canAccess() in js/services.js"],
      ["3 · Business logic", "OPDScheduler, EMR, Pharmacy and Billing services", "js/services.js"],
      ["4 · Data", "Patients, appointments, EMR, inventory, bills", "js/data.js + localStorage"],
    ];
    return `<p class="lede">Level-1 DFD processes and the 4-layer client-server architecture, mapped to the files of this prototype. In production, layers 2–4 run on a server with PostgreSQL; here they run in the browser so the demo needs no setup.</p>
      <h3>Level-1 DFD</h3>${table(["Process", "Input", "Output", "Data stores"], dfd)}
      <h3>4-layer architecture</h3>
      <div class="layers">${layers.map(l => `<div><b>${l[0]}</b><span>${l[1]}</span><code>${l[2]}</code></div>`).join("")}</div>`;
  }

  function metrics() {
    const fp = [["External inputs (EI)", 8, 4, 32], ["External outputs (EO)", 6, 5, 30], ["External inquiries (EQ)", 5, 4, 20], ["Internal logical files (ILF)", 6, 10, 60], ["External interface files (EIF)", 2, 7, 14]];
    return `<div class="metric-row">
        <div><b>0.75</b><span>KLOC per person-month (4.5 KLOC / 6 PM)</span></div>
        <div><b>2.0</b><span>defects per KLOC (9 / 4.5)</span></div>
        <div><b>156</b><span>function points (UFP 156 × CAF 1.00)</span></div>
        <div><b>4</b><span>cyclomatic complexity of book_opd_slot()</span></div>
      </div>
      <h3>Function point analysis</h3>
      ${table(["Parameter", "Count", "Weight", "Total"], [...fp.map(r => r.map(String)), { hl: true, cells: ["<b>Unadjusted FP</b>", "", "", "<b>156</b>"] }])}
      <div class="score-bars">${fp.map(r => `<div class="bar-row"><span>${r[0]}</span><span class="bar"><i style="width:${r[3] / 60 * 100}%"></i></span><b>${r[3]}</b></div>`).join("")}</div>
      <h3>McCabe: V(G) = E − N + 2P = 9 − 7 + 2 = 4</h3>
      <p>The same function is <code>bookSlot()</code> in <code>js/services.js</code>: three predicates (valid UHID, doctor active, slot free) give four basis paths, run as BP-1 to BP-4 in the <a href="#/tests">Test suite</a>.</p>`;
  }

  function risk() {
    const risks = [["R-01", "Unauthorized EMR breach", 3, 5, "bcrypt, AES-256, RBAC, TLS 1.3", "Lock accounts, rotate keys, audit logs"], ["R-02", "Concurrent slot double-booking", 3, 4, "ACID row-level DB locking", "Reassign next open slot at reception"], ["R-03", "Payment/SMS gateway downtime", 3, 4, "API timeouts, retry queues", "Counter cash/UPI fallback"], ["R-04", "Scope creep from departments", 4, 3, "Freeze SRS, change control", "Defer extras to Release 4"], ["R-05", "Server power/hardware failure", 2, 5, "UPS + nightly off-site backups", "Restore on standby in 30 min"], ["R-06", "Low staff adoption", 3, 3, "Wireframe reviews & training", "Desk cheat-sheets & floor support"]];
    const cell = (p, i) => { const here = risks.filter(r => r[2] === p && r[3] === i).map(r => r[0]); const re = p * i; return `<div class="hm ${re >= 15 ? "h" : re >= 8 ? "m" : "l"}">${here.map(h => `<span>${h}</span>`).join("")}<small>${re}</small></div>`; };
    const gantt = [["Planning & SRS", 1, 2], ["Core design", 2, 3], ["Increment 1 (OPD)", 3, 4], ["Increment 2 (EMR)", 5, 8], ["Increment 3 (Billing)", 9, 11], ["UAT & handover", 12, 12]];
    let heat = ""; for (let i = 5; i >= 1; i--) for (let p = 1; p <= 5; p++) heat += cell(p, i);
    return `<p class="lede">Risk exposure RE = probability × impact on a 1–5 scale. R-01 (EMR breach) is the only high risk, so its mitigations went into the core design phase.</p>
      ${table(["ID", "Risk", "P", "I", "RE", "Mitigation", "Contingency"], risks.map(r => ({ cells: [r[0], r[1], r[2], r[3], `<b>${r[2] * r[3]}</b>`, r[4], r[5]] })))}
      <div class="grid-2">
        <div><h3>Probability × impact</h3><div class="heat">${heat}</div><p class="axis">Probability → · Impact ↑</p></div>
        <div><h3>12-week incremental plan</h3>
          <div class="gantt">${gantt.map(g => `<div class="g-row"><span>${g[0]}</span><div class="g-track"><i style="grid-column:${g[1]} / ${g[2] + 1}"></i></div></div>`).join("")}
          <div class="g-row"><span></span><div class="g-track ticks">${Array.from({ length: 12 }, (_, i) => `<small>${i + 1}</small>`).join("")}</div></div></div>
          <p class="muted">Weeks 1–12. Release 1 after week 4, release 2 after week 8, full HMS after week 12.</p>
        </div>
      </div>`;
  }

  function git() {
    return `<p class="lede">This project's own repository follows the Experiment 12 workflow: an initial commit on <code>main</code>, each increment on a feature branch, merged back once its tests pass.</p>
      <pre class="term">$ git init
$ git add .
$ git commit -m "Initial commit: HMS pharmacy and billing modules"
$ git checkout -b feature/opd-booking
$ git commit -m "Feat: Add 15-min OPD slot locking and token generator"
$ git checkout main &amp;&amp; git merge feature/opd-booking
$ git log --oneline --graph
$ git push -u origin main</pre>
      ${table(["Command", "Purpose"], [["git init / clone", "Create a new repository or copy an existing one"], ["git status / add", "Inspect changes and stage them"], ["git commit -m", "Record staged changes in history"], ["git checkout -b / merge", "Develop on a feature branch, integrate into main"], ["git log --oneline --graph", "View history and branch pointers"], ["git remote add / push / pull", "Sync with GitHub"]])}`;
  }

  function mini() {
    return `<p class="lede">The Experiment 14 mini project automates four requirements end to end: register (FR-02), book a 15-minute slot (FR-04), and dispense + bill (FR-08, FR-10). The Python prototype and its <code>unittest</code> suite are in the <code>python/</code> folder; this web app is the same design with a user interface.</p>
      <h3>3NF schema</h3>
      ${table(["Table", "Primary key", "Attributes and foreign keys"], [["patients", "uhid", "full_name, age, blood_group, phone (unique)"], ["appointments", "appt_id", "uhid (FK), doctor_id (FK), slot_time, token_no, status"], ["prescriptions", "rx_id", "appt_id (FK), diagnosis, drug_name, qty, dispensed"], ["bills", "bill_id", "uhid (FK), consult_fee, med_cost, total_amt, paid_status"]])}
      <h3>Try the walkthrough</h3>
      <ol class="walk">
        <li>Sign in as <b>Meera Joshi</b> (receptionist), register a patient, book a slot and check them in.</li>
        <li>Sign in as <b>Dr. Ananya Sharma</b>, open the token from the queue, record vitals and prescribe Amlodipine 5mg 1-0-0 for 30 days.</li>
        <li>Sign in as <b>Arjun Patel</b> (pharmacist), fetch by UHID and dispense: stock drops by 30 and an invoice of ₹680.00 is raised.</li>
        <li>Collect payment in Billing, then open the <a href="#/tests">Test suite</a> to see the same rules verified automatically.</li>
      </ol>
      <pre class="term">$ python python/hms_miniproject.py
UHID: HMS-2026-1001 | Token: 1 | Bill: Rs. 680.0
$ python -m unittest python/test_hms.py -v
Ran 4 tests ... OK</pre>`;
  }

  const RENDER = { sdlc, req, uml, arch, metrics, risk, git, mini };

  function view() {
    const ui = window.HMSApp.ui;
    const tab = TABS.find(t => t.id === ui.projectTab) || TABS[0];
    return `<header class="page-head"><h1>Project file</h1><p>Software Engineering Lab (CCS-351 / CAI 351) · case study: Hospital Management System. Experiments 1–14 in brief, linked to the screens that implement them.</p></header>
      <div class="tabs" role="tablist" aria-label="Experiments">${TABS.map(t => `<button role="tab" aria-selected="${t.id === tab.id}" class="${t.id === tab.id ? "on" : ""}" data-action="projectTab" data-tab="${t.id}">${t.label}<small>${t.exp}</small></button>`).join("")}</div>
      <section class="panel project" role="tabpanel" aria-label="${esc(tab.label)}">${RENDER[tab.id]()}</section>`;
  }

  window.HMSProject = { view };
})();
