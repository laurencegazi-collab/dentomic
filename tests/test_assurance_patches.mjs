import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import vm from 'node:vm';

const root = resolve('inputs/application/assurance-patches-2026-12-04');
const perio = readFileSync(resolve(root, 'frontend/js/perio.js'), 'utf8');
const purge = readFileSync(resolve(root, 'backend/lambda/purge/index.mjs'), 'utf8');

test('periodontal speech path keeps user interaction without diagnostic sinks', () => {
  assert.doesNotMatch(perio, /perioDebug|perioLog|console\.(log|warn|debug|info|error)\s*\(/);
  assert.match(perio, /window\.perioLive = \(text,confidence\)/);
  assert.match(perio, /applySpeech\(text,true\)/);
  assert.match(perio, /!liveOn \|\| !text \|\| !recLive\(\) \|\| workspaceDeleting/);
});

test('the stale sweep counts fictional candidates without any delete or queue call', async () => {
  const start = purge.indexOf('    function countUnverifiedStaleJobs');
  const end = purge.indexOf('    // One line that says plainly', start);
  assert.ok(start >= 0 && end > start);
  const segment = purge.slice(start, end);
  assert.doesNotMatch(segment, /deleteJob|queueSupplierCleanup|fetch|\.send\(/);
  const c = {};
  const warnings = [];
  const context = vm.createContext({
    c,
    SM_BASE: 'fixture',
    SECRET_ID: 'fictional',
    SM_JOB_MAX_AGE_MINUTES: 60,
    Date: class extends Date { static now() { return Date.parse('2026-12-04T12:00:00Z'); } },
    jobList: async () => ({ complete: false, jobs: [
      { id: 'fictional-stale', created_at: '2026-12-04T09:00:00Z' },
      { id: 'fictional-boundary', created_at: '2026-12-04T11:00:00Z' },
      { id: 'fictional-recent', created_at: '2026-12-04T11:55:00Z' },
      { id: 'fictional-invalid', created_at: 'invalid' },
    ] }),
    console: { warn: event => warnings.push(JSON.parse(event)), error: () => assert.fail('Unexpected warning branch') },
  });
  await vm.runInContext(`(async () => { ${segment} })()`, context, { timeout: 1000 });
  assert.equal(c.smJobsStaleUnverified, 2);
  assert.deepEqual(warnings, [{ stage: 'sm-stale-review', listComplete: false, unverifiedCount: 2 }]);
  assert.match(purge, /supplierCleanupComplete = [^\r\n]+c\.smJobsStaleUnverified === 0/);
  assert.match(purge.slice(0, start), /deleteJobWithRetry\(/);
});
