/* Business-logic layer (Layer 3 of the 4-layer architecture, Experiment 8).
   Pure functions over a state object, so the test suite can run them on a sandbox copy. */
(function (global) {
  "use strict";

  class HMSError extends Error {}

  const ROLE_ACCESS = {
    admin: ["dashboard", "reception", "doctor", "pharmacy", "billing", "admin"],
    receptionist: ["dashboard", "reception", "billing"],
    doctor: ["dashboard", "doctor"],
    pharmacist: ["dashboard", "pharmacy", "billing"],
    patient: ["portal"],
  };
  const PUBLIC_ROUTES = ["tests", "project"];

  /* FR-01 · RBAC check */
  function canAccess(role, route) {
    if (PUBLIC_ROUTES.includes(route)) return true;
    return (ROLE_ACCESS[role] || []).includes(route);
  }

  function nextId(s, prefix) {
    s.idCounter += 1;
    return `${prefix}-${s.idCounter}`;
  }

  function addLog(s, kind, text) {
    s.log.unshift({ at: Date.now(), kind, text });
    s.log = s.log.slice(0, 60);
  }

  function maskPhone(p) { return `${p.slice(0, 2)}xxxx${p.slice(-4)}`; }

  /* FR-02 · register a patient and issue a unique UHID */
  function registerPatient(s, { name, age, gender, phone, bloodGroup, allergies }) {
    name = (name || "").trim();
    phone = (phone || "").trim();
    if (!name) throw new HMSError("Enter the patient's full name.");
    if (!/^\d+$/.test(phone) || phone.length !== 10) throw new HMSError("Enter 10-digit mobile number.");
    const ageNum = Number(age);
    if (!Number.isInteger(ageNum) || ageNum < 0 || ageNum > 120) throw new HMSError("Enter an age between 0 and 120.");
    if (Object.values(s.patients).some(p => p.phone === phone)) throw new HMSError("A patient with this mobile number is already registered.");
    const uhid = `HMS-2026-${s.uhidCounter}`;
    s.uhidCounter += 1;
    s.patients[uhid] = { uhid, name, age: ageNum, gender: gender || "—", phone, bloodGroup: bloodGroup || "—", allergies: (allergies || "").trim() || "None", registered: s.today };
    addLog(s, "audit", `Registered ${name}, UHID ${uhid}.`);
    return uhid;
  }

  function doctor(s, id) { return s.doctors.find(d => d.id === id); }
  function dept(s, id) { return s.departments.find(d => d.id === id); }

  /* UC-04 · check doctor slot */
  function isSlotFree(s, doctorId, date, slot) {
    return !s.appointments.some(a => a.doctorId === doctorId && a.date === date && a.slot === slot && a.status !== "CANCELLED");
  }

  /* FR-03/FR-04 · book_opd_slot(): V(G) = 4 (three predicates, Experiment 11) */
  function bookSlot(s, { uhid, doctorId, date, slot }) {
    if (!s.patients[uhid]) throw new HMSError("Invalid UHID");                 // P1
    const doc = doctor(s, doctorId);
    if (!doc || !doc.active) throw new HMSError("Doctor unavailable");          // P2
    if (!isSlotFree(s, doctorId, date, slot)) throw new HMSError("Slot already booked"); // P3
    const appt = { id: nextId(s, "APT"), uhid, doctorId, date, slot, token: null, status: "BOOKED" };
    s.appointments.push(appt);
    const p = s.patients[uhid];
    addLog(s, "sms", `SMS to ${maskPhone(p.phone)}: OPD booked with ${doc.name}, ${slot} on ${date}.`);
    return appt;
  }

  function cancelAppointment(s, apptId) {
    const a = s.appointments.find(x => x.id === apptId);
    if (!a || a.status !== "BOOKED") throw new HMSError("Only booked appointments can be cancelled.");
    a.status = "CANCELLED";
    addLog(s, "audit", `Appointment ${a.id} cancelled.`);
  }

  /* FR-05 · check-in issues a sequential queue token */
  function checkIn(s, apptId) {
    const a = s.appointments.find(x => x.id === apptId);
    if (!a) throw new HMSError("Appointment not found.");
    if (a.status !== "BOOKED") throw new HMSError("This patient is already checked in.");
    a.token = s.tokenCounter;
    s.tokenCounter += 1;
    a.status = "CHECKED_IN";
    addLog(s, "audit", `Token ${a.token} issued to ${s.patients[a.uhid].name} (${a.uhid}).`);
    return a;
  }

  /* FR-06/FR-07 · EMR + e-prescription. Composition: the prescription is created inside the consultation. */
  function saveConsultation(s, { apptId, vitals, diagnosis, notes, labs, items }) {
    const a = s.appointments.find(x => x.id === apptId);
    if (!a || a.status !== "CHECKED_IN") throw new HMSError("Pick a checked-in patient from the queue first.");
    if (!diagnosis || !diagnosis.trim()) throw new HMSError("Record a diagnosis before signing.");
    const cleanItems = (items || []).filter(i => i.drug && i.qty > 0);
    for (const i of cleanItems) if (!s.inventory[i.drug]) throw new HMSError(`${i.drug} is not in the pharmacy catalogue.`);
    const con = { id: nextId(s, "CON"), apptId, uhid: a.uhid, doctorId: a.doctorId, date: a.date, vitals, diagnosis: diagnosis.trim(), notes: (notes || "").trim(), labs: labs || [] };
    s.consultations.push(con);
    let rx = null;
    if (cleanItems.length) {
      rx = { id: nextId(s, "RX"), consultId: con.id, uhid: a.uhid, doctorId: a.doctorId, date: a.date, status: "PENDING_DISPENSE", items: cleanItems };
      s.prescriptions.push(rx);
    }
    a.status = "DONE";
    addLog(s, "audit", `${doctor(s, a.doctorId).name} signed consultation ${con.id}${rx ? ` and e-Rx ${rx.id}` : ""}.`);
    return { con, rx };
  }

  /* PharmacyService.deduct_stock — Experiment 10 */
  function deductStock(s, drug, qty) {
    const item = s.inventory[drug];
    if (!item || !(qty > 0)) throw new HMSError("Invalid drug or quantity");
    if (item.stock < qty) throw new HMSError("Insufficient batch stock");
    item.stock -= qty;
    return Math.round(qty * item.price * 100) / 100;
  }

  /* BillingService.calculate_total — Experiment 10 */
  function calculateTotal(consultFee, medCost, discountPct = 0) {
    if (consultFee < 0 || medCost < 0 || !(discountPct >= 0 && discountPct <= 50)) throw new HMSError("Invalid billing parameters");
    return Math.round((consultFee + medCost) * (1 - discountPct / 100) * 100) / 100;
  }

  /* FR-08 + FR-10 · dispense every line and raise one unified invoice */
  function dispensePrescription(s, rxId) {
    const rx = s.prescriptions.find(r => r.id === rxId);
    if (!rx || rx.status !== "PENDING_DISPENSE") throw new HMSError("No pending prescription with that ID.");
    for (const i of rx.items) {
      const inv = s.inventory[i.drug];
      if (!inv || inv.stock < i.qty) throw new HMSError(`Insufficient batch stock for ${i.drug} (have ${inv ? inv.stock : 0}, need ${i.qty}).`);
    }
    const lines = [];
    const doc = doctor(s, rx.doctorId);
    lines.push({ label: `Consultation · ${doc.name}`, amount: doc.fee });
    let medCost = 0;
    for (const i of rx.items) {
      const cost = deductStock(s, i.drug, i.qty);
      medCost += cost;
      lines.push({ label: `${i.drug} × ${i.qty} (Batch ${s.inventory[i.drug].batch})`, amount: cost });
    }
    rx.status = "DISPENSED";
    const bill = { id: nextId(s, "INV"), uhid: rx.uhid, rxId: rx.id, date: s.today, consultFee: doc.fee, medCost: Math.round(medCost * 100) / 100, lines, discountPct: 0, total: calculateTotal(doc.fee, medCost, 0), status: "UNPAID", mode: null };
    s.bills.push(bill);
    addLog(s, "audit", `Dispensed ${rx.id}; invoice ${bill.id} raised for ₹${bill.total.toFixed(2)}.`);
    return bill;
  }

  /* Bill for a consultation with no medicines */
  function billConsultationOnly(s, consultId) {
    const con = s.consultations.find(c => c.id === consultId);
    const doc = doctor(s, con.doctorId);
    const bill = { id: nextId(s, "INV"), uhid: con.uhid, rxId: null, date: s.today, consultFee: doc.fee, medCost: 0, lines: [{ label: `Consultation · ${doc.name}`, amount: doc.fee }], discountPct: 0, total: doc.fee, status: "UNPAID", mode: null };
    s.bills.push(bill);
    return bill;
  }

  /* Sequence diagram alt-fragment: [Payment Approved] / [Payment Declined] */
  function payBill(s, billId, { mode, discountPct = 0, simulateDecline = false }) {
    const b = s.bills.find(x => x.id === billId);
    if (!b || b.status === "PAID") throw new HMSError("This invoice is already settled.");
    const total = calculateTotal(b.consultFee, b.medCost, Number(discountPct) || 0);
    if (simulateDecline && mode !== "Cash") {
      addLog(s, "audit", `Payment for ${b.id} declined by gateway; ask the patient to pay at the counter.`);
      throw new HMSError("Payment declined by the gateway. Collect cash at the counter or retry.");
    }
    b.discountPct = Number(discountPct) || 0;
    b.total = total;
    b.status = "PAID";
    b.mode = mode;
    b.paidAt = Date.now();
    addLog(s, "audit", `Invoice ${b.id} paid by ${mode}: ₹${total.toFixed(2)}.`);
    return b;
  }

  /* FR-09 · reorder and 30-day expiry alerts */
  function stockAlerts(s) {
    const out = [];
    const today = new Date(s.today);
    for (const [drug, it] of Object.entries(s.inventory)) {
      const days = Math.round((new Date(it.expiry) - today) / 864e5);
      if (it.stock < it.reorder) out.push({ drug, kind: "low", text: `${drug}: ${it.stock} left, reorder level ${it.reorder}` });
      if (days <= 30) out.push({ drug, kind: "expiry", text: `${drug} batch ${it.batch} expires in ${days} days` });
    }
    return out;
  }

  function restock(s, drug, qty) {
    if (!s.inventory[drug] || !(qty > 0)) throw new HMSError("Invalid drug or quantity");
    s.inventory[drug].stock += qty;
    addLog(s, "audit", `Restocked ${drug} by ${qty}.`);
  }

  global.HMS = {
    HMSError, ROLE_ACCESS, canAccess, registerPatient, bookSlot, cancelAppointment, isSlotFree, checkIn,
    saveConsultation, deductStock, calculateTotal, dispensePrescription, billConsultationOnly, payBill,
    stockAlerts, restock, doctor, dept, addLog,
  };
})(window);
