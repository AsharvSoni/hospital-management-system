/* In-browser test suite: Experiment 9 black-box cases, Experiment 10 unit + integration tests,
   Experiment 11 basis paths, Experiment 14 mini-project checks, plus cases for the extended features.
   Each case runs on a fresh seeded sandbox. */
(function (global) {
  "use strict";
  const H = global.HMS, C = global.HMSCore;

  function sandbox() { return global.HMSData.seed(); }
  function expectThrow(fn, msg) {
    try { fn(); } catch (e) {
      if (msg && !String(e.message).includes(msg)) throw new Error(`Threw "${e.message}", expected "${msg}"`);
      return e.message;
    }
    throw new Error("Expected an error, but the call succeeded");
  }
  function eq(actual, expected, what) { if (actual !== expected) throw new Error(`${what}: expected ${expected}, got ${actual}`); }
  function walkIn(s) { return H.registerPatient(s, { name: "Rohan Verma", age: 34, gender: "M", phone: "9876500001" }); }
  const consultAmlodipine = s => H.saveConsultation(s, { apptId: "APT-8891", vitals: { bp: "128/82" }, diagnosis: "Hypertension", items: [{ drug: "Amlodipine 5mg", qty: 30 }] });

  const CASES = [
    // ---------- Experiment 9 ----------
    { id: "TC-01", group: "Black-box (Exp 9)", req: "FR-01", module: "Auth", technique: "Equivalence partitioning",
      scenario: "Valid doctor login doc109@hms.org with the right password", expected: "Signed in as doctor; consultation screen allowed",
      run() { const s = sandbox(); const u = H.authenticate(s, "doc109@hms.org", global.HMSData.DEMO_PASSWORD); eq(u.role, "doctor", "role"); eq(H.canAccess(u.role, "doctor"), true, "route"); return "Session created for Dr. Ananya Sharma"; } },
    { id: "TC-02", group: "Black-box (Exp 9)", req: "FR-01", module: "Auth", technique: "Equivalence partitioning",
      scenario: "Patient opens /admin; receptionist opens medical records", expected: "403 Forbidden for both",
      run() { eq(H.canAccess("patient", "admin"), false, "patient → admin"); eq(H.canAccess("receptionist", "records"), false, "reception → records"); return "403 Forbidden (×2)"; } },
    { id: "TC-03", group: "Black-box (Exp 9)", req: "FR-02", module: "Registration", technique: "Boundary value: 10 digits",
      scenario: "Register Rohan Verma, 34, phone 9876543210 (fresh record)", expected: "Unique UHID generated and saved",
      run() { const s = sandbox(); delete s.patients["HMS-2026-1042"]; const u = H.registerPatient(s, { name: "Rohan Verma", age: 34, phone: "9876543210" });
        eq(/^HMS-2026-\d{4}$/.test(u), true, "UHID format"); return `UHID ${u}`; } },
    { id: "TC-04", group: "Black-box (Exp 9)", req: "FR-02", module: "Registration", technique: "Boundary value: 9 digits",
      scenario: "Register a patient with a 9-digit phone", expected: 'Rejected: "Enter 10-digit mobile number."',
      run() { const s = sandbox(); return expectThrow(() => H.registerPatient(s, { name: "Test", age: 30, phone: "987654321" }), "10-digit"); } },
    { id: "TC-05", group: "Black-box (Exp 9)", req: "FR-04", module: "OPD", technique: "State check",
      scenario: "Book the open 10:15 AM slot with Dr. Ananya Sharma", expected: "Slot BOOKED, appointment ID and SMS created",
      run() { const s = sandbox(); const u = walkIn(s); const a = H.bookSlot(s, { uhid: u, doctorId: "DOC-109", date: s.today, slot: "10:15 AM" });
        eq(a.status, "BOOKED", "status"); eq(s.notifications.some(n => n.uhid === u && n.status === "SENT"), true, "SMS"); return `${a.id} BOOKED, SMS sent`; } },
    { id: "TC-06", group: "Black-box (Exp 9)", req: "FR-04", module: "OPD", technique: "Concurrency check",
      scenario: "Second booking for the already-booked 10:15 AM slot", expected: "Rejected with a conflict message",
      run() { const s = sandbox(); const u = walkIn(s); H.bookSlot(s, { uhid: u, doctorId: "DOC-109", date: s.today, slot: "10:15 AM" });
        return expectThrow(() => H.bookSlot(s, { uhid: "HMS-2026-1043", doctorId: "DOC-109", date: s.today, slot: "10:15 AM" }), "already booked"); } },
    { id: "TC-07", group: "Black-box (Exp 9)", req: "FR-06, FR-07", module: "EMR", technique: "Positive workflow",
      scenario: "Doctor saves BP 128/82 and an e-Rx for Amlodipine", expected: "EMR committed, e-Rx PENDING_DISPENSE",
      run() { const s = sandbox(); const { rx } = consultAmlodipine(s); eq(rx.status, "PENDING_DISPENSE", "rx"); return `${rx.id} PENDING_DISPENSE`; } },
    { id: "TC-08", group: "Black-box (Exp 9)", req: "FR-08", module: "Pharmacy", technique: "Boundary value: valid",
      scenario: "Dispense 30 tabs from batch B-88 (stock 100)", expected: "Stock 70; ₹180 cost",
      run() { const s = sandbox(); const c = H.deductStock(s, "Amlodipine 5mg", 30); eq(s.inventory["Amlodipine 5mg"].stock, 70, "stock"); eq(c, 180, "cost"); return "Stock 70, ₹180.00"; } },
    { id: "TC-09", group: "Black-box (Exp 9)", req: "FR-09", module: "Pharmacy", technique: "Boundary value: qty > stock",
      scenario: "Dispense 15 tabs when the batch has 10", expected: 'Blocked: "Insufficient batch stock"',
      run() { const s = sandbox(); s.inventory["Amlodipine 5mg"].stock = 10; return expectThrow(() => H.deductStock(s, "Amlodipine 5mg", 15), "Insufficient"); } },
    { id: "TC-10", group: "Black-box (Exp 9)", req: "FR-10", module: "Billing", technique: "Positive workflow",
      scenario: "Consult ₹500 + medicine ₹180, 0% discount, UPI", expected: "Total ₹680.00, PAID",
      run() { const s = sandbox(); const { rx } = consultAmlodipine(s); const b = H.dispensePrescription(s, rx.id); H.payBill(s, b.id, { mode: "UPI" });
        eq(b.total, 680, "total"); eq(b.status, "PAID", "status"); return `₹${b.total.toFixed(2)} PAID`; } },

    // ---------- Extended features ----------
    { id: "TC-11", group: "Extended features", req: "NFR-02", module: "Auth", technique: "Security check",
      scenario: "Inspect stored accounts; hash a known test vector", expected: "No plaintext passwords; SHA-256('abc') correct",
      run() { const s = sandbox(); eq(s.users.every(u => !("password" in u) && u.hash.length === 64), true, "hash only");
        eq(C.sha256("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", "vector"); return "Hashes only, vector OK"; } },
    { id: "TC-12", group: "Extended features", req: "FR-01 · R-01", module: "Auth", technique: "Boundary value: 3 attempts",
      scenario: "Three wrong passwords, then the right one", expected: "Locked; correct password refused while locked",
      run() { const s = sandbox(); for (let i = 0; i < 3; i++) { try { H.authenticate(s, "admin@hms.org", "wrong"); } catch (e) { /* expected */ } }
        return expectThrow(() => H.authenticate(s, "admin@hms.org", global.HMSData.DEMO_PASSWORD), "locked"); } },
    { id: "TC-13", group: "Extended features", req: "FR-03 · UC-03 alt 2a", module: "OPD", technique: "Alternate flow",
      scenario: "Fill every slot today, ask for the next one", expected: "Suggests a later date",
      run() { const s = sandbox(); const u = walkIn(s);
        global.HMSData.SLOTS.forEach(sl => { if (H.isSlotFree(s, "DOC-109", s.today, sl)) H.bookSlot(s, { uhid: u, doctorId: "DOC-109", date: s.today, slot: sl }); });
        const n = H.nextAvailable(s, "DOC-109", s.today); if (!n || n.date <= s.today) throw new Error("No later slot suggested"); return `${n.date} ${n.slot}`; } },
    { id: "TC-14", group: "Extended features", req: "FR-11", module: "Notifications", technique: "Positive workflow",
      scenario: "Book a slot; check scheduled reminder", expected: "Reminder SCHEDULED 2 h before the slot",
      run() { const s = sandbox(); const u = walkIn(s); H.bookSlot(s, { uhid: u, doctorId: "DOC-109", date: s.today, slot: "12:00 PM" });
        const r = s.notifications.find(n => n.uhid === u && n.status === "SCHEDULED"); eq(new Date(r.sendAt).getHours(), 10, "send hour"); return "Reminder at 10:00 AM"; } },
    { id: "TC-15", group: "Extended features", req: "UC-08 · FR-10", module: "Lab", technique: "Positive workflow",
      scenario: "Consultation with an ECG and no medicines", expected: "Invoice ₹500 + ₹300 = ₹800 raised at once",
      run() { const s = sandbox(); const r = H.saveConsultation(s, { apptId: "APT-8891", vitals: {}, diagnosis: "Palpitations", labs: ["ECG"], items: [] });
        eq(r.bill.total, 800, "total"); return `${r.bill.id} ₹800.00`; } },
    { id: "TC-16", group: "Extended features", req: "FR-01", module: "API gateway", technique: "Equivalence partitioning",
      scenario: "Pharmacist calls registerPatient through the gateway", expected: "403 at the API layer",
      run() { const s = sandbox(); const ph = s.users.find(u => u.role === "pharmacist");
        return expectThrow(() => C.gateway(ph, "registerPatient", () => H.registerPatient(s, { name: "X", age: 1, phone: "9000000009" })), "403"); } },
    { id: "TC-17", group: "Extended features", req: "NFR-01", module: "OPD", technique: "Performance",
      scenario: "Book 100 slots across 9 days and time it", expected: "Average well under 2,000 ms",
      run() { const s = sandbox(); const u = walkIn(s); const t0 = performance.now(); let n = 0;
        for (let d = 1; d <= 9 && n < 100; d++) { const date = global.HMSData.isoDate(d); for (const sl of global.HMSData.SLOTS) { if (n >= 100) break; H.bookSlot(s, { uhid: u, doctorId: "DOC-109", date, slot: sl }); n++; } }
        const avg = (performance.now() - t0) / n; if (avg > 2000) throw new Error(`avg ${avg} ms`); return `${n} bookings, avg ${avg.toFixed(3)} ms`; } },
    { id: "TC-18", group: "Extended features", req: "NFR-05", module: "Pharmacy", technique: "Atomicity",
      scenario: "e-Rx with one line in stock and one short", expected: "Nothing deducted at all",
      run() { const s = sandbox(); const r = H.saveConsultation(s, { apptId: "APT-8891", vitals: {}, diagnosis: "Test", items: [{ drug: "Amlodipine 5mg", qty: 30 }, { drug: "Cetirizine 10mg", qty: 20 }] });
        expectThrow(() => H.dispensePrescription(s, r.rx.id), "Insufficient"); eq(s.inventory["Amlodipine 5mg"].stock, 100, "Amlodipine untouched"); return "Rolled back: stock still 100"; } },

    { id: "TC-19", group: "Extended features", req: "FR-12", module: "Administration", technique: "State check",
      scenario: "Admin raises Dr. Sharma's fee to ₹550, then marks her on leave", expected: "New fee on the invoice; booking blocked while on leave",
      run() { const s = sandbox(); H.updateDoctor(s, "DOC-109", { fee: 550 }); const r = H.saveConsultation(s, { apptId: "APT-8891", vitals: {}, diagnosis: "Review", items: [] });
        eq(r.bill.total, 550, "fee"); H.updateDoctor(s, "DOC-109", { active: false });
        expectThrow(() => H.bookSlot(s, { uhid: "HMS-2026-1043", doctorId: "DOC-109", date: s.today, slot: "12:00 PM" }), "unavailable"); return "₹550 billed; booking blocked"; } },

    // ---------- Experiment 10 ----------
    { id: "UT-1", group: "Unit & integration (Exp 10)", req: "FR-08", module: "PharmacyService", technique: "test_unit_deduct_stock",
      scenario: "deduct_stock('Amlodipine 5mg', 30)", expected: "180.0; stock 100 → 70",
      run() { const s = sandbox(); eq(H.deductStock(s, "Amlodipine 5mg", 30), 180, "cost"); eq(s.inventory["Amlodipine 5mg"].stock, 70, "stock"); return "180.0, stock 70"; } },
    { id: "UT-2", group: "Unit & integration (Exp 10)", req: "FR-10", module: "BillingService", technique: "test_unit_billing_discount",
      scenario: "calculate_total(500, 180, 10)", expected: "612.0",
      run() { eq(H.calculateTotal(500, 180, 10), 612, "total"); return "612.0"; } },
    { id: "UT-3", group: "Unit & integration (Exp 10)", req: "FR-09", module: "PharmacyService", technique: "test_unit_stock_underflow",
      scenario: "deduct_stock('Amlodipine 5mg', 150)", expected: "Raises an error",
      run() { const s = sandbox(); return expectThrow(() => H.deductStock(s, "Amlodipine 5mg", 150)); } },
    { id: "IT-1", group: "Unit & integration (Exp 10)", req: "FR-08, FR-10", module: "Pharmacy → Billing", technique: "test_integration_checkout",
      scenario: "checkout: 30 tabs + ₹500 fee", expected: "final bill 680.0 and stock 70",
      run() { const s = sandbox(); const { rx } = consultAmlodipine(s); const b = H.dispensePrescription(s, rx.id);
        eq(b.total, 680, "bill"); eq(s.inventory["Amlodipine 5mg"].stock, 70, "stock"); return "680.0, stock 70"; } },

    // ---------- Experiment 11 ----------
    { id: "BP-1", group: "Basis paths (Exp 11)", req: "FR-04", module: "bookSlot()", technique: "Path 1-2-6-7",
      scenario: "valid_uhid = false", expected: "Invalid UHID",
      run() { const s = sandbox(); return expectThrow(() => H.bookSlot(s, { uhid: "HMS-0000", doctorId: "DOC-109", date: s.today, slot: "11:00 AM" }), "Invalid UHID"); } },
    { id: "BP-2", group: "Basis paths (Exp 11)", req: "FR-04", module: "bookSlot()", technique: "Path 1-2-3-6-7",
      scenario: "doctor_active = false (Dr. Sana Sheikh on leave)", expected: "Doctor unavailable",
      run() { const s = sandbox(); return expectThrow(() => H.bookSlot(s, { uhid: "HMS-2026-1042", doctorId: "DOC-133", date: s.today, slot: "11:00 AM" }), "Doctor unavailable"); } },
    { id: "BP-3", group: "Basis paths (Exp 11)", req: "FR-04", module: "bookSlot()", technique: "Path 1-2-3-4-6-7",
      scenario: "slot_free = false", expected: "Slot already booked",
      run() { const s = sandbox(); return expectThrow(() => H.bookSlot(s, { uhid: "HMS-2026-1043", doctorId: "DOC-109", date: s.today, slot: "10:00 AM" }), "already booked"); } },
    { id: "BP-4", group: "Basis paths (Exp 11)", req: "FR-04", module: "bookSlot()", technique: "Path 1-2-3-4-5-7",
      scenario: "All predicates true", expected: "Slot locked, appointment created",
      run() { const s = sandbox(); const a = H.bookSlot(s, { uhid: "HMS-2026-1043", doctorId: "DOC-109", date: s.today, slot: "12:00 PM" }); return `${a.id} BOOKED`; } },

    // ---------- Experiment 14 ----------
    { id: "MP-01", group: "Mini project (Exp 14)", req: "FR-02", module: "registerPatient()", technique: "Workflow",
      scenario: "Register a new patient", expected: "Next UHID in sequence",
      run() { const s = sandbox(); const u = H.registerPatient(s, { name: "Aditi Rao", age: 29, phone: "9000000001" }); eq(u, "HMS-2026-1046", "UHID"); return u; } },
    { id: "MP-02", group: "Mini project (Exp 14)", req: "FR-04, FR-05", module: "bookSlot() + checkIn()", technique: "Workflow",
      scenario: "Book, check in, then double-book", expected: "Token issued; duplicate rejected",
      run() { const s = sandbox(); const u = walkIn(s); const a = H.bookSlot(s, { uhid: u, doctorId: "DOC-114", date: s.today, slot: "10:45 AM" });
        H.checkIn(s, a.id); expectThrow(() => H.bookSlot(s, { uhid: u, doctorId: "DOC-114", date: s.today, slot: "10:45 AM" }), "already booked");
        return `Token ${a.token}; duplicate rejected`; } },
    { id: "MP-03", group: "Mini project (Exp 14)", req: "FR-08, FR-10", module: "dispensePrescription()", technique: "Workflow",
      scenario: "Dispense 30 Amlodipine and bill", expected: "Stock 70, bill ₹680.00",
      run() { const s = sandbox(); const { rx } = consultAmlodipine(s); const b = H.dispensePrescription(s, rx.id);
        return `Stock ${s.inventory["Amlodipine 5mg"].stock}, bill ₹${b.total.toFixed(2)}`; } },
  ];

  function run(ids) {
    const list = ids ? CASES.filter(c => ids.includes(c.id)) : CASES;
    const saved = C.Trace.current; C.Trace.current = null;
    const out = list.map(c => {
      const t0 = performance.now();
      try { return { ...c, pass: true, actual: c.run(), ms: performance.now() - t0 }; }
      catch (e) { return { ...c, pass: false, actual: e.message, ms: performance.now() - t0 }; }
    });
    C.Trace.current = saved;
    return out;
  }

  global.HMSTests = { CASES, run, runAll: () => run() };
})(window);
