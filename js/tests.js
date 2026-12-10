/* In-browser test suite: the Experiment 9 black-box cases (TC-01..TC-10),
   the Experiment 10 unit + integration tests, the Experiment 11 basis paths
   and the Experiment 14 mini-project checks. Each runs on a fresh seeded sandbox. */
(function (global) {
  "use strict";
  const H = global.HMS;

  function sandbox() {
    const s = global.HMSData.seed();
    // Experiment 10 fixture: Amlodipine batch starts at 100 units, ₹6.00 each.
    s.inventory["Amlodipine 5mg"].stock = 100;
    return s;
  }
  function expectThrow(fn, msg) {
    try { fn(); } catch (e) {
      if (msg && !String(e.message).includes(msg)) throw new Error(`Threw "${e.message}", expected "${msg}"`);
      return e.message;
    }
    throw new Error("Expected an error, but the call succeeded");
  }
  function eq(actual, expected, what) {
    if (actual !== expected) throw new Error(`${what}: expected ${expected}, got ${actual}`);
  }
  function walkIn(s) {
    const uhid = H.registerPatient(s, { name: "Rohan Verma", age: 34, gender: "M", phone: "9876500001" });
    return uhid;
  }

  const CASES = [
    // ---------- Experiment 9: black-box test cases ----------
    { id: "TC-01", group: "Black-box", req: "FR-01", module: "Auth", technique: "Equivalence partitioning",
      scenario: "Doctor signs in and opens the OPD workbench",
      expected: "Access granted to the doctor workbench",
      run() { eq(H.canAccess("doctor", "doctor"), true, "doctor → /doctor"); return "Access granted"; } },
    { id: "TC-02", group: "Black-box", req: "FR-01", module: "Auth", technique: "Equivalence partitioning",
      scenario: "Patient opens the restricted admin tariffs page",
      expected: "403 Forbidden: access denied",
      run() { eq(H.canAccess("patient", "admin"), false, "patient → /admin"); return "403 Forbidden"; } },
    { id: "TC-03", group: "Black-box", req: "FR-02", module: "Registration", technique: "Boundary value (10 digits)",
      scenario: "Register Rohan Verma, 34, phone 9876543210 (fresh record)",
      expected: "Unique UHID generated and saved",
      run() {
        const s = sandbox(); delete s.patients["HMS-2026-1042"];
        const u = H.registerPatient(s, { name: "Rohan Verma", age: 34, phone: "9876543210" });
        eq(/^HMS-2026-\d{4}$/.test(u), true, "UHID format");
        eq(Object.values(s.patients).filter(p => p.uhid === u).length, 1, "UHID uniqueness");
        return `UHID ${u}`;
      } },
    { id: "TC-04", group: "Black-box", req: "FR-02", module: "Registration", technique: "Boundary value (9 digits)",
      scenario: "Register a patient with a 9-digit phone number",
      expected: 'Rejected: "Enter 10-digit mobile number."',
      run() { const s = sandbox(); return expectThrow(() => H.registerPatient(s, { name: "Test", age: 30, phone: "987654321" }), "10-digit"); } },
    { id: "TC-05", group: "Black-box", req: "FR-04", module: "OPD", technique: "State check",
      scenario: "Book the open 10:15 AM slot with Dr. Ananya Sharma",
      expected: "Slot locked as BOOKED, appointment ID and SMS created",
      run() {
        const s = sandbox(); const u = walkIn(s);
        const a = H.bookSlot(s, { uhid: u, doctorId: "DOC-109", date: s.today, slot: "10:15 AM" });
        eq(a.status, "BOOKED", "status"); eq(s.log[0].kind, "sms", "SMS log");
        return `${a.id} BOOKED, SMS queued`;
      } },
    { id: "TC-06", group: "Black-box", req: "FR-04", module: "OPD", technique: "Concurrency check",
      scenario: "Second booking for the already-booked 10:15 AM slot",
      expected: "Booking rejected with a conflict message",
      run() {
        const s = sandbox(); const u = walkIn(s);
        H.bookSlot(s, { uhid: u, doctorId: "DOC-109", date: s.today, slot: "10:15 AM" });
        return expectThrow(() => H.bookSlot(s, { uhid: "HMS-2026-1043", doctorId: "DOC-109", date: s.today, slot: "10:15 AM" }), "already booked");
      } },
    { id: "TC-07", group: "Black-box", req: "FR-06", module: "EMR", technique: "Positive workflow",
      scenario: "Doctor saves vitals BP 128/82 and e-Rx for Amlodipine",
      expected: "EMR committed, e-Rx status PENDING_DISPENSE",
      run() {
        const s = sandbox();
        const { rx } = H.saveConsultation(s, { apptId: "APT-8891", vitals: { bp: "128/82" }, diagnosis: "Hypertension", items: [{ drug: "Amlodipine 5mg", qty: 30 }] });
        eq(rx.status, "PENDING_DISPENSE", "rx status");
        return `${rx.id} PENDING_DISPENSE`;
      } },
    { id: "TC-08", group: "Black-box", req: "FR-08", module: "Pharmacy", technique: "Boundary value (valid)",
      scenario: "Dispense 30 tabs from batch B-88 (stock 100)",
      expected: "Stock becomes 70, ₹180 added to the invoice",
      run() {
        const s = sandbox(); const cost = H.deductStock(s, "Amlodipine 5mg", 30);
        eq(s.inventory["Amlodipine 5mg"].stock, 70, "stock"); eq(cost, 180, "cost");
        return "Stock 70, cost ₹180.00";
      } },
    { id: "TC-09", group: "Black-box", req: "FR-09", module: "Pharmacy", technique: "Boundary value (qty > stock)",
      scenario: "Dispense 15 tabs when the batch has 10",
      expected: 'Blocked: "Insufficient batch stock"',
      run() { const s = sandbox(); s.inventory["Amlodipine 5mg"].stock = 10; return expectThrow(() => H.deductStock(s, "Amlodipine 5mg", 15), "Insufficient"); } },
    { id: "TC-10", group: "Black-box", req: "FR-10", module: "Billing", technique: "Positive workflow",
      scenario: "Bill: consultation ₹500 + medicine ₹180, 0% discount, paid by UPI",
      expected: "Total ₹680.00, paid receipt",
      run() {
        const s = sandbox();
        const { rx } = H.saveConsultation(s, { apptId: "APT-8891", vitals: {}, diagnosis: "Hypertension", items: [{ drug: "Amlodipine 5mg", qty: 30 }] });
        const b = H.dispensePrescription(s, rx.id); H.payBill(s, b.id, { mode: "UPI" });
        eq(b.total, 680, "total"); eq(b.status, "PAID", "status");
        return `₹${b.total.toFixed(2)} PAID`;
      } },

    // ---------- Experiment 10: unit + integration ----------
    { id: "UT-1", group: "Unit", req: "FR-08", module: "PharmacyService", technique: "test_unit_deduct_stock",
      scenario: "deduct_stock('Amlodipine 5mg', 30)", expected: "Returns 180.0; stock 100 → 70",
      run() { const s = sandbox(); eq(H.deductStock(s, "Amlodipine 5mg", 30), 180, "cost"); eq(s.inventory["Amlodipine 5mg"].stock, 70, "stock"); return "180.0, stock 70"; } },
    { id: "UT-2", group: "Unit", req: "FR-10", module: "BillingService", technique: "test_unit_billing_discount",
      scenario: "calculate_total(500, 180, 10)", expected: "612.0",
      run() { eq(H.calculateTotal(500, 180, 10), 612, "total"); return "612.0"; } },
    { id: "UT-3", group: "Unit", req: "FR-09", module: "PharmacyService", technique: "test_unit_stock_underflow",
      scenario: "deduct_stock('Amlodipine 5mg', 150)", expected: "Raises an error",
      run() { const s = sandbox(); return expectThrow(() => H.deductStock(s, "Amlodipine 5mg", 150)); } },
    { id: "IT-1", group: "Integration", req: "FR-08, FR-10", module: "Pharmacy → Billing", technique: "test_integration_checkout",
      scenario: "checkout_patient: 30 tabs + ₹500 fee", expected: "final bill 680.0 and stock 70",
      run() {
        const s = sandbox();
        const { rx } = H.saveConsultation(s, { apptId: "APT-8891", vitals: {}, diagnosis: "Hypertension", items: [{ drug: "Amlodipine 5mg", qty: 30 }] });
        const b = H.dispensePrescription(s, rx.id);
        eq(b.total, 680, "final bill"); eq(s.inventory["Amlodipine 5mg"].stock, 70, "stock");
        return "680.0, stock 70";
      } },

    // ---------- Experiment 11: basis paths of book_opd_slot(), V(G) = 4 ----------
    { id: "BP-1", group: "Basis path", req: "FR-04", module: "book_opd_slot()", technique: "Path 1-2-6-7",
      scenario: "valid_uhid = False", expected: "Invalid UHID",
      run() { const s = sandbox(); return expectThrow(() => H.bookSlot(s, { uhid: "HMS-0000", doctorId: "DOC-109", date: s.today, slot: "11:00 AM" }), "Invalid UHID"); } },
    { id: "BP-2", group: "Basis path", req: "FR-04", module: "book_opd_slot()", technique: "Path 1-2-3-6-7",
      scenario: "doctor_active = False", expected: "Doctor unavailable",
      run() { const s = sandbox(); return expectThrow(() => H.bookSlot(s, { uhid: "HMS-2026-1042", doctorId: "DOC-133", date: s.today, slot: "11:00 AM" }), "Doctor unavailable"); } },
    { id: "BP-3", group: "Basis path", req: "FR-04", module: "book_opd_slot()", technique: "Path 1-2-3-4-6-7",
      scenario: "slot_free = False", expected: "Slot already booked",
      run() { const s = sandbox(); return expectThrow(() => H.bookSlot(s, { uhid: "HMS-2026-1043", doctorId: "DOC-109", date: s.today, slot: "10:00 AM" }), "already booked"); } },
    { id: "BP-4", group: "Basis path", req: "FR-04", module: "book_opd_slot()", technique: "Path 1-2-3-4-5-7",
      scenario: "All predicates true", expected: "Slot locked, appointment created",
      run() { const s = sandbox(); const a = H.bookSlot(s, { uhid: "HMS-2026-1043", doctorId: "DOC-109", date: s.today, slot: "12:00 PM" }); return `${a.id} BOOKED`; } },

    // ---------- Experiment 14: mini project ----------
    { id: "MP-01", group: "Mini project", req: "FR-02", module: "register_patient()", technique: "Workflow",
      scenario: "Register a new patient", expected: "Next UHID in sequence",
      run() { const s = sandbox(); const u = H.registerPatient(s, { name: "Aditi Rao", age: 29, phone: "9000000001" }); eq(u, "HMS-2026-1046", "UHID"); return u; } },
    { id: "MP-02", group: "Mini project", req: "FR-04, FR-05", module: "book_opd()", technique: "Workflow",
      scenario: "Book, check in, then double-book", expected: "Token issued; duplicate booking rejected",
      run() {
        const s = sandbox(); const u = walkIn(s);
        const a = H.bookSlot(s, { uhid: u, doctorId: "DOC-121", date: s.today, slot: "10:00 AM" });
        H.checkIn(s, a.id);
        expectThrow(() => H.bookSlot(s, { uhid: u, doctorId: "DOC-121", date: s.today, slot: "10:00 AM" }), "already booked");
        return `Token ${a.token}; duplicate rejected`;
      } },
    { id: "MP-03", group: "Mini project", req: "FR-08, FR-10", module: "dispense_and_bill()", technique: "Workflow",
      scenario: "Dispense 30 Amlodipine and bill", expected: "Stock 70, bill ₹680.00",
      run() {
        const s = sandbox();
        const { rx } = H.saveConsultation(s, { apptId: "APT-8891", vitals: {}, diagnosis: "Hypertension", items: [{ drug: "Amlodipine 5mg", qty: 30 }] });
        const b = H.dispensePrescription(s, rx.id);
        return `Stock ${s.inventory["Amlodipine 5mg"].stock}, bill ₹${b.total.toFixed(2)}`;
      } },
  ];

  function runAll() {
    return CASES.map(c => {
      const t0 = performance.now();
      try {
        const actual = c.run();
        return { ...c, pass: true, actual, ms: performance.now() - t0 };
      } catch (e) {
        return { ...c, pass: false, actual: e.message, ms: performance.now() - t0 };
      }
    });
  }

  global.HMSTests = { CASES, runAll };
})(window);
