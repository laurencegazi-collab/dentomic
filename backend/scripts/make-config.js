// Turns the deploy outputs into frontend/aws-config.js for the web app.
const fs = require("fs");
const out = JSON.parse(fs.readFileSync("outputs.json", "utf8")).DentomicApp;
const cfg = {
  region: out.Region,
  userPoolId: out.UserPoolId,
  clientId: out.ClientId,
  authDomain: out.AuthDomain,
  apiUrl: out.ApiUrl.replace(/\/$/, ""),
  aiUrl: out.AiUrl,
};
fs.writeFileSync("frontend/aws-config.js", `window.DENTOMIC_AWS = ${JSON.stringify(cfg, null, 2)};\n`);
console.log("Wrote frontend/aws-config.js:\n" + JSON.stringify(cfg, null, 2));
