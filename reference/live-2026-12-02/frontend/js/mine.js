// My templates: the clinician writes their own note layout and says how the transcript should fill it.
// AI can draft the headings and filling instructions from a plain description. Templates are kept with the
// clinician's settings (private to them, never auto-deleted) and appear under "My templates" in the
// appointment type list. They are not tiered or checked against the standard record-keeping criteria.

const MY_MAX = 20, MY_MAX_SECTIONS = 30, MY_MAX_LINES = 20;
let myEditing = null; // { id|null, name, instructions, sections: [{id, heading, instruction}] }

// Treatment templates: a procedure the clinician carries out the same way each time. The steps aren't said
// out loud, so each heading's standard lines go into every note ("Every note") and the clinician dictates only
// what's unique to the patient: tooth, material, shade, LA, lab, and steps they don't always do, such as rubber
// dam or retraction cord ("Only if said"). The clinician chooses which is which when they set the template up.
const TREAT_EXPLAIN = `The clinician may store their own standard wording for any appointment type. The AI drafts only from the source. Lines marked for confirmation are offered separately for clinician review and are never automatically inserted.`;
const TREAT_RULES = `- Treatment template: every piece of fixed or pre-filled text (standard steps, benefits, risks, consent lines, advice, next visit) goes in that heading's "lines", one entry per line or step, keeping the clinician's wording with spelling mistakes corrected and shorthand written out (temp → temporary, post op sens → post-operative sensitivity, tx → treatment).
- Each line has "always": true for a clinician-supplied line to offer for explicit confirmation, or false for a step that isn't done for every patient (rubber dam, retraction cord, matrix, sedation, or anything the template marks optional or variable), which is written only when the recording mentions it. Never invent standard findings or steps. Only reproduce clinician-provided fixed lines; the clinician checks the choices before saving.
- Details unique to the patient (tooth, vitality, material or type of crown, shade, lab, local anaesthetic agent, volume and site, reason for treatment) are never lines. Put them in the heading's "instruction": what to take from the dictation and how to write it, any standard wording that goes with it (for example the shade "followed by - photo emailed to lab for customisation"), and "if not dictated, leave empty and flag it" for the tooth, LA, lab and shade.
- Where a standard line's wording depends on what is dictated, say how in the "instruction": for example "devitalisation" for a vital tooth becomes "failure of root canal treatment" for a root-treated tooth, and both are left out if vitality isn't dictated. "instruction" is an empty string for a heading that is only standard lines.
- A title line at the top becomes a first heading "Appointment" with the title as its line. Lines that sit under no heading are grouped under a short heading of your own (Consent, Temporisation, Advice, Next visit), keeping their wording and order.`;
const TREAT_SECTION_JSON = `{"heading": string, "instruction": string, "lines": [{"text": string, "always": boolean}]}`;
// AI sections, cleaned. Keeps the ids of headings that survive, so notes already drafted still line up.
function parseSecs(out, keep) {
  const byName = new Map((keep || []).map((x) => [x.heading.trim().toLowerCase(), x.id]));
  return (Array.isArray(out && out.sections) ? out.sections : []).filter((x) => x && typeof x.heading === "string" && x.heading.trim()).slice(0, MY_MAX_SECTIONS)
    .map((x) => ({ id: byName.get(x.heading.trim().toLowerCase()) || myUid("h"), heading: reinsert(x.heading).trim().replace(/:\s*$/, "").slice(0, 120), instruction: reinsert(String(x.instruction || "")).trim().slice(0, 600),
      lines: (Array.isArray(x.lines) ? x.lines : []).filter((l) => l && typeof l.text === "string" && l.text.trim()).slice(0, MY_MAX_LINES).map((l) => ({ text: reinsert(l.text).trim().slice(0, 200), always: l.always !== false })) }));
}
const myUid = (p) => (p || "") + Math.random().toString(36).slice(2, 9);
function cleanMine(list) {
  return (Array.isArray(list) ? list : []).filter((m) => m && typeof m.id === "string" && typeof m.name === "string").slice(0, MY_MAX).map((m) => ({
    id: m.id.slice(0, 20), name: m.name.slice(0, 80), treatment: !!m.treatment, instructions: String(m.instructions || "").slice(0, 3000), updatedAt: String(m.updatedAt || ""),
    sections: (Array.isArray(m.sections) ? m.sections : []).filter((x) => x && typeof x.heading === "string" && x.heading.trim()).slice(0, MY_MAX_SECTIONS)
      .map((x) => ({ id: String(x.id || myUid("h")).slice(0, 20), heading: x.heading.slice(0, 120), instruction: String(x.instruction || "").slice(0, 600),
        lines: (Array.isArray(x.lines) ? x.lines : []).filter((l) => l && typeof l.text === "string" && l.text.trim()).slice(0, MY_MAX_LINES).map((l) => ({ text: l.text.slice(0, 200), always: l.always !== false })) })),
  }));
}
myTemplates = cleanMine(myTemplates);

function persistMine() {
  try { localStorage.setItem("dn_mytpl", JSON.stringify(myTemplates)); } catch (e) {}
  saveSettings();
}
// From the clinician's saved settings (another device, or a reload).
function applyMyTemplates(list) {
  const next = cleanMine(list);
  if (JSON.stringify(next) === JSON.stringify(myTemplates)) return;
  myTemplates = next;
  try { localStorage.setItem("dn_mytpl", JSON.stringify(myTemplates)); } catch (e) {}
  renderTplSelect(); renderMine();
}

// One view at a time: the list of the clinician's templates (default), the template creator, or the editor.
function myView(v) {
  $("myListView").hidden = v !== "list"; $("myCreateView").hidden = v !== "create"; $("myEditor").hidden = v !== "edit";
  $("myCreate").hidden = v !== "list";
  const el = v === "create" ? $("myCreateView") : v === "edit" ? $("myEditor") : null;
  if (el) el.scrollIntoView({ block: "start", behavior: "smooth" });
}
$("myCreate").addEventListener("click", () => { myEditing = null; setStatus("pasteStatus", ""); myView("create"); $("pasteText").focus({ preventScroll: true }); });
$("myBack").addEventListener("click", () => myView("list"));
$("myToDentomic").addEventListener("click", (e) => { e.preventDefault(); showTab("criteria"); });
// Coming back to My templates shows the list, unless a template is open for editing.
document.querySelectorAll('[data-seg="mine"]').forEach((b) => b.addEventListener("click", () => { if (!myEditing) myView("list"); }));

let myGrpOpen = null;
function renderMine() {
  const box = $("myList");
  // The clinician's dental group's templates first (assigned at registration; used as they are, not edited).
  const g = typeof myGroup === "function" ? myGroup() : null, gt = g ? g.templates : [], gids = new Set(gt.map((t) => t.id));
  const own = myTemplates.filter((m) => !gids.has(m.id));
  const grpHtml = g ? `<div class="mygrp-h"><b>${esc(g.name)} templates</b><span class="hint">Set by your dental group, so every clinician's notes follow the same layout. Use them as they are; add your own below.</span></div>` +
    gt.map((t) => `<div class="mytpl grp" data-gid="${esc(t.id)}">
      <div><div class="st">${esc(t.name)} <span class="mytag">Group</span>${t.treatment ? ` <span class="mytag">Treatment</span>` : ""}</div><div class="sm">${t.sections.length} headings: ${esc(t.sections.map((x) => x.heading).slice(0, 6).join(", "))}, …</div></div>
      <div class="tools"><button type="button" class="btn small primary" data-gact="use">Use</button><button type="button" class="btn small" data-gact="view" aria-expanded="${myGrpOpen === t.id}">${myGrpOpen === t.id ? "Hide" : "View"}</button></div>
      ${myGrpOpen === t.id && window.groupTemplateDetail ? `<div class="gt-detail-wrap">${groupTemplateDetail(t)}</div>` : ""}
    </div>`).join("") + `<div class="mygrp-h"><b>Your own templates</b></div>` : "";
  if (!own.length) {
    box.innerHTML = grpHtml + `<div class="empty" style="padding:8px 0">${g ? "None yet. Press Create template to add your own." : "No templates yet. Press Create template to paste the one you already use or describe the note you want."}</div>`;
    return;
  }
  box.innerHTML = grpHtml + own.map((m) => `<div class="mytpl" data-id="${esc(m.id)}">
    <div><div class="st">${esc(m.name)}${m.treatment ? ` <span class="mytag">Treatment</span>` : ""}</div><div class="sm">${m.sections.length} ${m.sections.length === 1 ? "heading" : "headings"}: ${esc(m.sections.map((x) => x.heading).slice(0, 6).join(", "))}${m.sections.length > 6 ? ", …" : ""}</div></div>
    <div class="tools"><button type="button" class="btn small primary" data-act="use">Use</button><button type="button" class="btn small" data-act="edit">Edit</button><button type="button" class="btn small" data-act="check">Check GDC/CQC</button><button type="button" class="btn small" data-act="copy">Duplicate</button><button type="button" class="btn small" data-act="del">Delete</button></div>
  </div>`).join("");
}
$("myList").addEventListener("click", (e) => {
  const gb = e.target.closest("[data-gact]");
  if (gb) {
    const gid = gb.closest(".mytpl").dataset.gid;
    if (gb.dataset.gact === "use") useMine(gid);
    if (gb.dataset.gact === "view") { myGrpOpen = myGrpOpen === gid ? null : gid; renderMine(); }
    return;
  }
  const b = e.target.closest("[data-act]"); if (!b) return;
  const id = b.closest(".mytpl").dataset.id, m = myTemplates.find((x) => x.id === id); if (!m) return;
  if (b.dataset.act === "use") useMine(id);
  if (b.dataset.act === "edit") editMine(id);
  if (b.dataset.act === "check") { editMine(id); runMyCheck(); }
  if (b.dataset.act === "del") {
    if (b.dataset.confirm !== "1") { b.dataset.confirm = "1"; b.textContent = "Press again to delete"; setTimeout(() => { if (b.isConnected) { b.dataset.confirm = ""; b.textContent = "Delete"; } }, 4000); return; }
    myTemplates = myTemplates.filter((x) => x.id !== id);
    if (myEditing && myEditing.id === id) { myEditing = null; myView("list"); }
    persistMine(); renderTplSelect(); renderMine();
    setStatus("myListStatus", `"${m.name}" deleted. Notes already drafted with it are kept.`);
    return;
  }
  if (b.dataset.act === "copy") { const c = JSON.parse(JSON.stringify(m)); c.id = null; c.name = (m.name + " (copy)").slice(0, 80); c.sections.forEach((x) => { x.id = myUid("h"); }); openMyEditor(c); }
});
function useMine(id) {
  if (window.closeTemplates) closeTemplates();
  if(noteAbort) return; currentTpl = "my_" + id; autoForNew = false; autoDetected = ""; renderTplSelect();
  setStatus("myStatus", "");
  $("tpl").scrollIntoView({ block: "center", behavior: "smooth" });
  setStatus("status", `Using your template "${getTpl(currentTpl).name}". Record or add the transcript, then draft.`);
}

// ---------- Editor ----------
function openMyEditor(m) {
  myEditing = JSON.parse(JSON.stringify(m));
  $("myEditorTitle").textContent = myEditing.id ? "Edit template" : "New template";
  $("myName").value = myEditing.name || ""; $("myInstr").value = myEditing.instructions || ""; $("myDescribe").value = "";
  $("myTreat").checked = !!myEditing.treatment;
  $("myReview").hidden = !myEditing.review;
  $("myCheck").hidden = true; $("myCheck").innerHTML = "";
  $("myDelete").hidden = !myEditing.id;
  setStatus("myStatus", ""); setStatus("myAiStatus", "");
  renderMyRows();
  myView("edit");
  (myEditing.id ? $("myName") : $("myDescribe")).focus({ preventScroll: true });
}
function editMine(id) { const m = myTemplates.find((x) => x.id === id); if (m) openMyEditor(m); }
$("myNew").addEventListener("click", () => openMyEditor({ id: null, name: "", instructions: "", treatment: $("createTreat").checked, sections: [], fromCreate: true }));
$("myTreat").addEventListener("change", () => { if (myEditing) { myEditing.treatment = $("myTreat").checked; renderMyRows(); } });

function renderMyRows() {
  const rows = myEditing.sections;
  $("myRows").innerHTML = rows.length ? rows.map((x, i) => `<div class="myrow" data-i="${i}">
      <input type="text" data-k="heading" value="${esc(x.heading)}" maxlength="120" placeholder="Heading" aria-label="Heading ${i + 1}">
      <textarea data-k="instruction" rows="2" maxlength="600" placeholder="${myEditing.treatment ? "What to take from the recording, e.g. tooth, material and vitality as dictated. Leave blank if this heading is only standard lines." : "How to fill it, e.g. tooth, symptoms and duration in one line"}" aria-label="How to fill heading ${i + 1}">${esc(x.instruction)}</textarea>
      <div class="tools"><button type="button" class="btn small" data-act="up" ${i === 0 ? "disabled" : ""} aria-label="Move up">↑</button><button type="button" class="btn small" data-act="down" ${i === rows.length - 1 ? "disabled" : ""} aria-label="Move down">↓</button><button type="button" class="btn small" data-act="del" aria-label="Remove heading">✕</button></div>
      ${myEditing.treatment ? myLinesHtml(x, i) : ""}
    </div>`).join("") : `<div class="hint">No headings yet. Describe the note above and press Write it with AI, or add headings yourself.</div>`;
}
// Treatment templates: the heading's standard lines, each set to go in every note or only when said.
function myLinesHtml(x, i) {
  const ls = x.lines || [];
  return `<div class="mylines">${ls.map((l, j) => `<div class="myline" data-j="${j}">
      <input type="text" data-l="text" value="${esc(l.text)}" maxlength="200" placeholder="Standard line, e.g. Pre-op putty index" aria-label="Line ${j + 1} under heading ${i + 1}">
      <select data-l="always" aria-label="When line ${j + 1} is written"><option value="1"${l.always ? " selected" : ""}>Offer for confirmation</option><option value="0"${l.always ? "" : " selected"}>Only if said</option></select>
      <button type="button" class="btn small" data-act="ldel" aria-label="Remove line">✕</button>
    </div>`).join("")}<div><button type="button" class="btn small" data-act="ladd">Add standard line</button></div></div>`;
}
$("myRows").addEventListener("input", (e) => {
  const row = e.target.closest(".myrow"); if (!row || !myEditing) return;
  const sec = myEditing.sections[+row.dataset.i], line = e.target.closest(".myline");
  if (line) { const l = sec.lines[+line.dataset.j]; if (e.target.dataset.l === "text") l.text = e.target.value; else l.always = e.target.value === "1"; return; }
  if (e.target.dataset.k) sec[e.target.dataset.k] = e.target.value;
});
$("myRows").addEventListener("click", (e) => {
  const b = e.target.closest("[data-act]"); if (!b || !myEditing) return;
  const i = +b.closest(".myrow").dataset.i, s = myEditing.sections;
  if (b.dataset.act === "ldel") { s[i].lines.splice(+b.closest(".myline").dataset.j, 1); renderMyRows(); return; }
  if (b.dataset.act === "ladd") {
    s[i].lines = s[i].lines || [];
    if (s[i].lines.length >= MY_MAX_LINES) { setStatus("myStatus", `A heading can have up to ${MY_MAX_LINES} lines.`, true); return; }
    s[i].lines.push({ text: "", always: false }); renderMyRows();
    const ins = $("myRows").querySelectorAll(`.myrow[data-i="${i}"] .myline input`); ins[ins.length - 1].focus(); return;
  }
  if (b.dataset.act === "del") s.splice(i, 1);
  if (b.dataset.act === "up" && i > 0) [s[i - 1], s[i]] = [s[i], s[i - 1]];
  if (b.dataset.act === "down" && i < s.length - 1) [s[i + 1], s[i]] = [s[i], s[i + 1]];
  renderMyRows();
});
$("myAddRow").addEventListener("click", () => {
  if (!myEditing) return;
  if (myEditing.sections.length >= MY_MAX_SECTIONS) { setStatus("myStatus", `A template can have up to ${MY_MAX_SECTIONS} headings.`, true); return; }
  myEditing.sections.push({ id: myUid("h"), heading: "", instruction: "", lines: [] }); renderMyRows();
  const rows = $("myRows").querySelectorAll(".myrow input"); rows[rows.length - 1].focus();
});
$("myName").addEventListener("input", () => { if (myEditing) myEditing.name = $("myName").value; });
$("myInstr").addEventListener("input", () => { if (myEditing) myEditing.instructions = $("myInstr").value; });
$("myCancel").addEventListener("click", () => { const fromCreate = !!(myEditing && myEditing.fromCreate); myEditing = null; myView(fromCreate ? "create" : "list"); });

$("mySave").addEventListener("click", () => {
  if (!myEditing) return;
  const name = $("myName").value.trim();
  const treat = $("myTreat").checked;
  const sections = myEditing.sections.map((x) => ({ id: x.id, heading: x.heading.trim(), instruction: x.instruction.trim(), lines: treat ? (x.lines || []).map((l) => ({ text: l.text.trim(), always: l.always !== false })).filter((l) => l.text) : [] })).filter((x) => x.heading);
  if (!name) { setStatus("myStatus", "Give the template a name.", true); $("myName").focus(); return; }
  if (!sections.length) { setStatus("myStatus", "Add at least one heading, or let AI write them from your description.", true); return; }
  const isNew = !myEditing.id;
  if (isNew && myTemplates.length >= MY_MAX) { setStatus("myStatus", `You can keep up to ${MY_MAX} templates. Delete one first.`, true); return; }
  const m = { id: myEditing.id || myUid("t"), name, treatment: treat, instructions: $("myInstr").value.trim(), sections, updatedAt: new Date().toISOString() };
  if (isNew) myTemplates.push(m); else myTemplates = myTemplates.map((x) => (x.id === m.id ? m : x));
  myTemplates = cleanMine(myTemplates);
  persistMine(); renderMine();
  if (myEditing.review) { $("pasteText").value = ""; $("pasteName").value = ""; }
  myEditing = null; myView("list");
  useMine(m.id);
  setStatus("myStatus", `Saved. "${name}" is now selected as the appointment type.`);
});
$("myDelete").addEventListener("click", () => {
  if (!myEditing || !myEditing.id) return;
  const b = $("myDelete");
  if (b.dataset.confirm !== "1") { b.dataset.confirm = "1"; b.textContent = "Press again to delete"; setTimeout(() => { b.dataset.confirm = ""; b.textContent = "Delete template"; }, 4000); return; }
  b.dataset.confirm = ""; b.textContent = "Delete template";
  const id = myEditing.id;
  myTemplates = myTemplates.filter((x) => x.id !== id);
  persistMine(); myEditing = null; myView("list");
  renderTplSelect(); renderMine();
  setStatus("myListStatus", "Template deleted.");
});

// ---------- AI: write headings and filling instructions ----------
function buildMyTemplatePrompt(desc, cur) {
  const have = cur.sections.filter((x) => x.heading.trim());
  return `You are helping a UK dentist design their own template for clinical notes. Their app records the appointment, transcribes it, and then an AI fills this template from the transcript. Write the template so that AI fills it the way the dentist wants.

The dentist's description of the note they want:
"""
${desc || "(No description. Keep the existing headings and write clear filling instructions for each.)"}
"""
${cur.treatment ? `\nThis is a treatment template: ${TREAT_EXPLAIN}\n` : ""}${cur.name.trim() ? `\nCurrent name: ${cur.name.trim()}` : ""}${cur.instructions.trim() ? `\nCurrent overall instructions: ${cur.instructions.trim()}` : ""}${have.length ? `\nCurrent headings (keep them, in this order, unless the description asks for changes):\n${have.map((x) => `- ${x.heading}${x.instruction.trim() ? `: ${x.instruction.trim()}` : ""}${cur.treatment && (x.lines || []).length ? `\n  Lines: ${x.lines.map((l) => `"${l.text}" (${l.always ? "offer for confirmation" : "only if said"})`).join("; ")}` : ""}`).join("\n")}` : ""}

Write:
- "name": a short template name (under 50 characters).
- "instructions": two to four short sentences on how to fill the whole note: format (fragments, bullets or sentences), length, and anything the dentist asked for across all headings. Include "Leave a heading empty if it wasn't covered."
- "sections": the headings in order (between 2 and 20), each with "heading" (short) and "instruction" (one or two sentences saying exactly what to take from the transcript for that heading and how to write it)${cur.treatment ? ', and "lines": the standard lines for that heading (see below)' : ""}.

Rules:
- Follow the dentist's description. Don't add headings they didn't ask for, except obvious ones the description implies.
- Instructions must tell the AI to record only what was said in the transcript, never to infer or invent${cur.treatment ? " (clinician-authored standard lines are reviewed separately, not AI-added)" : ""}.${cur.treatment ? `\n${TREAT_RULES}\n- Keep any current lines and their offer for confirmation / only if said choices unless the description asks for changes.` : ""}
- Use professional UK dental terms. Preserve clinician-authored standard lines separately for explicit confirmation. Do not generate standard findings, consent or procedures yourself. Do not add advice about regulations or standards.

Return only JSON: {"name": string, "instructions": string, "sections": [${cur.treatment ? TREAT_SECTION_JSON : `{"heading": string, "instruction": string}`}]}`;
}
let myAbort = null;
$("myGenerate").addEventListener("click", async () => {
  if (!myEditing) return;
  if (!sample) { setStatus("myAiStatus", "AI isn't available in this view. Write the headings and instructions yourself.", true); return; }
  const desc = $("myDescribe").value.trim();
  const cur = { name: $("myName").value, instructions: $("myInstr").value, treatment: $("myTreat").checked, sections: myEditing.sections };
  if (!desc && !cur.sections.some((x) => x.heading.trim())) { setStatus("myAiStatus", "Describe the note you want first.", true); $("myDescribe").focus(); return; }
  if (myAbort) myAbort.abort();
  const ctrl = myAbort = new AbortController();
  $("myGenerate").disabled = true;
  setStatus("myAiStatus", spin("Writing your template…"), false, true);
  try {
    const out = await askJSON(buildMyTemplatePrompt(desc, cur), { signal: ctrl.signal, feature: "templates" });
    const secs = parseSecs(out, myEditing.sections);
    if (!secs.length) throw new Error("bad_json");
    myEditing.sections = secs;
    if (typeof out.instructions === "string" && out.instructions.trim()) { myEditing.instructions = out.instructions.trim().slice(0, 3000); $("myInstr").value = myEditing.instructions; }
    if (!$("myName").value.trim() && typeof out.name === "string") { myEditing.name = out.name.trim().slice(0, 80); $("myName").value = myEditing.name; }
    renderMyRows();
    if (cur.treatment) { myEditing.review = true; $("myReview").hidden = false; }
    setStatus("myAiStatus", `${myEditing.sections.length} headings written. ${cur.treatment ? "Check which lines to offer for confirmation and which only when said, then save." : "Change anything you like, then save."}`);
  } catch (e) {
    if (!ctrl.signal.aborted) setStatus("myAiStatus", aiErrorMessage(e, ctrl.signal)[0], true);
  } finally { if (ctrl === myAbort) { myAbort = null; $("myGenerate").disabled = false; } }
});

// ---------- Paste your own template ----------
// The clinician pastes the layout they already use. AI keeps their headings and layout word for word and writes
// how each heading is filled from the transcript. Saved straight away under their name, or "Custom template N".
function nextCustomName() {
  const used = new Set(myTemplates.map((m) => (m.name.match(/^Custom template (\d+)$/i) || [])[1]).filter(Boolean).map(Number));
  let n = 1; while (used.has(n)) n++;
  return `Custom template ${n}`;
}
function buildPastePrompt(text, treat) {
  return `A UK dentist has pasted the clinical note template they already use, for example from their practice software. Their app records the appointment, transcribes it, and then an AI fills this template from the transcript. Convert their template into instructions for that AI, so the finished note looks like their own.

Their template:
"""
${text}
"""
${treat ? `\nThis is a treatment template: ${TREAT_EXPLAIN}\n` : "\nThis is a consultation or examination template: the appointment is recorded and every heading is filled from what was said.\n"}
Write:
- "instructions": two to four short sentences on how to fill the whole note in their style: the format they use (one-line fragments, bullets or sentences), their abbreviations, and how lists are laid out. ${treat ? "Say to record only source-supported details. Clinician-authored fixed lines are offered separately for explicit confirmation." : `Include "Record only what was said. Leave a heading empty if it wasn't covered."`}
- "sections": every heading in their template, in the same order, with "heading" copied exactly as written (without the trailing colon) and "instruction": one or two sentences saying exactly what to take from the transcript for that heading and how to write it, using any placeholders, example text or prompts under that heading to work out what belongs there${treat ? ', and "lines" as described below' : ""}.

Rules:
- Keep their headings, wording and order exactly. Don't add, merge, rename or drop headings, except to leave out any patient identifiers (names, dates of birth, addresses, NHS numbers) or anything that isn't part of the template${treat ? ", and the grouping headings described below" : ""}.
${treat ? TREAT_RULES : `- Where the template contains pre-filled text (for example "NAD" or "MH checked, no changes"), say in the instruction to write it only when the transcript supports it.`}
- Instructions must tell the AI to record only what was said, never to infer or invent${treat ? " (fixed clinician-authored lines are reviewed separately)" : ""}.
- Use professional UK dental terms. Keep clinician-provided fixed lines separate for confirmation. Never invent or auto-populate findings, consent or procedures. Between 1 and 30 sections.

Return only JSON: {"instructions": string, "sections": [${treat ? TREAT_SECTION_JSON : `{"heading": string, "instruction": string}`}]}`;
}
let pasteAbort = null;
$("pasteBuild").addEventListener("click", async () => {
  const raw = $("pasteText").value.trim();
  if (raw.length < 10) { setStatus("pasteStatus", "Paste your template first.", true); $("pasteText").focus(); return; }
  if (myTemplates.length >= MY_MAX) { setStatus("pasteStatus", `You can keep up to ${MY_MAX} templates. Delete one first.`, true); return; }
  if (!sample) { setStatus("pasteStatus", "AI isn't available in this view. Use Describe a template instead and add the headings yourself.", true); return; }
  if (pasteAbort) pasteAbort.abort();
  const ctrl = pasteAbort = new AbortController();
  $("pasteBuild").disabled = true;
  setStatus("pasteStatus", spin("Reading your template…"), false, true);
  try {
    const treat = $("createTreat").checked;
    const out = await askJSON(buildPastePrompt(redact(raw).text, treat), { signal: ctrl.signal, feature: "templates" });
    const secs = parseSecs(out);
    if (!secs.length) throw new Error("bad_json");
    const name = $("pasteName").value.trim().slice(0, 80) || nextCustomName();
    const m = {
      id: myUid("t"), name, updatedAt: new Date().toISOString(), treatment: treat,
      instructions: reinsert(String(out.instructions || "")).trim().slice(0, 3000) || (treat ? "Record only source-supported facts. Clinician-authored fixed wording requires explicit confirmation." : "Record only what was said. Leave a heading empty if it wasn't covered."),
      sections: treat ? secs : secs.map((x) => ({ ...x, lines: [] })),
    };
    if (treat) {
      // The clinician checks their fixed lines before saving the template.
      setStatus("pasteStatus", "");
      openMyEditor({ ...m, id: null, review: true, fromCreate: true });
      $("myName").value = name;
      setStatus("myStatus", "Not saved yet. Check each line, then press Save and use.");
      return;
    }
    myTemplates = cleanMine([...myTemplates, m]);
    persistMine(); renderMine(); renderTplSelect();
    $("pasteText").value = ""; $("pasteName").value = ""; setStatus("pasteStatus", "");
    myView("list");
    setStatus("myListStatus", `Saved as "${name}" with ${m.sections.length} ${m.sections.length === 1 ? "heading" : "headings"}. It's now at the end of the appointment list. Press Edit to check how each heading is filled.`);
  } catch (e) {
    if (!ctrl.signal.aborted) setStatus("pasteStatus", aiErrorMessage(e, ctrl.signal)[0], true);
  } finally { if (ctrl === pasteAbort) { pasteAbort = null; $("pasteBuild").disabled = false; } }
});

// ---------- Check a template against GDC and CQC record-keeping guidance ----------
// Documentation only: lists what a record made with the template would be missing, grounded in the criteria the
// Dentomic templates were built from. Each gap can be added as a heading in one click; nothing is saved until Save.
const LVL = { required: ["R", "Required"], "if done": ["C", "If done"], "good practice": ["G", "Good practice"] };
function dentomicCriteria() {
  return TEMPLATES.filter((t) => !t.freeform).map((t) => `- ${t.name}: ${templateFields(t).filter((f) => f.tier !== "G").map((f) => f.label + (f.tier === "R" ? " (required)" : "")).join("; ")}`).join("\n");
}
function buildMyCheckPrompt(cur) {
  const heads = cur.sections.filter((x) => x.heading.trim()).map((x) => {
    const ls = cur.treatment ? (x.lines || []).filter((l) => l.text.trim()) : [];
    return `- ${x.heading.trim()}${x.instruction.trim() ? `: ${x.instruction.trim()}` : ""}${ls.length ? `\n  Standard lines: ${ls.map((l) => `"${l.text.trim()}" (${l.always ? "offer for confirmation" : "only if said"})`).join("; ")}` : ""}`;
  }).join("\n");
  return `You are checking a UK dentist's own clinical note template against record-keeping guidance: the GDC Standards for the Dental Team (Standard 4.1, complete and accurate patient records; Principle 3, valid consent) and the CQC dental mythbuster 8 on dental care records. Dentomic's own templates were cross-checked against this guidance; their sections are listed below as the reference (required sections are marked; the others are recorded when done).

Dentomic templates:
${dentomicCriteria()}

The dentist's template${cur.name.trim() ? ` "${cur.name.trim()}"` : ""}${cur.treatment ? " (a template with clinician-authored standard lines for confirmation; AI drafts source-supported details only)" : ""}:
${cur.instructions.trim() ? `Overall instructions: ${cur.instructions.trim()}\n` : ""}Headings:
${heads}

Task:
1. Work out what kind of appointment the template is for and which Dentomic template is the closest match.
2. List what a record made with this template would be missing against the guidance and that Dentomic template: a section, or a detail within a section (for example local anaesthetic without the agent, volume and site, or a procedure without materials).

Rules:
- Count something as covered if any heading, instruction or standard line covers it, whatever it is called. Only report genuine gaps.
- Documentation only: never give clinical advice or judge the treatment.
- ${FV_EXEMPT}
- At most 12 items, required ones first.
- For each item give "item" (a few words), "why" (one sentence naming the GDC or CQC expectation), "level" ("required", "if done" or "good practice"), "heading" (a short heading to add) and "instruction" (one sentence saying what to take from the recording for it).

Return only JSON: {"matched": string or null, "summary": string, "missing": [{"item": string, "why": string, "level": string, "heading": string, "instruction": string}]}`;
}
let myCheckAbort = null, myCheckItems = [];
async function runMyCheck() {
  if (!myEditing) return;
  const box = $("myCheck");
  const cur = { name: $("myName").value, instructions: $("myInstr").value, treatment: $("myTreat").checked, sections: myEditing.sections };
  box.hidden = false;
  if (!cur.sections.some((x) => x.heading.trim())) { box.innerHTML = `<div class="hint">Add some headings first.</div>`; return; }
  if (!sample) { box.innerHTML = `<div class="hint">AI isn't available in this view, so the template can't be checked here.</div>`; return; }
  if (myCheckAbort) myCheckAbort.abort();
  const ctrl = myCheckAbort = new AbortController();
  $("myCheckBtn").disabled = true;
  box.innerHTML = `<div class="status">${spin("Checking against GDC and CQC guidance…")}</div>`;
  box.scrollIntoView({ block: "nearest", behavior: "smooth" });
  try {
    const out = await askJSON(buildMyCheckPrompt(cur), useModel("check", { signal: ctrl.signal }));
    myCheckItems = (Array.isArray(out && out.missing) ? out.missing : []).filter((x) => x && typeof x.item === "string" && x.item.trim()).slice(0, 12);
    const matched = typeof out.matched === "string" && out.matched.trim() ? out.matched.trim() : "";
    box.innerHTML = `<h4>GDC/CQC check${matched ? ` · compared with ${esc(matched)}` : ""}</h4>
      ${out.summary ? `<div class="hint">${esc(String(out.summary))}</div>` : ""}
      ${myCheckItems.length ? myCheckItems.map((x, k) => { const [c, label] = LVL[String(x.level || "").toLowerCase()] || LVL["if done"]; return `<div class="ck" data-k="${k}">
        <span class="lvl ${c}">${label}</span>
        <div><strong>${esc(x.item)}</strong><div class="why">${esc(String(x.why || ""))}</div></div>
        <button type="button" class="btn small" data-ck="add">Add heading</button></div>`; }).join("") : `<div class="hint">Nothing missing. This template covers what GDC and CQC record-keeping guidance expects for this kind of appointment.</div>`}
      <div class="hint">A documentation check only. Added headings aren't saved until you press Save and use.</div>`;
  } catch (e) {
    if (!ctrl.signal.aborted) box.innerHTML = `<div class="status err">${esc(aiErrorMessage(e, ctrl.signal)[0])}</div>`;
  } finally { if (ctrl === myCheckAbort) { myCheckAbort = null; $("myCheckBtn").disabled = false; } }
}
$("myCheckBtn").addEventListener("click", runMyCheck);
$("myCheck").addEventListener("click", (e) => {
  const b = e.target.closest('[data-ck="add"]'); if (!b || !myEditing) return;
  const x = myCheckItems[+b.closest(".ck").dataset.k]; if (!x) return;
  if (myEditing.sections.length >= MY_MAX_SECTIONS) { setStatus("myStatus", `A template can have up to ${MY_MAX_SECTIONS} headings.`, true); return; }
  myEditing.sections.push({ id: myUid("h"), heading: String(x.heading || x.item).trim().slice(0, 120), instruction: String(x.instruction || "").trim().slice(0, 600), lines: [] });
  renderMyRows();
  b.disabled = true; b.textContent = "Added";
  setStatus("myStatus", "Heading added at the end. Move it into place with the arrows, then save.");
});

// Do not seed new clinical boilerplate automatically. Existing saved templates remain available.
renderMine(); renderTplSelect();
