/* Presentation layer (Layer 1): hash router, role-based screens and the Engineering lens. */
(function () {
  "use strict";
  const H = window.HMS, D = window.HMSData, C = window.HMSCore, E = window.HMSEng;
  const KEY = "hms-demo-state-v2", SKEY = "hms-demo-user", LKEY = "hms-lens";

  /* ---------- state ---------- */
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY) || "null");
      if (s && s.version === 2) { s.today = D.isoDate(0); return s; }
    } catch (e) { /* reseed */ }
    return D.seed();
  }
  let S = load();
  const freshRx = () => [{ drug: "", dose: "1-0-1", timing: "After food", days: 5 }];
  const ui = {
    bookQuery: "", bookDept: "all", bookDoctor: "DOC-109", bookDate: S.today, selectedSlot: null,
    activeAppt: null, rxRows: freshRx(), doctorView: "DOC-109", pharmaQ: "", billId: null, recordQ: "", recordUhid: null,
    apptQ: "", phoneUhid: "HMS-2026-1042", notifyFilter: "all", adminTab: "roster", auditKind: "all",
    testResults: null, lensResults: {}, lastTrace: null, locked: false, lastActive: Date.now(), loginError: "",
  };
  let lensOn = localStorage.getItem(LKEY) !== "off";
  function save() { S.savedAt = Date.now(); localStorage.setItem(KEY, JSON.stringify(S)); }
  function currentUser() { const id = sessionStorage.getItem(SKEY); return S.users.find(u => u.id === id && u.active) || null; }

  /* ---------- helpers ---------- */
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const rupee = n => `₹${Number(n).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const $ = sel => document.querySelector(sel);
  const pat = uhid => S.patients[uhid] || { name: "Unknown", uhid, phone: "", allergies: "" };
  const fmtDate = iso => new Date(`${iso}T00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  const fmtDay = iso => new Date(`${iso}T00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
  const timeAgo = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
  const clock = t => new Date(t).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
  const chip = st => `<span class="chip chip-${String(st).toLowerCase().replace(/_/g, "-")}">${esc(String(st).replace(/_/g, " ").toLowerCase())}</span>`;
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const tag = (...ids) => ids.map(id => `<span class="req" title="${esc(E.FR[id] || E.NFR[id] || E.UC[id] || id)}">${id}</span>`).join("");

  function toast(msg, kind = "ok") {
    const el = document.createElement("div");
    el.className = `toast toast-${kind}`;
    el.setAttribute("role", kind === "err" ? "alert" : "status");
    el.textContent = msg;
    $("#toasts").appendChild(el);
    setTimeout(() => el.classList.add("out"), 3800);
    setTimeout(() => el.remove(), 4200);
  }

  /* Every action: gateway (RBAC + trace) → service → save → re-render */
  function run(action, fn, okMsg, ctx) {
    const user = currentUser();
    try {
      const r = C.gateway(user, action, () => fn(), ctx);
      save();
      if (okMsg) toast(typeof okMsg === "function" ? okMsg(r) : okMsg);
      return r;
    } catch (e) {
      if (!(e instanceof C.HMSError)) throw e;
      if (/403/.test(e.message)) H.addLog(S, "security", `403: ${user ? user.role : "guest"} tried "${C.ACTIONS[action].label}".`);
      if (/already booked/.test(e.message)) H.addLog(S, "conflict", `Slot conflict blocked (${e.message}).`);
      save();
      toast(e.message, "err");
      return null;
    } finally {
      ui.lastTrace = C.Trace.history[0];
      render();
    }
  }

  /* Patient wristband: the UHID as the band a patient wears */
  function barcode(text) {
    let x = 0, bars = "";
    for (const ch of text) {
      const c = ch.charCodeAt(0);
      for (let i = 0; i < 4; i++) { const w = ((c >> i) & 1) + 1; if (i % 2 === 0) bars += `<rect x="${x}" y="0" width="${w}" height="22"/>`; x += w + 1; }
    }
    return `<svg viewBox="0 0 ${x} 22" preserveAspectRatio="none">${bars}</svg>`;
  }
  function wristband(p, extra = "") {
    return `<div class="band" aria-label="Patient wristband">
      <div class="band-id">${esc(p.uhid)}</div>
      <div class="band-name">${esc(p.name)}</div>
      <div class="band-meta">${esc(p.age)}${esc(p.gender && p.gender !== "-" ? p.gender : "")} &nbsp; ${esc(p.bloodGroup || "")} &nbsp; Allergies: ${esc(p.allergies || "None")}</div>
      ${extra}
      <div class="band-code" aria-hidden="true">${barcode(p.uhid)}</div>
    </div>`;
  }

  /* ---------- navigation (grouped by the three increments of Experiment 1) ---------- */
  const GROUPS = [
    { name: "Front desk", note: "Release 1", items: [["dashboard", "Today"], ["reception", "Reception"], ["queue", "Queue board"]] },
    { name: "Clinical", note: "Release 2", items: [["doctor", "Consultation"], ["lab", "Lab orders"], ["records", "Patient records"]] },
    { name: "Pharmacy & billing", note: "Release 3", items: [["pharmacy", "Pharmacy"], ["billing", "Billing"], ["admin", "Administration"]] },
    { name: "Patient", note: "Portal", items: [["portal", "My health"]] },
    { name: "Gateways", note: "External", items: [["notify", "SMS outbox"]] },
    { name: "Quality", note: "Exp 9–13", items: [["tests", "Test lab"], ["quality", "Metrics & risks"]] },
  ];
  const LABELS = Object.fromEntries(GROUPS.flatMap(g => g.items));
  const route = () => (location.hash.replace(/^#\/?/, "") || "").split("?")[0];

  function render() {
    const user = currentUser();
    const app = $("#app");
    document.body.classList.toggle("lens-on", lensOn && !!user);
    if (!user) { app.innerHTML = viewLogin(); document.title = "Sign in · HMS"; return; }
    const r = route();
    const home = user.role === "patient" ? "portal" : user.role === "doctor" ? "doctor" : "dashboard";
    if (!r) { location.replace(`#/${home}`); return; }
    const views = { dashboard: viewDashboard, portal: viewPortal, reception: viewReception, queue: viewQueue, doctor: viewDoctor, lab: viewLab, records: viewRecords,
      pharmacy: viewPharmacy, billing: viewBilling, notify: viewNotify, admin: viewAdmin, tests: viewTests, quality: viewQuality };
    const allowed = H.canAccess(user.role, r);
    const body = !views[r] ? viewNotFound() : allowed ? views[r](user) : viewForbidden(r);
    document.title = `${LABELS[r] || "Not found"} · HMS`;
    const mins = S.settings.autoLockMin;
    app.innerHTML = `
      <div class="shell">
        <aside class="side">
          <a class="brand" href="#/${home}"><span class="brand-mark" aria-hidden="true"></span><span>City General HMS<br><small>SE Lab · CCS-351</small></span></a>
          <nav aria-label="Modules">
            ${GROUPS.map(g => { const its = g.items.filter(([id]) => H.canAccess(user.role, id)); return its.length ? `
              <div class="nav-group"><span>${g.name}</span><small>${g.note}</small></div>
              ${its.map(([id, label]) => `<a href="#/${id}" class="${r === id ? "on" : ""}" ${r === id ? 'aria-current="page"' : ""}>${label}</a>`).join("")}` : ""; }).join("")}
          </nav>
          <div class="who">
            <label class="lens-toggle"><input type="checkbox" data-action="lens" ${lensOn ? "checked" : ""}><span>Engineering lens</span></label>
            <div class="who-name">${esc(user.name)}</div>
            <div class="who-role">${esc(user.title)}</div>
            <div class="who-row"><button class="linkish" data-action="logout">Sign out</button>${mins ? `<button class="linkish" data-action="lockNow">Lock</button><small id="lockcount" title="NFR-03"></small>` : ""}</div>
          </div>
        </aside>
        <div class="work">
          <main class="main" id="main" tabindex="-1">${body}</main>
          ${lensOn ? viewLens(r, allowed && views[r]) : ""}
        </div>
      </div>
      ${ui.locked ? viewLock(user) : ""}`;
    if (r === "tests" && !ui.testResults) { ui.testResults = window.HMSTests.runAll(); render(); }
    tickLock();
  }

  /* ---------- Engineering lens ---------- */
  function traceView(tr) {
    if (!tr) return `<p class="muted small">Submit any form on this screen. Each call is drawn here as it passes through the four layers.</p>`;
    const idx = Object.fromEntries(C.LAYERS.map((l, i) => [l.id, i]));
    return `<div class="trace ${tr.ok ? "" : "failed"}">
      <div class="trace-head"><b>${esc(tr.label)}</b><span>${tr.ms.toFixed(2)} ms · ${tr.ok ? "OK" : "rejected"}</span></div>
      <ol>${tr.steps.map(st => `<li class="k-${st.kind}" style="--d:${idx[st.layer]}"><span class="ly ly-${st.layer}">${C.LAYERS[idx[st.layer]].name}</span><span>${esc(st.text)}</span></li>`).join("")}</ol>
      <p class="small ${tr.ms < 2000 ? "ok" : "bad"}">NFR-01: ${tr.ms < 2000 ? "within" : "over"} the 2 s limit.</p>
    </div>`;
  }
  function viewLens(r, hasView) {
    const sc = E.SCREENS[hasView ? r : "dashboard"];
    if (!sc) return "";
    const res = ui.lensResults[r];
    return `<aside class="lens" aria-label="Engineering lens">
      <header><b>Engineering lens</b><span>${esc(sc.release)}</span></header>
      <section><h3>Live trace of your last action</h3>${traceView(ui.lastTrace)}</section>
      ${sc.reqs.length ? `<section><h3>Requirements met here</h3><ul class="reqs">${sc.reqs.map(id => `<li><span class="req">${id}</span>${esc(E.FR[id] || E.NFR[id])}</li>`).join("")}</ul></section>` : ""}
      ${sc.ucs.length || sc.dfd ? `<section><h3>Design</h3>
        ${sc.ucs.length ? `<p class="small"><b>Use cases</b> ${sc.ucs.map(u => `${u} ${esc(E.UC[u])}`).join(" · ")}</p>` : ""}
        ${sc.dfd ? `<p class="small"><b>DFD</b> ${esc(sc.dfd)}</p>` : ""}
        ${sc.classes.length ? `<p class="small"><b>Classes</b> ${esc(sc.classes.join(", "))}</p>` : ""}</section>` : ""}
      <section><h3>How it was engineered</h3><ul class="concepts">${sc.concepts.map(c => `<li>${esc(c)}</li>`).join("")}</ul></section>
      ${sc.tests.length ? `<section><h3>Verified by</h3>
        <div class="tc-row">${sc.tests.map(id => { const x = res && res.find(t => t.id === id); return `<span class="tc ${x ? (x.pass ? "pass" : "fail") : ""}" title="${esc(x ? x.actual : "")}">${id}</span>`; }).join("")}</div>
        <button class="btn sm" data-action="lensTests" data-route="${r}">Run these ${sc.tests.length} tests</button></section>` : ""}
    </aside>`;
  }

  /* ---------- login (FR-01, UC-01) ---------- */
  function viewLogin() {
    const steps = [
      ["Plan", "Incremental model chosen with 22/25 against Waterfall, Iterative, Spiral and Agile."],
      ["Specify", "12 functional and 8 non-functional requirements, each traced to a use case and a test."],
      ["Design", "14 use cases, class, sequence and activity diagrams, Level-1 DFD, 4-layer architecture."],
      ["Build", "Three increments: front desk, clinical, then pharmacy and billing."],
      ["Verify", `${window.HMSTests.CASES.length} automated test cases that run inside the app.`],
      ["Manage", "Six risks monitored from live data; complexity measured from the running code."],
    ];
    return `<div class="login">
      <section class="story">
        <div class="brand big"><span class="brand-mark" aria-hidden="true"></span><span>City General HMS</span></div>
        <h1>A hospital system, built the way the lab file says to build one.</h1>
        <p class="by">Software Engineering Lab (CCS-351 / CAI 351) case study, carried from SDLC choice to tested code by <b>Asharv Soni</b>, B.Tech CSE (AIML), Centre for Advanced Studies, AKTU.</p>
        <ol class="lifecycle">${steps.map(([h, t]) => `<li><b>${h}</b><span>${t}</span></li>`).join("")}</ol>
        <p class="hint">Sign in, then keep the <b>Engineering lens</b> switched on: every screen shows the requirement it meets, the design behind it, the tests that verify it, and a live sequence diagram of each click.</p>
      </section>
      <section class="signin">
        <form class="stack" data-form="login">
          <h2>Sign in</h2>
          <label>Email <input name="email" type="email" autocomplete="username" required value="${esc(ui.loginEmail || "")}"></label>
          <label>Password <input name="password" type="password" autocomplete="current-password" required></label>
          ${ui.loginError ? `<p class="warn" role="alert">${esc(ui.loginError)}</p>` : ""}
          <button class="btn" type="submit">Sign in</button>
        </form>
        <div class="demo-accounts">
          <p><b>Demo accounts</b> · password <code>${D.DEMO_PASSWORD}</code>. Pick one to fill the form.</p>
          <div class="roles">${S.users.map(u => `<button class="role" data-action="fill" data-email="${esc(u.email)}"><span class="role-name">${esc(u.name)}</span><span class="role-title">${esc(u.role)}</span></button>`).join("")}</div>
        </div>
      </section>
    </div>`;
  }

  function viewLock(user) {
    return `<div class="lock" role="dialog" aria-modal="true" aria-label="Session locked">
      <form class="lock-card stack" data-form="unlock">
        <h2>Session locked</h2>
        <p class="muted">No activity for ${S.settings.autoLockMin} minute(s), so this terminal locked itself (NFR-03). Enter the password for ${esc(user.email)}.</p>
        <label>Password <input name="password" type="password" autofocus required></label>
        <div class="btn-row"><button class="btn" type="submit">Unlock</button><button class="btn ghost" type="button" data-action="logout">Sign out</button></div>
      </form>
    </div>`;
  }

  function viewForbidden(r) {
    return `<section class="empty-state"><div class="code">403</div><h1>Access denied</h1>
      <p>Your role can't open <b>/${esc(r)}</b>. The attempt is in the audit log, where the risk monitor counts it (TC-02, R-01).</p>
      <a class="btn" href="#/">Back to your home screen</a></section>`;
  }
  function viewNotFound() { return `<section class="empty-state"><div class="code">404</div><h1>No such screen</h1><a class="btn" href="#/">Go home</a></section>`; }

  /* ---------- dashboard ---------- */
  function viewDashboard(user) {
    const todays = S.appointments.filter(a => a.date === S.today && a.status !== "CANCELLED");
    const queue = todays.filter(a => a.status === "CHECKED_IN").sort((a, b) => a.token - b.token);
    const revenue = S.bills.filter(b => b.status === "PAID" && b.date === S.today).reduce((t, b) => t + b.total, 0);
    const alerts = H.stockAlerts(S);
    return `
      <header class="page-head"><h1>Today at the OPD</h1><p>${fmtDate(S.today)}. Signed in as ${esc(user.name)}.</p></header>
      <div class="stats">
        <div class="stat"><b>${todays.length}</b><span>appointments today</span></div>
        <div class="stat"><b>${queue.length}</b><span>waiting in queue</span></div>
        <div class="stat"><b>${S.prescriptions.filter(r => r.status === "PENDING_DISPENSE").length}</b><span>prescriptions to dispense</span></div>
        <div class="stat"><b>${S.labOrders.filter(l => l.status === "ORDERED").length}</b><span>lab reports pending</span></div>
        <div class="stat"><b>${rupee(revenue)}</b><span>collected today</span></div>
      </div>
      <div class="grid-2">
        <section class="panel"><h2>Queue ${tag("FR-05")}</h2>
          ${queue.length ? `<ol class="queue">${queue.map(a => `<li><span class="tok">${a.token}</span><span><b>${esc(pat(a.uhid).name)}</b><br><small>${esc(H.doctor(S, a.doctorId).name)} · ${esc(a.slot)}${S.nowServing[a.doctorId] === a.id ? " · in consultation" : ""}</small></span></li>`).join("")}</ol>` : `<p class="muted">Nobody is waiting. Check in a patient from Reception.</p>`}
        </section>
        <section class="panel"><h2>Pharmacy alerts ${tag("FR-09")}</h2>
          ${alerts.length ? `<ul class="alerts">${alerts.map(a => `<li class="al-${a.kind}">${esc(a.text)}</li>`).join("")}</ul>` : `<p class="muted">Stock and expiry are within limits.</p>`}
        </section>
      </div>
      <div class="grid-2">
        <section class="panel"><h2>Requests through the architecture</h2>
          ${C.Trace.history.length ? `<ul class="reqlog">${C.Trace.history.slice(0, 8).map(t => `<li><span class="dot ${t.ok ? "ok" : "bad"}"></span><span><b>${esc(t.label)}</b><br><small>${esc(t.role)} · ${t.steps.length} steps · ${t.ms.toFixed(2)} ms</small></span></li>`).join("")}</ul>` : `<p class="muted">Every action you take is traced here: Presentation → API & security → Business logic → Data.</p>`}
        </section>
        <section class="panel"><h2>Activity log</h2>
          <ul class="log">${S.log.slice(0, 8).map(l => `<li><span class="log-kind log-${l.kind}">${l.kind}</span><span>${esc(l.text)}</span><time>${timeAgo(l.at)}</time></li>`).join("")}</ul>
        </section>
      </div>`;
  }

  /* ---------- booking (FR-03, FR-04, UC-03, UC-04) ---------- */
  function doctorCards() {
    const q = ui.bookQuery.trim().toLowerCase();
    const list = S.doctors.filter(d => (ui.bookDept === "all" || d.dept === ui.bookDept) &&
      (!q || `${d.name} ${H.dept(S, d.dept).name} ${d.qualification}`.toLowerCase().includes(q)));
    if (!list.length) return `<p class="muted">No doctor matches “${esc(ui.bookQuery)}”. Try a department name such as cardiology.</p>`;
    return list.map(d => {
      const duty = H.isDoctorOnDuty(S, d.id, ui.bookDate);
      return `<button type="button" class="doc ${ui.bookDoctor === d.id ? "on" : ""}" data-action="pickDoctor" data-id="${d.id}" aria-pressed="${ui.bookDoctor === d.id}">
        <b>${esc(d.name)}</b><span>${esc(H.dept(S, d.dept).name)} · ${rupee(d.fee)}</span>
        <small>${d.active ? d.days.map(x => DAYS[x]).join(" ") : "On leave"}${d.active && !duty ? " · off this day" : ""}</small></button>`;
    }).join("");
  }
  function bookingWidget(fixedUhid) {
    const doc = H.doctor(S, ui.bookDoctor);
    const duty = H.isDoctorOnDuty(S, doc.id, ui.bookDate);
    const free = D.SLOTS.filter(sl => H.isSlotFree(S, doc.id, ui.bookDate, sl));
    const next = (!duty || !free.length) ? H.nextAvailable(S, doc.id, ui.bookDate) : null;
    return `<form class="stack" data-form="book">
      ${fixedUhid ? `<input type="hidden" name="uhid" value="${esc(fixedUhid)}">` : `
      <label>Patient UHID <input name="uhid" list="uhids" required placeholder="HMS-2026-1042" autocomplete="off" value="${esc(ui.bookUhid || "")}" data-keep="bookUhid">
        <datalist id="uhids">${Object.values(S.patients).map(p => `<option value="${p.uhid}">${esc(p.name)}</option>`).join("")}</datalist></label>`}
      <div class="find">
        <label>Find a doctor ${tag("FR-03")} <input type="search" placeholder="Name or specialty" value="${esc(ui.bookQuery)}" data-live="bookQuery"></label>
        <div class="chips" role="group" aria-label="Department">${[["all", "All"]].concat(S.departments.map(d => [d.id, d.name])).map(([id, n]) => `<button type="button" class="fchip ${ui.bookDept === id ? "on" : ""}" data-action="pickDept" data-id="${id}" aria-pressed="${ui.bookDept === id}">${esc(n)}</button>`).join("")}</div>
        <div class="docs" id="doclist">${doctorCards()}</div>
      </div>
      <label class="date-row">Date <input type="date" name="date" value="${ui.bookDate}" min="${S.today}" data-change="bookDate"></label>
      <fieldset class="slots">
        <legend>15-minute slots with ${esc(doc.name)}, ${fmtDay(ui.bookDate)} ${tag("FR-04", "UC-04")}</legend>
        ${duty ? D.SLOTS.map(sl => {
          const isFree = H.isSlotFree(S, doc.id, ui.bookDate, sl);
          const sel = ui.selectedSlot === sl;
          return `<button type="button" class="slot ${isFree ? "" : "taken"} ${sel ? "sel" : ""}" data-action="pickSlot" data-slot="${sl}" ${isFree ? "" : "disabled"} aria-pressed="${sel}">${sl}${isFree ? "" : "<small>booked</small>"}</button>`;
        }).join("") : `<p class="warn">${esc(doc.name)} ${doc.active ? `is not on duty on ${DAYS[H.weekday(ui.bookDate)]}days` : "is on leave"}.</p>`}
      </fieldset>
      ${next ? `<div class="suggest">${duty ? "No free slots left on this day." : ""} Next earliest: <b>${esc(H.doctor(S, next.doctorId).name)}</b>, ${fmtDay(next.date)} at ${next.slot} ${tag("UC-03")}
        <button type="button" class="btn ghost sm" data-action="useNext" data-doc="${next.doctorId}" data-date="${next.date}" data-slot="${next.slot}">Use this slot</button></div>` : ""}
      <button class="btn" type="submit">Confirm appointment</button>
    </form>`;
  }

  /* ---------- reception ---------- */
  function viewReception() {
    const q = ui.apptQ.trim().toLowerCase();
    const list = S.appointments.filter(a => a.date >= S.today && a.status !== "CANCELLED")
      .filter(a => !q || `${pat(a.uhid).name} ${a.uhid} ${H.doctor(S, a.doctorId).name}`.toLowerCase().includes(q))
      .sort((a, b) => (a.date + String(D.slotMinutes(a.slot)).padStart(4, "0")).localeCompare(b.date + String(D.slotMinutes(b.slot)).padStart(4, "0")));
    return `
      <header class="page-head"><h1>Reception</h1><p>Register walk-ins, find a doctor, book a 15-minute slot and check the patient in for a token.</p></header>
      <div class="grid-2 wide-right">
        <section class="panel"><h2>Register a patient ${tag("FR-02", "UC-02")}</h2>
          <form class="stack" data-form="register">
            <label>Full name <input name="name" required autocomplete="off"></label>
            <div class="row">
              <label>Age <input name="age" type="number" min="0" max="120" required></label>
              <label>Gender <select name="gender"><option>M</option><option>F</option><option>Other</option></select></label>
              <label>Blood group <select name="bloodGroup">${["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-"].map(b => `<option>${b}</option>`).join("")}</select></label>
            </div>
            <label>Mobile number <input name="phone" inputmode="numeric" placeholder="10 digits" required></label>
            <label>Known allergies <input name="allergies" placeholder="None"></label>
            <button class="btn" type="submit">Register and print wristband</button>
          </form>
        </section>
        <section class="panel"><h2>Book an OPD appointment ${tag("UC-03")}</h2>${bookingWidget()}</section>
      </div>
      <section class="panel">
        <div class="panel-head"><h2>Upcoming appointments ${tag("FR-05", "UC-05")}</h2><input type="search" placeholder="Search patient or doctor" value="${esc(ui.apptQ)}" data-live="apptQ" aria-label="Search appointments"></div>
        <div class="table-wrap"><table>
          <thead><tr><th>Date</th><th>Slot</th><th>Patient</th><th>Doctor</th><th>Status</th><th>Token</th><th><span class="sr">Actions</span></th></tr></thead>
          <tbody id="apptRows">${apptRows(list)}</tbody>
        </table></div>
      </section>`;
  }
  function apptRows(list) {
    return list.map(a => `<tr>
      <td>${fmtDay(a.date)}</td><td>${a.slot}</td>
      <td><b>${esc(pat(a.uhid).name)}</b><br><small>${a.uhid}</small></td>
      <td>${esc(H.doctor(S, a.doctorId).name)}</td><td>${chip(a.status)}</td>
      <td>${a.token ? `<span class="tok sm">${a.token}</span>` : "-"}</td>
      <td class="actions">${a.status === "BOOKED" ? `<button class="btn sm" data-action="checkin" data-id="${a.id}" ${a.date !== S.today ? "disabled title='Check-in opens on the day'" : ""}>Check in</button> <button class="btn ghost sm" data-action="cancelAppt" data-id="${a.id}">Cancel</button>` : a.token ? `<button class="btn ghost sm" data-action="showToken" data-id="${a.id}">Print token</button>` : ""}</td>
    </tr>`).join("") || `<tr><td colspan="7" class="muted">No upcoming appointments match. Book one above.</td></tr>`;
  }

  function tokenSlip(a) {
    const p = pat(a.uhid), d = H.doctor(S, a.doctorId), dp = H.dept(S, d.dept);
    return `<div class="slip"><div class="slip-head">City General Hospital · OPD token</div><div class="slip-token">${a.token}</div>
      <dl><dt>Patient</dt><dd>${esc(p.name)}</dd><dt>UHID</dt><dd>${esc(p.uhid)}</dd><dt>Doctor</dt><dd>${esc(d.name)}</dd>
      <dt>Room</dt><dd>${esc(d.room)}, ${esc(dp.floor)}</dd><dt>Slot</dt><dd>${esc(a.slot)}, ${fmtDate(a.date)}</dd></dl>
      <div class="band-code" aria-hidden="true">${barcode(p.uhid)}</div></div>`;
  }

  /* ---------- queue board ---------- */
  function viewQueue() {
    const docs = S.doctors.filter(d => H.isDoctorOnDuty(S, d.id, S.today));
    return `
      <header class="page-head"><h1>Queue board</h1><p>For the waiting-hall screen. Open it in a second browser tab: it updates as the doctors call tokens.</p>
        <button class="btn ghost sm" data-action="fullscreen">Full screen</button></header>
      <div class="board" id="board">${docs.map(d => {
        const waiting = S.appointments.filter(a => a.doctorId === d.id && a.date === S.today && a.status === "CHECKED_IN").sort((a, b) => a.token - b.token);
        const serving = S.appointments.find(a => a.id === S.nowServing[d.id]);
        const next = waiting.filter(a => !serving || a.id !== serving.id).slice(0, 4);
        return `<article class="board-col">
          <header><b>${esc(d.name)}</b><span>${esc(H.dept(S, d.dept).name)} · Room ${esc(d.room)}</span></header>
          <div class="now"><small>Now serving</small><span>${serving ? serving.token : "-"}</span>${serving ? `<em>${esc(pat(serving.uhid).name.split(" ")[0])}</em>` : ""}</div>
          <div class="next"><small>Next</small>${next.length ? next.map(a => `<span>${a.token}</span>`).join("") : "<em>none waiting</em>"}</div>
        </article>`;
      }).join("") || `<p class="muted">No doctors on duty today.</p>`}</div>`;
  }

  /* ---------- doctor workbench (FR-06, FR-07, UC-06…08) ---------- */
  function viewDoctor(user) {
    const docId = user.role === "doctor" ? user.doctorId : ui.doctorView;
    const doc = H.doctor(S, docId);
    const queue = S.appointments.filter(a => a.doctorId === docId && a.date === S.today && a.status === "CHECKED_IN").sort((a, b) => a.token - b.token);
    if (!ui.activeAppt && S.nowServing[docId] && queue.find(a => a.id === S.nowServing[docId])) ui.activeAppt = S.nowServing[docId];
    if (ui.activeAppt && !queue.find(a => a.id === ui.activeAppt)) ui.activeAppt = null;
    const a = ui.activeAppt ? S.appointments.find(x => x.id === ui.activeAppt) : null;
    let detail = `<section class="panel empty"><h2>No patient in the room</h2><p class="muted">${queue.length ? "Call the next token from the queue." : "The queue is empty. Reception checks patients in."}</p></section>`;
    if (a) {
      const p = pat(a.uhid);
      const drugs = Object.keys(S.inventory);
      detail = `<section class="panel">
        <div class="consult-top">
          ${wristband(p, `<div class="band-token">Token ${a.token}</div>`)}
          <div class="history"><h3>EMR history ${tag("FR-06")}</h3>${timeline(p.uhid, true)}</div>
        </div>
        ${p.allergies && p.allergies !== "None" ? `<p class="allergy">Allergy on record: <b>${esc(p.allergies)}</b></p>` : ""}
        <form class="stack" data-form="consult">
          <div class="row">
            <label>Blood pressure <input name="bp" placeholder="128/82"></label>
            <label>Temperature °F <input name="temp" placeholder="98.6"></label>
            <label>Pulse /min <input name="pulse" placeholder="76"></label>
          </div>
          <label>Diagnosis <input name="diagnosis" required placeholder="e.g. Mild essential hypertension"></label>
          <label>Clinical notes <textarea name="notes" rows="2"></textarea></label>
          <fieldset class="labs"><legend>Order lab tests (optional) ${tag("UC-08")}</legend>
            ${Object.entries(D.LAB_TESTS).map(([t, fee]) => `<label class="check"><input type="checkbox" name="labs" value="${t}"> ${t} <small>${rupee(fee)}</small></label>`).join("")}
          </fieldset>
          <fieldset class="rx"><legend>e-Prescription ${tag("FR-07", "UC-07")}</legend>
            <div class="rx-head" aria-hidden="true"><span>Medicine</span><span>Dose</span><span>When</span><span>Days</span><span>Qty</span><span></span></div>
            ${ui.rxRows.map((r, i) => {
              const qty = r.dose.split("-").reduce((t, n) => t + (Number(n) || 0), 0) * (Number(r.days) || 0);
              const inv = S.inventory[r.drug];
              return `<div class="rx-row">
                <select aria-label="Medicine ${i + 1}" data-rx="${i}" data-field="drug"><option value="">Choose…</option>${drugs.map(d => `<option ${d === r.drug ? "selected" : ""}>${d}</option>`).join("")}</select>
                <select aria-label="Dose ${i + 1}" data-rx="${i}" data-field="dose">${["1-0-0", "0-0-1", "1-0-1", "1-1-1", "0-1-0"].map(d => `<option ${d === r.dose ? "selected" : ""}>${d}</option>`).join("")}</select>
                <select aria-label="Timing ${i + 1}" data-rx="${i}" data-field="timing">${["After food", "Before food", "After breakfast", "At bedtime"].map(d => `<option ${d === r.timing ? "selected" : ""}>${d}</option>`).join("")}</select>
                <input aria-label="Days ${i + 1}" type="number" min="1" max="90" value="${r.days}" data-rx="${i}" data-field="days">
                <output class="${inv && inv.stock < qty ? "bad" : ""}" title="${inv ? `${inv.stock} in stock` : ""}">${r.drug ? qty : "-"}</output>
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
      <header class="page-head"><h1>Consultation room</h1><p>${esc(doc.name)} · ${esc(H.dept(S, doc.dept).name)} · Room ${esc(doc.room)}</p>
        ${user.role === "admin" ? `<label class="inline">Viewing as <select data-change="doctorView">${S.doctors.map(d => `<option value="${d.id}" ${d.id === docId ? "selected" : ""}>${esc(d.name)}</option>`).join("")}</select></label>` : ""}</header>
      <div class="grid-doc">
        <section class="panel"><h2>Queue (${queue.length})</h2>
          ${queue.length ? `<ol class="queue pick">${queue.map(q => `<li><button data-action="callPatient" data-id="${q.id}" class="${ui.activeAppt === q.id ? "on" : ""}"><span class="tok">${q.token}</span><span><b>${esc(pat(q.uhid).name)}</b><br><small>${q.slot} · ${ui.activeAppt === q.id ? "in the room" : "call in"}</small></span></button></li>`).join("")}</ol>` : `<p class="muted">No one waiting.</p>`}
        </section>
        ${detail}
      </div>`;
  }

  function timeline(uhid, compact) {
    const cons = S.consultations.filter(c => c.uhid === uhid).sort((x, y) => y.date.localeCompare(x.date));
    if (!cons.length) return `<p class="muted">First visit.</p>`;
    return `<ol class="timeline">${cons.map(c => {
      const rx = S.prescriptions.find(r => r.consultId === c.id);
      const labs = S.labOrders.filter(l => l.consultId === c.id);
      const bill = S.bills.find(b => b.consultId === c.id);
      return `<li><b>${fmtDate(c.date)}</b> · ${esc(H.doctor(S, c.doctorId).name)}<br>
        <span>${esc(c.diagnosis)}</span><br>
        <small>BP ${esc(c.vitals.bp || "-")}, temp ${esc(c.vitals.temp || "-")}°F, pulse ${esc(c.vitals.pulse || "-")}</small>
        ${rx ? `<div class="tl-line">Rx ${rx.items.map(i => `${esc(i.drug)} ${esc(i.dose)} × ${i.days} d`).join(", ")} ${chip(rx.status)}</div>` : ""}
        ${labs.map(l => `<div class="tl-line">Lab ${esc(l.test)}: ${l.status === "RESULTED" ? `<b class="flag-${l.flag}">${esc(l.result)}</b>` : chip(l.status)}</div>`).join("")}
        ${!compact && c.notes ? `<div class="tl-line"><i>${esc(c.notes)}</i></div>` : ""}
        ${!compact && bill ? `<div class="tl-line">Invoice ${bill.id} ${rupee(bill.total)} ${chip(bill.status)}</div>` : ""}</li>`;
    }).join("")}</ol>`;
  }

  /* ---------- lab orders ---------- */
  function viewLab() {
    const open = S.labOrders.filter(l => l.status === "ORDERED");
    const done = S.labOrders.filter(l => l.status === "RESULTED").slice(-10).reverse();
    return `
      <header class="page-head"><h1>Lab orders</h1><p>Tests ordered during consultations. Results go into the EMR and the patient gets an SMS.</p></header>
      <section class="panel"><h2>Awaiting results ${tag("UC-08")}</h2>
        ${open.length ? open.map(l => `<form class="lab-row" data-form="labResult" data-id="${l.id}">
          <span><b>${esc(l.test)}</b><br><small>${esc(pat(l.uhid).name)} · ${l.uhid} · ${fmtDate(l.date)}</small></span>
          <input name="result" placeholder="Result, e.g. HbA1c 6.1%" aria-label="Result for ${esc(l.test)}" required>
          <select name="flag" aria-label="Flag"><option value="normal">Normal</option><option value="high">High</option><option value="low">Low</option></select>
          <button class="btn sm" type="submit">Save result</button></form>`).join("") : `<p class="muted">No tests pending. Order one from the consultation screen.</p>`}
      </section>
      <section class="panel"><h2>Recent results</h2>
        <div class="table-wrap"><table><thead><tr><th>Test</th><th>Patient</th><th>Date</th><th>Result</th></tr></thead>
        <tbody>${done.map(l => `<tr><td>${esc(l.test)}</td><td>${esc(pat(l.uhid).name)}</td><td>${fmtDate(l.date)}</td><td><b class="flag-${l.flag}">${esc(l.result)}</b> <small>${l.flag}</small></td></tr>`).join("")}</tbody></table></div>
      </section>`;
  }

  /* ---------- patient records (EMR) ---------- */
  function viewRecords() {
    const q = ui.recordQ.trim().toLowerCase();
    const list = Object.values(S.patients).filter(p => !q || `${p.name} ${p.uhid} ${p.phone}`.toLowerCase().includes(q));
    const p = ui.recordUhid && S.patients[ui.recordUhid];
    return `
      <header class="page-head"><h1>Patient records</h1><p>Full EMR timeline per UHID. Only doctors and the administrator can open this screen.</p></header>
      <div class="grid-doc">
        <section class="panel"><h2>Patients</h2>
          <input type="search" placeholder="Name, UHID or phone" value="${esc(ui.recordQ)}" data-live="recordQ" aria-label="Search patients">
          <ul class="inv-list mt-s" id="recordList">${recordList(list)}</ul>
        </section>
        ${p ? `<section class="panel">${wristband(p)}<h2 class="mt">Visit timeline ${tag("FR-06", "NFR-02")}</h2>${timeline(p.uhid, false)}</section>`
          : `<section class="panel empty"><h2>Choose a patient</h2><p class="muted">Search by name, UHID or phone.</p></section>`}
      </div>`;
  }
  function recordList(list) {
    return list.map(x => `<li><button data-action="openRecord" data-id="${x.uhid}" class="${ui.recordUhid === x.uhid ? "on" : ""}"><span><b>${esc(x.name)}</b><br><small>${x.uhid}</small></span><small>${S.consultations.filter(c => c.uhid === x.uhid).length} visits</small></button></li>`).join("") || `<li class="muted">No match.</li>`;
  }

  /* ---------- pharmacy ---------- */
  function viewPharmacy() {
    const q = ui.pharmaQ.trim().toUpperCase();
    const pending = S.prescriptions.filter(r => r.status === "PENDING_DISPENSE" && (!q || r.uhid.includes(q) || pat(r.uhid).name.toUpperCase().includes(q)));
    const alerts = H.stockAlerts(S);
    return `
      <header class="page-head"><h1>Pharmacy counter</h1><p>Fetch e-prescriptions by UHID, dispense from batch stock and raise the invoice.</p></header>
      <section class="panel">
        <form class="search" data-form="pharmaSearch" role="search">
          <label>UHID or patient name ${tag("FR-08")} <input name="q" value="${esc(ui.pharmaQ)}" placeholder="HMS-2026-1044"></label>
          <button class="btn" type="submit">Fetch prescriptions</button>
          ${q ? `<button class="btn ghost" type="button" data-action="pharmaClear">Show all</button>` : ""}
        </form>
        ${pending.length ? pending.map(rx => {
          const p = pat(rx.uhid), d = H.doctor(S, rx.doctorId);
          let total = 0;
          const rows = rx.items.map(i => { const inv = S.inventory[i.drug]; const cost = i.qty * inv.price; total += cost; const short = inv.stock < i.qty;
            return `<tr class="${short ? "short" : ""}"><td>${esc(i.drug)}</td><td>${esc(i.dose)} · ${esc(i.timing)} · ${i.days} d</td><td class="num">${i.qty}</td><td>${inv.batch}</td><td class="num">${inv.stock}${short ? " <b>short</b>" : ""}</td><td class="num">${rupee(cost)}</td></tr>`; }).join("");
          return `<article class="rx-card"><header><b>${esc(rx.id)}</b> for ${esc(p.name)} (${rx.uhid}) · ${esc(d.name)} · ${fmtDate(rx.date)}${p.allergies !== "None" ? ` · <span class="allergy-inline">Allergy: ${esc(p.allergies)}</span>` : ""}</header>
            <div class="table-wrap"><table><thead><tr><th>Medicine</th><th>Directions</th><th class="num">Qty</th><th>Batch</th><th class="num">In stock</th><th class="num">Cost</th></tr></thead><tbody>${rows}</tbody>
            <tfoot><tr><td colspan="5">Consultation and lab fees are added on the invoice</td><td class="num"><b>${rupee(total)}</b></td></tr></tfoot></table></div>
            <button class="btn" data-action="dispense" data-id="${rx.id}">Dispense and raise invoice</button></article>`;
        }).join("") : `<p class="muted">${q ? `No pending prescriptions for “${esc(ui.pharmaQ)}”.` : "No prescriptions waiting. They appear the moment a doctor signs one."}</p>`}
      </section>
      <div class="grid-2 wide-left">
        <section class="panel"><h2>Batch inventory ${tag("FR-09", "UC-10")}</h2>
          ${alerts.length ? `<ul class="alerts inline">${alerts.map(a => `<li class="al-${a.kind}">${esc(a.text)}</li>`).join("")}</ul>` : ""}
          <div class="table-wrap"><table>
            <thead><tr><th>Medicine</th><th>Batch</th><th class="num">Stock</th><th class="num">Reorder</th><th>Expiry</th><th class="num">Price</th></tr></thead>
            <tbody>${Object.entries(S.inventory).map(([name, it]) => { const low = it.stock < it.reorder; const exp = (new Date(`${it.expiry}T00:00`) - new Date(`${S.today}T00:00`)) / 864e5 <= 30;
              return `<tr><td>${esc(name)}</td><td>${it.batch}</td><td class="num ${low ? "bad" : ""}">${it.stock}</td><td class="num">${it.reorder}</td><td class="${exp ? "bad" : ""}">${fmtDate(it.expiry)}</td><td class="num">${rupee(it.price)}</td></tr>`; }).join("")}</tbody>
          </table></div>
        </section>
        <section class="panel"><h2>Receive a batch</h2>
          <form class="stack" data-form="receive">
            <label>Medicine <select name="drug">${Object.keys(S.inventory).map(d => `<option>${d}</option>`).join("")}</select></label>
            <div class="row"><label>Quantity <input name="qty" type="number" min="1" value="100" required></label><label>Batch no. <input name="batch" placeholder="B-90"></label></div>
            <label>Expiry <input name="expiry" type="date" min="${S.today}"></label>
            <button class="btn" type="submit">Add to stock</button>
          </form>
          <h3>Stock movements</h3>
          <ul class="ledger">${S.ledger.slice(0, 8).map(l => `<li><span>${esc(l.drug)}</span><b class="${l.qty < 0 ? "bad" : "ok"}">${l.qty > 0 ? "+" : ""}${l.qty}</b><small>${esc(l.ref)} · ${timeAgo(l.at)}</small></li>`).join("") || `<li class="muted">No movements yet.</li>`}</ul>
        </section>
      </div>`;
  }

  /* ---------- billing ---------- */
  function invoiceHtml(b) {
    const p = pat(b.uhid);
    return `<div class="receipt">
      <header class="inv-head"><div><h2>Invoice ${esc(b.id)}</h2><p>${esc(p.name)} · ${esc(p.uhid)} · ${fmtDate(b.date)}</p></div>${chip(b.status)}</header>
      <table class="lines"><tbody>${b.lines.map(l => `<tr><td>${esc(l.label)}</td><td class="num">${rupee(l.amount)}</td></tr>`).join("")}</tbody>
        <tfoot><tr><td>Subtotal</td><td class="num">${rupee(b.consultFee + b.medCost + b.labCost)}</td></tr>
        ${b.status === "PAID" && b.discountPct ? `<tr><td>Insurance discount ${b.discountPct}%</td><td class="num">−${rupee(b.consultFee + b.medCost + b.labCost - b.total)}</td></tr>` : ""}
        <tr class="grand"><td>${b.status === "PAID" ? `Paid by ${esc(b.mode)}` : "Amount due"}</td><td class="num" id="due">${rupee(b.total)}</td></tr></tfoot></table></div>`;
  }
  function payForm(b) {
    return `<form class="stack" data-form="pay" data-id="${b.id}">
      <div class="row">
        <label>Payment mode <select name="mode"><option>UPI</option><option>Card</option><option>Cash</option></select></label>
        <label>Insurance discount % ${tag("UC-12")} <input name="discount" type="number" min="0" max="50" value="0" data-calc="discount" data-base="${b.consultFee + b.medCost + b.labCost}"></label>
      </div>
      <label class="check"><input type="checkbox" name="decline"> Simulate a declined gateway payment</label>
      <button class="btn" type="submit">Collect payment</button></form>`;
  }
  function viewBilling() {
    const bills = [...S.bills].sort((a, b) => (a.status === b.status ? b.date.localeCompare(a.date) || b.id.localeCompare(a.id) : a.status === "UNPAID" ? -1 : 1)).slice(0, 30);
    const b = ui.billId ? S.bills.find(x => x.id === ui.billId) : bills.find(x => x.status === "UNPAID");
    return `
      <header class="page-head"><h1>Billing</h1><p>One invoice per visit: consultation, dispensed medicines and lab tests.</p></header>
      <div class="grid-doc">
        <section class="panel"><h2>Invoices</h2>
          <ul class="inv-list">${bills.map(x => `<li><button data-action="openBill" data-id="${x.id}" class="${b && b.id === x.id ? "on" : ""}"><span><b>${x.id}</b><br><small>${esc(pat(x.uhid).name)} · ${fmtDay(x.date)}</small></span><span class="num">${rupee(x.total)}<br>${chip(x.status)}</span></button></li>`).join("")}</ul>
        </section>
        ${b ? `<section class="panel invoice">${invoiceHtml(b)}${b.status === "UNPAID" ? payForm(b) : `<button class="btn ghost" data-action="printBill" data-id="${b.id}">Print receipt</button>`}</section>`
          : `<section class="panel empty"><h2>No invoice selected</h2><p class="muted">Invoices are raised when the pharmacy dispenses or a doctor signs a visit with no medicines.</p></section>`}
      </div>`;
  }

  /* ---------- SMS outbox (FR-11) ---------- */
  function viewNotify() {
    const list = S.notifications.filter(n => ui.notifyFilter === "all" || n.status === ui.notifyFilter);
    const scheduled = S.notifications.filter(n => n.status === "SCHEDULED").length;
    const phone = S.notifications.filter(n => n.uhid === ui.phoneUhid && n.status === "SENT").slice(0, 8).reverse();
    return `
      <header class="page-head"><h1>SMS outbox</h1><p>Everything the hospital sends through the SMS gateway: confirmations, tokens, reminders, reports and receipts.</p></header>
      <div class="grid-2 wide-left">
        <section class="panel">
          <div class="panel-head"><h2>Messages ${tag("FR-11", "UC-13")}</h2>
            <div class="chips">${["all", "SENT", "SCHEDULED", "CANCELLED"].map(f => `<button class="fchip ${ui.notifyFilter === f ? "on" : ""}" data-action="notifyFilter" data-id="${f}">${f === "all" ? "All" : f.toLowerCase()}</button>`).join("")}</div></div>
          <div class="btn-row tight"><button class="btn sm" data-action="dispatch" ${scheduled ? "" : "disabled"}>Send due reminders</button><button class="btn ghost sm" data-action="dispatchAll" ${scheduled ? "" : "disabled"}>Send all ${scheduled} scheduled now (demo)</button></div>
          <div class="table-wrap"><table><thead><tr><th>To</th><th>Message</th><th>Status</th><th>When</th></tr></thead>
          <tbody>${list.slice(0, 25).map(n => `<tr><td><button class="linkish" data-action="phone" data-id="${n.uhid}">${esc(pat(n.uhid).name)}</button></td><td>${esc(n.text)}</td><td>${chip(n.status)}</td><td><small>${n.status === "SCHEDULED" ? `due ${new Date(n.sendAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}` : timeAgo(n.at)}</small></td></tr>`).join("") || `<tr><td colspan="4" class="muted">No messages.</td></tr>`}</tbody></table></div>
        </section>
        <section class="panel phone-wrap"><h2>${esc(pat(ui.phoneUhid).name)}'s phone</h2>
          <div class="phone"><div class="phone-bar">CITYGH</div>${phone.map(n => `<div class="sms">${esc(n.text)}<small>${clock(n.at)}</small></div>`).join("") || `<p class="muted small">No messages yet.</p>`}</div>
        </section>
      </div>`;
  }

  /* ---------- administration (FR-12, UC-14) ---------- */
  function viewAdmin() {
    const tabs = [["roster", "Roster & tariffs"], ["staff", "Staff accounts"], ["reports", "Reports"], ["audit", "Audit log"], ["system", "Backup & settings"]];
    const body = { roster: adminRoster, staff: adminStaff, reports: adminReports, audit: adminAudit, system: adminSystem }[ui.adminTab]();
    return `<header class="page-head"><h1>Administration</h1><p>Rosters, tariffs, staff accounts, reports, audit trail and backups.</p></header>
      <div class="seg" role="tablist">${tabs.map(([id, l]) => `<button role="tab" aria-selected="${ui.adminTab === id}" class="${ui.adminTab === id ? "on" : ""}" data-action="adminTab" data-id="${id}">${l}</button>`).join("")}</div>
      ${body}`;
  }
  function adminRoster() {
    return `<section class="panel"><h2>Doctor roster and consultation tariffs ${tag("FR-12")}</h2>
      <div class="table-wrap"><table><thead><tr><th>Doctor</th><th>Department</th><th class="num">Fee</th><th>OPD days</th><th>Status</th></tr></thead>
      <tbody>${S.doctors.map(d => `<tr><td><b>${esc(d.name)}</b><br><small>${d.id} · ${esc(d.qualification)} · Room ${esc(d.room)}</small></td><td>${esc(H.dept(S, d.dept).name)}</td>
        <td class="num"><input class="fee" type="number" min="0" step="50" value="${d.fee}" data-fee="${d.id}" aria-label="Fee for ${esc(d.name)}"></td>
        <td><div class="days">${DAYS.map((n, i) => `<label class="day"><input type="checkbox" data-day="${d.id}" value="${i}" ${d.days.includes(i) ? "checked" : ""}><span>${n[0]}</span><span class="sr">${n}</span></label>`).join("")}</div></td>
        <td><label class="switch"><input type="checkbox" data-active="${d.id}" ${d.active ? "checked" : ""}><span>${d.active ? "On duty" : "On leave"}</span></label></td></tr>`).join("")}</tbody></table></div></section>`;
  }
  function adminStaff() {
    const now = Date.now();
    return `<section class="panel"><h2>Staff accounts ${tag("FR-01", "NFR-02")}</h2>
      <p class="muted">Passwords are never stored, only a salted SHA-256 hash. Accounts lock for 30 s after 3 failed sign-ins.</p>
      <div class="table-wrap"><table><thead><tr><th>Name</th><th>Role</th><th>Email</th><th>Password hash</th><th>Failed</th><th>Status</th></tr></thead>
      <tbody>${S.users.map(u => `<tr><td><b>${esc(u.name)}</b></td><td>${u.role}</td><td>${esc(u.email)}</td><td><code class="hash">${u.hash.slice(0, 16)}…</code></td><td>${u.failed}${u.lockedUntil > now ? ` <button class="btn ghost sm" data-action="unlockUser" data-id="${u.id}">Unlock</button>` : ""}</td>
        <td><label class="switch"><input type="checkbox" data-useractive="${u.id}" ${u.active ? "checked" : ""} ${u.role === "admin" ? "disabled" : ""}><span>${u.active ? "Active" : "Disabled"}</span></label></td></tr>`).join("")}</tbody></table></div></section>`;
  }
  function adminReports() {
    const days = Array.from({ length: 7 }, (_, i) => D.isoDate(i - 6));
    const rev = days.map(d => S.bills.filter(b => b.status === "PAID" && b.date === d).reduce((t, b) => t + b.total, 0));
    const maxRev = Math.max(1, ...rev);
    const visits = S.departments.map(dp => ({ name: dp.name, n: S.appointments.filter(a => days.includes(a.date) && a.status !== "CANCELLED" && H.doctor(S, a.doctorId).dept === dp.id).length }));
    const maxV = Math.max(1, ...visits.map(v => v.n));
    const paid = S.bills.filter(b => b.status === "PAID" && days.includes(b.date));
    const split = [["Consultation", paid.reduce((t, b) => t + b.consultFee, 0)], ["Pharmacy", paid.reduce((t, b) => t + b.medCost, 0)], ["Lab", paid.reduce((t, b) => t + b.labCost, 0)]];
    return `<div class="grid-2">
      <section class="panel"><h2>Revenue, last 7 days</h2>
        <div class="cols" role="img" aria-label="Revenue by day">${days.map((d, i) => `<div class="col"><span class="val">${rev[i] ? Math.round(rev[i]) : ""}</span><i style="height:${(rev[i] / maxRev) * 100}%"></i><small>${DAYS[H.weekday(d)]}</small></div>`).join("")}</div>
        <p class="big-num">${rupee(rev.reduce((a, b) => a + b, 0))}</p>
        <p class="muted">${split.map(([k, v]) => `${k} ${rupee(v)}`).join(" · ")} (before discounts)</p></section>
      <section class="panel"><h2>OPD visits by department, 7 days</h2>
        <div class="bars">${visits.map(v => `<div class="bar-row"><span>${esc(v.name)}</span><span class="bar"><i style="width:${(v.n / maxV) * 100}%"></i></span><b>${v.n}</b></div>`).join("")}</div>
        <div class="btn-row"><button class="btn" data-action="exportCsv" data-what="appointments">Export OPD report (CSV)</button><button class="btn ghost" data-action="exportCsv" data-what="bills">Export revenue (CSV)</button></div></section>
    </div>`;
  }
  function adminAudit() {
    const kinds = ["all", ...new Set(S.log.map(l => l.kind))];
    const list = S.log.filter(l => ui.auditKind === "all" || l.kind === ui.auditKind);
    return `<section class="panel"><div class="panel-head"><h2>Audit log</h2>
      <div class="chips">${kinds.map(k => `<button class="fchip ${ui.auditKind === k ? "on" : ""}" data-action="auditKind" data-id="${k}">${k}</button>`).join("")}</div></div>
      <ul class="log">${list.slice(0, 40).map(l => `<li><span class="log-kind log-${l.kind}">${l.kind}</span><span>${esc(l.text)}</span><time>${timeAgo(l.at)}</time></li>`).join("") || `<li class="muted">Nothing logged.</li>`}</ul></section>`;
  }
  function adminSystem() {
    return `<div class="grid-2">
      <section class="panel"><h2>Session auto-lock ${tag("NFR-03")}</h2>
        <label>Lock idle terminals after <select data-change="autoLock">${[[10, "10 minutes (SRS value)"], [1, "1 minute (demo)"], [0, "Never"]].map(([v, l]) => `<option value="${v}" ${S.settings.autoLockMin === v ? "selected" : ""}>${l}</option>`).join("")}</select></label></section>
      <section class="panel"><h2>Backup and restore</h2>
        <p class="muted">Contingency for risk R-05 (server failure). ${S.lastBackup ? `Last backup ${timeAgo(S.lastBackup)}.` : "No backup taken yet."}</p>
        <div class="btn-row"><button class="btn" data-action="backup">Download backup (JSON)</button>
        <label class="btn ghost file">Restore from file<input type="file" accept="application/json" data-change="restore" hidden></label>
        <button class="btn danger" data-action="reset">Reset demo data</button></div></section>
    </div>`;
  }

  /* ---------- patient portal ---------- */
  function viewPortal(user) {
    const p = S.patients[user.uhid];
    const appts = S.appointments.filter(a => a.uhid === p.uhid && a.status !== "CANCELLED").sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
    const rxs = S.prescriptions.filter(r => r.uhid === p.uhid);
    const labs = S.labOrders.filter(l => l.uhid === p.uhid);
    const bills = S.bills.filter(b => b.uhid === p.uhid);
    const msgs = S.notifications.filter(n => n.uhid === p.uhid && n.status === "SENT").slice(0, 5);
    return `
      <header class="page-head"><h1>Hello, ${esc(p.name.split(" ")[0])}</h1><p>Book appointments, read your prescriptions and lab reports, and pay bills online.</p></header>
      <div class="grid-2 wide-right">
        <section class="panel">${wristband(p)}
          <h2 class="mt">Your appointments</h2>
          <ul class="plain">${appts.map(a => `<li>${fmtDay(a.date)}, ${a.slot} · ${esc(H.doctor(S, a.doctorId).name)} ${chip(a.status)}${a.status === "BOOKED" ? ` <button class="linkish" data-action="cancelAppt" data-id="${a.id}">Cancel</button>` : ""}</li>`).join("") || "<li class='muted'>None yet.</li>"}</ul>
          <h2 class="mt">Messages</h2>
          <ul class="plain">${msgs.map(n => `<li><small>${timeAgo(n.at)}</small><br>${esc(n.text)}</li>`).join("") || "<li class='muted'>None.</li>"}</ul>
        </section>
        <section class="panel"><h2>Book an appointment</h2>${bookingWidget(p.uhid)}</section>
      </div>
      <div class="grid-3">
        <section class="panel"><h2>Prescriptions</h2>${rxs.map(r => `<div class="visit"><b>${r.id}</b> · ${fmtDate(r.date)} ${chip(r.status)}<br>${r.items.map(i => `${esc(i.drug)}, ${esc(i.dose)} ${esc(i.timing.toLowerCase())}, ${i.days} days`).join("<br>")}<br><button class="linkish" data-action="printRx" data-id="${r.id}">Print e-prescription</button></div>`).join("") || `<p class="muted">No prescriptions yet.</p>`}</section>
        <section class="panel"><h2>Lab reports</h2>${labs.map(l => `<div class="visit"><b>${esc(l.test)}</b> · ${fmtDate(l.date)}<br>${l.status === "RESULTED" ? `<b class="flag-${l.flag}">${esc(l.result)}</b>` : chip(l.status)}</div>`).join("") || `<p class="muted">No lab tests.</p>`}</section>
        <section class="panel"><h2>Bills</h2>${bills.map(b => `<div class="row-line"><span><b>${b.id}</b> · ${fmtDate(b.date)}<br>${rupee(b.total)} ${chip(b.status)}</span>${b.status === "UNPAID" ? `<button class="btn sm" data-action="payOnline" data-id="${b.id}">Pay online</button>` : `<button class="linkish" data-action="printBill" data-id="${b.id}">Receipt</button>`}</div>`).join("") || `<p class="muted">No bills.</p>`}</section>
      </div>`;
  }

  /* ---------- test lab ---------- */
  function viewTests() {
    const res = ui.testResults || [];
    const pass = res.filter(r => r.pass).length;
    const pct = res.length ? Math.round((pass / res.length) * 100) : 0;
    const groups = [...new Set(res.map(r => r.group))];
    const rtm = Object.keys(E.FR).map(id => ({ id, cases: res.filter(r => r.req.includes(id)) }));
    return `
      <header class="page-head"><h1>Test lab</h1><p>The test cases from the lab file, executed live against the same code the screens use. Each case runs on a fresh copy of the seed data, so your demo data is untouched.</p></header>
      <section class="panel test-summary">
        <div class="ring" style="--p:${pct}"><span>${pass}/${res.length}</span></div>
        <div><p class="big-num">${pct}% passed</p><p class="muted">${groups.map(g => `${res.filter(r => r.group === g).length} ${g.replace(/ \(.*/, "").toLowerCase()}`).join(", ")}</p></div>
        <button class="btn" data-action="runTests">Run all tests again</button>
      </section>
      <section class="panel"><h2>Requirements traceability, live</h2>
        <div class="rtm">${rtm.map(r => `<div class="rtm-cell ${r.cases.length ? (r.cases.every(c => c.pass) ? "ok" : "bad") : "none"}" title="${esc(E.FR[r.id])}"><b>${r.id}</b><small>${r.cases.length ? r.cases.map(c => c.id).join(" ") : "covered by UI only"}</small></div>`).join("")}</div>
      </section>
      ${groups.map(g => `<section class="panel"><h2>${g}</h2><div class="table-wrap"><table class="tests">
        <thead><tr><th>ID</th><th>Req.</th><th>Scenario</th><th>Expected</th><th>Actual</th><th>Result</th></tr></thead>
        <tbody>${res.filter(r => r.group === g).map(r => `<tr><td><b>${r.id}</b><br><small>${esc(r.module)}</small></td><td>${esc(r.req)}</td><td>${esc(r.scenario)}<br><small>${esc(r.technique)}</small></td><td>${esc(r.expected)}</td><td>${esc(r.actual)}</td><td>${r.pass ? chip("pass") : chip("fail")}<br><small>${r.ms.toFixed(2)} ms</small></td></tr>`).join("")}</tbody>
      </table></div></section>`).join("")}`;
  }

  /* ---------- metrics & risks (Exp 11, 13) ---------- */
  function viewQuality() {
    const fns = Object.entries(H).filter(([, f]) => typeof f === "function" && !/^[A-Z]/.test(f.name || "x")).map(([n, f]) => ({ n, ...E.analyse(f) })).sort((a, b) => b.vg - a.vg);
    const totalLoc = fns.reduce((t, f) => t + f.loc, 0);
    const band = v => v <= 10 ? ["low", "Low"] : v <= 20 ? ["mod", "Moderate"] : v <= 50 ? ["high", "High"] : ["un", "Untestable"];
    const book = fns.find(f => f.n === "bookSlot");
    const fp = [["External inputs", "Login, register, book, check-in, vitals, e-Rx, dispense, pay", 8, 4], ["External outputs", "Token, invoice, revenue CSV, expiry alert, e-Rx print, SMS", 6, 5],
      ["External inquiries", "Doctor search, UHID lookup, EMR history, queue board, SMS outbox", 5, 4], ["Internal logical files", "Patients, roster, appointments, EMR, stock, bills", 6, 10], ["External interface files", "Payment gateway, SMS gateway", 2, 7]];
    const ufp = fp.reduce((t, r) => t + r[2] * r[3], 0);
    const count = k => S.log.filter(l => l.kind === k).length;
    const risks = [
      ["R-01", "Unauthorized EMR breach", 3, 5, `${count("security")} failed sign-ins or 403s logged`],
      ["R-02", "Concurrent slot double-booking", 3, 4, `${count("conflict")} conflicts blocked`],
      ["R-03", "Payment/SMS gateway downtime", 3, 4, `${count("gateway")} gateway failures`],
      ["R-04", "Scope creep from departments", 4, 3, "Frozen SRS: 12 FR, 8 NFR"],
      ["R-05", "Server power/hardware failure", 2, 5, S.lastBackup ? `Backup ${timeAgo(S.lastBackup)}` : "No backup yet: Administration → Backup"],
      ["R-06", "Low staff adoption", 3, 3, `${C.Trace.history.length} requests this session`],
    ];
    let heat = "";
    for (let i = 5; i >= 1; i--) for (let p = 1; p <= 5; p++) { const re = p * i; const here = risks.filter(r => r[2] === p && r[3] === i); heat += `<div class="hm ${re >= 15 ? "h" : re >= 8 ? "m" : "l"}">${here.map(h => `<span>${h[0]}</span>`).join("")}<small>${re}</small></div>`; }
    return `
      <header class="page-head"><h1>Metrics & risks</h1><p>Measured from the running code and the audit log, not typed in.</p></header>
      <div class="metric-row">
        <div><b>${book.vg}</b><span>V(G) of bookSlot(), same as Experiment 11</span></div>
        <div><b>${fns.length}</b><span>service functions in the logic layer</span></div>
        <div><b>${totalLoc}</b><span>lines of logic, counted live</span></div>
        <div><b>${ufp}</b><span>function points (CAF 1.00)</span></div>
      </div>
      <div class="grid-2">
        <section class="panel"><h2>Cyclomatic complexity per function</h2>
          <p class="muted small">V(G) = decision points + 1, read from each function's source. McCabe bands: 1–10 low, 11–20 moderate.</p>
          <div class="table-wrap"><table><thead><tr><th>Function</th><th class="num">LOC</th><th class="num">V(G)</th><th>Band</th></tr></thead>
          <tbody>${fns.map(f => `<tr class="${f.n === "bookSlot" ? "hl" : ""}"><td><code>${f.n}()</code></td><td class="num">${f.loc}</td><td class="num">${f.vg}</td><td><span class="band-${band(f.vg)[0]}">${band(f.vg)[1]}</span></td></tr>`).join("")}</tbody></table></div>
        </section>
        <section class="panel"><h2>bookSlot(): four basis paths</h2>
          <ol class="paths"><li><b>1-2-6-7</b> invalid UHID → BP-1</li><li><b>1-2-3-6-7</b> doctor not on duty → BP-2</li><li><b>1-2-3-4-6-7</b> slot taken → BP-3</li><li><b>1-2-3-4-5-7</b> all true, slot locked → BP-4</li></ol>
          <h3>Function points</h3>
          <div class="table-wrap"><table><thead><tr><th>Parameter</th><th>In this app</th><th class="num">Count × weight</th></tr></thead>
          <tbody>${fp.map(r => `<tr><td>${r[0]}</td><td><small>${r[1]}</small></td><td class="num">${r[2]} × ${r[3]} = ${r[2] * r[3]}</td></tr>`).join("")}<tr class="hl"><td colspan="2"><b>Unadjusted FP</b></td><td class="num"><b>${ufp}</b></td></tr></tbody></table></div>
          <p class="small muted">Lab file baseline: 4.5 KLOC in 6 person-months = 0.75 KLOC/PM; 9 defects = 2.0 per KLOC.</p>
        </section>
      </div>
      <section class="panel"><h2>Risk monitor (RMMM)</h2>
        <div class="grid-risk">
          <div class="table-wrap"><table><thead><tr><th>ID</th><th>Risk</th><th class="num">P</th><th class="num">I</th><th class="num">RE</th><th>Live indicator</th></tr></thead>
          <tbody>${risks.map(r => `<tr><td><b>${r[0]}</b></td><td>${r[1]}</td><td class="num">${r[2]}</td><td class="num">${r[3]}</td><td class="num"><b class="${r[2] * r[3] >= 15 ? "bad" : ""}">${r[2] * r[3]}</b></td><td>${esc(r[4])}</td></tr>`).join("")}</tbody></table></div>
          <div><div class="heat">${heat}</div><p class="axis">Probability → · Impact ↑</p></div>
        </div>
      </section>`;
  }

  /* ---------- modal ---------- */
  function modal(html, label) {
    const m = $("#modal");
    m.innerHTML = `<div class="modal-card" role="dialog" aria-modal="true" aria-label="${esc(label)}"><div class="print-area">${html}</div><div class="btn-row"><button class="btn" data-action="print">Print</button><button class="btn ghost" data-action="closeModal">Close</button></div></div>`;
    m.hidden = false;
    m.querySelector("[data-action=closeModal]").focus();
  }
  function closeModal() { const m = $("#modal"); m.hidden = true; m.innerHTML = ""; }
  function rxSheet(rx) {
    const p = pat(rx.uhid), d = H.doctor(S, rx.doctorId), con = S.consultations.find(c => c.id === rx.consultId);
    return `<div class="rx-sheet"><header><b>City General Hospital</b><span>${esc(d.name)}, ${esc(d.qualification)}</span></header>
      <p><b>${esc(p.name)}</b> · ${esc(p.uhid)} · ${esc(p.age)}${esc(p.gender)} · ${fmtDate(rx.date)}</p>
      ${con ? `<p>Diagnosis: ${esc(con.diagnosis)}</p>` : ""}
      <p class="rx-mark">℞</p>
      <ol>${rx.items.map(i => `<li><b>${esc(i.drug)}</b> ${esc(i.dose)}, ${esc(i.timing.toLowerCase())}, ${i.days} days <small>(qty ${i.qty})</small></li>`).join("")}</ol>
      <p class="small muted">${rx.id} · digitally signed</p></div>`;
  }

  /* ---------- events ---------- */
  const syncRx = () => document.querySelectorAll("[data-rx]").forEach(el => { const r = ui.rxRows[Number(el.dataset.rx)]; if (r) r[el.dataset.field] = el.dataset.field === "days" ? Number(el.value) : el.value; });
  function keepConsultForm(fn) {
    const keep = {};
    document.querySelectorAll("[data-form=consult] [name]").forEach(el => { if (el.type === "checkbox") (keep[el.name] = keep[el.name] || []).push(el.checked); else keep[el.name] = el.value; });
    fn();
    document.querySelectorAll("[data-form=consult] [name]").forEach(el => { if (el.type === "checkbox") el.checked = (keep[el.name] || []).shift() || false; else if (keep[el.name] != null) el.value = keep[el.name]; });
  }

  document.addEventListener("click", e => {
    const t = e.target.closest("[data-action]");
    if (!t) { if (e.target.id === "modal") closeModal(); return; }
    const a = t.dataset.action, id = t.dataset.id;
    switch (a) {
      case "fill": ui.loginEmail = t.dataset.email; ui.loginError = ""; render(); { const pw = document.querySelector("[data-form=login] [name=password]"); pw.value = D.DEMO_PASSWORD; pw.focus(); } break;
      case "logout": sessionStorage.removeItem(SKEY); ui.locked = false; ui.lastTrace = null; location.hash = ""; render(); break;
      case "lockNow": ui.locked = true; render(); break;
      case "lens": lensOn = t.checked; localStorage.setItem(LKEY, lensOn ? "on" : "off"); render(); break;
      case "lensTests": { const sc = E.SCREENS[t.dataset.route]; ui.lensResults[t.dataset.route] = window.HMSTests.run(sc.tests); const r = ui.lensResults[t.dataset.route]; toast(`${r.filter(x => x.pass).length} of ${r.length} tests passed.`); render(); break; }
      case "pickDept": { ui.bookDept = id; ui.selectedSlot = null; const first = S.doctors.find(d => d.dept === id && d.active); if (first) ui.bookDoctor = first.id; keepUhid(render); break; }
      case "pickDoctor": ui.bookDoctor = id; ui.selectedSlot = null; keepUhid(render); break;
      case "pickSlot": ui.selectedSlot = t.dataset.slot; keepUhid(render); break;
      case "useNext": ui.bookDoctor = t.dataset.doc; ui.bookDate = t.dataset.date; ui.selectedSlot = t.dataset.slot; ui.bookDept = "all"; keepUhid(render); break;
      case "checkin": { const ap = run("checkIn", () => H.checkIn(S, id), r => `Token ${r.token} issued. SMS sent.`); if (ap) modal(tokenSlip(ap), "OPD token"); break; }
      case "showToken": modal(tokenSlip(S.appointments.find(x => x.id === id)), "OPD token"); break;
      case "cancelAppt": { const ap = S.appointments.find(x => x.id === id); run("cancelAppointment", () => H.cancelAppointment(S, id), "Appointment cancelled. Reminder withdrawn.", { uhid: ap && ap.uhid }); break; }
      case "callPatient": if (ui.activeAppt === id) break; if (run("callPatient", () => H.callPatient(S, id), r => `Token ${r.token} called to the room.`)) { ui.activeAppt = id; ui.rxRows = freshRx(); render(); } break;
      case "rxAdd": keepConsultForm(() => { syncRx(); ui.rxRows.push(freshRx()[0]); render(); }); break;
      case "rxRemove": keepConsultForm(() => { syncRx(); ui.rxRows.splice(Number(t.dataset.i), 1); if (!ui.rxRows.length) ui.rxRows = freshRx(); render(); }); break;
      case "dispense": { const b = run("dispense", () => H.dispensePrescription(S, id), r => `Dispensed. Invoice ${r.id} raised for ${rupee(r.total)}.`); if (b) { ui.billId = b.id; } break; }
      case "pharmaClear": ui.pharmaQ = ""; render(); break;
      case "openBill": ui.billId = id; render(); break;
      case "printBill": modal(invoiceHtml(S.bills.find(b => b.id === id)), "Receipt"); break;
      case "printRx": modal(rxSheet(S.prescriptions.find(r => r.id === id)), "e-Prescription"); break;
      case "payOnline": { const b = S.bills.find(x => x.id === id); modal(`${invoiceHtml(b)}${payForm(b)}`, "Pay online"); break; }
      case "openRecord": ui.recordUhid = id; render(); break;
      case "notifyFilter": ui.notifyFilter = id; render(); break;
      case "phone": ui.phoneUhid = id; render(); break;
      case "dispatch": run("dispatchReminders", () => H.dispatchReminders(S), n => n ? `${n} reminder(s) sent.` : "No reminders are due yet. Use “send all now” to demo."); break;
      case "dispatchAll": run("dispatchReminders", () => H.dispatchReminders(S, Date.now(), true), n => `${n} reminder(s) sent.`); break;
      case "adminTab": ui.adminTab = id; render(); break;
      case "auditKind": ui.auditKind = id; render(); break;
      case "unlockUser": run("updateUser", () => H.updateUser(S, id, { lockedUntil: 0, failed: 0 }), "Account unlocked."); break;
      case "backup": { S.lastBackup = Date.now(); save(); download(`hms-backup-${S.today}.json`, JSON.stringify(S, null, 1), "application/json"); toast("Backup downloaded."); render(); break; }
      case "reset": if (confirm("Reset all demo data to the original seed?")) { S = D.seed(); save(); ui.testResults = null; ui.billId = null; ui.activeAppt = null; ui.recordUhid = null; toast("Demo data reset."); render(); } break;
      case "exportCsv": exportCsv(t.dataset.what); break;
      case "fullscreen": { const el = $("#board"); if (el && el.requestFullscreen) el.requestFullscreen(); break; }
      case "print": window.print(); break;
      case "closeModal": closeModal(); break;
      case "runTests": ui.testResults = window.HMSTests.runAll(); toast(`${ui.testResults.filter(x => x.pass).length} of ${ui.testResults.length} tests passed.`); render(); break;
    }
  });

  function keepUhid(fn) { const u = document.querySelector("[data-form=book] [name=uhid]"); if (u && u.type !== "hidden") ui.bookUhid = u.value; fn(); }

  document.addEventListener("change", e => {
    const t = e.target;
    if (t.dataset.change === "bookDate") { ui.bookDate = t.value || S.today; ui.selectedSlot = null; keepUhid(render); return; }
    if (t.dataset.change === "doctorView") { ui.doctorView = t.value; ui.activeAppt = null; render(); return; }
    if (t.dataset.change === "autoLock") { S.settings.autoLockMin = Number(t.value); ui.lastActive = Date.now(); save(); toast("Auto-lock updated."); render(); return; }
    if (t.dataset.change === "restore") { restore(t.files[0]); return; }
    if (t.dataset.rx !== undefined) { keepConsultForm(() => { syncRx(); render(); }); return; }
    if (t.dataset.fee) run("updateDoctor", () => H.updateDoctor(S, t.dataset.fee, { fee: Math.max(0, Number(t.value) || 0) }), d => `${d.name}'s fee set to ${rupee(d.fee)}.`);
    if (t.dataset.active) run("updateDoctor", () => H.updateDoctor(S, t.dataset.active, { active: t.checked }), d => `${d.name} marked ${d.active ? "on duty" : "on leave"}.`);
    if (t.dataset.day) { const days = [...document.querySelectorAll(`[data-day="${t.dataset.day}"]`)].filter(x => x.checked).map(x => Number(x.value)); run("updateDoctor", () => H.updateDoctor(S, t.dataset.day, { days }), d => `${d.name}'s OPD days updated.`); }
    if (t.dataset.useractive) run("updateUser", () => H.updateUser(S, t.dataset.useractive, { active: t.checked }), u => `${u.email} ${u.active ? "enabled" : "disabled"}.`);
  });

  document.addEventListener("input", e => {
    const t = e.target;
    if (t.dataset.calc === "discount") { const p = Math.min(50, Math.max(0, Number(t.value) || 0)); const due = t.closest(".modal-card, .invoice").querySelector("#due"); if (due) due.textContent = rupee(H.calculateTotal(Number(t.dataset.base), 0, p)); }
    if (t.dataset.live === "bookQuery") { ui.bookQuery = t.value; $("#doclist").innerHTML = doctorCards(); }
    if (t.dataset.live === "apptQ") { ui.apptQ = t.value; render(); const n = document.querySelector("[data-live=apptQ]"); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }
    if (t.dataset.live === "recordQ") { ui.recordQ = t.value; const q = t.value.trim().toLowerCase(); $("#recordList").innerHTML = recordList(Object.values(S.patients).filter(p => !q || `${p.name} ${p.uhid} ${p.phone}`.toLowerCase().includes(q))); }
  });

  document.addEventListener("submit", e => {
    const f = e.target; if (!f.dataset.form) return;
    e.preventDefault();
    const fd = new FormData(f), v = Object.fromEntries(fd.entries());
    switch (f.dataset.form) {
      case "login": {
        ui.loginEmail = v.email;
        try {
          const u = C.gateway(null, "login", () => H.authenticate(S, v.email, v.password));
          sessionStorage.setItem(SKEY, u.id); ui.loginError = ""; ui.lastTrace = C.Trace.history[0]; ui.lastActive = Date.now(); save();
          location.hash = ""; render(); toast(`Signed in as ${u.name}.`);
        } catch (err) { if (!(err instanceof C.HMSError)) throw err; ui.loginError = err.message; save(); render(); }
        break;
      }
      case "unlock": {
        const user = currentUser();
        try { C.gateway(user, "login", () => H.authenticate(S, user.email, v.password)); ui.locked = false; ui.lastActive = Date.now(); save(); render(); toast("Unlocked."); }
        catch (err) { if (!(err instanceof C.HMSError)) throw err; save(); toast(err.message, "err"); }
        break;
      }
      case "register": { const u = run("registerPatient", () => H.registerPatient(S, v), r => `Registered. UHID ${r}.`); if (u) { ui.bookUhid = u; render(); modal(wristband(S.patients[u]), "Patient wristband"); } break; }
      case "book": {
        if (!ui.selectedSlot) { toast("Pick a free slot first.", "err"); return; }
        const uhid = v.uhid.trim().toUpperCase();
        ui.bookUhid = v.uhid;
        run("bookSlot", () => H.bookSlot(S, { uhid, doctorId: ui.bookDoctor, date: ui.bookDate, slot: ui.selectedSlot }), r => { ui.selectedSlot = null; return `Booked ${r.slot} with ${H.doctor(S, r.doctorId).name}. SMS sent, reminder scheduled.`; }, { uhid });
        break;
      }
      case "consult": {
        syncRx();
        const items = ui.rxRows.filter(r => r.drug).map(r => ({ ...r, qty: r.dose.split("-").reduce((t, n) => t + Number(n), 0) * Number(r.days) }));
        const res = run("saveConsultation", () => H.saveConsultation(S, { apptId: ui.activeAppt, vitals: { bp: v.bp, temp: v.temp, pulse: v.pulse }, diagnosis: v.diagnosis, notes: v.notes, labs: fd.getAll("labs"), items }),
          r => r.rx ? `Signed. ${r.rx.id} sent to pharmacy.` : `Signed. Invoice ${r.bill.id} raised.`);
        if (res) { ui.activeAppt = null; ui.rxRows = freshRx(); render(); if (res.rx) modal(rxSheet(res.rx), "e-Prescription"); }
        break;
      }
      case "labResult": run("enterLabResult", () => H.enterLabResult(S, f.dataset.id, v.result, v.flag), o => `${o.test} result saved. Patient notified.`); break;
      case "pharmaSearch": ui.pharmaQ = v.q; render(); break;
      case "receive": run("receiveStock", () => H.receiveStock(S, v), it => `Stock updated: batch ${it.batch}, ${it.stock} units.`); break;
      case "pay": {
        const b = S.bills.find(x => x.id === f.dataset.id);
        const paid = run("payBill", () => H.payBill(S, f.dataset.id, { mode: v.mode, discountPct: Number(v.discount) || 0, simulateDecline: !!v.decline }), r => `Paid ${rupee(r.total)} by ${r.mode}. Receipt sent by SMS.`, { uhid: b && b.uhid });
        if (paid && !$("#modal").hidden) modal(invoiceHtml(paid), "Receipt");
        break;
      }
    }
  });

  function download(name, text, type) {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const link = Object.assign(document.createElement("a"), { href: url, download: name });
    document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
  }
  function exportCsv(what) {
    const rows = what === "bills"
      ? [["Invoice", "Date", "UHID", "Patient", "Consultation", "Medicine", "Lab", "Discount %", "Total", "Status", "Mode"]].concat(S.bills.map(b => [b.id, b.date, b.uhid, pat(b.uhid).name, b.consultFee, b.medCost, b.labCost, b.discountPct, b.total, b.status, b.mode || ""]))
      : [["Date", "Slot", "UHID", "Patient", "Doctor", "Department", "Status", "Token"]].concat(S.appointments.map(a => { const d = H.doctor(S, a.doctorId); return [a.date, a.slot, a.uhid, pat(a.uhid).name, d.name, H.dept(S, d.dept).name, a.status, a.token ?? ""]; }));
    download(`${what === "bills" ? "revenue" : "opd"}-report-${S.today}.csv`, rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n"), "text/csv");
    toast("Report exported.");
  }
  function restore(file) {
    if (!file) return;
    file.text().then(txt => {
      let data;
      try { data = JSON.parse(txt); } catch (e) { toast("That file is not a valid backup.", "err"); return; }
      run("restoreBackup", () => { if (!data || data.version !== 2 || !data.patients) throw new C.HMSError("That file is not an HMS backup."); S = data; S.today = D.isoDate(0); return S; }, "Backup restored.");
    });
  }

  /* NFR-03 · idle auto-lock */
  ["pointerdown", "keydown"].forEach(ev => document.addEventListener(ev, () => { if (!ui.locked) ui.lastActive = Date.now(); }, { passive: true }));
  function tickLock() {
    const el = $("#lockcount");
    const mins = S.settings.autoLockMin;
    if (!currentUser() || !mins || ui.locked) { if (el) el.textContent = ""; return; }
    const left = mins * 60000 - (Date.now() - ui.lastActive);
    if (left <= 0) { ui.locked = true; H.addLog(S, "security", "Terminal auto-locked after inactivity."); save(); render(); return; }
    if (el) el.textContent = `auto-lock ${Math.floor(left / 60000)}:${String(Math.floor((left % 60000) / 1000)).padStart(2, "0")}`;
  }
  setInterval(tickLock, 1000);

  document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("#modal").hidden) closeModal(); });
  window.addEventListener("storage", e => { if (e.key === KEY && !document.querySelector("input:focus, select:focus, textarea:focus")) { S = load(); render(); } });
  window.addEventListener("hashchange", () => {
    closeModal();
    const user = currentUser(), r = route();
    if (user && r && !H.canAccess(user.role, r)) { H.addLog(S, "security", `403: ${user.role} opened /${r}.`); save(); }
    render();
    const m = $("#main"); if (m) m.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  });
  window.HMSApp = { ui, render, get state() { return S; } };
  render();
})();
