import { JSDOM, VirtualConsole, ResourceLoader } from "jsdom";
class LocalOnly extends ResourceLoader { fetch(url, o) { return url.startsWith("http://127.0.0.1") ? super.fetch(url, o) : null; } }
import { readFileSync, writeFileSync } from "node:fs";
const dir = process.argv[2], cases = JSON.parse(readFileSync(process.argv[3], "utf8"));
const vc = new VirtualConsole(); vc.on("jsdomError", e => console.error("JSDOMERR", String(e.message).slice(0,150)));
process.on("unhandledRejection", () => {}); process.on("uncaughtException", () => {});
console.error("start");
const dom = await JSDOM.fromURL(dir, { runScripts: "dangerously", resources: new LocalOnly(), pretendToBeVisual: true, virtualConsole: vc, beforeParse(w) {
  w.matchMedia = () => ({ matches: false, media: "", addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  w.IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {};
} });
await new Promise((r) => { dom.window.addEventListener("load", r); setTimeout(r, 8000); });
await new Promise((r) => setTimeout(r, 1500));
const w = dom.window;
if (typeof w.buildNotePrompt !== "function") { console.error("buildNotePrompt missing"); process.exit(1); }
const out = cases.map((c) => ({ ...c, prompt: c.kind === "letter" ? w.buildSummaryPrompt(c.note) : w.buildNotePrompt(w.TEMPLATES.find((t) => t.id === c.tpl), c.tx) }));
writeFileSync(process.argv[4], JSON.stringify(out, null, 1));
console.log(out.map((o) => `${o.id}:${o.prompt.length}`).join(", "));
process.exit(0);
