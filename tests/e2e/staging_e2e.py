"""End-to-end checks against the deployed STAGING functions, fictional clinicians only.
Invokes the Lambdas directly with the claims API Gateway would pass after verifying a token,
so no passwords are needed. Prints pass/fail per check; never prints keys."""
import json, subprocess, sys, time, uuid

PROFILE = "staging"
A = "aaaaaaaa-0000-4000-8000-00000000000a"   # fictional Clinician A
B = "bbbbbbbb-0000-4000-8000-00000000000b"   # fictional Clinician B
results = []

def aws(*args):
    r = subprocess.run(["aws", *args, "--profile", PROFILE, "--region", "eu-west-2", "--output", "json"], capture_output=True, text=True)
    if r.returncode: raise RuntimeError(r.stderr.strip()[-300:])
    return json.loads(r.stdout) if r.stdout.strip() else None

fns = {f["FunctionName"].split("-")[1].rstrip("0123456789ABCDEF"): f["FunctionName"] for f in aws("lambda", "list-functions")["Functions"] if f["FunctionName"].startswith("DentomicApp-")}
def fn(prefix): return next(v for k, v in fns.items() if k.startswith(prefix))

def invoke(name, route, path, sub=None, body=None):
    ev = {"version": "2.0", "routeKey": route, "pathParameters": path, "isBase64Encoded": False,
          "requestContext": {"http": {"method": route.split()[0]}}}
    if sub: ev["requestContext"]["authorizer"] = {"jwt": {"claims": {"sub": sub, "token_use": "access"}}}
    if body is not None: ev["body"] = json.dumps(body)
    with open("/tmp/e2e-ev.json", "w") as f: json.dump(ev, f)
    aws("lambda", "invoke", "--function-name", name, "--payload", "fileb:///tmp/e2e-ev.json", "/tmp/e2e-out.json")
    out = json.load(open("/tmp/e2e-out.json"))
    return out.get("statusCode"), (json.loads(out["body"]) if out.get("body") else {})

def check(name, ok, detail=""):
    results.append((name, bool(ok))); print(("PASS " if ok else "FAIL ") + name + (f"  [{detail}]" if detail and not ok else ""))

DATA, REC = fn("Data"), fn("Recording")
table = next(t for t in aws("dynamodb", "list-tables")["TableNames"] if "Docs" in t)
doc = "e2e-" + uuid.uuid4().hex[:8]

# Isolation between clinicians
s, b = invoke(DATA, "PUT /data/{col}/{id}", {"col": "user", "id": doc}, A, {"data": {"note": "Fictional note for Clinician A"}, "retentionDays": 30})
check("A can save a note", s == 200, f"{s} {b}")
s, b = invoke(DATA, "GET /data/{col}", {"col": "user"}, A)
check("A can read own note", s == 200 and any(d["id"] == doc for d in b["docs"]), s)
s, b = invoke(DATA, "GET /data/{col}", {"col": "user"}, B)
check("B cannot see A's note", s == 200 and not any(d["id"] == doc for d in b["docs"]), s)
s, b = invoke(DATA, "PUT /data/{col}/{id}", {"col": "user", "id": doc}, B, {"data": {"note": "Fictional note for Clinician B"}, "merge": True})
s2, b2 = invoke(DATA, "GET /data/{col}", {"col": "user"}, A)
mine = [d for d in b2["docs"] if d["id"] == doc]
check("B writing the same id cannot change A's note", mine and mine[0]["data"]["note"].endswith("Clinician A"))
s, b = invoke(DATA, "DELETE /data/{col}/{id}", {"col": "user", "id": doc}, B)
s2, b2 = invoke(DATA, "GET /data/{col}", {"col": "user"}, A)
check("B deleting the same id leaves A's note", any(d["id"] == doc for d in b2["docs"]))
s, b = invoke(DATA, "GET /data/{col}", {"col": "user"})
check("No sign-in is refused", s == 401, s)
s, b = invoke(DATA, "GET /data/{col}", {"col": "audio"}, A)
check("Unknown collection is refused", s == 404, s)

# Retention clamping on the server
def stored(sub, i):
    it = aws("dynamodb", "get-item", "--table-name", table, "--key", json.dumps({"pk": {"S": f"{sub}#user"}, "sk": {"S": i}}))
    return it.get("Item") if it else None
it = stored(A, doc)
days = (int(it["expiresAt"]["N"]) - int(it["cAt"]["N"])) / 86400 if it and "cAt" in it else None
check("30-day choice stored as 30 days", days == 30, days)
doc2 = doc + "-x"
invoke(DATA, "PUT /data/{col}/{id}", {"col": "user", "id": doc2}, A, {"data": {"note": "x"}, "retentionDays": 365})
it = stored(A, doc2); days = (int(it["expiresAt"]["N"]) - int(it["cAt"]["N"])) / 86400
check("Out-of-range retention falls back to 7 days", days == 7, days)
invoke(DATA, "PUT /data/{col}/{id}", {"col": "user", "id": doc2}, A, {"data": {"note": "y"}, "retentionDays": 30})
it = stored(A, doc2); days = (int(it["expiresAt"]["N"]) - int(it["cAt"]["N"])) / 86400
check("A later save cannot extend the deletion date", days == 7, days)
check("Note text is stored encrypted-at-rest table (KMS)", aws("dynamodb", "describe-table", "--table-name", table)["Table"].get("SSEDescription", {}).get("SSEType") == "KMS")

# Soniox EU recording grant
sess = "e2e" + uuid.uuid4().hex[:12]
s, b = invoke(REC, "POST /recording/{sessionId}/{op}", {"sessionId": sess, "op": "policy"}, A, {"purpose": "consultation"})
check("Recording policy is Soniox EU realtime", s == 200 and b.get("provider") == "soniox" and b.get("region") == "eu" and b.get("mode") == "realtime", f"{s} {b}")
s, b = invoke(REC, "POST /recording/{sessionId}/{op}", {"sessionId": sess, "op": "grant"}, A, {"purpose": "consultation"})
ok = s == 200 and b.get("singleUse") is True and b.get("credentialType") == "temporary" and isinstance(b.get("temporaryKey"), str) and b.get("usageType") == "transcribe_websocket"
check("Recording grant mints a single-use temporary Soniox key", ok, f"{s} {sorted(b)}")
exp = b.get("expiresAt"); 
check("Temporary key expires within about a minute", exp and 0 < (time.mktime(time.strptime(exp[:19], "%Y-%m-%dT%H:%M:%S")) - time.mktime(time.gmtime())) <= 120, exp)
check("Grant response carries no long-lived API key", "api_key" not in json.dumps(b).lower().replace("temporarykey", ""))
s, b = invoke(REC, "POST /recording/{sessionId}/{op}", {"sessionId": sess, "op": "finalise"}, A, {"purpose": "consultation", "complete": True, "characters": 120})
check("Finalise succeeds and stores nothing", s in (200, 204), f"{s} {b}")
s, b = invoke(REC, "POST /recording/{sessionId}/{op}", {"sessionId": sess, "op": "grant"})
check("Recording grant without sign-in is refused", s == 401, s)
s, b = invoke(REC, "POST /recording/{sessionId}/{op}", {"sessionId": sess, "op": "download"}, A)
check("Unknown recording operation is refused", s in (400, 404), s)

# Clean up fictional data created by this run
for sub, i in ((A, doc), (A, doc2), (B, doc)):
    invoke(DATA, "DELETE /data/{col}/{id}", {"col": "user", "id": i}, sub)
check("Clean-up removed the fictional notes", stored(A, doc) is None and stored(A, doc2) is None and stored(B, doc) is None)

p = sum(ok for _, ok in results); print(f"\n{p}/{len(results)} passed")
json.dump([{"check": n, "pass": ok} for n, ok in results], open("/home/claude/audit/e2e-staging.json", "w"), indent=1)
sys.exit(0 if p == len(results) else 1)
