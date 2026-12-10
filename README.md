# City General HMS: a Software Engineering lab project, built end to end

A working Hospital Management System built from the **Software Engineering Lab (CCS-351 / CAI 351)** case study, Experiments 1–14, by **Asharv Soni**, B.Tech CSE (AIML), Centre for Advanced Studies, AKTU (session 2026-27).

The app doesn't just implement the hospital workflow. It shows the engineering behind it. Switch on the **Engineering lens** and every screen shows:

- the **requirements** it satisfies (FR-01…FR-12, NFR-01…NFR-08)
- the **design** behind it: use cases, DFD processes, classes
- a **live sequence diagram** of your last click as it passes through the 4-layer architecture (Presentation → API & security → Business logic → Data / Gateways), with its response time checked against NFR-01
- the **test cases** that verify it, which you can run on the spot

> Demo only. It runs entirely in the browser: no server, no install. Data stays in the browser's `localStorage`.

## Run it on any laptop

1. On GitHub, click **Code → Download ZIP** and unzip it (or `git clone https://github.com/AsharvSoni/hospital-management-system.git`).
2. Double-click **`index.html`**. It opens in Chrome, Edge or Firefox.
3. Sign in with a demo account. Every account uses the password **`hms@2026`**, and clicking a name on the sign-in page fills the form.

| Account | Role |
|---|---|
| reception@hms.org | Receptionist (Meera Joshi) |
| doc109@hms.org | Doctor (Dr. Ananya Sharma, cardiology) |
| doc114@hms.org | Doctor (Dr. Rakesh Mehta, orthopedics) |
| pharmacy@hms.org | Pharmacist (Arjun Patel) |
| admin@hms.org | Administrator (Kiran Desai): sees everything |
| rohan@patient.hms.org | Patient (Rohan Verma, HMS-2026-1042) |

The Google fonts need internet; without it the app falls back to system fonts and works the same.

## A 5-minute showcase

1. **Receptionist:** register a patient (try a 9-digit phone first to see the boundary-value check), search for a doctor, book a slot, check the patient in, and print the token.
2. Open **Queue board** in a second tab. It updates live as doctors call tokens.
3. **Doctor (doc109):** call the token in, record vitals and a diagnosis, tick an ECG, and prescribe Amlodipine 5mg 1-0-0 for 30 days. Sign, and the e-prescription prints.
4. **Lab orders:** enter the ECG result. It lands in the EMR and the patient gets an SMS.
5. **Administrator:** dispense in **Pharmacy** (stock 100 → 70), then collect payment in **Billing**. Tick "simulate a declined payment" first to run the sequence diagram's `alt` branch.
6. **SMS outbox:** every confirmation, token, reminder and receipt, shown on a phone mock-up.
7. **Test lab:** 30 automated tests and a live requirements-traceability grid. **Metrics & risks:** cyclomatic complexity measured from the running code (`bookSlot()` = 4, as in Experiment 11) and the six risks with live indicators.
8. Sign in as the **patient**, then open `#/admin` to see the 403. Type three wrong passwords for any account to see the lockout.

## Features, mapped to the lab file

| Lab file | In the app |
|---|---|
| Exp 1 · Incremental SDLC (22/25) | Sidebar grouped into Release 1 (front desk), 2 (clinical), 3 (pharmacy & billing) |
| Exp 2–3 · SRS, FR/NFR, RTM | Requirement tags on every screen; live traceability grid in Test lab |
| FR-01 · Login & RBAC | Email + password sign-in, salted SHA-256 hashes, lockout after 3 failures, route and action-level RBAC |
| FR-02 · Registration | UHID generation, printed wristband, duplicate-phone check |
| FR-03/04 · Search & booking | Doctor search by name/specialty, duty days, 15-min slots, double-booking blocked, next-available suggestion (UC-03 alt 2a) |
| FR-05 · Queue | Sequential tokens, printable slip, waiting-hall queue board |
| FR-06/07 · EMR & e-Rx | Vitals, diagnosis, allergy warning, visit timeline, printable e-prescription |
| UC-08 · Lab tests | Lab orders, results with high/low flags, fees on the invoice |
| FR-08/09 · Pharmacy | Dispense by UHID, all-or-nothing stock deduction, reorder and expiry alerts, batch receiving, stock ledger |
| FR-10 · Billing | Unified invoice (consultation + medicines + lab), insurance discount up to 50%, UPI/card/cash, declined-payment path, receipts |
| FR-11 · SMS | Booking confirmations, 2-hour reminders, report and receipt SMS, outbox with phone view |
| FR-12 · Administration | Roster, duty days, tariffs, staff accounts, 7-day revenue and visit reports, CSV export, audit log |
| NFR-03 · Session control | Auto-lock after 10 idle minutes (1 minute in demo mode) |
| NFR-05 / R-05 · Reliability | Backup to JSON and restore |
| Exp 6 · Sequence diagram | Live trace in the Engineering lens |
| Exp 8 · 4-layer architecture | `js/app.js` → `js/core.js` → `js/services.js` → `js/data.js` |
| Exp 9–10 · Testing | 30 in-app tests: black-box TC-01…TC-19, unit UT-1…3, integration IT-1, basis paths BP-1…4, mini project MP-01…03 |
| Exp 11 · Metrics | LOC and V(G) per function measured live, function points |
| Exp 12 · Git | This repository's history uses feature branches merged into `main` |
| Exp 13 · Risk | Risk register with live indicators and a heat map |
| Exp 14 · Mini project | `python/hms_miniproject.py` |

## Project structure

```
index.html            entry point
css/styles.css        styles
js/core.js            Layer 2: SHA-256, RBAC gateway, request tracer
js/data.js            Layer 4: seed data
js/services.js        Layer 3: registration, booking, EMR, lab, pharmacy, billing, SMS, admin
js/engineering.js     Engineering lens catalogue (FR, NFR, use cases, design notes) and complexity analyser
js/tests.js           in-browser test suite
js/app.js             Layer 1: screens, routing, events
python/               Experiment 10 and 14 Python code with unittest
```

## Python modules (Experiments 10 and 14)

```
cd python
python -m unittest test_hms -v
python hms_miniproject.py
```
