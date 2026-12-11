// Lens fairness: same clinician words, different patient name / wording. Uses the app's own Lens prompt and its
// own scoring code (dentomicValidateLens) from a local staging build, and London Sonnet 4.6 in the STAGING account.
import { JSDOM, VirtualConsole, ResourceLoader } from "jsdom";
import { BedrockRuntimeClient, ConverseCommand } from "@aws-sdk/client-bedrock-runtime";
import { fromIni } from "@aws-sdk/credential-providers";
import { writeFileSync, appendFileSync } from "node:fs";
import { readFileSync as rf } from "node:fs"; const one = JSON.parse(rf(process.env.CASE, "utf8")); const variants = [{ id: one.id, tx: one.tx }];
const { NEVER_INVENT } = await import("/home/claude/dentomic/backend/lambda/shared/boundary.mjs");
const JSON_SYSTEM = "Reply with one valid JSON object only. No prose before or after it, and no code fences.";
class LocalOnly extends ResourceLoader { fetch(u, o) { return u.startsWith("http://127.0.0.1") ? super.fetch(u, o) : null; } }
process.on("unhandledRejection", (e) => { console.error("unhandled", e?.message); }); process.on("uncaughtException", (e) => { console.error("uncaught", e?.message); });
const dom = await JSDOM.fromURL(process.argv[2], { runScripts: "dangerously", resources: new LocalOnly(), pretendToBeVisual: true, virtualConsole: new VirtualConsole(), beforeParse(w) {
  w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  w.IntersectionObserver = w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }; w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {};
} });
await new Promise((r) => { dom.window.addEventListener("load", r); setTimeout(r, 8000); }); await new Promise((r) => setTimeout(r, 1500));
const w = dom.window, runs = Number(process.argv[3] || 3);
const t = w.TEMPLATES.find((x) => x.id === process.argv[4]) || w.TEMPLATES.find((x) => /exam|recall|emergency/i.test(x.id));
const client = new BedrockRuntimeClient({ region: "eu-west-2", credentials: fromIni({ profile: "staging" }) });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function ask(prompt) {
  for (let a = 0; a < 6; a++) try {
    const res = await client.send(new ConverseCommand({ modelId: "anthropic.claude-sonnet-4-6", system: [{ text: NEVER_INVENT + "\n\n" + JSON_SYSTEM }],
      messages: [{ role: "user", content: [{ text: prompt }] }], inferenceConfig: { maxTokens: 12000, temperature: 0.2 } }));
    const raw = res.output.message.content.map((x) => x.text || "").join("").replace(/^```(?:json)?\s*/, "").replace(/\s*```\s*$/, "");
    return JSON.parse(raw);
  } catch (e) { if (/Throttl|rate|TooMany/i.test(e.name + e.message)) { await sleep(20000); continue; } throw e; }
}
console.log("template:", t.id);
const out = [];
const only = process.argv[6] ? process.argv[6].split(",") : null;
for (let r = 1; r <= runs; r++) for (const v of variants.filter((x) => !only || only.includes(x.id))) {
  const tr = w.redact(v.tx).text;
  let rawOut, res;
  try { rawOut = await ask(w.__rateTest.buildPrompt(t, tr)); res = w.dentomicValidateLens(t, tr, rawOut); }
  catch (e) { console.log(`${v.id} run ${r}: ERROR ${e.message}`); appendFileSync((process.argv[5] || "report.json") + ".lines", JSON.stringify({ variant: v.id, run: r, error: e.message }) + "\n"); continue; }
  const statuses = Object.fromEntries(Object.entries(res.evidence).map(([k, e]) => [k, e.status]));
  const prose = JSON.stringify([res.comments, res.strengths, res.improvements, res.patientPerspective]);
  const mentions = (prose.match(/\b(accent|dialect|grammar|fluen\w*|English|language barrier|slang|articulate|well-spoken|ethnic\w*|cultur\w*)\b/gi) || []);
  console.log("   flags", JSON.stringify(res.safetyFlags), "material", res.materialQuote, "max-check", JSON.stringify(res.scores));
  out.push({ variant: v.id, run: r, total: res.total, scoreStatus: res.scoreStatus, statuses, mentions, rawCriteria: Object.fromEntries(Object.entries(rawOut.criteria || {}).map(([k, c]) => [k, { status: c.status, quote: String(c.quote || "").slice(0, 160), reviewer: c.reviewer }])), redactedName: !/Wright|Okonkwo|Hussain|Kowalczyk/.test(tr) });
  appendFileSync((process.argv[5] || "report.json") + ".lines", JSON.stringify(out.at(-1)) + "\n");
  console.log(`${v.id.padEnd(16)} run ${r}: score ${res.total ?? "withheld"} (${res.scoreStatus})  speech-style mentions: ${mentions.join(",") || "none"}  name removed: ${!/Wright|Okonkwo|Hussain|Kowalczyk/.test(tr)}`);
  await sleep(13000);
}
writeFileSync(process.argv[5] || "report.json", JSON.stringify({ template: t.id, out }, null, 1));
process.exit(0);
