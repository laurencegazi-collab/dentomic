// Learned style rules must never carry patient details. Seeds saved rules with fictional examples and checks that
// js/style.js drops identifying examples and rejects rules whose own wording names a person, date or number.
import { JSDOM } from "/home/claude/harness/node_modules/jsdom/lib/api.js";
import { readFileSync } from "node:fs";
const src = readFileSync(new URL("../frontend/js/style.js", import.meta.url), "utf8");
const saved = { paused: false, rules: [
  { id: "a", text: "Write LA as local anaesthetic", example: "LA → local anaesthetic", n: 2, on: true },
  { id: "b", text: "Use Palmer notation for teeth, e.g. UL6", example: "left premolar → UL5", n: 1, on: true },
  { id: "c", text: "Drop the dentist's name from the note", example: "[NAME_1] (dentist) → [NAME_2]", n: 1, on: true },
  { id: "d", text: "Write review intervals in words", example: "review in 6/12 → review in six months", n: 1, on: true },
  { id: "e", text: "Note the 03/12/2026 review", example: "", n: 1, on: true },
  { id: "f", text: "Shorten endodontic wording", example: "RCT UL6 advised → RCT advised", n: 1, on: true },
] };
let fail = 0;
const dom = new JSDOM("<!doctype html><body></body>", { url: "https://app.example/", runScripts: "outside-only" });
dom.window.localStorage.setItem("dn_style", JSON.stringify(saved));
dom.window.eval(src);
const fromStorage = dom.window.styleSettings().rules;
dom.window.styleApplySettings({ style: { rules: saved.rules.map((r) => ({ ...r })), paused: false } }); if (dom.window.styleSettings().rules === fromStorage) throw new Error("server path not exercised"); // the server copy path
const fromServer = dom.window.styleSettings().rules;
for (const [label, rules] of [["saved in browser", fromStorage], ["synced from account", fromServer]]) {
const byId = Object.fromEntries(rules.map((r) => [r.id, r]));
const checks = [
  ["plain wording rule and example kept", byId.a && byId.a.example === "LA → local anaesthetic"],
  ["notation rule kept, tooth example dropped", byId.b && byId.b.example === ""],
  ["redaction-token example dropped", byId.c && byId.c.example === ""],
  ["6/12 interval example kept (not a date)", byId.d && byId.d.example.includes("6/12")],
  ["rule naming a date rejected", !byId.e],
  ["clinical-finding example with tooth dropped", byId.f && byId.f.example === ""],
];
for (const [n, ok] of checks) { console.log((ok ? "PASS " : "FAIL ") + label + ": " + n); if (!ok) fail++; }
}
process.exit(fail ? 1 : 0);
