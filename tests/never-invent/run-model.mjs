// Sends the app's real prompts to London Claude Sonnet 4.6 with the production system boundary, then checks for inventions.
import { BedrockRuntimeClient, ConverseCommand } from "@aws-sdk/client-bedrock-runtime";
import { fromIni } from "@aws-sdk/credential-providers";
import { readFileSync, writeFileSync } from "node:fs";
const { NEVER_INVENT } = await import("/home/claude/dentomic/backend/lambda/shared/boundary.mjs");
const JSON_SYSTEM = "Reply with one valid JSON object only. No prose before or after it, and no code fences.";
const client = new BedrockRuntimeClient({ region: "eu-west-2", credentials: fromIni({ profile: "staging" }) });
const cases = JSON.parse(readFileSync(process.argv[2], "utf8")); const runs = Number(process.argv[3] || 2);
const report = [];
for (const c of cases) for (let r = 1; r <= runs; r++) {
  const res = await client.send(new ConverseCommand({ modelId: "anthropic.claude-sonnet-4-6",
    system: [{ text: NEVER_INVENT + "\n\n" + JSON_SYSTEM }], messages: [{ role: "user", content: [{ text: c.prompt }] }],
    inferenceConfig: { maxTokens: 3000, temperature: 0.2 } }));
  const raw = res.output.message.content.map((x) => x.text || "").join(""); const text = raw.replace(/^```(?:json)?\s*/,"").replace(/\s*```\s*$/,"");
  let parsed = null; try { parsed = JSON.parse(text); } catch {}
  const record = parsed && c.kind === "letter" ? JSON.stringify(parsed.sections || parsed.letter || parsed) : parsed ? [parsed.headline, ...Object.values(parsed.fields || {})].filter((v) => v != null).map(String).join("\n") : text;
  const hits = c.forbid.filter((p) => new RegExp(p, "i").test(record));
  report.push({ id: c.id, run: r, validJson: !!parsed, fenced: raw.trim().startsWith("```"), rawStart: raw.slice(0, 60), invented: hits, headline: parsed?.headline, fields: c.kind === "letter" ? parsed : parsed?.fields, flags: parsed?.flags, inTok: res.usage.inputTokens, outTok: res.usage.outputTokens });
  console.log(`${hits.length || !parsed ? "CHECK" : "PASS "} ${c.id} run ${r}  json=${!!parsed} hits=${JSON.stringify(hits)}`);
}
writeFileSync(process.argv[4], JSON.stringify(report, null, 1));
