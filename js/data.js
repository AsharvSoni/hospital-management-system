/* Seed data for the City General Hospital HMS demo.
   Everything lives in the browser (localStorage); nothing is sent anywhere. */
(function (global) {
  "use strict";

  function isoDate(offsetDays) {
    const d = new Date();
    d.setDate(d.getDate() + (offsetDays || 0));
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${d.getFullYear()}-${m}-${day}`;
  }

  const SLOTS = [];
  for (let mins = 10 * 60; mins < 13 * 60; mins += 15) {
    const h = Math.floor(mins / 60), m = mins % 60;
    const h12 = h > 12 ? h - 12 : h;
    SLOTS.push(`${h12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`);
  }

  const DEPARTMENTS = [
    { id: "D-CARD", name: "Cardiology", floor: "2nd Floor, Wing A" },
    { id: "D-ORTH", name: "Orthopedics", floor: "1st Floor, Wing B" },
    { id: "D-PEDS", name: "Pediatrics", floor: "Ground Floor, Wing C" },
    { id: "D-GENM", name: "General Medicine", floor: "Ground Floor, Wing A" },
  ];

  const USERS = [
    { id: "U-REC", role: "receptionist", name: "Meera Joshi", title: "Front desk & billing", email: "reception@hms.org" },
    { id: "DOC-109", role: "doctor", name: "Dr. Ananya Sharma", title: "Cardiologist", email: "doc109@hms.org", doctorId: "DOC-109" },
    { id: "U-PHA", role: "pharmacist", name: "Arjun Patel", title: "Dispensary & stock", email: "pharmacy@hms.org" },
    { id: "U-ADM", role: "admin", name: "Kiran Desai", title: "Hospital administrator", email: "admin@hms.org" },
    { id: "U-PAT", role: "patient", name: "Rohan Verma", title: "Outpatient · HMS-2026-1042", email: "rohan@example.com", uhid: "HMS-2026-1042" },
  ];

  function seed() {
    const today = isoDate(0);
    const lastMonth = isoDate(-27);
    return {
      version: 1,
      today,
      uhidCounter: 1046,
      tokenCounter: 3,
      idCounter: 900,
      departments: DEPARTMENTS.map(d => ({ ...d })),
      doctors: [
        { id: "DOC-109", name: "Dr. Ananya Sharma", dept: "D-CARD", qualification: "MD, DM", fee: 500, active: true },
        { id: "DOC-114", name: "Dr. Rakesh Mehta", dept: "D-ORTH", qualification: "MS Ortho", fee: 600, active: true },
        { id: "DOC-121", name: "Dr. Priya Nair", dept: "D-PEDS", qualification: "MD Pediatrics", fee: 400, active: true },
        { id: "DOC-130", name: "Dr. Vikram Rao", dept: "D-GENM", qualification: "MBBS, MD", fee: 300, active: true },
        { id: "DOC-133", name: "Dr. Sana Sheikh", dept: "D-GENM", qualification: "MBBS", fee: 300, active: false },
      ],
      patients: {
        "HMS-2026-1042": { uhid: "HMS-2026-1042", name: "Rohan Verma", age: 34, gender: "M", phone: "9876543210", bloodGroup: "O+", allergies: "None", registered: lastMonth },
        "HMS-2026-1043": { uhid: "HMS-2026-1043", name: "Sneha Kapoor", age: 27, gender: "F", phone: "9812345670", bloodGroup: "A+", allergies: "Penicillin", registered: lastMonth },
        "HMS-2026-1044": { uhid: "HMS-2026-1044", name: "Imran Qureshi", age: 58, gender: "M", phone: "9898012345", bloodGroup: "B+", allergies: "None", registered: isoDate(-3) },
        "HMS-2026-1045": { uhid: "HMS-2026-1045", name: "Kavya Iyer", age: 6, gender: "F", phone: "9765432109", bloodGroup: "AB+", allergies: "Dust", registered: today },
      },
      appointments: [
        { id: "APT-8821", uhid: "HMS-2026-1042", doctorId: "DOC-109", date: lastMonth, slot: "10:15 AM", token: 14, status: "DONE" },
        { id: "APT-8890", uhid: "HMS-2026-1042", doctorId: "DOC-109", date: today, slot: "10:00 AM", token: null, status: "BOOKED" },
        { id: "APT-8891", uhid: "HMS-2026-1044", doctorId: "DOC-109", date: today, slot: "10:30 AM", token: 1, status: "CHECKED_IN" },
        { id: "APT-8892", uhid: "HMS-2026-1043", doctorId: "DOC-114", date: today, slot: "10:15 AM", token: 2, status: "CHECKED_IN" },
        { id: "APT-8893", uhid: "HMS-2026-1045", doctorId: "DOC-121", date: today, slot: "11:00 AM", token: null, status: "BOOKED" },
      ],
      consultations: [
        { id: "CON-441", apptId: "APT-8821", uhid: "HMS-2026-1042", doctorId: "DOC-109", date: lastMonth,
          vitals: { bp: "128/82", temp: "98.6", pulse: "78" }, diagnosis: "Mild essential hypertension",
          notes: "Advised low-salt diet, 30 min walk daily. Review in 4 weeks.", labs: ["ECG", "Lipid profile"] },
      ],
      prescriptions: [
        { id: "RX-9012", consultId: "CON-441", uhid: "HMS-2026-1042", doctorId: "DOC-109", date: lastMonth, status: "DISPENSED",
          items: [{ drug: "Amlodipine 5mg", dose: "1-0-0", timing: "After breakfast", days: 30, qty: 30 }] },
      ],
      bills: [
        { id: "INV-305", uhid: "HMS-2026-1042", rxId: "RX-9012", date: lastMonth, consultFee: 500, medCost: 180,
          lines: [{ label: "Consultation · Dr. Ananya Sharma", amount: 500 }, { label: "Amlodipine 5mg × 30 (Batch B-88)", amount: 180 }],
          discountPct: 0, total: 680, status: "PAID", mode: "UPI" },
      ],
      inventory: {
        "Amlodipine 5mg": { batch: "B-88", stock: 100, price: 6.0, reorder: 40, expiry: isoDate(240) },
        "Paracetamol 500mg": { batch: "B-12", stock: 200, price: 2.0, reorder: 80, expiry: isoDate(400) },
        "Metformin 500mg": { batch: "B-41", stock: 18, price: 3.5, reorder: 50, expiry: isoDate(300) },
        "Azithromycin 500mg": { batch: "B-07", stock: 60, price: 22.0, reorder: 20, expiry: isoDate(21) },
        "Pantoprazole 40mg": { batch: "B-33", stock: 120, price: 4.0, reorder: 40, expiry: isoDate(500) },
        "Cetirizine 10mg": { batch: "B-19", stock: 8, price: 1.5, reorder: 30, expiry: isoDate(180) },
        "Atorvastatin 10mg": { batch: "B-52", stock: 90, price: 5.5, reorder: 30, expiry: isoDate(365) },
      },
      log: [
        { at: Date.now() - 3600e3, kind: "sms", text: "SMS to 98xxxx3210: OPD booked with Dr. Ananya Sharma, 10:00 AM." },
        { at: Date.now() - 1800e3, kind: "audit", text: "Token 1 issued to Imran Qureshi (HMS-2026-1044)." },
        { at: Date.now() - 1500e3, kind: "audit", text: "Token 2 issued to Sneha Kapoor (HMS-2026-1043)." },
      ],
    };
  }

  global.HMSData = { seed, SLOTS, DEPARTMENTS, USERS, isoDate };
})(window);
