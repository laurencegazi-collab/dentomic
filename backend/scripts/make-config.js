// Turns CDK deploy outputs into the web app's js/aws-config.js.
// Usage: node scripts/make-config.js [outputs.json] [destination]
const fs = require("fs");
const src = process.argv[2] || "outputs.json";
const dest = process.argv[3] || "../frontend/js/aws-config.js";
const out = JSON.parse(fs.readFileSync(src, "utf8")).DentomicApp;
const cfg = {
  region: out.Region,
  userPoolId: out.UserPoolId,
  clientId: out.ClientId,
  authDomain: out.AuthDomain,
  apiUrl: out.ApiUrl.replace(/\/$/, ""),
  aiUrl: out.AiUrl,
  transcription: out.Transcription || "speechmatics",
};
fs.writeFileSync(dest, `window.DENTOMIC_AWS = ${JSON.stringify(cfg, null, 2)};\n`);
console.log(`Wrote ${dest}`);
