import test from 'node:test';
import assert from 'node:assert/strict';
import { createSessionWriteFence } from '../inputs/application/blocker-verification-2026-12-04/frontend/session-write-fence.mjs';

test('deletion aborts late work and blocks the old identity after confirmed clearing', () => {
  const gate = createSessionWriteFence('fictional-A');
  const old = gate.begin();
  const ticket = gate.beginDeletion();
  assert.equal(old.signal.aborted, true);
  assert.equal(gate.select('fictional-B'), false);
  assert.equal(gate.begin(), null);
  assert.equal(old.commit(() => assert.fail('stale write')), false);
  let cache = 'fictional';
  assert.equal(gate.finishDeletion(ticket, {
    confirmed: true, clear: () => { cache = null; }, confirmLocalClear: () => cache === null,
  }), true);
  assert.equal(gate.select('fictional-A'), false);
  assert.equal(gate.select('fictional-B'), true);
  assert.equal(gate.begin().session, 'fictional-B');
});

test('failed deletion preserves the visible session and never revives old work', () => {
  const gate = createSessionWriteFence('fictional-A');
  const old = gate.begin();
  const ticket = gate.beginDeletion();
  assert.equal(gate.finishDeletion(ticket, { confirmed: false, clear: () => assert.fail() }), false);
  assert.equal(gate.begin().session, 'fictional-A');
  assert.equal(old.commit(() => assert.fail()), false);
});

test('switching and partial clearing fail closed', () => {
  const gate = createSessionWriteFence('fictional-A');
  const old = gate.begin();
  assert.equal(gate.select('fictional-B'), true);
  assert.equal(old.commit(() => assert.fail()), false);
  const ticket = gate.beginDeletion();
  assert.equal(gate.finishDeletion(ticket, { confirmed: true, clear() {}, confirmLocalClear: () => false }), false);
  assert.equal(gate.begin(), null);
  assert.equal(gate.select('fictional-C'), false);
  assert.equal(gate.finishDeletion(ticket, { confirmed: true, clear() {}, confirmLocalClear: () => true }), true);
});
