/* Core: password hashing, the API & security layer (RBAC gateway, Layer 2 of Experiment 8)
   and the request tracer that draws a live sequence diagram for every action. */
(function (global) {
  "use strict";

  class HMSError extends Error {}

  /* SHA-256 (pure JS, works from file://). Stand-in for bcrypt in NFR-02: passwords are stored only as salted hashes. */
  function sha256(str) {
    const ascii = unescape(encodeURIComponent(str));
    const rr = (v, a) => (v >>> a) | (v << (32 - a));
    const maxWord = Math.pow(2, 32);
    const words = [];
    const bitLen = ascii.length * 8;
    let hash = [];
    const k = [];
    let primeCounter = 0;
    const isComposite = {};
    for (let c = 2; primeCounter < 64; c++) {
      if (!isComposite[c]) {
        for (let i = 0; i < 313; i += c) isComposite[i] = c;
        hash[primeCounter] = (Math.pow(c, 0.5) * maxWord) | 0;
        k[primeCounter++] = (Math.pow(c, 1 / 3) * maxWord) | 0;
      }
    }
    hash = hash.slice(0, 8);
    let s = ascii + "\x80";
    while ((s.length % 64) - 56) s += "\x00";
    for (let i = 0; i < s.length; i++) words[i >> 2] |= s.charCodeAt(i) << (((3 - i) % 4) * 8);
    words[words.length] = (bitLen / maxWord) | 0;
    words[words.length] = bitLen;
    for (let j = 0; j < words.length;) {
      const w = words.slice(j, (j += 16));
      const oldHash = hash;
      hash = hash.slice(0, 8);
      for (let i = 0; i < 64; i++) {
        const w15 = w[i - 15], w2 = w[i - 2];
        const a = hash[0], e = hash[4];
        const t1 = hash[7] + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + ((e & hash[5]) ^ (~e & hash[6])) + k[i] +
          (w[i] = i < 16 ? w[i] : (w[i - 16] + (rr(w15, 7) ^ rr(w15, 18) ^ (w15 >>> 3)) + w[i - 7] + (rr(w2, 17) ^ rr(w2, 19) ^ (w2 >>> 10))) | 0);
        const t2 = (rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash = [(t1 + t2) | 0].concat(hash);
        hash[4] = (hash[4] + t1) | 0;
      }
      for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
    }
    let out = "";
    for (let i = 0; i < 8; i++) for (let j = 3; j + 1; j--) { const b = (hash[i] >> (j * 8)) & 255; out += (b < 16 ? "0" : "") + b.toString(16); }
    return out;
  }
  const hashPassword = (salt, pw) => sha256(`${salt}:${pw}`);

  /* Action-level RBAC: which roles may call which service. */
  const ACTIONS = {
    login:            { label: "Sign in", roles: ["*"] },
    registerPatient:  { label: "Register patient", roles: ["admin", "receptionist"] },
    bookSlot:         { label: "Book OPD slot", roles: ["admin", "receptionist", "patient"] },
    cancelAppointment:{ label: "Cancel appointment", roles: ["admin", "receptionist", "patient"] },
    checkIn:          { label: "Check in and issue token", roles: ["admin", "receptionist"] },
    callPatient:      { label: "Call next patient", roles: ["admin", "doctor"] },
    saveConsultation: { label: "Sign consultation and e-Rx", roles: ["admin", "doctor"] },
    enterLabResult:   { label: "Record lab result", roles: ["admin", "doctor"] },
    dispense:         { label: "Dispense prescription", roles: ["admin", "pharmacist"] },
    receiveStock:     { label: "Receive stock batch", roles: ["admin", "pharmacist"] },
    payBill:          { label: "Collect payment", roles: ["admin", "receptionist", "pharmacist", "patient"] },
    dispatchReminders:{ label: "Send due reminders", roles: ["admin", "receptionist"] },
    updateDoctor:     { label: "Update roster or tariff", roles: ["admin"] },
    updateUser:       { label: "Update staff account", roles: ["admin"] },
    restoreBackup:    { label: "Restore backup", roles: ["admin"] },
  };

  const LAYERS = [
    { id: "UI", name: "Presentation", file: "js/app.js" },
    { id: "API", name: "API & security", file: "js/core.js" },
    { id: "Logic", name: "Business logic", file: "js/services.js" },
    { id: "Data", name: "Data", file: "localStorage" },
    { id: "Ext", name: "Gateways", file: "SMS · Payment" },
  ];

  const Trace = { current: null, history: [], seq: 0 };
  function step(layer, text, kind) {
    const tr = Trace.current;
    if (tr) tr.steps.push({ layer, text, kind: kind || "call", t: performance.now() - tr.t0 });
  }

  /* Every user action goes through here: Presentation → API (RBAC) → Logic → Data/Gateways. */
  function gateway(user, action, fn, ctx) {
    const def = ACTIONS[action];
    const tr = { id: ++Trace.seq, action, label: def.label, user: user ? user.name : "guest", role: user ? user.role : "guest", t0: performance.now(), steps: [], ok: true, at: Date.now() };
    Trace.current = tr;
    step("UI", `${def.label}: form submitted`);
    try {
      step("API", "HTTPS request received, input sanitised");
      const allowed = def.roles.includes("*") || (user && def.roles.includes(user.role));
      const ownsRecord = !(user && user.role === "patient" && ctx && ctx.uhid && ctx.uhid !== user.uhid);
      if (!allowed || !ownsRecord) {
        step("API", `RBAC: ${tr.role} may not ${def.label.toLowerCase()} (403)`, "error");
        throw new HMSError("403 Forbidden: your role can't do that.");
      }
      if (user) step("API", `RBAC: role ${tr.role} allowed`);
      const result = fn();
      step("UI", "Response rendered", "return");
      return result;
    } catch (e) {
      tr.ok = false;
      tr.error = e.message;
      step("UI", `Error shown: ${e.message}`, "error");
      throw e;
    } finally {
      tr.ms = performance.now() - tr.t0;
      Trace.current = null;
      Trace.history.unshift(tr);
      Trace.history = Trace.history.slice(0, 25);
    }
  }

  global.HMSCore = { HMSError, sha256, hashPassword, ACTIONS, LAYERS, Trace, step, gateway };
})(window);
