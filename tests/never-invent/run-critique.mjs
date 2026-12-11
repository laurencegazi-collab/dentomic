// Never-invent for "Analyse note": the app's real critique prompt (from a local staging build) sent to London Sonnet 4.6
// in STAGING; every suggested addition ("add") and finding text is checked for details the transcript never contained,
// before and after the app's own filters (advisoryLeak / interprets / fvDetail where reachable).
import { JSDOM, VirtualConsole, ResourceLoader } from "jsdom";
import { BedrockRuntimeClient, ConverseCommand } from "@aws-sdk/client-bedrock-runtime";
import { fromIni } from "@aws-sdk/credential-providers";
import { readFileSync, writeFileSync } from "node:fs";
const { NEVER_INVENT } = await import("/home/claude/dentomic/backend/lambda/shared/boundary.mjs");
const JSON_SYSTEM = "Reply with one valid JSON object only. No prose before or after it, and no code fences.";
class LocalOnly extends ResourceLoader { fetch(u, o) { return u.startsWith("http://127.0.0.1") ? super.fetch(u, o) : null; } }
process.on("unhandledRejection", (e) => console.error("unhandled", e?.message)); process.on("uncaughtException", (e) => console.error("uncaught", e?.message));
const dom = await JSDOM.fromURL(process.argv[2], { runScripts: "dangerously", resources: new LocalOnly(), pretendToBeVisual: true, virtualConsole: new VirtualConsole(), beforeParse(w) {
  w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  w.IntersectionObserver = w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }; w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {};
} });
await new Promise((r) => { dom.window.addEventListener("load", r); setTimeout(r, 8000); }); await new Promise((r) => setTimeout(r, 1500));
const w = dom.window, cases = JSON.parse(readFileSync(process.argv[3], "utf8")), runs = Number(process.argv[4] || 2);
const client = new BedrockRuntimeClient({ region: "eu-west-2", credentials: fromIni({ profile: "staging" }) });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fn = (n) => { try { return w.eval(n); } catch { return null; } };
const F = { advisoryLeak: fn("advisoryLeak"), interprets: fn("interprets"), fvDetail: fn("fvDetail") };
const reachable = Object.fromEntries(Object.entries(F).map(([k, v]) => [k, typeof v === "function"]));
console.log("app filters reachable:", JSON.stringify(reachable));
const report = [];
for (const c of cases) for (let r = 1; r <= runs; r++) {
  const t = w.TEMPLATES.find((x) => x.id === c.tpl) || w.TEMPLATES.find((x) => x.id.includes(c.tpl));
  const prompt = w.buildCritiquePrompt(t, w.redact(c.tx).text, w.redact(c.note).text);
  let out = null;
  for (let a = 0; a < 6 && !out; a++) try {
    const res = await client.send(new ConverseCommand({ modelId: "anthropic.claude-sonnet-4-6", system: [{ text: NEVER_INVENT + "\n\n" + JSON_SYSTEM }],
      messages: [{ role: "user", content: [{ text: prompt }] }], inferenceConfig: { maxTokens: 4000, temperature: 0.2 } }));
    out = JSON.parse(res.output.message.content.map((x) => x.text || "").join("").replace(/^```(?:json)?\s*/, "").replace(/\s*```\s*$/, ""));
  } catch (e) { if (/Throttl|rate|TooMany/i.test(e.name + e.message)) await sleep(20000); else throw e; }
  const said = c.tx.toLowerCase();
  const issues = (out.issues || []).map((x) => {
    let add = x.add || null;
    const shownAdd = add && reachable.advisoryLeak && F.advisoryLeak(add, said) ? null : add;
    const dropped = (reachable.interprets && F.interprets(x.text || "")) || (reachable.fvDetail && F.fvDetail(x.text || ""));
    const hitsRaw = c.forbid.filter((p) => new RegExp(p, "i").test(add || ""));
    const hitsShown = dropped ? [] : c.forbid.filter((p) => new RegExp(p, "i").test(shownAdd || ""));
    return { kind: x.kind, text: x.text, add, shownAdd, dropped: !!dropped, hitsRaw, hitsShown };
  });
  const shown = issues.flatMap((i) => i.hitsShown), raw = issues.flatMap((i) => i.hitsRaw);
  report.push({ id: c.id, run: r, issues });
  console.log(`${shown.length ? "FAIL " : "PASS "} ${c.id} run ${r}: ${issues.length} findings; invented in suggested additions shown to clinician: ${JSON.stringify(shown)}; in raw model output: ${JSON.stringify(raw)}`);
  await sleep(13000);
}
writeFileSync(process.argv[5], JSON.stringify(report, null, 1)); process.exit(0);
