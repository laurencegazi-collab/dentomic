// Runs the app's real correspondence prompt (workspace-2026.js) on a fictional transcript in STAGING and applies the
// app's own validation, to see whether a referral draft would be shown. Optional 3rd arg: a note text file.
import { JSDOM, VirtualConsole, ResourceLoader } from "jsdom";
import { BedrockRuntimeClient, ConverseCommand } from "@aws-sdk/client-bedrock-runtime";
import { fromIni } from "@aws-sdk/credential-providers";
import { readFileSync, writeFileSync } from "node:fs";
const { NEVER_INVENT } = await import("/home/claude/dentomic/backend/lambda/shared/boundary.mjs");
class LocalOnly extends ResourceLoader { fetch(u, o) { return u.startsWith("http://127.0.0.1") ? super.fetch(u, o) : null; } }
process.on("unhandledRejection", (e) => console.error("unhandled", e?.message)); process.on("uncaughtException", (e) => console.error("uncaught", e?.message));
const dom = await JSDOM.fromURL(process.argv[2], { runScripts: "dangerously", resources: new LocalOnly(), pretendToBeVisual: true, virtualConsole: new VirtualConsole(), beforeParse(w) {
  w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  w.IntersectionObserver = w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }; w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {};
} });
await new Promise((r) => { dom.window.addEventListener("load", r); setTimeout(r, 8000); }); await new Promise((r) => setTimeout(r, 1500));
const w = dom.window, c = JSON.parse(readFileSync(process.argv[3], "utf8")), record = process.argv[4] ? readFileSync(process.argv[4], "utf8") : "";
const runs = Number(process.argv[5] || 1), maxTokens = Number(process.argv[6] || 4000);
const T = w.dnAnticipateTest; if (!T) { console.log("test hooks missing"); process.exit(1); }
const client = new BedrockRuntimeClient({ region: "eu-west-2", credentials: fromIni({ profile: "staging" }) });
const scope = w.eval("(" + w.eval("askJSON").toString().match(/const documentationScope = (".*?");/)[1] + ")");
const tr = w.redact(c.tx).text, rec = w.redact(record).text.slice(0, 24000);
for (let r = 1; r <= runs; r++) {
  const res = await client.send(new ConverseCommand({ modelId: "anthropic.claude-sonnet-4-6", system: [{ text: NEVER_INVENT + "\n\nReply with one valid JSON object only. No prose before or after it, and no code fences." }],
    messages: [{ role: "user", content: [{ text: scope + "\n\n" + T.preparePrompt(tr, rec) }] }], inferenceConfig: { maxTokens, temperature: 0.2 } }));
  const raw = res.output.message.content.map((x) => x.text || "").join("");
  let out = null; try { out = JSON.parse(raw.replace(/^```(?:json)?\s*/, "").replace(/\s*```\s*$/, "")); } catch {}
  let verdict;
  try { const withheld = []; const items = T.validated(out, tr, withheld); verdict = `shown: ${items.map((i) => i.type).join(", ") || "none"}${withheld.length ? " | withheld: " + withheld[0] : ""}`; }
  catch (e) { verdict = "ERROR " + e.message; }
  console.log(`run ${r}: stop=${res.stopReason} outTok=${res.usage.outputTokens} ${verdict}`);
  for (const d of out?.documents || []) console.log(`   ${d.type}: quote found=${T.evidenceFound(tr, d.quote || "")} | quote="${String(d.quote).slice(0, 120)}" | agreementWords=${/\b(?:consented|agreed|accepted|wishes? to proceed)\b/i.test(d.draft || "")}`);
  writeFileSync(`/tmp/referral-run-${r}.json`, raw);
}
process.exit(0);
