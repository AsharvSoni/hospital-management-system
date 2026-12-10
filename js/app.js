/* Presentation layer (Layer 1). Hash router + role-based screens. */
(function () {
  "use strict";
  const H = window.HMS, D = window.HMSData;
  const KEY = "hms-demo-state-v1";
  const SKEY = "hms-demo-user";

  /* ---------- state ---------- */
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const s = JSON.parse(raw);
        if (s.version === 1) { s.today = D.isoDate(0); return s; }
      }
    } catch (e) { /* fall through to seed */ }
    return D.seed();
  }
  let S = load();
  const ui = { selectedSlot: null, bookDoctor: "DOC-109", bookDept: "D-CARD", bookDate: S.today, doctorView: "DOC-109",
    activeAppt: null, rxRows: [{ drug: "", dose: "1-0-1", timing: "After food", days: 5 }], pharmaUhid: "", billId: null, projectTab: "sdlc", testResults: null };
  function save() { localStorage.setItem(KEY, JSON.stringify(S)); }
  function currentUser() { const id = sessionStorage.getItem(SKEY); return D.USERS.find(u => u.id === id) || null; }

  /* ---------- helpers ---------- */
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const rupee = n => `₹${Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const $ = sel => document.querySelector(sel);
  const pat = uhid => S.patients[uhid] || { name: "Unknown", uhid };
  const fmtDate = iso => new Date(iso + "T00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  const timeAgo = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`; };
  const statusChip = st => `<span class="chip chip-${st.toLowerCase().replace(/_/g, "-")}">${esc(st.replace(/_/g, " ").toLowerCase())}</span>`;

  function toast(msg, kind = "ok") {
    const el = document.createElement("div");
    el.className = `toast toast-${kind}`;
    el.setAttribute("role", kind === "err" ? "alert" : "status");
    el.textContent = msg;
    $("#toasts").appendChild(el);
    setTimeout(() => el.classList.add("out"), 3600);
    setTimeout(() => el.remove(), 4000);
  }
  function attempt(fn, okMsg) {
    try { const r = fn(); save(); if (okMsg) toast(typeof okMsg === "function" ? okMsg(r) : okMsg); render(); return r; }
    catch (e) { if (e instanceof H.HMSError) { toast(e.message, "err"); return null; } throw e; }
  }

  /* wristband: the UHID treated as the printed band a patient wears */
  function wristband(p, extra = "") {
    return `<div class="band" aria-label="Patient wristband">
      <div class="band-id">${esc(p.uhid)}</div>
      <div class="band-name">${esc(p.name)}</div>
      <div class="band-meta">${esc(p.age)}${esc(p.gender && p.gender !== "—" ? p.gender : "")} &nbsp; ${esc(p.bloodGroup || "")} &nbsp; Allergies: ${esc(p.allergies || "None")}</div>
      ${extra}
      <div class="band-code" aria-hidden="true">${barcode(p.uhid)}</div>
    </div>`;
  }
  function barcode(text) {
    let x = 0, bars = "";
    for (const ch of text) {
      const c = ch.charCodeAt(0);
      for (let i = 0; i < 4; i++) { const w = ((c >> i) & 1) + 1; if (i % 2 === 0) bars += `<rect x="${x}" y="0" width="${w}" height="22"/>`; x += w + 1; }
    }
    return `<svg viewBox="0 0 ${x} 22" preserveAspectRatio="none">${bars}</svg>`;
  }

  /* ---------- routes ---------- */
  const NAV = [
    { route: "dashboard", label: "Today" },
    { route: "portal", label: "My health" },
    { route: "reception", label: "Reception" },
    { route: "doctor", label: "Consultation" },
    { route: "pharmacy", label: "Pharmacy" },
    { route: "billing", label: "Billing" },
    { route: "admin", label: "Administration" },
  ];
  const ABOUT = [
    { route: "tests", label: "Test suite" },
    { route: "project", label: "Project file" },
  ];

  function route() { return (location.hash.replace(/^#\/?/, "") || "").split("?")[0]; }

  function render() {
    const user = currentUser();
    const app = $("#app");
    if (!user) { app.innerHTML = viewLogin(); document.title = "Sign in · City General HMS"; return; }
    let r = route();
    const home = user.role === "patient" ? "portal" : "dashboard";
    if (!r) { location.replace(`#/${home}`); return; }
    const allowed = H.canAccess(user.role, r);
    const views = { dashboard: viewDashboard, portal: viewPortal, reception: viewReception, doctor: viewDoctor, pharmacy: viewPharmacy, billing: viewBilling, admin: viewAdmin, tests: viewTests, project: window.HMSProject.view };
    const body = !views[r] ? viewNotFound() : allowed ? views[r](user) : viewForbidden(r, user);
    const item = [...NAV, ...ABOUT].find(n => n.route === r);
    document.title = `${item ? item.label : "Not found"} · City General HMS`;
    app.innerHTML = `
      <div class="shell">
        <aside class="side">
          <a class="brand" href="#/${home}"><span class="brand-mark" aria-hidden="true"></span><span>City General<br><small>Hospital Management</small></span></a>
          <nav aria-label="Modules">
            ${NAV.filter(n => H.canAccess(user.role, n.route)).map(n => `<a href="#/${n.route}" class="${r === n.route ? "on" : ""}" ${r === n.route ? 'aria-current="page"' : ""}>${n.label}</a>`).join("")}
            <div class="side-gap">About this project</div>
            ${ABOUT.map(n => `<a href="#/${n.route}" class="${r === n.route ? "on" : ""}" ${r === n.route ? 'aria-current="page"' : ""}>${n.label}</a>`).join("")}
          </nav>
          <div class="who">
            <div class="who-name">${esc(user.name)}</div>
            <div class="who-role">${esc(user.title)}</div>
            <button class="linkish" data-action="logout">Sign out</button>
          </div>
        </aside>
        <main class="main" id="main" tabindex="-1">${body}</main>
      </div>`;
    if (r === "tests" && !ui.testResults) runTests();
  }

  /* ---------- login (FR-01) ---------- */
  function viewLogin() {
    return `<div class="login">
      <div class="login-intro">
        <div class="brand big"><span class="brand-mark" aria-hidden="true"></span><span>City General Hospital</span></div>
        <h1>Outpatient desk, consultation room, pharmacy and billing counter on one record.</h1>
        <p>A working prototype of the Hospital Management System designed in the Software Engineering Lab (CCS-351), Experiments 1–14. Pick a role to sign in; each role sees only the screens it is allowed to use.</p>
        <p class="fine">Demo only. Data stays in this browser and resets with “Reset demo data”.</p>
      </div>
      <div class="login-roles" role="list">
        ${D.USERS.map(u => `<button class="role" role="listitem" data-action="login" data-id="${u.id}">
            <span class="role-name">${esc(u.name)}</span>
            <span class="role-title">${esc(u.title)}</span>
            <span class="role-tag">${esc(u.role)}</span>
          </button>`).join("")}
      </div>
    </div>`;
  }

  function viewForbidden(r) {
    return `<section class="empty-state">
      <div class="code">403</div>
      <h1>Access denied</h1>
      <p>Your role can't open <strong>/${esc(r)}</strong>. The attempt was written to the audit log (TC-02, RBAC).</p>
      <a class="btn" href="#/">Back to your home screen</a>
    </section>`;
  }
  function viewNotFound() { return `<section class="empty-state"><div class="code">404</div><h1>No such screen</h1><a class="btn" href="#/">Go home</a></section>`; }

  /* ---------- dashboard ---------- */
  function viewDashboard(user) {
    const todays = S.appointments.filter(a => a.date === S.today && a.status !== "CANCELLED");
    const queue = todays.filter(a => a.status === "CHECKED_IN").sort((a, b) => a.token - b.token);
    const revenue = S.bills.filter(b => b.status === "PAID" && b.date === S.today).reduce((t, b) => t + b.total, 0);
    const alerts = H.stockAlerts(S);
    const pendingRx = S.prescriptions.filter(r => r.status === "PENDING_DISPENSE").length;
    const unpaid = S.bills.filter(b => b.status === "UNPAID").length;
    return `
      <header class="page-head">
        <h1>Today at the OPD</h1>
        <p>${fmtDate(S.today)}. Signed in as ${esc(user.name)}.</p>
      </header>
      <div class="stats">
        <div class="stat"><b>${todays.length}</b><span>appointments today</span></div>
        <div class="stat"><b>${queue.length}</b><span>waiting in queue</span></div>
        <div class="stat"><b>${pendingRx}</b><span>prescriptions to dispense</span></div>
        <div class="stat"><b>${unpaid}</b><span>invoices unpaid</span></div>
        <div class="stat"><b>${rupee(revenue)}</b><span>collected today</span></div>
      </div>
      <div class="grid-2">
        <section class="panel">
          <h2>Queue board</h2>
          ${queue.length ? `<ol class="queue">${queue.map(a => { const d = H.doctor(S, a.doctorId); return `<li><span class="tok">${a.token}</span><span><strong>${esc(pat(a.uhid).name)}</strong><br><small>${esc(d.name)} · ${esc(a.slot)}</small></span></li>`; }).join("")}</ol>` : `<p class="muted">Nobody is waiting. Check in a patient from Reception.</p>`}
        </section>
        <section class="panel">
          <h2>Pharmacy alerts</h2>
          ${alerts.length ? `<ul class="alerts">${alerts.map(a => `<li class="al-${a.kind}">${esc(a.text)}</li>`).join("")}</ul>` : `<p class="muted">Stock and expiry are all within limits.</p>`}
        </section>
      </div>
      <section class="panel">
        <h2>Activity and SMS log</h2>
        <ul class="log">${S.log.slice(0, 12).map(l => `<li><span class="log-kind log-${l.kind}">${l.kind === "sms" ? "SMS" : "Audit"}</span><span>${esc(l.text)}</span><time>${timeAgo(l.at)}</time></li>`).join("")}</ul>
      </section>`;
  }

  /* ---------- booking widget (reception + patient portal) ---------- */
  function bookingWidget(fixedUhid) {
    const docs = S.doctors.filter(d => d.dept === ui.bookDept);
    if (!docs.find(d => d.id === ui.bookDoctor)) ui.bookDoctor = (docs.find(d => d.active) || docs[0]).id;
    const doc = H.doctor(S, ui.bookDoctor);
    return `<form class="stack" data-form="book">
      ${fixedUhid ? `<input type="hidden" name="uhid" value="${esc(fixedUhid)}">` : `
      <label>Patient UHID
        <input name="uhid" list="uhids" required placeholder="HMS-2026-1042" autocomplete="off">
        <datalist id="uhids">${Object.values(S.patients).map(p => `<option value="${p.uhid}">${esc(p.name)}</option>`).join("")}</datalist>
      </label>`}
      <div class="row">
        <label>Department
          <select name="dept" data-change="bookDept">${S.departments.map(d => `<option value="${d.id}" ${d.id === ui.bookDept ? "selected" : ""}>${esc(d.name)}</option>`).join("")}</select>
        </label>
        <label>Doctor
          <select name="doctor" data-change="bookDoctor">${docs.map(d => `<option value="${d.id}" ${d.id === ui.bookDoctor ? "selected" : ""}>${esc(d.name)}${d.active ? "" : " (on leave)"}</option>`).join("")}</select>
        </label>
        <label>Date
          <input type="date" name="date" value="${ui.bookDate}" min="${S.today}" data-change="bookDate">
        </label>
      </div>
      <fieldset class="slots">
        <legend>15-minute slots with ${esc(doc.name)} · fee ${rupee(doc.fee)}</legend>
        ${D.SLOTS.map(sl => {
          const free = H.isSlotFree(S, doc.id, ui.bookDate, sl);
          const sel = ui.selectedSlot === sl;
          return `<button type="button" class="slot ${free ? "" : "taken"} ${sel ? "sel" : ""}" data-action="pickSlot" data-slot="${sl}" ${free && doc.active ? "" : "disabled"} aria-pressed="${sel}">${sl}${free ? "" : "<small>booked</small>"}</button>`;
        }).join("")}
      </fieldset>
      ${doc.active ? "" : `<p class="warn">${esc(doc.name)} is on leave. Pick another doctor.</p>`}
      <button class="btn" type="submit">Confirm appointment</button>
    </form>`;
  }

  /* ---------- reception ---------- */
  function viewReception() {
    const todays = S.appointments.filter(a => a.date >= S.today && a.status !== "CANCELLED").sort((a, b) => (a.date + a.slot).localeCompare(b.date + b.slot));
    return `
      <header class="page-head"><h1>Reception</h1><p>Register walk-ins, book OPD slots and check patients in for a queue token.</p></header>
      <div class="grid-2 wide-right">
        <section class="panel">
          <h2>Register a patient</h2>
          <form class="stack" data-form="register">
            <label>Full name <input name="name" required autocomplete="off"></label>
            <div class="row">
              <label>Age <input name="age" type="number" min="0" max="120" required></label>
              <label>Gender <select name="gender"><option>M</option><option>F</option><option>Other</option></select></label>
              <label>Blood group <select name="bloodGroup">${["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"].map(b => `<option>${b}</option>`).join("")}</select></label>
            </div>
            <label>Mobile number <input name="phone" inputmode="numeric" placeholder="10 digits" required></label>
            <label>Known allergies <input name="allergies" placeholder="None"></label>
            <button class="btn" type="submit">Register and issue UHID</button>
          </form>
        </section>
        <section class="panel">
          <h2>Book an OPD appointment</h2>
          ${bookingWidget()}
        </section>
      </div>
      <section class="panel">
        <h2>Upcoming appointments</h2>
        <div class="table-wrap"><table>
          <thead><tr><th>Date</th><th>Slot</th><th>Patient</th><th>Doctor</th><th>Status</th><th>Token</th><th><span class="sr">Actions</span></th></tr></thead>
          <tbody>${todays.map(a => `<tr>
            <td>${fmtDate(a.date)}</td><td>${a.slot}</td>
            <td><strong>${esc(pat(a.uhid).name)}</strong><br><small>${a.uhid}</small></td>
            <td>${esc(H.doctor(S, a.doctorId).name)}</td>
            <td>${statusChip(a.status)}</td>
            <td>${a.token ? `<span class="tok sm">${a.token}</span>` : "—"}</td>
            <td class="actions">${a.status === "BOOKED" ? `<button class="btn sm" data-action="checkin" data-id="${a.id}" ${a.date !== S.today ? "disabled title='Check-in opens on the day'" : ""}>Check in</button> <button class="btn ghost sm" data-action="cancelAppt" data-id="${a.id}">Cancel</button>` : a.token ? `<button class="btn ghost sm" data-action="showToken" data-id="${a.id}">Print token</button>` : ""}</td>
          </tr>`).join("") || `<tr><td colspan="7" class="muted">No upcoming appointments. Book one above.</td></tr>`}</tbody>
        </table></div>
      </section>`;
  }

  function tokenSlip(a) {
    const p = pat(a.uhid), d = H.doctor(S, a.doctorId), dp = H.dept(S, d.dept);
    return `<div class="slip">
      <div class="slip-head">City General Hospital · OPD token</div>
      <div class="slip-token">${a.token}</div>
      <dl>
        <dt>Patient</dt><dd>${esc(p.name)}</dd>
        <dt>UHID</dt><dd>${esc(p.uhid)}</dd>
        <dt>Doctor</dt><dd>${esc(d.name)}</dd>
        <dt>Room</dt><dd>${esc(dp.name)}, ${esc(dp.floor)}</dd>
        <dt>Slot</dt><dd>${esc(a.slot)}, ${fmtDate(a.date)}</dd>
      </dl>
      <div class="band-code" aria-hidden="true">${barcode(p.uhid)}</div>
    </div>`;
  }

  /* ---------- doctor workbench ---------- */
  function viewDoctor(user) {
    const docId = user.role === "doctor" ? user.doctorId : ui.doctorView;
    const doc = H.doctor(S, docId);
    const queue = S.appointments.filter(a => a.doctorId === docId && a.date === S.today && a.status === "CHECKED_IN").sort((a, b) => a.token - b.token);
    if (ui.activeAppt && !queue.find(a => a.id === ui.activeAppt)) ui.activeAppt = null;
    const a = ui.activeAppt ? S.appointments.find(x => x.id === ui.activeAppt) : null;
    let detail = `<section class="panel empty"><h2>No patient open</h2><p class="muted">${queue.length ? "Call the next token from the queue." : "The queue is empty. Ask reception to check a patient in."}</p></section>`;
    if (a) {
      const p = pat(a.uhid);
      const history = S.consultations.filter(c => c.uhid === p.uhid).sort((x, y) => y.date.localeCompare(x.date));
      const drugs = Object.keys(S.inventory);
      detail = `<section class="panel">
        <div class="consult-top">
          ${wristband(p, `<div class="band-token">Token ${a.token}</div>`)}
          <div class="history">
            <h3>Visit history</h3>
            ${history.length ? history.map(c => { const rx = S.prescriptions.find(r => r.consultId === c.id); return `<div class="visit"><b>${fmtDate(c.date)}</b> · ${esc(c.diagnosis)}<br><small>BP ${esc(c.vitals.bp || "—")}, temp ${esc(c.vitals.temp || "—")}°F${rx ? ` · Rx: ${rx.items.map(i => esc(i.drug)).join(", ")}` : ""}</small></div>`; }).join("") : `<p class="muted">First visit.</p>`}
          </div>
        </div>
        <form class="stack" data-form="consult">
          <div class="row">
            <label>Blood pressure <input name="bp" placeholder="128/82"></label>
            <label>Temperature °F <input name="temp" placeholder="98.6"></label>
            <label>Pulse /min <input name="pulse" placeholder="76"></label>
          </div>
          <label>Diagnosis <input name="diagnosis" required placeholder="e.g. Mild essential hypertension"></label>
          <label>Clinical notes <textarea name="notes" rows="2"></textarea></label>
          <fieldset class="labs"><legend>Order lab tests (optional)</legend>
            ${["ECG", "Lipid profile", "CBC", "HbA1c", "X-ray"].map(t => `<label class="check"><input type="checkbox" name="labs" value="${t}"> ${t}</label>`).join("")}
          </fieldset>
          <fieldset class="rx"><legend>e-Prescription</legend>
            <div class="rx-head" aria-hidden="true"><span>Medicine</span><span>Dose</span><span>When</span><span>Days</span><span>Qty</span><span></span></div>
            ${ui.rxRows.map((r, i) => {
              const perDay = r.dose.split("-").reduce((t, n) => t + (Number(n) || 0), 0);
              const qty = perDay * (Number(r.days) || 0);
              return `<div class="rx-row">
                <select aria-label="Medicine ${i + 1}" data-rx="${i}" data-field="drug"><option value="">Choose…</option>${drugs.map(d => `<option ${d === r.drug ? "selected" : ""}>${d}</option>`).join("")}</select>
                <select aria-label="Dose ${i + 1}" data-rx="${i}" data-field="dose">${["1-0-0", "0-0-1", "1-0-1", "1-1-1", "0-1-0"].map(d => `<option ${d === r.dose ? "selected" : ""}>${d}</option>`).join("")}</select>
                <select aria-label="Timing ${i + 1}" data-rx="${i}" data-field="timing">${["After food", "Before food", "After breakfast", "At bedtime"].map(d => `<option ${d === r.timing ? "selected" : ""}>${d}</option>`).join("")}</select>
                <input aria-label="Days ${i + 1}" type="number" min="1" max="90" value="${r.days}" data-rx="${i}" data-field="days">
                <output>${r.drug ? qty : "—"}</output>
                <button type="button" class="btn ghost sm" data-action="rxRemove" data-i="${i}" aria-label="Remove medicine ${i + 1}">Remove</button>
              </div>`;
            }).join("")}
            <button type="button" class="btn ghost sm" data-action="rxAdd">Add medicine</button>
          </fieldset>
          <button class="btn" type="submit">Sign and send to pharmacy</button>
        </form>
      </section>`;
    }
    return `
      <header class="page-head"><h1>Consultation room</h1><p>${esc(doc.name)} · ${esc(H.dept(S, doc.dept).name)}</p>
        ${user.role === "admin" ? `<label class="inline">Viewing as <select data-change="doctorView">${S.doctors.map(d => `<option value="${d.id}" ${d.id === docId ? "selected" : ""}>${esc(d.name)}</option>`).join("")}</select></label>` : ""}
      </header>
      <div class="grid-doc">
        <section class="panel">
          <h2>Queue (${queue.length})</h2>
          ${queue.length ? `<ol class="queue pick">${queue.map(q => `<li><button data-action="openAppt" data-id="${q.id}" class="${ui.activeAppt === q.id ? "on" : ""}"><span class="tok">${q.token}</span><span><strong>${esc(pat(q.uhid).name)}</strong><br><small>${q.slot} · ${q.uhid}</small></span></button></li>`).join("")}</ol>` : `<p class="muted">No one waiting.</p>`}
        </section>
        ${detail}
      </div>`;
  }

  /* ---------- pharmacy ---------- */
  function viewPharmacy() {
    const q = ui.pharmaUhid.trim().toUpperCase();
    const pending = S.prescriptions.filter(r => r.status === "PENDING_DISPENSE" && (!q || r.uhid.includes(q) || pat(r.uhid).name.toUpperCase().includes(q)));
    const alerts = H.stockAlerts(S);
    return `
      <header class="page-head"><h1>Pharmacy counter</h1><p>Fetch e-prescriptions by UHID, dispense from batch stock and raise the invoice.</p></header>
      <section class="panel">
        <form class="search" data-form="pharmaSearch" role="search">
          <label>UHID or patient name <input name="q" value="${esc(ui.pharmaUhid)}" placeholder="HMS-2026-1044"></label>
          <button class="btn" type="submit">Fetch prescriptions</button>
          ${q ? `<button class="btn ghost" type="button" data-action="pharmaClear">Show all</button>` : ""}
        </form>
        ${pending.length ? pending.map(rx => {
          const p = pat(rx.uhid), d = H.doctor(S, rx.doctorId);
          let total = 0;
          const rows = rx.items.map(i => { const inv = S.inventory[i.drug]; const cost = i.qty * inv.price; total += cost; const short = inv.stock < i.qty;
            return `<tr class="${short ? "short" : ""}"><td>${esc(i.drug)}</td><td>${esc(i.dose)} · ${esc(i.timing)} · ${i.days} days</td><td>${i.qty}</td><td>${inv.batch}</td><td>${inv.stock}${short ? " <b>short</b>" : ""}</td><td class="num">${rupee(cost)}</td></tr>`; }).join("");
          return `<article class="rx-card">
            <header><strong>${esc(rx.id)}</strong> for ${esc(p.name)} (${rx.uhid}) · by ${esc(d.name)} · ${fmtDate(rx.date)}</header>
            <div class="table-wrap"><table><thead><tr><th>Medicine</th><th>Directions</th><th>Qty</th><th>Batch</th><th>In stock</th><th class="num">Cost</th></tr></thead><tbody>${rows}</tbody>
            <tfoot><tr><td colspan="5">Consultation fee ${rupee(d.fee)} is added on the invoice</td><td class="num"><b>${rupee(total)}</b></td></tr></tfoot></table></div>
            <button class="btn" data-action="dispense" data-id="${rx.id}">Dispense and raise invoice</button>
          </article>`;
        }).join("") : `<p class="muted">${q ? `No pending prescriptions for “${esc(ui.pharmaUhid)}”.` : "No prescriptions waiting. They appear here as soon as a doctor signs one."}</p>`}
      </section>
      <section class="panel">
        <h2>Batch inventory</h2>
        ${alerts.length ? `<ul class="alerts inline">${alerts.map(a => `<li class="al-${a.kind}">${esc(a.text)}</li>`).join("")}</ul>` : ""}
        <div class="table-wrap"><table>
          <thead><tr><th>Medicine</th><th>Batch</th><th class="num">Stock</th><th class="num">Reorder at</th><th>Expiry</th><th class="num">Unit price</th><th><span class="sr">Actions</span></th></tr></thead>
          <tbody>${Object.entries(S.inventory).map(([name, it]) => { const low = it.stock < it.reorder; const exp = (new Date(it.expiry) - new Date(S.today)) / 864e5 <= 30;
            return `<tr><td>${esc(name)}</td><td>${it.batch}</td><td class="num ${low ? "bad" : ""}">${it.stock}</td><td class="num">${it.reorder}</td><td class="${exp ? "bad" : ""}">${fmtDate(it.expiry)}</td><td class="num">${rupee(it.price)}</td><td class="actions"><button class="btn ghost sm" data-action="restock" data-drug="${esc(name)}">Receive 100</button></td></tr>`; }).join("")}</tbody>
        </table></div>
      </section>`;
  }

  /* ---------- billing ---------- */
  function viewBilling() {
    const bills = [...S.bills].sort((a, b) => (a.status === b.status ? b.id.localeCompare(a.id) : a.status === "UNPAID" ? -1 : 1));
    const b = ui.billId ? S.bills.find(x => x.id === ui.billId) : bills.find(x => x.status === "UNPAID");
    const unbilled = S.consultations.filter(c => !S.prescriptions.some(r => r.consultId === c.id) && !S.bills.some(x => x.consultId === c.id) && c.date === S.today);
    let detail = `<section class="panel empty"><h2>No invoice selected</h2><p class="muted">Invoices are raised when the pharmacy dispenses a prescription.</p></section>`;
    if (b) {
      const p = pat(b.uhid);
      detail = `<section class="panel invoice">
        <header class="inv-head"><div><h2>Invoice ${esc(b.id)}</h2><p>${esc(p.name)} · ${esc(p.uhid)} · ${fmtDate(b.date)}</p></div>${statusChip(b.status)}</header>
        <table class="lines"><tbody>${b.lines.map(l => `<tr><td>${esc(l.label)}</td><td class="num">${rupee(l.amount)}</td></tr>`).join("")}</tbody>
          <tfoot>
            <tr><td>Subtotal</td><td class="num">${rupee(b.consultFee + b.medCost)}</td></tr>
            ${b.status === "PAID" && b.discountPct ? `<tr><td>Insurance discount ${b.discountPct}%</td><td class="num">−${rupee((b.consultFee + b.medCost) - b.total)}</td></tr>` : ""}
            <tr class="grand"><td>${b.status === "PAID" ? `Paid by ${esc(b.mode)}` : "Amount due"}</td><td class="num" id="due">${rupee(b.total)}</td></tr>
          </tfoot></table>
        ${b.status === "UNPAID" ? `<form class="stack" data-form="pay" data-id="${b.id}">
          <div class="row">
            <label>Payment mode <select name="mode"><option>UPI</option><option>Card</option><option>Cash</option></select></label>
            <label>Insurance discount % <input name="discount" type="number" min="0" max="50" value="0" data-live="discount" data-base="${b.consultFee + b.medCost}"></label>
          </div>
          <label class="check"><input type="checkbox" name="decline"> Simulate a declined gateway payment</label>
          <button class="btn" type="submit">Collect payment</button>
        </form>` : `<button class="btn ghost" data-action="print">Print receipt</button>`}
      </section>`;
    }
    return `
      <header class="page-head"><h1>Billing</h1><p>One invoice per visit: consultation fee plus dispensed medicines.</p></header>
      ${unbilled.length ? `<section class="panel"><h2>Consultations with no medicines</h2>${unbilled.map(c => `<div class="row-line"><span>${esc(pat(c.uhid).name)} · ${esc(c.diagnosis)}</span><button class="btn sm" data-action="billConsult" data-id="${c.id}">Raise consultation invoice</button></div>`).join("")}</section>` : ""}
      <div class="grid-doc">
        <section class="panel">
          <h2>Invoices</h2>
          <ul class="inv-list">${bills.map(x => `<li><button data-action="openBill" data-id="${x.id}" class="${b && b.id === x.id ? "on" : ""}"><span><strong>${x.id}</strong><br><small>${esc(pat(x.uhid).name)}</small></span><span class="num">${rupee(x.total)}<br>${statusChip(x.status)}</span></button></li>`).join("")}</ul>
        </section>
        ${detail}
      </div>`;
  }

  /* ---------- admin ---------- */
  function viewAdmin() {
    const byDept = S.departments.map(dp => {
      const ids = S.doctors.filter(d => d.dept === dp.id).map(d => d.id);
      const visits = S.appointments.filter(a => ids.includes(a.doctorId) && a.date === S.today && a.status !== "CANCELLED").length;
      return { name: dp.name, visits };
    });
    const max = Math.max(1, ...byDept.map(d => d.visits));
    const paid = S.bills.filter(b => b.status === "PAID");
    return `
      <header class="page-head"><h1>Administration</h1><p>Doctor rosters, consultation tariffs and daily reports.</p></header>
      <section class="panel">
        <h2>Doctor roster and tariffs</h2>
        <div class="table-wrap"><table>
          <thead><tr><th>ID</th><th>Doctor</th><th>Department</th><th>Qualification</th><th class="num">Consultation fee</th><th>On duty</th></tr></thead>
          <tbody>${S.doctors.map(d => `<tr><td>${d.id}</td><td>${esc(d.name)}</td><td>${esc(H.dept(S, d.dept).name)}</td><td>${esc(d.qualification)}</td>
            <td class="num"><input class="fee" type="number" min="0" step="50" value="${d.fee}" data-fee="${d.id}" aria-label="Fee for ${esc(d.name)}"></td>
            <td><label class="switch"><input type="checkbox" data-active="${d.id}" ${d.active ? "checked" : ""}><span>${d.active ? "On duty" : "On leave"}</span></label></td></tr>`).join("")}</tbody>
        </table></div>
      </section>
      <div class="grid-2">
        <section class="panel">
          <h2>OPD visits today by department</h2>
          <div class="bars">${byDept.map(d => `<div class="bar-row"><span>${esc(d.name)}</span><span class="bar"><i style="width:${(d.visits / max) * 100}%"></i></span><b>${d.visits}</b></div>`).join("")}</div>
        </section>
        <section class="panel">
          <h2>Revenue</h2>
          <p class="big-num">${rupee(paid.reduce((t, b) => t + b.total, 0))}</p>
          <p class="muted">${paid.length} paid invoices · consultation ${rupee(paid.reduce((t, b) => t + b.total * (b.consultFee / (b.consultFee + b.medCost || 1)), 0))}, pharmacy ${rupee(paid.reduce((t, b) => t + b.total * (b.medCost / (b.consultFee + b.medCost || 1)), 0))}</p>
          <div class="btn-row">
            <button class="btn" data-action="exportCsv">Export OPD report (CSV)</button>
            <button class="btn danger" data-action="reset">Reset demo data</button>
          </div>
        </section>
      </div>`;
  }

  /* ---------- patient portal ---------- */
  function viewPortal(user) {
    const p = S.patients[user.uhid];
    const appts = S.appointments.filter(a => a.uhid === p.uhid).sort((a, b) => (b.date + b.slot).localeCompare(a.date + a.slot));
    const rxs = S.prescriptions.filter(r => r.uhid === p.uhid);
    const bills = S.bills.filter(b => b.uhid === p.uhid);
    return `
      <header class="page-head"><h1>Hello, ${esc(p.name.split(" ")[0])}</h1><p>Book appointments, see your prescriptions and pay bills.</p></header>
      <div class="grid-2 wide-right">
        <section class="panel">${wristband(p)}
          <h2 class="mt">Your appointments</h2>
          <ul class="plain">${appts.map(a => `<li>${fmtDate(a.date)}, ${a.slot} · ${esc(H.doctor(S, a.doctorId).name)} ${statusChip(a.status)}${a.status === "BOOKED" ? ` <button class="linkish" data-action="cancelAppt" data-id="${a.id}">Cancel</button>` : ""}</li>`).join("") || "<li class='muted'>None yet.</li>"}</ul>
        </section>
        <section class="panel"><h2>Book an appointment</h2>${bookingWidget(p.uhid)}</section>
      </div>
      <div class="grid-2">
        <section class="panel"><h2>Prescriptions</h2>
          ${rxs.map(r => `<div class="visit"><b>${r.id}</b> · ${fmtDate(r.date)} ${statusChip(r.status)}<br>${r.items.map(i => `${esc(i.drug)}, ${esc(i.dose)} ${esc(i.timing.toLowerCase())}, ${i.days} days`).join("<br>")}</div>`).join("") || `<p class="muted">No prescriptions yet.</p>`}
        </section>
        <section class="panel"><h2>Bills</h2>
          ${bills.map(b => `<div class="row-line"><span><b>${b.id}</b> · ${fmtDate(b.date)}</span><span>${rupee(b.total)} ${statusChip(b.status)}</span></div>`).join("") || `<p class="muted">No bills.</p>`}
        </section>
      </div>`;
  }

  /* ---------- tests ---------- */
  function runTests() { ui.testResults = window.HMSTests.runAll(); render(); }
  function viewTests() {
    const res = ui.testResults || [];
    const pass = res.filter(r => r.pass).length;
    const pct = res.length ? Math.round((pass / res.length) * 100) : 0;
    const groups = [...new Set(res.map(r => r.group))];
    return `
      <header class="page-head"><h1>Test suite</h1><p>The test cases from Experiments 9, 10, 11 and 14, executed live against the same service code these screens use. Each case runs on a fresh copy of the seed data, so your demo data is untouched.</p></header>
      <section class="panel test-summary">
        <div class="ring" style="--p:${pct}"><span>${pass}/${res.length}</span></div>
        <div><p class="big-num">${pct}% passed</p><p class="muted">${groups.map(g => `${res.filter(r => r.group === g).length} ${g.toLowerCase()}`).join(", ")}</p></div>
        <button class="btn" data-action="runTests">Run all tests again</button>
      </section>
      ${groups.map(g => `<section class="panel"><h2>${g}</h2><div class="table-wrap"><table class="tests">
        <thead><tr><th>ID</th><th>Req.</th><th>Scenario</th><th>Expected</th><th>Actual</th><th>Result</th></tr></thead>
        <tbody>${res.filter(r => r.group === g).map(r => `<tr><td><b>${r.id}</b><br><small>${esc(r.module)}</small></td><td>${esc(r.req)}</td><td>${esc(r.scenario)}<br><small>${esc(r.technique)}</small></td><td>${esc(r.expected)}</td><td>${esc(r.actual)}</td><td>${r.pass ? `<span class="chip chip-paid">pass</span>` : `<span class="chip chip-unpaid">fail</span>`}<br><small>${r.ms.toFixed(2)} ms</small></td></tr>`).join("")}</tbody>
      </table></div></section>`).join("")}`;
  }

  /* ---------- modal ---------- */
  function modal(html, label) {
    const m = $("#modal");
    m.innerHTML = `<div class="modal-card" role="dialog" aria-modal="true" aria-label="${esc(label)}">${html}<div class="btn-row"><button class="btn" data-action="print">Print</button><button class="btn ghost" data-action="closeModal">Close</button></div></div>`;
    m.hidden = false;
    m.querySelector("[data-action=closeModal]").focus();
  }
  function closeModal() { const m = $("#modal"); m.hidden = true; m.innerHTML = ""; }

  /* ---------- events ---------- */
  document.addEventListener("click", e => {
    const t = e.target.closest("[data-action]");
    if (!t) { if (e.target.id === "modal") closeModal(); return; }
    const a = t.dataset.action, id = t.dataset.id;
    const user = currentUser();
    switch (a) {
      case "login": sessionStorage.setItem(SKEY, id); location.hash = ""; render(); break;
      case "logout": sessionStorage.removeItem(SKEY); location.hash = ""; render(); break;
      case "pickSlot": ui.selectedSlot = t.dataset.slot; render(); break;
      case "checkin": { const ap = attempt(() => H.checkIn(S, id), r => `Token ${r.token} issued.`); if (ap) modal(tokenSlip(ap), "OPD token"); break; }
      case "showToken": modal(tokenSlip(S.appointments.find(x => x.id === id)), "OPD token"); break;
      case "cancelAppt": attempt(() => H.cancelAppointment(S, id), "Appointment cancelled."); break;
      case "openAppt": ui.activeAppt = id; ui.rxRows = [{ drug: "", dose: "1-0-1", timing: "After food", days: 5 }]; render(); break;
      case "rxAdd": syncRx(); ui.rxRows.push({ drug: "", dose: "1-0-1", timing: "After food", days: 5 }); render(); break;
      case "rxRemove": syncRx(); ui.rxRows.splice(Number(t.dataset.i), 1); if (!ui.rxRows.length) ui.rxRows.push({ drug: "", dose: "1-0-1", timing: "After food", days: 5 }); render(); break;
      case "dispense": { const b = attempt(() => H.dispensePrescription(S, id), r => `Dispensed. Invoice ${r.id} raised for ${rupee(r.total)}.`); if (b && user.role !== "doctor") { ui.billId = b.id; } break; }
      case "pharmaClear": ui.pharmaUhid = ""; render(); break;
      case "restock": attempt(() => H.restock(S, t.dataset.drug, 100), `Received 100 units of ${t.dataset.drug}.`); break;
      case "openBill": ui.billId = id; render(); break;
      case "billConsult": { const b = attempt(() => H.billConsultationOnly(S, id), r => `Invoice ${r.id} raised.`); if (b) { ui.billId = b.id; render(); } break; }
      case "print": window.print(); break;
      case "closeModal": closeModal(); break;
      case "runTests": runTests(); toast("Test suite finished."); break;
      case "exportCsv": exportCsv(); break;
      case "reset": if (confirm("Reset all demo data to the original seed?")) { S = D.seed(); save(); ui.testResults = null; ui.billId = null; ui.activeAppt = null; toast("Demo data reset."); render(); } break;
      case "projectTab": ui.projectTab = t.dataset.tab; render(); break;
    }
  });

  function syncRx() {
    document.querySelectorAll("[data-rx]").forEach(el => { const r = ui.rxRows[Number(el.dataset.rx)]; if (r) r[el.dataset.field] = el.dataset.field === "days" ? Number(el.value) : el.value; });
  }

  document.addEventListener("change", e => {
    const t = e.target;
    if (t.dataset.change) {
      const k = t.dataset.change; ui[k] = t.value;
      if (k === "bookDept" || k === "bookDoctor" || k === "bookDate") ui.selectedSlot = null;
      if (k === "doctorView") ui.activeAppt = null;
      // keep any typed UHID across the re-render
      const u = document.querySelector("[data-form=book] [name=uhid]"); const keep = u && u.type !== "hidden" ? u.value : null;
      render();
      if (keep) { const n = document.querySelector("[data-form=book] [name=uhid]"); if (n) n.value = keep; }
    }
    if (t.dataset.rx !== undefined) {
      const keep = {}; document.querySelectorAll("[data-form=consult] [name]").forEach(el => { if (el.type === "checkbox") { (keep[el.name] = keep[el.name] || []).push(el.checked); } else keep[el.name] = el.value; });
      syncRx(); render();
      document.querySelectorAll("[data-form=consult] [name]").forEach(el => { if (el.type === "checkbox") el.checked = keep[el.name].shift(); else if (keep[el.name] != null) el.value = keep[el.name]; });
    }
    if (t.dataset.fee) { const d = H.doctor(S, t.dataset.fee); d.fee = Math.max(0, Number(t.value) || 0); save(); toast(`${d.name}'s fee set to ${rupee(d.fee)}.`); }
    if (t.dataset.active) { const d = H.doctor(S, t.dataset.active); d.active = t.checked; H.addLog(S, "audit", `${d.name} marked ${d.active ? "on duty" : "on leave"}.`); save(); render(); }
  });

  document.addEventListener("input", e => {
    const t = e.target;
    if (t.dataset.live === "discount") {
      const pctv = Math.min(50, Math.max(0, Number(t.value) || 0));
      const due = $("#due"); if (due) due.textContent = rupee(H.calculateTotal(Number(t.dataset.base), 0, pctv));
    }
  });

  document.addEventListener("submit", e => {
    const f = e.target; if (!f.dataset.form) return;
    e.preventDefault();
    const fd = new FormData(f), v = Object.fromEntries(fd.entries());
    switch (f.dataset.form) {
      case "register": {
        const u = attempt(() => H.registerPatient(S, v), r => `Registered. UHID ${r}.`);
        if (u) modal(wristband(S.patients[u]), "Patient wristband");
        break;
      }
      case "book": {
        if (!ui.selectedSlot) { toast("Pick a free slot first.", "err"); return; }
        const uhid = v.uhid.trim().toUpperCase();
        attempt(() => H.bookSlot(S, { uhid, doctorId: ui.bookDoctor, date: ui.bookDate, slot: ui.selectedSlot }), r => { ui.selectedSlot = null; return `Booked ${r.slot} with ${H.doctor(S, r.doctorId).name}. SMS sent.`; });
        break;
      }
      case "consult": {
        syncRx();
        const items = ui.rxRows.filter(r => r.drug).map(r => ({ ...r, qty: r.dose.split("-").reduce((t, n) => t + Number(n), 0) * Number(r.days) }));
        const res = attempt(() => H.saveConsultation(S, { apptId: ui.activeAppt, vitals: { bp: v.bp, temp: v.temp, pulse: v.pulse }, diagnosis: v.diagnosis, notes: v.notes, labs: fd.getAll("labs"), items }),
          r => r.rx ? `Signed. ${r.rx.id} sent to pharmacy.` : "Signed. No medicines prescribed.");
        if (res) { ui.activeAppt = null; ui.rxRows = [{ drug: "", dose: "1-0-1", timing: "After food", days: 5 }]; render(); }
        break;
      }
      case "pharmaSearch": ui.pharmaUhid = v.q; render(); break;
      case "pay": {
        const b = attempt(() => H.payBill(S, f.dataset.id, { mode: v.mode, discountPct: Number(v.discount) || 0, simulateDecline: !!v.decline }), r => `Paid ${rupee(r.total)} by ${r.mode}. Receipt ready.`);
        if (!b) { save(); render(); }
        break;
      }
    }
  });

  document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("#modal").hidden) closeModal(); });

  function exportCsv() {
    const rows = [["Date", "Slot", "UHID", "Patient", "Doctor", "Department", "Status", "Token"]];
    S.appointments.forEach(a => { const d = H.doctor(S, a.doctorId); rows.push([a.date, a.slot, a.uhid, pat(a.uhid).name, d.name, H.dept(S, d.dept).name, a.status, a.token ?? ""]); });
    const csv = rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const link = Object.assign(document.createElement("a"), { href: url, download: `opd-report-${S.today}.csv` });
    link.click(); URL.revokeObjectURL(url);
    toast("OPD report exported.");
  }

  window.addEventListener("hashchange", () => { closeModal(); render(); const m = $("#main"); if (m) m.focus({ preventScroll: true }); window.scrollTo(0, 0); });
  window.HMSApp = { ui, render, get state() { return S; } };
  render();
})();
