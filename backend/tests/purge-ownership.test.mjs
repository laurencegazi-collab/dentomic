import test from 'node:test';
import assert from 'node:assert/strict';
import { makeHandler } from '../lambda/purge/ownership-candidate.mjs';
import { smSessionKey } from '../lambda/shared/audio.mjs';
import { makeS3, makeDdb, env, installSpeechmatics, HOUR } from './helpers.mjs';

const session = 'aaaaaaaaaaaa1';
const staleJob = (id, reference) => ({
  id, created_at: new Date(Date.now() - 5 * HOUR).toISOString(), config: { tracking: { reference } },
});

for (const event of [{}, { mode: 'supplier' }]) {
  test(`age alone cannot trigger supplier deletion (${event.mode ?? 'nightly'})`, async () => {
    const sm = installSpeechmatics({ jobs: [staleJob('fictional-unlinked', `u1/${session}`)] });
    try {
      const counts = await makeHandler({ db: makeDdb([]), s3: makeS3([]), env: env() })(event);
      assert.equal(sm.calls.deletes.length, 0);
      assert.equal(counts.smJobsStaleUnverified, 1);
      assert.equal(counts.supplierCleanupComplete, false);
    } finally {
      sm.restore();
    }
  });
}

test('a persisted cleanup marker authorises only the matching supplier job', async () => {
  const sm = installSpeechmatics({
    jobs: [staleJob('fictional-owned', `u1/${session}`), staleJob('fictional-other', `u2/${session}`)],
  });
  try {
    const key = smSessionKey('u1', session);
    const s3 = makeS3([{ Key: key, Body: JSON.stringify({ sub: 'u1', sessionId: session }) }]);
    const counts = await makeHandler({ db: makeDdb([]), s3, env: env() })({ mode: 'supplier' });
    assert.deepEqual(sm.calls.deletes, ['fictional-owned']);
    assert.equal(counts.smPendingSessionsCleared, 1);
    assert.equal(s3.store.has(key), false);
    assert.equal(counts.supplierCleanupComplete, false);
  } finally {
    sm.restore();
  }
});
