# City General Hospital — Hospital Management System

A working prototype of the Hospital Management System (HMS) designed in the **Software Engineering Lab (CCS-351 / CAI 351), Experiments 1–14**, Centre for Advanced Studies, AKTU (session 2026-27).

It automates the outpatient flow described in the SRS: patient registration with a unique UHID, 15-minute OPD slot booking with double-booking protection, queue tokens, EMR and e-prescriptions, pharmacy dispensing from batch stock with reorder and expiry alerts, and one unified invoice per visit.

> Demo only. It runs entirely in the browser; data is kept in `localStorage` and nothing is sent anywhere.

## Run it

Open `index.html` in any modern browser (double-click it). No install, no server.

Or serve the folder locally:

```
python -m http.server 8000
```

then visit http://localhost:8000.

## Walkthrough

1. **Meera Joshi (receptionist):** register a patient, book a slot, check them in to get a token.
2. **Dr. Ananya Sharma (doctor):** open the token from the queue, record vitals and diagnosis, prescribe Amlodipine 5mg 1-0-0 for 30 days, sign.
3. **Arjun Patel (pharmacist):** fetch by UHID and dispense. Stock drops 100 → 70 and an invoice of ₹680.00 is raised.
4. **Billing:** collect payment (optionally simulate a declined gateway payment or apply an insurance discount).
5. **Rohan Verma (patient):** the patient portal. Try opening `#/admin` as the patient to see the 403 (RBAC, TC-02).
6. **Kiran Desai (admin):** every module, doctor roster and tariffs, reports, CSV export, reset demo data.

The **Test suite** screen runs the lab's test cases live against the same code the screens use, and the **Project file** screen summarises each experiment and links it to the screen that implements it.

## How the experiments map to the code

| Experiment | Where |
|---|---|
| 1 · SDLC (Incremental, 22/25) | Three releases: Reception → Consultation → Pharmacy/Billing |
| 2–3 · SRS, FR-01…FR-12, NFR, RTM | `js/services.js` (each function is tagged with its FR) |
| 4–6 · Use case, class, sequence, activity | Screens in `js/app.js`; records in `js/data.js`; payment `alt` branch in `payBill()` |
| 7–8 · DFD, 4-layer architecture | Presentation `js/app.js` · RBAC `canAccess()` · services `js/services.js` · data `js/data.js` |
| 9 · Black-box test cases TC-01…TC-10 | `js/tests.js`, Test suite screen |
| 10 · Unit + integration tests | `python/hms_modules.py`, `python/test_hms.py` (and ported in `js/tests.js`) |
| 11 · Metrics, V(G) = 4 | `bookSlot()` and basis paths BP-1…BP-4 |
| 12 · Git | This repository's history (feature branch merged into `main`) |
| 13 · Risk register, 12-week WBS | Project file → Risk & plan |
| 14 · Mini project | `python/hms_miniproject.py` |

## Python modules (Experiments 10 and 14)

```
cd python
python -m unittest test_hms -v
python hms_miniproject.py
```

Expected: `Ran 4 tests … OK` and `UHID: HMS-2026-1001 | Token: 1 | Bill: Rs. 680.0`.

## Project structure

```
index.html          entry point
css/styles.css      styles
js/data.js          seed data (doctors, patients, inventory)
js/services.js      business logic: registration, booking, EMR, pharmacy, billing, RBAC
js/tests.js         in-browser test suite
js/project.js       project file screens (Experiments 1–14)
js/app.js           screens, routing and events
python/             Experiment 10 and 14 Python code and unit tests
```

Author: Asharv Soni · B.Tech CSE (AIML)
