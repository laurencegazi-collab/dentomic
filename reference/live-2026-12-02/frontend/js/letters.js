// ================= Your own letters (Your profile) =================
// Clinicians drag in one to four patient letters they've written (Word, PDF, OpenDocument, RTF or text), or
// choose the files. Only the wording is kept, never the file, and names and other details are removed before
// anything is sent to the AI (redact() in js/app.js). The letters are saved as profile.styleLetters; their joined
// text stays in profile.styleExamples, which the letter writer already reads (styleBlock in js/app.js).
// Files are read here in the browser: .docx and .odt are unzipped with the browser's own DecompressionStream,
// and PDFs use Mozilla's pdf.js (lib/pdf.min.js), loaded only when a PDF is dropped.
(function () {
  const MAX_LETTERS = 4, MAX_CHARS = 4000;
  const $e = (id) => document.getElementById(id);
  const escE = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const drop = $e("prLetterDrop"), input = $e("prLetterFile"), list = $e("prLetterList");
  if (!drop || !input || !list) return;
  let letters = []; // [{ name, text }]
  const say = (msg, err) => { if (typeof setStatus === "function") setStatus("prLetterStatus", msg, err); };

  // ---------- reading files
  const tidy = (t) => String(t || "").replace(/\r\n?/g, "\n").replace(/[ \t ]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").replace(/[ \t ]{2,}/g, " ").trim();
  async function unzip(buf, want) {
    const v = new DataView(buf), u8 = new Uint8Array(buf);
    let e = -1;
    for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--) if (v.getUint32(i, true) === 0x06054b50) { e = i; break; }
    if (e < 0) throw new Error("zip");
    let p = v.getUint32(e + 16, true);
    const n = v.getUint16(e + 10, true), dec = new TextDecoder();
    for (let k = 0; k < n; k++) {
      if (v.getUint32(p, true) !== 0x02014b50) break;
      const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true);
      const nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
      const name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
      if (name === want) {
        const start = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true), data = u8.subarray(start, start + size);
        if (method === 0) return dec.decode(data);
        if (method !== 8) throw new Error("zip");
        const out = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
        return await new Response(out).text();
      }
      p += 46 + nl + xl + cl;
    }
    throw new Error("missing");
  }
  function xmlParas(xml, paraTags, textOf) {
    const doc = new DOMParser().parseFromString(xml, "application/xml"), out = [];
    const walk = (node) => {
      for (const c of node.childNodes) {
        if (c.nodeType !== 1) continue;
        if (paraTags.includes(c.nodeName)) out.push(textOf(c)); else walk(c);
      }
    };
    walk(doc.documentElement);
    return out.join("\n");
  }
  const docxText = (xml) => xmlParas(xml, ["w:p"], (p) => {
    let s = "";
    p.querySelectorAll("*").forEach((n) => { if (n.nodeName === "w:t") s += n.textContent; else if (n.nodeName === "w:tab") s += "\t"; else if (n.nodeName === "w:br" || n.nodeName === "w:cr") s += "\n"; });
    return s;
  });
  const odtText = (xml) => xmlParas(xml, ["text:p", "text:h"], (p) => {
    let s = "";
    const walk = (n) => n.childNodes.forEach((c) => {
      if (c.nodeType === 3) s += c.nodeValue;
      else if (c.nodeName === "text:s") s += " ".repeat(+(c.getAttribute("text:c") || 1));
      else if (c.nodeName === "text:tab") s += "\t";
      else if (c.nodeName === "text:line-break") s += "\n";
      else if (c.nodeType === 1 && !/^(office:annotation|text:note)$/.test(c.nodeName)) walk(c);
    });
    walk(p); return s;
  });
  // RTF: walk the groups, skipping the ones that hold no letter text (font and colour tables, styles, pictures).
  function rtfText(r) {
    const SKIP = /^(fonttbl|colortbl|stylesheet|info|pict|header|headerl|headerr|footer|footerl|footerr|listtable|listoverridetable|rsidtbl|generator|xmlnsTbl|themedata|colorschememapping|latentstyles|datastore|object)$/;
    let out = "", i = 0, uc = 1;
    const stack = [{ skip: false }];
    while (i < r.length) {
      const ch = r[i], top = stack[stack.length - 1];
      if (ch === "{") { stack.push({ skip: top.skip, first: true }); i++; continue; }
      if (ch === "}") { if (stack.length > 1) stack.pop(); i++; continue; }
      if (ch === "\\") {
        const nx = r[i + 1];
        if (nx === "*") { top.skip = true; i += 2; continue; }
        if (nx === "'") { if (!top.skip) out += String.fromCharCode(parseInt(r.substr(i + 2, 2), 16)); i += 4; continue; }
        if (/[{}\\]/.test(nx)) { if (!top.skip) out += nx; i += 2; continue; }
        const m = /^([a-zA-Z]+)(-?\d+)? ?/.exec(r.slice(i + 1, i + 40));
        if (!m) { i += 2; continue; }
        const w = m[1], n = m[2];
        i += 1 + m[0].length;
        if (top.first && SKIP.test(w)) top.skip = true;
        top.first = false;
        if (top.skip) continue;
        if (w === "par" || w === "line" || w === "sect" || w === "page") out += "\n";
        else if (w === "tab") out += "\t";
        else if (w === "uc") uc = +n || 1;
        else if (w === "u") { const c = +n; out += String.fromCharCode(c < 0 ? 65536 + c : c); i += uc; }
        continue;
      }
      top.first = false;
      if (!top.skip && ch !== "\r" && ch !== "\n") out += ch;
      i++;
    }
    return out;
  }
  let pdfLib = null;
  function loadPdf() {
    if (!pdfLib) pdfLib = new Promise((res, rej) => {
      if (window.pdfjsLib) return res(window.pdfjsLib);
      const s = document.createElement("script"); s.src = "lib/pdf.min.js";
      s.onload = () => { if (!window.pdfjsLib) return rej(new Error("pdf")); pdfjsLib.GlobalWorkerOptions.workerSrc = "lib/pdf.worker.min.js"; res(pdfjsLib); };
      s.onerror = () => { pdfLib = null; rej(new Error("pdf")); };
      document.head.appendChild(s);
    });
    return pdfLib;
  }
  async function pdfText(buf) {
    const lib = await loadPdf(), doc = await lib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false }).promise, pages = [];
    for (let i = 1; i <= Math.min(doc.numPages, 6); i++) {
      const tc = await (await doc.getPage(i)).getTextContent();
      let s = "", lastY = null;
      tc.items.forEach((it) => { const y = it.transform ? Math.round(it.transform[5]) : null; if (lastY !== null && y !== null && Math.abs(y - lastY) > 2 && !s.endsWith("\n")) s += "\n"; s += it.str; if (it.hasEOL) s += "\n"; lastY = y; });
      pages.push(s);
    }
    return pages.join("\n\n");
  }
  async function readFile(f) {
    const ext = (f.name.match(/\.([a-z0-9]+)$/i) || [, ""])[1].toLowerCase();
    if (f.size > 15 * 1024 * 1024) throw new Error("big");
    if (ext === "docx" || /wordprocessingml/.test(f.type)) return docxText(await unzip(await f.arrayBuffer(), "word/document.xml"));
    if (ext === "odt" || /opendocument\.text/.test(f.type)) return odtText(await unzip(await f.arrayBuffer(), "content.xml"));
    if (ext === "pdf" || f.type === "application/pdf") return pdfText(await f.arrayBuffer());
    if (ext === "rtf" || /rtf/.test(f.type)) return rtfText(await f.text());
    if (ext === "doc") throw new Error("doc");
    if (ext === "txt" || ext === "md" || ext === "text" || /^text\//.test(f.type)) return f.text();
    if (/^image\//.test(f.type)) throw new Error("image");
    throw new Error("type");
  }
  const WHY = {
    doc: "is an older Word file (.doc). Open it in Word and save it as .docx or PDF, then drag that in.",
    image: "is a picture. Drag in the Word or PDF version of the letter instead.",
    big: "is too large to read.",
    type: "isn't a file type dentomic can read. Use Word (.docx), PDF, OpenDocument, RTF or a text file.",
  };
  async function addFiles(files) {
    files = [...files]; if (!files.length) return;
    const room = MAX_LETTERS - letters.length, msgs = [];
    if (room <= 0) { say(`You already have ${MAX_LETTERS} letters. Remove one to add another.`, true); return; }
    if (files.length > room) msgs.push(`Only the first ${room} ${room === 1 ? "file was" : "files were"} added: up to ${MAX_LETTERS} letters.`);
    say("Reading…");
    let added = 0;
    for (const f of files.slice(0, room)) {
      try {
        let t = tidy(await readFile(f));
        if (t.length < 80) { msgs.push(`${f.name} has no text dentomic can read${/pdf$/i.test(f.name) ? " (it may be a scan)" : ""}.`); continue; }
        if (t.length > MAX_CHARS) { t = t.slice(0, MAX_CHARS); msgs.push(`${f.name} is long, so only its first part is used.`); }
        letters.push({ name: f.name.replace(/\.[a-z0-9]+$/i, "").slice(0, 120), text: t }); added++;
      } catch (e) { msgs.push(`${f.name} ${WHY[e.message] || "couldn't be read. Try saving it as .docx or PDF."}`); }
    }
    render();
    say([added ? `${added} ${added === 1 ? "letter" : "letters"} added. Press Save to keep ${added === 1 ? "it" : "them"}.` : "", ...msgs].filter(Boolean).join(" "), !added);
  }
  function render() {
    list.innerHTML = letters.map((l, i) => {
      const words = l.text.split(/\s+/).filter(Boolean).length, first = l.text.split("\n").find((x) => x.trim()) || "";
      return `<li><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M5 2.8h7l3 3v11.4H5z M12 2.8v3h3 M7.6 9.4h4.8 M7.6 12.2h4.8 M7.6 15h3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round"/></svg>
        <div><b>${escE(l.name)}</b><span>${words} words · ${escE(first.slice(0, 70))}${first.length > 70 ? "…" : ""}</span></div>
        <button type="button" class="btn link" data-lt-del="${i}" aria-label="Remove ${escE(l.name)}">Remove</button></li>`;
    }).join("");
    list.hidden = !letters.length;
    drop.classList.toggle("full", letters.length >= MAX_LETTERS);
    $e("prLetterDropMain").textContent = letters.length >= MAX_LETTERS ? `${MAX_LETTERS} letters added` : letters.length ? "Drag in another letter" : "Drag your own patient letters here";
  }

  // ---------- drag and drop, or choose files
  ["dragenter", "dragover"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "dragend"].forEach((ev) => drop.addEventListener(ev, (e) => { if (!drop.contains(e.relatedTarget)) drop.classList.remove("over"); }));
  drop.addEventListener("drop", (e) => {
    e.preventDefault(); drop.classList.remove("over");
    const dt = e.dataTransfer; if (!dt) return;
    if (dt.files && dt.files.length) return addFiles(dt.files);
    const t = tidy(dt.getData("text/plain")); // text dragged from an email or document
    if (t.length >= 80) { if (letters.length >= MAX_LETTERS) return say(`You already have ${MAX_LETTERS} letters. Remove one to add another.`, true); letters.push({ name: `Letter ${letters.length + 1}`, text: t.slice(0, MAX_CHARS) }); render(); say("Letter added. Press Save to keep it."); }
  });
  drop.addEventListener("click", (e) => { if (!e.target.closest("button, a")) input.click(); });
  drop.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); input.click(); } });
  input.addEventListener("change", () => { addFiles(input.files); input.value = ""; });
  list.addEventListener("click", (e) => { const b = e.target.closest("[data-lt-del]"); if (!b) return; letters.splice(+b.dataset.ltDel, 1); render(); say("Removed. Press Save to keep the change."); });
  // A file dropped anywhere else on the profile page shouldn't open in the browser and leave dentomic.
  const page = $e("profileOverlay");
  if (page) { page.addEventListener("dragover", (e) => { if (!drop.contains(e.target)) e.preventDefault(); }); page.addEventListener("drop", (e) => { if (!drop.contains(e.target)) e.preventDefault(); }); }

  // ---------- with Your profile (js/app.js)
  window.styleLettersLoad = (p) => {
    letters = Array.isArray(p.styleLetters) && p.styleLetters.length ? p.styleLetters.map((l) => ({ name: l.name, text: l.text }))
      : p.styleExamples && p.styleExamples.trim() ? [{ name: "Letters added earlier", text: p.styleExamples.trim().slice(0, MAX_CHARS * MAX_LETTERS) }] : [];
    render(); say("");
  };
  window.styleLettersRead = () => ({ styleLetters: letters.map((l) => ({ name: l.name, text: l.text })), styleExamples: letters.map((l) => l.text).join("\n\n---\n\n") });
  render();
})();

// ================= Anything else about your style (Your profile) =================
// Type a preference and press Enter (or Add): it's added to the list below, one preference per line, and each
// can be removed. Saved as profile.styleNotes, one per line; the letter writer is told to follow every one.
(function () {
  const MAX = 12, $n = (id) => document.getElementById(id);
  const input = $n("prStyleNotes"), list = $n("prStyleNoteList"), add = $n("prStyleNoteAdd");
  if (!input || !list) return;
  const escN = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const say = (m, err) => { if (typeof setStatus === "function") setStatus("prStyleNoteStatus", m, err); };
  let notes = [];
  function render() {
    list.innerHTML = notes.map((t, i) => `<li><span>${escN(t)}</span><button type="button" class="sn-del" data-sn-del="${i}" aria-label="Remove: ${escN(t)}" title="Remove"><svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true"><path d="M5.5 5.5l9 9M14.5 5.5l-9 9" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg></button></li>`).join("");
    list.hidden = !notes.length;
  }
  function addNote() {
    const t = input.value.replace(/\s+/g, " ").trim().slice(0, 160);
    if (!t) return false;
    if (notes.some((x) => x.toLowerCase() === t.toLowerCase())) { say("That preference is already in your list.", true); input.select(); return false; }
    if (notes.length >= MAX) { say(`You can add up to ${MAX} preferences. Remove one to add another.`, true); return false; }
    notes.push(t); input.value = ""; render(); say("Added. Press Save to keep it.");
    return true;
  }
  input.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); addNote(); } });
  if (add) add.addEventListener("click", () => { addNote(); input.focus(); });
  list.addEventListener("click", (e) => { const b = e.target.closest("[data-sn-del]"); if (!b) return; notes.splice(+b.dataset.snDel, 1); render(); say("Removed. Press Save to keep the change."); input.focus(); });
  window.styleNotesLoad = (s) => { notes = String(s || "").split(/\n+/).map((x) => x.trim()).filter(Boolean).slice(0, MAX); input.value = ""; render(); say(""); };
  // Anything typed but not yet added is kept too, so Save never loses it.
  window.styleNotesRead = () => { if (input.value.trim()) addNote(); return notes.join("\n"); };
  render();
})();
