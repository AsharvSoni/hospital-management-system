/* Business-logic layer (Layer 3 of the 4-layer architecture, Experiment 8).
   Pure functions over a state object, so the test suite can run them on a sandbox copy.
   step() calls feed the live sequence diagram; they do nothing outside a traced request. */
(function (global) {
  "use strict";
  const { HMSError, step, hashPassword } = global.HMSCore;
  const D = global.HMSData;

  /* Screen-level RBAC (route guard). Medical records are limited to doctors and admin (NFR-02). */
  const ROLE_ACCESS = {
    admin: ["dashboard", "reception", "queue", "doctor", "lab", "records", "pharmacy", "billing", "notify", "admin"],
    receptionist: ["dashboard", "reception", "queue", "billing", "notify"],
    doctor: ["dashboard", "queue", "doctor", "lab", "records"],
    pharmacist: ["dashboard", "pharmacy", "billing"],
    patient: ["portal"],
  };
  const PUBLIC_ROUTES = ["tests", "quality"];

  function canAccess(role, route) {
    if (PUBLIC_ROUTES.includes(route)) return true;
    return (ROLE_ACCESS[role] || []).includes(route);
  }

  function nextId(s, prefix) { s.idCounter += 1; return `${prefix}-${s.idCounter}`; }
  function addLog(s, kind, text) { s.log.unshift({ at: Date.now(), kind, text }); s.log = s.log.slice(0, 200); }
  function maskPhone(p) { return `${p.slice(0, 2)}xxxx${p.slice(-4)}`; }
  function doctor(s, id) { return s.doctors.find(d => d.id === id); }
  function dept(s, id) { return s.departments.find(d => d.id === id); }
  function weekday(date) { return new Date(`${date}T00:00`).getDay(); }

  /* FR-01 · authentication with lockout after 3 failures (risk R-01 mitigation) */
  function authenticate(s, email, password, now) {
    now = now || Date.now();
    step("Logic", "AuthService.authenticate()");
    const u = s.users.find(x => x.email.toLowerCase() === String(email).trim().toLowerCase());
    step("Data", "SELECT users WHERE email (D1)");
    if (!u) {
      addLog(s, "security", `Failed sign-in for unknown account ${email}.`);
      throw new HMSError("Email or password is incorrect.");
    }
    if (!u.active) throw new HMSError("This account is disabled. Ask the administrator.");
    if (u.lockedUntil > now) {
      step("Logic", "Account locked after 3 failed attempts", "error");
      throw new HMSError(`Account locked after 3 failed attempts. Try again in ${Math.ceil((u.lockedUntil - now) / 1000)} s.`);
    }
    step("Logic", "Compare salted SHA-256 hash (NFR-02)");
    if (hashPassword(u.salt, password) !== u.hash) {
      u.failed += 1;
      addLog(s, "security", `Failed sign-in for ${u.email} (${u.failed}/3).`);
      if (u.failed >= 3) {
        u.lockedUntil = now + 30000;
        u.failed = 0;
        addLog(s, "security", `${u.email} locked for 30 s after 3 failed attempts.`);
        throw new HMSError("Too many failed attempts. Account locked for 30 seconds.");
      }
      throw new HMSError(`Email or password is incorrect. ${3 - u.failed} attempt(s) left.`);
    }
    u.failed = 0;
    step("Data", "UPDATE users SET failed = 0");
    addLog(s, "auth", `${u.name} signed in as ${u.role}.`);
    return u;
  }

  /* FR-02 · register a patient and issue a unique UHID */
  function registerPatient(s, { name, age, gender, phone, bloodGroup, allergies }) {
    step("Logic", "PatientService.registerPatient()");
    name = (name || "").trim();
    phone = (phone || "").trim();
    if (!name) throw new HMSError("Enter the patient's full name.");
    if (!/^\d+$/.test(phone) || phone.length !== 10) throw new HMSError("Enter 10-digit mobile number.");
    step("Logic", "Phone length = 10 digits (boundary value)");
    const ageNum = Number(age);
    if (!Number.isInteger(ageNum) || ageNum < 0 || ageNum > 120) throw new HMSError("Enter an age between 0 and 120.");
    if (Object.values(s.patients).some(p => p.phone === phone)) throw new HMSError("A patient with this mobile number is already registered.");
    step("Data", "SELECT patients WHERE phone: no duplicate");
    const uhid = `HMS-2026-${s.uhidCounter}`;
    s.uhidCounter += 1;
    s.patients[uhid] = { uhid, name, age: ageNum, gender: gender || "-", phone, bloodGroup: bloodGroup || "-", allergies: (allergies || "").trim() || "None", registered: s.today };
    step("Data", `INSERT patients (D1): ${uhid}`);
    addLog(s, "audit", `Registered ${name}, UHID ${uhid}.`);
    return uhid;
  }

  /* UC-04 helpers */
  function isDoctorOnDuty(s, doctorId, date) {
    const d = doctor(s, doctorId);
    return Boolean(d && d.active && d.days.includes(weekday(date)));
  }
  function isSlotFree(s, doctorId, date, slot) {
    return !s.appointments.some(a => a.doctorId === doctorId && a.date === date && a.slot === slot && a.status !== "CANCELLED");
  }

  /* FR-04 · book_opd_slot(): three predicates, so V(G) = 4 (Experiment 11) */
  function bookSlot(s, { uhid, doctorId, date, slot }) {
    step("Logic", "OPDSchedulerService.bookSlot()");
    if (!s.patients[uhid]) throw new HMSError("Invalid UHID");
    step("Logic", "P1 valid_uhid: true");
    if (!isDoctorOnDuty(s, doctorId, date)) throw new HMSError("Doctor unavailable on that date");
    step("Logic", "P2 doctor_active: true");
    if (!isSlotFree(s, doctorId, date, slot)) throw new HMSError("Slot already booked");
    step("Logic", "P3 slot_free: true, lock slot");
    const appt = { id: nextId(s, "APT"), uhid, doctorId, date, slot, token: null, status: "BOOKED" };
    s.appointments.push(appt);
    step("Data", `INSERT appointments (D3): ${appt.id}`);
    const doc = doctor(s, doctorId);
    notify(s, uhid, `City General: OPD booked with ${doc.name} on ${date} at ${slot}. Reply C to cancel.`, "SENT");
    const at = new Date(`${date}T00:00`).getTime() + (D.slotMinutes(slot) - 120) * 60000;
    const reminder = notify(s, uhid, `Reminder: your appointment with ${doc.name} is at ${slot} today, room ${doc.room}.`, "SCHEDULED", at);
    reminder.apptKey = `${uhid}|${date}|${slot}`;
    return appt;
  }

  /* UC-03 alternate flow 2a: suggest the next earliest slot, then another doctor in the same department */
  function nextAvailable(s, doctorId, fromDate) {
    const doc = doctor(s, doctorId);
    const candidates = [doc].concat(s.doctors.filter(d => d.dept === doc.dept && d.id !== doc.id));
    const start = new Date(`${fromDate}T00:00`);
    for (const d of candidates) {
      for (let i = 0; i < 14; i++) {
        const day = new Date(start);
        day.setDate(start.getDate() + i);
        const date = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
        if (date < s.today || !isDoctorOnDuty(s, d.id, date)) continue;
        const slot = D.SLOTS.find(sl => isSlotFree(s, d.id, date, sl));
        if (slot) return { doctorId: d.id, date, slot, sameDoctor: d.id === doc.id };
      }
    }
    return null;
  }

  function cancelAppointment(s, apptId) {
    step("Logic", "OPDSchedulerService.cancel()");
    const a = s.appointments.find(x => x.id === apptId);
    if (!a || a.status !== "BOOKED") throw new HMSError("Only booked appointments can be cancelled.");
    a.status = "CANCELLED";
    s.notifications.forEach(n => { if (n.apptKey === `${a.uhid}|${a.date}|${a.slot}` && n.status === "SCHEDULED") n.status = "CANCELLED"; });
    step("Data", `UPDATE appointments SET status = CANCELLED (${a.id})`);
    addLog(s, "audit", `Appointment ${a.id} cancelled.`);
    return a;
  }

  /* FR-05 · check-in issues a sequential queue token */
  function checkIn(s, apptId) {
    step("Logic", "ReceptionService.checkIn()");
    const a = s.appointments.find(x => x.id === apptId);
    if (!a) throw new HMSError("Appointment not found.");
    if (a.status !== "BOOKED") throw new HMSError("This patient is already checked in.");
    if (a.date !== s.today) throw new HMSError("Check-in opens on the day of the appointment.");
    a.token = s.tokenCounter;
    s.tokenCounter += 1;
    a.status = "CHECKED_IN";
    step("Data", `UPDATE appointments: token ${a.token}`);
    const doc = doctor(s, a.doctorId);
    notify(s, a.uhid, `City General: your OPD token is ${a.token} for ${doc.name}, room ${doc.room}.`, "SENT");
    addLog(s, "audit", `Token ${a.token} issued to ${s.patients[a.uhid].name} (${a.uhid}).`);
    return a;
  }

  /* Doctor calls a token in: updates the waiting-hall board */
  function callPatient(s, apptId) {
    step("Logic", "QueueService.callPatient()");
    const a = s.appointments.find(x => x.id === apptId);
    if (!a || a.status !== "CHECKED_IN") throw new HMSError("That token is not waiting.");
    s.nowServing[a.doctorId] = a.id;
    step("Data", "UPDATE queue board: now serving");
    addLog(s, "audit", `${doctor(s, a.doctorId).name} called token ${a.token}.`);
    return a;
  }

  /* FR-06/FR-07 · EMR + e-prescription + lab orders (UC-08 extends UC-06).
     Composition: prescription and lab orders are created inside the consultation. */
  function saveConsultation(s, { apptId, vitals, diagnosis, notes, labs, items }) {
    step("Logic", "EMRService.saveConsultation()");
    const a = s.appointments.find(x => x.id === apptId);
    if (!a || a.status !== "CHECKED_IN") throw new HMSError("Pick a checked-in patient from the queue first.");
    if (!diagnosis || !diagnosis.trim()) throw new HMSError("Record a diagnosis before signing.");
    const cleanItems = (items || []).filter(i => i.drug && i.qty > 0);
    for (const i of cleanItems) if (!s.inventory[i.drug]) throw new HMSError(`${i.drug} is not in the pharmacy catalogue.`);
    const con = { id: nextId(s, "CON"), apptId, uhid: a.uhid, doctorId: a.doctorId, date: a.date, vitals: vitals || {}, diagnosis: diagnosis.trim(), notes: (notes || "").trim() };
    s.consultations.push(con);
    step("Data", `INSERT consultations (D4 EMR): ${con.id}`);
    for (const t of labs || []) {
      s.labOrders.push({ id: nextId(s, "LAB"), consultId: con.id, uhid: a.uhid, doctorId: a.doctorId, date: a.date, test: t, fee: D.LAB_TESTS[t] || 0, status: "ORDERED", result: "", flag: "" });
    }
    if ((labs || []).length) step("Data", `INSERT lab_orders: ${labs.join(", ")}`);
    let rx = null;
    let bill = null;
    if (cleanItems.length) {
      rx = { id: nextId(s, "RX"), consultId: con.id, uhid: a.uhid, doctorId: a.doctorId, date: a.date, status: "PENDING_DISPENSE", items: cleanItems };
      s.prescriptions.push(rx);
      step("Data", `INSERT prescriptions: ${rx.id} PENDING_DISPENSE`);
    } else {
      bill = raiseBill(s, con, [], 0);
    }
    a.status = "DONE";
    if (s.nowServing[a.doctorId] === a.id) delete s.nowServing[a.doctorId];
    addLog(s, "audit", `${doctor(s, a.doctorId).name} signed consultation ${con.id}.`);
    return { con, rx, bill };
  }

  function enterLabResult(s, labId, result, flag) {
    step("Logic", "LabService.enterResult()");
    const o = s.labOrders.find(x => x.id === labId);
    if (!o || o.status !== "ORDERED") throw new HMSError("This lab order is not awaiting a result.");
    if (!result || !result.trim()) throw new HMSError("Enter the result value.");
    o.result = result.trim();
    o.flag = flag || "normal";
    o.status = "RESULTED";
    step("Data", `UPDATE lab_orders: ${o.id} RESULTED`);
    notify(s, o.uhid, `City General: your ${o.test} report is ready. View it in the patient portal.`, "SENT");
    addLog(s, "audit", `${o.test} result recorded for ${o.uhid}.`);
    return o;
  }

  /* PharmacyService.deduct_stock (Experiment 10) */
  function deductStock(s, drug, qty) {
    const item = s.inventory[drug];
    if (!item || !(qty > 0)) throw new HMSError("Invalid drug or quantity");
    if (item.stock < qty) throw new HMSError("Insufficient batch stock");
    item.stock -= qty;
    return Math.round(qty * item.price * 100) / 100;
  }

  /* BillingService.calculate_total (Experiment 10) */
  function calculateTotal(consultFee, otherCost, discountPct = 0) {
    if (consultFee < 0 || otherCost < 0 || !(discountPct >= 0 && discountPct <= 50)) throw new HMSError("Invalid billing parameters");
    return Math.round((consultFee + otherCost) * (1 - discountPct / 100) * 100) / 100;
  }

  function raiseBill(s, con, medLines, medCost) {
    const doc = doctor(s, con.doctorId);
    const labs = s.labOrders.filter(l => l.consultId === con.id);
    const labCost = labs.reduce((t, l) => t + l.fee, 0);
    const lines = [{ label: `Consultation, ${doc.name}`, amount: doc.fee }]
      .concat(medLines)
      .concat(labs.map(l => ({ label: `Lab: ${l.test}`, amount: l.fee })));
    const bill = { id: nextId(s, "INV"), uhid: con.uhid, consultId: con.id, rxId: null, date: s.today, consultFee: doc.fee, medCost, labCost, lines, discountPct: 0,
      total: calculateTotal(doc.fee, medCost + labCost, 0), status: "UNPAID", mode: null };
    s.bills.push(bill);
    step("Logic", "BillingService.calculateTotal()");
    step("Data", `INSERT bills (D6): ${bill.id}`);
    return bill;
  }

  /* FR-08 + FR-10 · all-or-nothing dispense (NFR-05) and one unified invoice */
  function dispensePrescription(s, rxId) {
    step("Logic", "PharmacyService.dispense()");
    const rx = s.prescriptions.find(r => r.id === rxId);
    if (!rx || rx.status !== "PENDING_DISPENSE") throw new HMSError("No pending prescription with that ID.");
    for (const i of rx.items) {
      const inv = s.inventory[i.drug];
      if (!inv || inv.stock < i.qty) throw new HMSError(`Insufficient batch stock for ${i.drug} (have ${inv ? inv.stock : 0}, need ${i.qty}).`);
    }
    step("Logic", "Stock check passed for every line (atomic)");
    const lines = [];
    let medCost = 0;
    for (const i of rx.items) {
      const cost = deductStock(s, i.drug, i.qty);
      medCost += cost;
      lines.push({ label: `${i.drug} × ${i.qty} (Batch ${s.inventory[i.drug].batch})`, amount: cost });
      s.ledger.unshift({ at: Date.now(), drug: i.drug, qty: -i.qty, ref: rx.id });
    }
    step("Data", "UPDATE inventory (D5): stock deducted");
    rx.status = "DISPENSED";
    const con = s.consultations.find(c => c.id === rx.consultId);
    const bill = raiseBill(s, con, lines, Math.round(medCost * 100) / 100);
    bill.rxId = rx.id;
    notify(s, rx.uhid, `City General: your medicines are ready at the pharmacy counter. Invoice ${bill.id}.`, "SENT");
    addLog(s, "audit", `Dispensed ${rx.id}; invoice ${bill.id} raised for Rs ${bill.total.toFixed(2)}.`);
    return bill;
  }

  /* Sequence diagram alt-fragment: [Payment Approved] / [Payment Declined] */
  function payBill(s, billId, { mode, discountPct = 0, simulateDecline = false }) {
    step("Logic", "BillingService.pay()");
    const b = s.bills.find(x => x.id === billId);
    if (!b || b.status === "PAID") throw new HMSError("This invoice is already settled.");
    const disc = Number(discountPct) || 0;
    const total = calculateTotal(b.consultFee, b.medCost + b.labCost, disc);
    if (mode !== "Cash") {
      step("Ext", `PaymentGW.initiatePayment(${b.id}, ${total})`);
      if (simulateDecline) {
        step("Ext", "alt [Payment Declined]: authFailed", "error");
        addLog(s, "gateway", `Payment for ${b.id} declined by gateway; prompt counter cash retry.`);
        throw new HMSError("Payment declined by the gateway. Collect cash at the counter or retry.");
      }
      step("Ext", "alt [Payment Approved]: authSuccess", "return");
    }
    b.discountPct = disc;
    b.total = total;
    b.status = "PAID";
    b.mode = mode;
    b.paidAt = Date.now();
    step("Data", `UPDATE bills: ${b.id} PAID`);
    notify(s, b.uhid, `City General: received Rs ${total.toFixed(2)} by ${mode} for invoice ${b.id}. Thank you.`, "SENT");
    addLog(s, "audit", `Invoice ${b.id} paid by ${mode}: Rs ${total.toFixed(2)}.`);
    return b;
  }

  /* FR-09 · reorder level and 30-day expiry alerts */
  function stockAlerts(s) {
    const out = [];
    const today = new Date(`${s.today}T00:00`);
    for (const [drug, it] of Object.entries(s.inventory)) {
      const days = Math.round((new Date(`${it.expiry}T00:00`) - today) / 864e5);
      if (it.stock < it.reorder) out.push({ drug, kind: "low", text: `${drug}: ${it.stock} left, reorder level ${it.reorder}` });
      if (days <= 30) out.push({ drug, kind: "expiry", text: `${drug} batch ${it.batch} expires in ${days} days` });
    }
    return out;
  }

  function receiveStock(s, { drug, qty, batch, expiry }) {
    step("Logic", "PharmacyService.receiveBatch()");
    qty = Number(qty);
    if (!s.inventory[drug] || !(qty > 0)) throw new HMSError("Choose a medicine and a quantity above zero.");
    if (expiry && expiry <= s.today) throw new HMSError("The new batch is already expired.");
    const it = s.inventory[drug];
    it.stock += qty;
    if (batch) it.batch = batch.trim();
    if (expiry) it.expiry = expiry;
    s.ledger.unshift({ at: Date.now(), drug, qty, ref: `Batch ${it.batch}` });
    step("Data", `UPDATE inventory (D5): ${drug} +${qty}`);
    addLog(s, "audit", `Received ${qty} × ${drug} (batch ${it.batch}).`);
    return it;
  }

  /* FR-11 · SMS gateway (external entity in the context diagram) */
  function notify(s, uhid, text, status, sendAt) {
    const p = s.patients[uhid];
    if (!p) return null;
    const n = { id: nextId(s, "MSG"), uhid, to: p.phone, channel: "SMS", text, status, at: Date.now(), sendAt: sendAt || null };
    s.notifications.unshift(n);
    s.notifications = s.notifications.slice(0, 150);
    step("Ext", `SMS gateway: ${status === "SENT" ? "sent" : "scheduled"} to ${maskPhone(p.phone)}`);
    if (status === "SENT") addLog(s, "sms", `SMS to ${maskPhone(p.phone)}: ${text}`);
    return n;
  }

  function dispatchReminders(s, now, force) {
    step("Logic", "NotificationService.dispatchDue()");
    now = now || Date.now();
    const due = s.notifications.filter(n => n.status === "SCHEDULED" && (force || n.sendAt <= now));
    due.forEach(n => { n.status = "SENT"; n.at = now; addLog(s, "sms", `Reminder SMS to ${maskPhone(n.to)}.`); });
    step("Ext", `SMS gateway: ${due.length} reminder(s) sent`);
    return due.length;
  }

  function updateDoctor(s, id, patch) {
    step("Logic", "AdminService.updateRoster()");
    const d = doctor(s, id);
    if (patch.fee !== undefined && !(Number(patch.fee) >= 0)) throw new HMSError("Fee must be zero or more.");
    Object.assign(d, patch);
    step("Data", `UPDATE doctors (D2 roster): ${id}`);
    addLog(s, "audit", `Roster/tariff updated for ${d.name}.`);
    return d;
  }

  function updateUser(s, id, patch) {
    step("Logic", "AdminService.updateStaff()");
    const u = s.users.find(x => x.id === id);
    if (!u) throw new HMSError("No such account.");
    Object.assign(u, patch);
    step("Data", `UPDATE users: ${id}`);
    addLog(s, "audit", `Account ${u.email} updated.`);
    return u;
  }

  global.HMS = {
    HMSError, ROLE_ACCESS, canAccess, authenticate, registerPatient, isDoctorOnDuty, isSlotFree, bookSlot, nextAvailable,
    cancelAppointment, checkIn, callPatient, saveConsultation, enterLabResult, deductStock, calculateTotal, dispensePrescription,
    payBill, stockAlerts, receiveStock, notify, dispatchReminders, updateDoctor, updateUser, doctor, dept, addLog, weekday,
  };
})(window);
