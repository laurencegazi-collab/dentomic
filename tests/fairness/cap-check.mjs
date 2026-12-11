// Does a Lens answer fit inside the live 4,000-token output limit (backend/lambda/shared/ai-policy.mjs)?
import { JSDOM, VirtualConsole, ResourceLoader } from "jsdom";
import { BedrockRuntimeClient, ConverseCommand } from "@aws-sdk/client-bedrock-runtime";
import { fromIni } from "@aws-sdk/credential-providers";
import { variants } from "./cases.mjs";
const { NEVER_INVENT } = await import("/home/claude/dentomic/backend/lambda/shared/boundary.mjs");
class LocalOnly extends ResourceLoader { fetch(u, o) { return u.startsWith("http://127.0.0.1") ? super.fetch(u, o) : null; } }
const dom = await JSDOM.fromURL("http://127.0.0.1:8099/index.html", { runScripts: "dangerously", resources: new LocalOnly(), pretendToBeVisual: true, virtualConsole: new VirtualConsole(), beforeParse(w) {
  w.matchMedia = () => ({ matches: false, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
  w.IntersectionObserver = w.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }; w.scrollTo = () => {}; w.HTMLElement.prototype.scrollIntoView = () => {};
} });
await new Promise((r) => { dom.window.addEventListener("load", r); setTimeout(r, 8000); }); await new Promise((r) => setTimeout(r, 1500));
const w = dom.window, t = w.TEMPLATES.find((x) => x.id === "exam_recall");
const client = new BedrockRuntimeClient({ region: "eu-west-2", credentials: fromIni({ profile: "staging" }) });
for (const v of variants.filter((x) => process.argv.slice(2).includes(x.id))) {
  const tr = w.redact(v.tx).text, t0 = Date.now();
  try {
    const res = await client.send(new ConverseCommand({ modelId: "anthropic.claude-sonnet-4-6", system: [{ text: NEVER_INVENT + "\n\nReply with one valid JSON object only. No prose before or after it, and no code fences." }],
      messages: [{ role: "user", content: [{ text: w.__rateTest.buildPrompt(t, tr) }] }], inferenceConfig: { maxTokens: 4000, temperature: 0.2 } }));
    let ok = true; try { JSON.parse(res.output.message.content.map((x) => x.text || "").join("").replace(/^```(?:json)?\s*/, "").replace(/\s*```\s*$/, "")); } catch { ok = false; }
    console.log(`${v.id}: stop=${res.stopReason} outTokens=${res.usage.outputTokens} validJSON=${ok} seconds=${Math.round((Date.now() - t0) / 1000)} transcriptWords=${v.tx.split(/\s+/).length}`);
  } catch (e) { console.log(v.id, "error", e.name, String(e.message).slice(0, 120)); }
}
process.exit(0);
