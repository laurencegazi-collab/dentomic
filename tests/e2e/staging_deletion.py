"""Deletion end to end in STAGING with fictional records: clinician deletes, expiry, nightly purge, and alerting."""
import json, subprocess, sys, time, uuid
P = ["--profile", "staging", "--region", "eu-west-2", "--output", "json"]
def aws(*a):
    r = subprocess.run(["aws", *a, *P], capture_output=True, text=True)
    if r.returncode: raise RuntimeError(r.stderr[-300:])
    return json.loads(r.stdout) if r.stdout.strip() else None
fns = {f["FunctionName"] for f in aws("lambda", "list-functions")["Functions"] if f["FunctionName"].startswith("DentomicApp-")}
DATA = next(f for f in fns if "-Data" in f); PURGE = next(f for f in fns if "-Purge" in f)
TABLE = open("/home/claude/audit/staging-table.txt").read().strip()
SUB = "eeeeeeee-0000-4000-8000-0000000000ee"
res = []
def check(n, ok, d=""): res.append((n, bool(ok))); print(("PASS " if ok else "FAIL ") + n + ("" if ok else f"  [{d}]"))
def invoke(fn, ev):
    open("/tmp/ev.json", "w").write(json.dumps(ev)); aws("lambda", "invoke", "--function-name", fn, "--payload", "fileb:///tmp/ev.json", "/tmp/out.json")
    return json.load(open("/tmp/out.json"))
def data(route, path, body=None):
    ev = {"version": "2.0", "routeKey": route, "pathParameters": path, "requestContext": {"http": {"method": route.split()[0]}, "authorizer": {"jwt": {"claims": {"sub": SUB}}}}}
    if body is not None: ev["body"] = json.dumps(body)
    o = invoke(DATA, ev); return o.get("statusCode"), json.loads(o.get("body") or "{}")
def get(sk):
    return (aws("dynamodb", "get-item", "--table-name", TABLE, "--key", json.dumps({"pk": {"S": f"{SUB}#user"}, "sk": {"S": sk}})) or {}).get("Item")

ids = [f"del-{uuid.uuid4().hex[:6]}" for _ in range(4)]
for i in ids: data("PUT /data/{col}/{id}", {"col": "user", "id": i}, {"data": {"note": "Fictional deletion test"}, "retentionDays": 1})
check("Four fictional sessions saved with 1-day retention", all(get(i) for i in ids))
# 1. Clinician deletes one session, then "delete all" (the app deletes each in turn)
s, b = data("DELETE /data/{col}/{id}", {"col": "user", "id": ids[0]})
check("Deleting one session removes it at once", s in (200, 204) and not get(ids[0]), f"{s} {b}")
# 2. Expiry: push two records' deletion date into the past (as if their day had passed)
past = int(time.time()) - 60
for i in ids[1:3]:
    aws("dynamodb", "update-item", "--table-name", TABLE, "--key", json.dumps({"pk": {"S": f"{SUB}#user"}, "sk": {"S": i}}),
        "--update-expression", "SET expiresAt = :p, cAt = :c", "--expression-attribute-values", json.dumps({":p": {"N": str(past)}, ":c": {"N": str(past - 86400)}}))
s, b = data("GET /data/{col}", {"col": "user"})
vis = {d["id"] for d in b.get("docs", [])}
check("Expired sessions are hidden from the clinician straight away", ids[1] not in vis and ids[2] not in vis and ids[3] in vis, vis)
# 3. Nightly purge (scheduled run) deletes expired records
o = invoke(PURGE, {"scheduled": True, "mode": "nightly"})
check("Nightly deletion run removes expired sessions", not get(ids[1]) and not get(ids[2]), o)
check("The unexpired session is untouched", bool(get(ids[3])))
check("The run reports what it deleted", o.get("recordsDeleted", 0) >= 2, {k: o.get(k) for k in ("recordsEligible", "recordsDeleted")})
# 4. Alerting: staging has no real back-up transcription key, so supplier clean-up cannot be proven and must raise the alert
time.sleep(8)
grp = aws("lambda", "get-function-configuration", "--function-name", PURGE)["LoggingConfig"]["LogGroup"]
ev = aws("logs", "filter-log-events", "--log-group-name", grp, "--start-time", str(int((time.time() - 300) * 1000)), "--filter-pattern", '"retentionAlert"')
check("A run that cannot prove clean-up raises the retention alert", any("cleanup_failed" in e["message"] for e in ev.get("events", [])))
# 5. Clean up
data("DELETE /data/{col}/{id}", {"col": "user", "id": ids[3]})
check("Clean-up removed the last fictional session", not get(ids[3]))
p = sum(o for _, o in res); print(f"\n{p}/{len(res)} passed")
json.dump([{"check": n, "pass": o} for n, o in res], open("/home/claude/audit/deletion-staging.json", "w"), indent=1)
