/* ===== Feedback to Claude =====
   A top-bar button opens a small panel that stays open while you use the site. Each note is saved to the
   artifact's database (collection "claudeFeedback") with where you were at the time, so Claude can read
   them back on request and mark them read or done. If the database can't be reached, notes queue in this
   browser and are sent when it can. */
(function () {
  const COL = "claudeFeedback", QKEY = "dentomic.fbQueue";
  const g = (id) => document.getElementById(id);
  let fdb = null, items = [], filter = "open", seenDone = 0, firstSnap = true;

  // ---- markup ----
  const right = document.querySelector(".topbar .tb-right");
  const btn = document.createElement("button");
  btn.className = "tb-pill"; btn.id = "fbBtn"; btn.type = "button";
  btn.title = "Type feedback for Claude as you go (Ctrl+Shift+F)";
  btn.setAttribute("aria-expanded", "false"); btn.setAttribute("aria-controls", "fbPanel");
  btn.innerHTML = '<svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true"><path d="M4 4.5h12a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5H9l-4 3v-3H4A1.5 1.5 0 0 1 2.5 13V6A1.5 1.5 0 0 1 4 4.5z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg><span class="lg">Feedback to Claude</span><span class="dot" aria-hidden="true"></span>';
  right.insertBefore(btn, g("tplBtn"));

  const panel = document.createElement("div");
  panel.className = "fb-panel"; panel.id = "fbPanel"; panel.hidden = true;
  panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "Feedback to Claude");
  panel.innerHTML = `
    <div class="fb-head"><div class="fb-title">Feedback to Claude</div><button class="x" type="button" id="fbClose" aria-label="Close">×</button></div>
    <div class="fb-body">
      <textarea id="fbText" placeholder="What should change? e.g. 'BPE box too small on mobile' or 'letter tone too formal'"></textarea>
      <div class="fb-where" id="fbWhere"></div>
      <div class="fb-row">
        <label><input type="checkbox" id="fbCtx" checked> Attach where I am</label>
        <select id="fbPri" aria-label="Priority"><option value="normal">Normal</option><option value="high">High priority</option><option value="idea">Idea / later</option></select>
        <button class="btn primary small" type="button" id="fbSend">Send</button>
      </div>
      <div class="fb-status" id="fbStatus" aria-live="polite"></div>
      <div class="fb-list-head"><span>Your feedback</span>
        <span class="seg2" role="group" aria-label="Show"><button type="button" data-f="open" aria-pressed="true">Open</button><button type="button" data-f="done" aria-pressed="false">Done</button><button type="button" data-f="all" aria-pressed="false">All</button></span></div>
      <ul class="fb-list" id="fbList"></ul>
    </div>`;
  document.body.appendChild(panel);

  // ---- where the clinician is right now ----
  function visible(el) { return el && !el.hidden && el.offsetParent !== null; }
  function whereNow() {
    const ov = [["tplOverlay", "Templates window"], ["perfOverlay", "Performance window"], ["rateScrim", "Rate my consultation"], ["accountOverlay", "Account"], ["welcomeOverlay", "Welcome questions"], ["cropOverlay", "Photo crop"]];
    for (const [id, name] of ov) if (visible(g(id))) {
      const sel = g(id).querySelector('.seg [aria-selected="true"]');
      return name + (sel ? " › " + sel.textContent.trim() : "");
    }
    if (visible(g("profileOverlay"))) return "Your profile";
    if (visible(g("homeView"))) return "Home";
    if (visible(g("corpView"))) return "Corporate management";
    // Otherwise: the first section heading on screen, plus the session and template in use.
    let sec = "";
    for (const h of document.querySelectorAll("main h2, section h2, .pane h2, h2")) {
      if (panel.contains(h) || !visible(h)) continue;
      const r = h.getBoundingClientRect();
      if (r.bottom > 60 && r.top < window.innerHeight * 0.6) { sec = h.textContent.replace(/\s+/g, " ").trim(); break; }
    }
    const parts = [];
    if (sec) parts.push(sec);
    const sess = g("ssCurrent") && g("ssCurrent").textContent.trim(); if (sess) parts.push("session: " + sess);
    const tpl = g("tpl"); if (tpl && tpl.selectedIndex >= 0 && tpl.options[tpl.selectedIndex]) parts.push("template: " + tpl.options[tpl.selectedIndex].text.trim());
    return parts.join(" · ") || "Main page";
  }
  let lastWhere = "";
  function refreshWhere() { lastWhere = whereNow(); g("fbWhere").textContent = "📍 " + lastWhere; g("fbWhere").hidden = !g("fbCtx").checked; }

  // ---- open / close (non-modal: the page stays usable) ----
  function open() {
    refreshWhere(); // capture before the panel takes focus
    panel.hidden = false; btn.setAttribute("aria-expanded", "true");
    setTimeout(() => g("fbText").focus(), 20);
    seenDone = items.filter((x) => x.status === "done").length; btn.classList.remove("has-new");
  }
  function close() { panel.hidden = true; btn.setAttribute("aria-expanded", "false"); }
  btn.addEventListener("click", () => (panel.hidden ? open() : close()));
  g("fbClose").addEventListener("click", () => { close(); btn.focus(); });
  panel.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); close(); btn.focus(); } });
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === "F" || e.key === "f")) { e.preventDefault(); panel.hidden ? open() : g("fbText").focus(); }
  });
  g("fbCtx").addEventListener("change", () => { g("fbWhere").hidden = !g("fbCtx").checked; });
  // Re-read "where" when the panel is open and the clinician moves around the page.
  let wt = null;
  const rewhere = () => { if (panel.hidden || document.activeElement === g("fbText") && g("fbText").value) return; clearTimeout(wt); wt = setTimeout(refreshWhere, 250); };
  window.addEventListener("scroll", rewhere, { passive: true });
  document.addEventListener("click", (e) => { if (!panel.contains(e.target) && e.target !== btn && !btn.contains(e.target)) rewhere(); }, true);

  // ---- saving ----
  function status(msg, err) { const s = g("fbStatus"); s.textContent = msg; s.classList.toggle("err", !!err); }
  function newId() { return "fb-" + Date.now() + "-" + Math.random().toString(36).slice(2, 7); }
  function readQ() { try { return JSON.parse(localStorage.getItem(QKEY) || "[]"); } catch (e) { return []; } }
  function writeQ(q) { try { localStorage.setItem(QKEY, JSON.stringify(q)); } catch (e) {} }

  async function put(entry) { await fdb.collection(COL).doc(entry.id).set(entry); }
  async function flushQueue() {
    if (!fdb) return;
    const q = readQ(); if (!q.length) return;
    const left = [];
    for (const e of q) { try { await put(e); } catch (err) { left.push(e); } }
    writeQ(left);
    if (!left.length) status(`Sent ${q.length} queued note${q.length > 1 ? "s" : ""}.`);
  }

  async function send() {
    const text = g("fbText").value.trim();
    if (!text) { status("Type something first.", true); g("fbText").focus(); return; }
    const now = new Date();
    const entry = {
      id: newId(), text, priority: g("fbPri").value,
      where: g("fbCtx").checked ? (lastWhere || whereNow()) : "",
      view: (document.querySelector('#userSwitch [aria-pressed="true"]') || {}).textContent || "",
      screen: `${window.innerWidth}×${window.innerHeight}`,
      createdAt: now.toISOString(), ts: now.getTime(),
      status: "new", claudeReply: ""
    };
    g("fbSend").disabled = true;
    try {
      if (!fdb) throw new Error("offline");
      await put(entry);
      status("Sent ✓ — Claude will see it next time you ask it to check feedback.");
    } catch (e) {
      const q = readQ(); q.push(entry); writeQ(q);
      items = [entry, ...items.filter((x) => x.id !== entry.id)]; render();
      status("Saved in this browser — it'll send once storage connects.", !fdb ? false : true);
    }
    g("fbSend").disabled = false;
    g("fbText").value = ""; g("fbPri").value = "normal"; g("fbText").focus();
  }
  g("fbSend").addEventListener("click", send);
  g("fbText").addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); } });

  // ---- list ----
  function fmt(ts) {
    const d = new Date(ts), t = new Date();
    const same = d.toDateString() === t.toDateString();
    return same ? d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }) + " " + d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  }
  function esc(s) { return String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
  function render() {
    const queued = new Set(readQ().map((x) => x.id));
    const list = items.filter((x) => filter === "all" ? true : filter === "done" ? x.status === "done" : x.status !== "done");
    const ul = g("fbList");
    if (!list.length) { ul.innerHTML = `<li class="fb-empty">${filter === "done" ? "Nothing marked done yet." : "No open feedback."}</li>`; return; }
    ul.innerHTML = list.map((x) => {
      const st = queued.has(x.id) ? '<span class="tag read">Not sent yet</span>' : x.status === "done" ? '<span class="tag done">Done</span>' : x.status === "read" ? '<span class="tag read">Seen by Claude</span>' : '<span class="tag new">New</span>';
      const pri = x.priority === "high" ? '<span class="tag pri">High</span>' : x.priority === "idea" ? '<span class="tag">Idea</span>' : "";
      return `<li class="fb-item"><div class="t">${esc(x.text)}</div>${x.claudeReply ? `<div class="reply">Claude: ${esc(x.claudeReply)}</div>` : ""}
        <div class="m">${st}${pri}<span>${fmt(x.ts)}</span>${x.where ? `<span title="${esc(x.where)}">· ${esc(x.where.length > 42 ? x.where.slice(0, 40) + "…" : x.where)}</span>` : ""}
        ${x.status !== "done" ? `<button class="del" type="button" data-del="${esc(x.id)}">Delete</button>` : ""}</div></li>`;
    }).join("");
  }
  panel.querySelector(".seg2").addEventListener("click", (e) => {
    const b = e.target.closest("[data-f]"); if (!b) return;
    filter = b.dataset.f; panel.querySelectorAll(".seg2 [data-f]").forEach((x) => x.setAttribute("aria-pressed", x === b ? "true" : "false")); render();
  });
  g("fbList").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-del]"); if (!b) return;
    const id = b.dataset.del;
    const q = readQ(); if (q.some((x) => x.id === id)) { writeQ(q.filter((x) => x.id !== id)); items = items.filter((x) => x.id !== id); render(); return; }
    if (!fdb) return;
    try { await fdb.collection(COL).doc(id).delete(); } catch (err) { status("Couldn't delete that one.", true); }
  });

  // ---- connect ----
  items = readQ().slice().reverse(); render();
  (function boot(tries) {
    if (!(window.claude && typeof window.claude.use === "function")) { if (tries < 30) setTimeout(() => boot(tries + 1), 100); else status("Storage isn't available here — notes will be kept in this browser."); return; }
    claude.use("db").then((d) => {
      if (!d) { status("Sign in to send feedback — notes are kept in this browser for now."); return; }
      fdb = d;
      let got = false;
      const timer = setTimeout(() => { if (!got) status("Feedback storage is slow to respond — anything you send will queue."); }, 10000);
      d.collection(COL).orderBy("ts", "desc").limit(200).onSnapshot((snap) => {
        got = true; clearTimeout(timer);
        const remote = snap.docs.filter((x) => x.exists).map((x) => ({ ...x.data(), id: x.id }));
        const q = readQ().filter((x) => !remote.some((r) => r.id === x.id));
        items = [...q.slice().reverse(), ...remote];
        const done = remote.filter((x) => x.status === "done").length;
        if (firstSnap || !panel.hidden) seenDone = done;
        else if (done > seenDone) btn.classList.add("has-new");
        firstSnap = false;
        render();
      }, () => { got = true; clearTimeout(timer); });
      flushQueue();
    }).catch(() => status("Storage isn't available here — notes will be kept in this browser."));
  })(0);
})();
