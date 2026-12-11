#!/usr/bin/env bash
# Deploy a built frontend zip to an Amplify branch (manual deployment) and set its security headers.
# Usage: AWS_PROFILE=... scripts/deploy-frontend.sh <app-id> <branch> <build-dir>
set -euo pipefail
app="$1"; branch="$2"; dir="$3"; zip="${dir%/}.zip"
aws amplify update-app --app-id "$app" --custom-headers "$(cat "$dir/customHttp.yml")" --query app.appId --output text >/dev/null
d=$(aws amplify create-deployment --app-id "$app" --branch-name "$branch" --output json)
job=$(python3 -c "import json,sys;print(json.loads(sys.argv[1])['jobId'])" "$d")
url=$(python3 -c "import json,sys;print(json.loads(sys.argv[1])['zipUploadUrl'])" "$d")
curl -sf -X PUT -H "Content-Type: application/zip" --data-binary @"$zip" "$url" >/dev/null
aws amplify start-deployment --app-id "$app" --branch-name "$branch" --job-id "$job" >/dev/null
for i in $(seq 1 40); do s=$(aws amplify get-job --app-id "$app" --branch-name "$branch" --job-id "$job" --query job.summary.status --output text); case "$s" in PENDING|RUNNING) sleep 5;; *) break;; esac; done
echo "$app/$branch job $job: $s"; [ "$s" = SUCCEED ]
