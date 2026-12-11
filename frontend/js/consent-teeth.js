// ================= Teeth in plain English, and which consent points apply =================
// Reads tooth notation from a treatment plan (Palmer UR6 / URE, FDI 16 at the start of a line or after
// "tooth", or words such as "lower left wisdom tooth"), names teeth in plain English for the patient
// ("Upper right first molar", "Upper molar extraction") and decides which tagged library points apply.
// No AI here: the same plan always gives the same result.
(function (root) {
  const ADULT = { 1: "central incisor", 2: "lateral incisor", 3: "canine", 4: "first premolar", 5: "second premolar", 6: "first molar", 7: "second molar", 8: "wisdom tooth" };
  const BABY = { 1: "baby central incisor", 2: "baby lateral incisor", 3: "baby canine", 4: "first baby molar", 5: "second baby molar" };
  const typeOf = (n, baby) => (baby ? (n <= 2 ? "incisor" : n === 3 ? "canine" : "molar") : n <= 2 ? "incisor" : n === 3 ? "canine" : n <= 5 ? "premolar" : n <= 7 ? "molar" : "wisdom");
  const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
  const mk = (arch, side, n, baby, code) => ({ arch, side, n, baby, type: typeOf(n, baby), code });

  function fdi(code) {
    const q = +code[0], n = +code[1];
    if (q >= 1 && q <= 4 && n >= 1 && n <= 8) return mk(q <= 2 ? "upper" : "lower", q === 1 || q === 4 ? "right" : "left", n, false, code);
    if (q >= 5 && q <= 8 && n >= 1 && n <= 5) return mk(q <= 6 ? "upper" : "lower", q === 5 || q === 8 ? "right" : "left", n, true, code);
    return null;
  }
  const FDI_LIST = /((?:[1-8][1-8])(?:\s*(?:,|&|and|\/|\+)\s*[1-8][1-8])*)/;
  const WORD_TYPES = [
    [/^(?:wisdom teeth|wisdom tooth|third molars?|eights?)$/, "wisdom"], [/^premolars?$/, "premolar"], [/^molars?$/, "molar"],
    [/^(?:canines?|eye teeth|eye tooth)$/, "canine"], [/^(?:incisors?|front teeth|front tooth|anteriors?)$/, "front"], [/^(?:posteriors?|back teeth|back tooth)$/, "back"],
  ];

  // Every tooth or area the text mentions. Notation wins: words are only read when there is none.
  function parse(text, opts) {
    const s = String(text || ""), out = [], seen = new Set();
    const add = (t) => { if (!t) return; const k = t.code ? t.code.toUpperCase().replace(/\s/g, "") : `${t.arch}|${t.side}|${t.type}|${t.n}`; if (!seen.has(k)) { seen.add(k); out.push(t); } };
    s.replace(/\b([UL])([LR])\s?([1-8]{1,3})(?!\d)/gi, (m, a, sd, ds) => { ds.split("").forEach((d) => add(mk(/u/i.test(a) ? "upper" : "lower", /r/i.test(sd) ? "right" : "left", +d, false, `${a}${sd}${d}`.toUpperCase()))); return m; });
    s.replace(/\b([UL])([LR])([A-E])\b/g, (m, a, sd, l) => { add(mk(a === "U" ? "upper" : "lower", sd === "R" ? "right" : "left", "ABCDE".indexOf(l) + 1, true, `${a}${sd}${l}`)); return m; });
    const fdiAll = (list) => list.split(/[^0-9]+/).filter((x) => x.length === 2).forEach((c) => add(fdi(c)));
    if (opts && opts.area) { const m = s.match(new RegExp("^\\s*" + FDI_LIST.source + "\\s*$")); if (m) fdiAll(m[1]); s.replace(/\(([1-8][1-8])\)/g, (x, c) => { add(fdi(c)); return x; }); }
    s.split("\n").forEach((line) => {
      const st = line.match(new RegExp("^\\s*(?:[-–•*]\\s*)?" + FDI_LIST.source + "(?=\\s*[:\\s])(?!\\s*(?:%|mm|years?|yrs?|months?|weeks?|days?|minutes?|mins?|x\\b|times))"));
      if (st) fdiAll(st[1]);
      line.replace(new RegExp("\\b(?:tooth|teeth|#)\\s*" + FDI_LIST.source, "gi"), (m, l) => { fdiAll(l); return m; });
    });
    if (out.length) return out;
    // Words: "upper right first molar", "lower wisdom tooth", "upper anteriors", "wisdom teeth"
    const re = /\b(upper|lower)?\s*(left|right)?\s*(first|second|third|central|lateral)?\s*(wisdom teeth|wisdom tooth|third molars?|premolars?|molars?|canines?|eye teeth|eye tooth|incisors?|front teeth|front tooth|anteriors?|posteriors?|back teeth|back tooth)\b/gi;
    let m;
    while ((m = re.exec(s))) {
      const arch = m[1] ? m[1].toLowerCase() : null, side = m[2] ? m[2].toLowerCase() : null, ord = m[3] ? m[3].toLowerCase() : null, w = m[4].toLowerCase();
      let type = (WORD_TYPES.find(([r]) => r.test(w)) || [])[1] || null, n = null;
      if (type === "molar" && ord === "third") type = "wisdom";
      if (type === "molar" && ord) n = ord === "first" ? 6 : 7;
      if (type === "premolar" && ord) n = ord === "first" ? 4 : 5;
      if (type === "wisdom") n = 8;
      if (type === "front" && /^incisors?$/.test(w)) { type = "incisor"; if (ord === "central") n = 1; if (ord === "lateral") n = 2; }
      const t = { arch, side, n, baby: undefined, type: type === "front" ? null : type === "back" ? null : type, group: type === "front" || type === "back" ? type : null, code: "", words: m[0].trim() };
      add(t);
    }
    if (out.length) return out;
    // Dentures and arches: P/- upper, -/P lower, F/F both, "upper denture", "lower arch"
    const arch = (a) => add({ arch: a, side: null, n: null, baby: undefined, type: null, group: null, code: "", words: `${a} arch` });
    if (/(?:^|[\s(])[PF]\/-/.test(s) || /\b[PF]\/[PF]\b/.test(s) || /\bupper (?:denture|arch|jaw|partial|complete|full)\b/i.test(s)) arch("upper");
    if (/-\/[PF]\b/.test(s) || /\b[PF]\/[PF]\b/.test(s) || /\blower (?:denture|arch|jaw|partial|complete|full)\b/i.test(s)) arch("lower");
    return out;
  }

  // "Upper right first molar (UR6)"
  function fullName(t) {
    if (t.n && (t.code || t.side)) return `${cap([t.arch, t.side].filter(Boolean).join(" "))} ${(t.baby ? BABY : ADULT)[t.n]}${t.code ? ` (${t.code})` : ""}`.trim();
    return cap(t.words || [t.arch, t.side, t.type].filter(Boolean).join(" "));
  }
  // "upper molar", "lower wisdom tooth", "upper front tooth"; plural when asked
  function groupName(t, plural) {
    const base = t.type === "wisdom" ? (plural ? "wisdom teeth" : "wisdom tooth")
      : t.type === "incisor" || t.group === "front" ? (plural ? "front teeth" : "front tooth")
      : t.group === "back" ? (plural ? "back teeth" : "back tooth")
      : t.type ? (t.baby ? "baby " : "") + t.type + (plural ? "s" : "")
      : plural ? "teeth" : "tooth";
    return [t.arch, base].filter(Boolean).join(" ");
  }
  const NUM = ["", "one", "two", "three", "four", "five", "six", "seven", "eight"];
  // Plain-English title: one tooth -> "Upper molar extraction"; more -> "Extraction of two upper molars and a lower premolar"
  function title(teeth, noun, plural, prep) {
    if (!teeth.length || !noun) return "";
    if (teeth.every((t) => !t.type && !t.group && t.arch)) return cap(`${[...new Set(teeth.map((t) => t.arch))].join(" and ")} ${teeth.length > 1 ? plural || noun : noun}`);
    if (teeth.length === 1 && !teeth[0].words?.match(/\b(?:teeth|anteriors?|posteriors?|molars|premolars|incisors|canines)\b/i)) {
      const t = teeth[0];
      if (!t.type && !t.group && t.arch) return cap(`${t.arch} ${noun}`);
      return cap(`${groupName(t, false)} ${noun}`);
    }
    const groups = new Map();
    const many = (t) => /\b(?:teeth|anteriors?|posteriors?|molars|premolars|incisors|canines|eights)\b/i.test(t.words || "");
    teeth.forEach((t) => { const k = groupName(t, false); const g = groups.get(k) || { t, n: 0, many: false }; g.n++; g.many = g.many || many(t); groups.set(k, g); });
    const parts = [...groups.values()].map(({ t, n, many }) => (many ? groupName(t, true) : n === 1 ? `${/^[aeiou]/i.test(groupName(t, false)) ? "an" : "a"} ${groupName(t, false)}` : `${NUM[n] || n} ${groupName(t, true)}`));
    const list = parts.length > 1 ? parts.slice(0, -1).join(", ") + " and " + parts[parts.length - 1] : parts[0];
    return cap(`${plural || noun} ${prep || "of"} ${list}`);
  }
  // Replace notation in a sentence with plain names: "UR6" -> "upper right first molar"
  function layCodes(text) {
    return String(text || "")
      .replace(/\b([UL])([LR])\s?([1-8])(?!\d)/gi, (m, a, s, d) => `${/u/i.test(a) ? "upper" : "lower"} ${/r/i.test(s) ? "right" : "left"} ${ADULT[+d]}`)
      .replace(/\b([UL])([LR])([A-E])\b/g, (m, a, s, l) => `${a === "U" ? "upper" : "lower"} ${s === "R" ? "right" : "left"} ${BABY["ABCDE".indexOf(l) + 1]}`);
  }
  const ABBR = [
    [/\bre-?rct\b/gi, "root canal retreatment"], [/\brcts?\b/gi, "root canal treatment"], [/\bxlas?\b|\bexo\b|\bext\b/gi, "extraction"], [/\bsurg(?:ical)? (?:xla|exo|extraction)\b/gi, "surgical extraction"],
    [/\bIDB\b/g, "lower jaw nerve block"], [/\bLA\b/g, "local anaesthetic"], [/\bGA\b/g, "general anaesthetic"], [/\bIV ?sed(?:ation)?\b/gi, "sedation"],
    [/\bPFM\b/gi, "porcelain-fused-to-metal"], [/\bIPR\b/g, "polishing between the teeth (IPR)"], [/\bRSD\b/g, "deep cleaning of the roots"], [/\bNSPT\b/g, "gum treatment"], [/\bPMPR\b/g, "professional cleaning"],
    [/\bOHI\b/g, "oral hygiene advice"], [/\bCBCT\b/g, "3D scan (CBCT)"], [/\bTx\b/g, "treatment"], [/\bcomp\b/gi, "composite"], [/\bGIC\b/g, "glass ionomer"], [/#/g, " fracture "],
    [/\b(?:MODBL|MODB|MODL|MOD|MOB|MOL|DOB|DOL|MO|DO|OD|OM|BO|LO|PO|OB|OL|OP)\b/g, ""], [/\bF\/F\b/g, "complete upper and lower dentures"], [/\bP\/-/g, "upper partial denture"], [/-\/P\b/g, "lower partial denture"], [/\bF\/-/g, "complete upper denture"], [/-\/F\b/g, "complete lower denture"],
  ];
  // A plan line in words the patient can follow: "UR6: XLA under LA £120" -> "Upper right first molar: extraction under local anaesthetic"
  function layLine(line) {
    let s = String(line || "").replace(/^\s*[-–•*]\s*/, "").replace(/\s*£\s?\d[\d,]*(?:\.\d{2})?/g, "").replace(/[\s,;(-]+$/, "");
    ABBR.forEach(([re, w]) => { s = s.replace(re, w); });
    s = layCodes(s).replace(/^\s*([1-8][1-8](?:\s*(?:,|&|and|\/)\s*[1-8][1-8])*)\s*:/, (m, l) => l.split(/[^0-9]+/).filter((x) => x.length === 2).map(fdi).filter(Boolean).map((t) => fullName(t).replace(/\s*\(\d+\)$/, "").toLowerCase()).join(" and ") + ":");
    return cap(s.replace(/\s{2,}/g, " ").replace(/\s+([,.;:])/g, "$1").trim());
  }

  // ---- which tagged points apply
  const ANAT = new Set(["upper", "lower", "front", "back", "incisor", "canine", "premolar", "molar", "wisdom", "visible", "baby", "adult"]);
  function readTags(s) {
    const tags = []; let t = String(s || ""), m;
    while ((m = t.match(/^\s*\[([^\]]{1,60})\]\s*/))) { tags.push(m[1].toLowerCase().trim()); t = t.slice(m[0].length); }
    return { tags, text: t.trim(), key: tags.some((x) => /\bkey\b/.test(x)) };
  }
  function fits(t, w) {
    const ty = t.type, gr = t.group;
    switch (w) {
      case "upper": case "lower": return !t.arch || t.arch === w;
      case "front": return gr ? gr === "front" : !ty || ty === "incisor" || ty === "canine";
      case "back": return gr ? gr === "back" : !ty || ["premolar", "molar", "wisdom"].includes(ty);
      case "molar": return gr ? gr === "back" : !ty || ty === "molar" || ty === "wisdom";
      case "wisdom": case "premolar": return gr ? gr === "back" : !ty || ty === w;
      case "incisor": case "canine": return gr ? gr === "front" : !ty || ty === w;
      case "visible": return gr ? gr === "front" : !ty || ["incisor", "canine", "premolar"].includes(ty);
      case "baby": return t.baby !== false;
      case "adult": return t.baby !== true;
      default: return true;
    }
  }
  const GROUP_WORDS = { front: "front teeth", back: "back teeth", molar: "molars", wisdom: "wisdom teeth", premolar: "premolars", incisor: "incisors", canine: "canines", visible: "teeth that show when you smile", baby: "baby teeth", adult: "adult teeth" };
  function describe(words) {
    const arch = words.find((w) => w === "upper" || w === "lower"), grp = words.find((w) => GROUP_WORDS[w] && w !== "upper" && w !== "lower");
    return [arch, grp ? GROUP_WORDS[grp] : "teeth"].filter(Boolean).join(" ");
  }
  // null when the point applies; otherwise the reason it was left out
  function check(tags, teeth, facts) {
    for (const tag of tags) {
      const groups = tag.split(",").map((g) => g.trim().split(/\s+/).filter(Boolean));
      let ok = false, why = "";
      for (const g of groups) {
        const anat = g.filter((w) => ANAT.has(w));
        const factOk = g.every((w) => (w === "vital" ? !facts.rootTreated : w === "rootfilled" ? !!facts.rootTreated : true));
        const anatOk = !anat.length || !teeth.length || teeth.some((t) => anat.every((w) => fits(t, w)));
        if (factOk && anatOk) { ok = true; break; }
        if (!why) why = !factOk ? (g.includes("vital") ? "Only for a tooth that hasn't had root canal treatment" : "Only for a root-treated tooth") : `Only for ${describe(anat)}`;
      }
      if (!ok) return why;
    }
    return null;
  }
  // The label used when the plan doesn't say which tooth: "Upper back teeth: ..."
  function label(tags) {
    for (const tag of tags) {
      const g = tag.split(",")[0].trim().split(/\s+/).filter((w) => ANAT.has(w) && w !== "visible");
      if (g.length) return cap(tag.split(",").map((x) => describe(x.trim().split(/\s+/).filter((w) => ANAT.has(w)))).join(" or ")) + ": ";
    }
    return "";
  }
  const ROOT_TREATED = /\b(?:re-?rct|rct'?d|rcts?|root[- ]?(?:canal|filled|filling|treated)|endo(?:dontic)?(?:ally)?|post[- ]?(?:and|&)?[- ]?core|post[- ]retained|non-?vital)\b/i;
  // Which part of the mouth: forms for teeth whose risks differ (upper vs lower, front vs back) are kept apart.
  function region(teeth) {
    const k = [...new Set(teeth.map((t) => `${t.arch || "?"}-${t.group || (t.type ? (t.type === "incisor" || t.type === "canine" ? "front" : "back") : "?")}`))].sort();
    return k.join(",");
  }
  const api = { parse, region, fullName, groupName, title, layCodes, layLine, readTags, check, label, ROOT_TREATED, cap };
  root.ConsentTeeth = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
