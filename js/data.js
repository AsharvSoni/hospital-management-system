/* Seed data (Layer 4). Everything stays in the browser (localStorage); nothing is sent anywhere. */
(function (global) {
  "use strict";
  const { hashPassword } = global.HMSCore;

  const DEMO_PASSWORD = "hms@2026";

  function isoDate(offsetDays) {
    const d = new Date();
    d.setDate(d.getDate() + (offsetDays || 0));
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  const SLOTS = [];
  for (let mins = 10 * 60; mins < 13 * 60; mins += 15) {
    const h = Math.floor(mins / 60), m = mins % 60;
    SLOTS.push(`${h > 12 ? h - 12 : h}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`);
  }
  function slotMinutes(slot) {
    const [hm, ap] = slot.split(" ");
    let [h, m] = hm.split(":").map(Number);
    if (ap === "PM" && h !== 12) h += 12;
    return h * 60 + m;
  }

  const LAB_TESTS = { "ECG": 300, "Lipid profile": 450, "CBC": 250, "HbA1c": 400, "X-ray chest": 500 };

  function seed() {
    const today = isoDate(0);
    const users = [
      { id: "U-REC", role: "receptionist", name: "Meera Joshi", title: "Front desk & billing", email: "reception@hms.org" },
      { id: "DOC-109", role: "doctor", name: "Dr. Ananya Sharma", title: "Cardiologist", email: "doc109@hms.org", doctorId: "DOC-109" },
      { id: "DOC-114", role: "doctor", name: "Dr. Rakesh Mehta", title: "Orthopedic surgeon", email: "doc114@hms.org", doctorId: "DOC-114" },
      { id: "U-PHA", role: "pharmacist", name: "Arjun Patel", title: "Dispensary & stock", email: "pharmacy@hms.org" },
      { id: "U-ADM", role: "admin", name: "Kiran Desai", title: "Hospital administrator", email: "admin@hms.org" },
      { id: "U-PAT", role: "patient", name: "Rohan Verma", title: "Patient · HMS-2026-1042", email: "rohan@patient.hms.org", uhid: "HMS-2026-1042" },
    ].map((u, i) => {
      const salt = `s${(i + 7) * 7919}`;
      return { ...u, salt, hash: hashPassword(salt, DEMO_PASSWORD), active: true, failed: 0, lockedUntil: 0 };
    });

    const s = {
      version: 2,
      today,
      uhidCounter: 1046,
      tokenCounter: 3,
      idCounter: 900,
      settings: { autoLockMin: 10 },
      users,
      departments: [
        { id: "D-CARD", name: "Cardiology", floor: "2nd Floor, Wing A" },
        { id: "D-ORTH", name: "Orthopedics", floor: "1st Floor, Wing B" },
        { id: "D-PEDS", name: "Pediatrics", floor: "Ground Floor, Wing C" },
        { id: "D-GENM", name: "General Medicine", floor: "Ground Floor, Wing A" },
      ],
      doctors: [
        { id: "DOC-109", name: "Dr. Ananya Sharma", dept: "D-CARD", qualification: "MD, DM Cardiology", fee: 500, active: true, days: [0, 1, 2, 3, 4, 5, 6], room: "C-204" },
        { id: "DOC-114", name: "Dr. Rakesh Mehta", dept: "D-ORTH", qualification: "MS Ortho", fee: 600, active: true, days: [0, 1, 2, 3, 4, 5, 6], room: "B-112" },
        { id: "DOC-121", name: "Dr. Priya Nair", dept: "D-PEDS", qualification: "MD Pediatrics", fee: 400, active: true, days: [1, 2, 3, 4, 5, 6], room: "A-015" },
        { id: "DOC-130", name: "Dr. Vikram Rao", dept: "D-GENM", qualification: "MBBS, MD", fee: 300, active: true, days: [1, 3, 5], room: "A-021" },
        { id: "DOC-133", name: "Dr. Sana Sheikh", dept: "D-GENM", qualification: "MBBS", fee: 300, active: false, days: [2, 4, 6], room: "A-022" },
      ],
      patients: {
        "HMS-2026-1042": { uhid: "HMS-2026-1042", name: "Rohan Verma", age: 34, gender: "M", phone: "9876543210", bloodGroup: "O+", allergies: "None", registered: isoDate(-27) },
        "HMS-2026-1043": { uhid: "HMS-2026-1043", name: "Sneha Kapoor", age: 27, gender: "F", phone: "9812345670", bloodGroup: "A+", allergies: "Penicillin", registered: isoDate(-27) },
        "HMS-2026-1044": { uhid: "HMS-2026-1044", name: "Imran Qureshi", age: 58, gender: "M", phone: "9898012345", bloodGroup: "B+", allergies: "None", registered: isoDate(-3) },
        "HMS-2026-1045": { uhid: "HMS-2026-1045", name: "Kavya Iyer", age: 6, gender: "F", phone: "9765432109", bloodGroup: "AB+", allergies: "Dust", registered: today },
      },
      appointments: [
        { id: "APT-8821", uhid: "HMS-2026-1042", doctorId: "DOC-109", date: isoDate(-27), slot: "10:15 AM", token: 14, status: "DONE" },
        { id: "APT-8890", uhid: "HMS-2026-1042", doctorId: "DOC-109", date: today, slot: "10:00 AM", token: null, status: "BOOKED" },
        { id: "APT-8891", uhid: "HMS-2026-1044", doctorId: "DOC-109", date: today, slot: "10:30 AM", token: 1, status: "CHECKED_IN" },
        { id: "APT-8892", uhid: "HMS-2026-1043", doctorId: "DOC-114", date: today, slot: "10:15 AM", token: 2, status: "CHECKED_IN" },
        { id: "APT-8893", uhid: "HMS-2026-1045", doctorId: "DOC-121", date: isoDate(1), slot: "11:00 AM", token: null, status: "BOOKED" },
      ],
      nowServing: {},
      consultations: [
        { id: "CON-441", apptId: "APT-8821", uhid: "HMS-2026-1042", doctorId: "DOC-109", date: isoDate(-27),
          vitals: { bp: "128/82", temp: "98.6", pulse: "78" }, diagnosis: "Mild essential hypertension",
          notes: "Advised low-salt diet and a 30 minute walk daily. Review in 4 weeks." },
      ],
      prescriptions: [
        { id: "RX-9012", consultId: "CON-441", uhid: "HMS-2026-1042", doctorId: "DOC-109", date: isoDate(-27), status: "DISPENSED",
          items: [{ drug: "Amlodipine 5mg", dose: "1-0-0", timing: "After breakfast", days: 30, qty: 30 }] },
      ],
      labOrders: [
        { id: "LAB-501", consultId: "CON-441", uhid: "HMS-2026-1042", doctorId: "DOC-109", date: isoDate(-27), test: "ECG", fee: 300, status: "RESULTED", result: "Normal sinus rhythm, 76 bpm", flag: "normal" },
        { id: "LAB-502", consultId: "CON-441", uhid: "HMS-2026-1042", doctorId: "DOC-109", date: isoDate(-27), test: "Lipid profile", fee: 450, status: "RESULTED", result: "LDL 162 mg/dL", flag: "high" },
      ],
      bills: [
        { id: "INV-305", uhid: "HMS-2026-1042", rxId: "RX-9012", consultId: "CON-441", date: isoDate(-27), consultFee: 500, medCost: 180, labCost: 750,
          lines: [{ label: "Consultation, Dr. Ananya Sharma", amount: 500 }, { label: "Amlodipine 5mg × 30 (Batch B-88)", amount: 180 }, { label: "Lab: ECG", amount: 300 }, { label: "Lab: Lipid profile", amount: 450 }],
          discountPct: 0, total: 1430, status: "PAID", mode: "UPI" },
      ],
      inventory: {
        "Amlodipine 5mg": { batch: "B-88", stock: 100, price: 6.0, reorder: 40, expiry: isoDate(240) },
        "Paracetamol 500mg": { batch: "B-12", stock: 200, price: 2.0, reorder: 80, expiry: isoDate(400) },
        "Metformin 500mg": { batch: "B-41", stock: 18, price: 3.5, reorder: 50, expiry: isoDate(300) },
        "Azithromycin 500mg": { batch: "B-07", stock: 60, price: 22.0, reorder: 20, expiry: isoDate(21) },
        "Pantoprazole 40mg": { batch: "B-33", stock: 120, price: 4.0, reorder: 40, expiry: isoDate(500) },
        "Cetirizine 10mg": { batch: "B-19", stock: 8, price: 1.5, reorder: 30, expiry: isoDate(180) },
        "Atorvastatin 10mg": { batch: "B-52", stock: 90, price: 5.5, reorder: 30, expiry: isoDate(365) },
        "Ibuprofen 400mg": { batch: "B-63", stock: 150, price: 3.0, reorder: 50, expiry: isoDate(420) },
      },
      ledger: [],
      notifications: [
        { id: "MSG-1", uhid: "HMS-2026-1042", to: "9876543210", channel: "SMS", text: "City General: OPD booked with Dr. Ananya Sharma today at 10:00 AM. Reply C to cancel.", status: "SENT", at: Date.now() - 3600e3 },
        { id: "MSG-2", uhid: "HMS-2026-1044", to: "9898012345", channel: "SMS", text: "City General: Your OPD token is 1 for Dr. Ananya Sharma, room C-204.", status: "SENT", at: Date.now() - 1800e3 },
      ],
      log: [
        { at: Date.now() - 3600e3, kind: "sms", text: "SMS to 98xxxx3210: OPD booked with Dr. Ananya Sharma, 10:00 AM." },
        { at: Date.now() - 1800e3, kind: "audit", text: "Token 1 issued to Imran Qureshi (HMS-2026-1044)." },
        { at: Date.now() - 1500e3, kind: "audit", text: "Token 2 issued to Sneha Kapoor (HMS-2026-1043)." },
      ],
    };

    // Six past days of paid visits so the reports have history.
    const pattern = [[2, 1, 0], [3, 2, 1], [1, 1, 1], [4, 2, 2], [2, 3, 1], [3, 1, 2]];
    const uh = Object.keys(s.patients);
    const docs = ["DOC-109", "DOC-114", "DOC-121"];
    pattern.forEach((counts, di) => {
      const date = isoDate(di - 6);
      counts.forEach((n, dj) => {
        for (let k = 0; k < n; k++) {
          const doc = s.doctors.find(d => d.id === docs[dj]);
          const id = `APT-7${di}${dj}${k}`;
          s.appointments.push({ id, uhid: uh[(di + k + dj) % uh.length], doctorId: doc.id, date, slot: SLOTS[(k * 3 + dj) % SLOTS.length], token: k + 1, status: "DONE" });
          const med = [0, 60, 180, 44, 120][(di + k) % 5];
          s.bills.push({ id: `INV-2${di}${dj}${k}`, uhid: uh[(di + k + dj) % uh.length], rxId: null, consultId: null, date, consultFee: doc.fee, medCost: med, labCost: 0,
            lines: [{ label: `Consultation, ${doc.name}`, amount: doc.fee }].concat(med ? [{ label: "Pharmacy", amount: med }] : []),
            discountPct: 0, total: doc.fee + med, status: "PAID", mode: ["UPI", "Cash", "Card"][(di + k) % 3] });
        }
      });
    });
    return s;
  }

  global.HMSData = { seed, SLOTS, slotMinutes, isoDate, LAB_TESTS, DEMO_PASSWORD };
})(window);
