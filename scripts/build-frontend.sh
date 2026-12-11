#!/usr/bin/env bash
# Build a deployable copy of the web app for one stage, with its config and security headers.
# Usage: scripts/build-frontend.sh <staging|production> <cdk-outputs.json> <out-dir>
set -euo pipefail
stage="$1"; outputs="$2"; out="$3"
root="$(cd "$(dirname "$0")/.." && pwd)"
rm -rf "$out"; mkdir -p "$out"
cp -R "$root/frontend/." "$out/"
rm -f "$out/CANDIDATE-MANIFEST.json"
# Legal pages: staging shows the drafts awaiting sign-off; production keeps the published versions (frontend/legal-live)
# until the lawyer and DPO have signed off. Publishing to production is a separate, approved step: copy the signed-off
# pages into frontend/legal-live first.
if [ "$stage" = production ]; then
  cp "$root/frontend/legal-live/"*.html "$out/"
  for f in "$out"/*.html; do n=$(basename "$f"); [ -f "$root/frontend/legal-live/$n" ] || [ "$n" = index.html ] || rm -f "$f"; done
fi
rm -rf "$out/legal-live"
node "$root/backend/scripts/make-config.js" "$outputs" "$out/js/aws-config.js"
node "$root/scripts/security-headers.mjs" "$outputs" > "$out/customHttp.yml"
build="$(date -u +%Y%m%d%H%M)"
sed -i -E "s/\?v=[0-9A-Za-z._-]+/?v=${build}/g" "$out"/*.html
(cd "$out" && zip -qr ../"$(basename "$out")".zip .)
echo "Built $stage frontend in $out (${build})"
