// Prints Amplify customHttp.yml with strict security headers for the API hosts in the CDK outputs.
import { readFileSync } from "node:fs";
const o = JSON.parse(readFileSync(process.argv[2], "utf8")).DentomicApp;
const host = (u) => new URL(u).origin;
const connect = [
  "'self'", host(o.ApiUrl), host(o.AiUrl), host(o.AuthDomain),
  "https://cognito-idp.eu-west-2.amazonaws.com",
  "https://*.s3.eu-west-2.amazonaws.com",
  "wss://stt-rt.eu.soniox.com",
];
const csp = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob: https://*.s3.eu-west-2.amazonaws.com",
  "media-src 'self' blob:",
  `connect-src ${connect.join(" ")}`,
  "worker-src 'self'",
  "frame-src 'none'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  `form-action 'self' ${host(o.AuthDomain)}`,
  "upgrade-insecure-requests",
].join("; ");
const headers = {
  "Strict-Transport-Security": "max-age=63072000; includeSubDomains",
  "Content-Security-Policy": csp,
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "microphone=(self), camera=(self), geolocation=(), payment=(), usb=(), interest-cohort=()",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
  "Cache-Control": "no-store",
};
const lines = ["customHeaders:", "  - pattern: '**/*'", "    headers:"];
for (const [k, v] of Object.entries(headers)) lines.push(`      - key: '${k}'`, `        value: "${v}"`);
console.log(lines.join("\n"));
