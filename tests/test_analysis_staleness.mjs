import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const app = readFileSync(new URL('../inputs/application/local-development/frontend/js/app.js', import.meta.url), 'utf8');
const invalidate = app.slice(app.indexOf('function markCritiqueStale('), app.indexOf('// Fluoride varnish product'));

test('changing the transcript cancels pending analysis without reopening its panel', () => {
  const controller = new AbortController();
  const listeners = new Map();
  const panel = { hidden: true };
  const location = { textContent: 'Fictional finding' };
  let badges = 0;
  const context = {
    critiqueAbort: controller,
    critiqueState: { loading: true, stale: false },
    critiqueBusyEdit: false,
    $: id => ({ critique: panel, dnAnalysisLocation: location, transcript: {
      addEventListener: (event, handler) => listeners.set(event, handler),
    } })[id],
    drawCritique: () => assert.fail('Closed panel should stay closed'),
    updateAnalyseBadge: () => { badges++; },
  };
  runInNewContext(invalidate, context);
  listeners.get('input')();
  assert.equal(controller.signal.aborted, true);
  assert.equal(context.critiqueAbort, null);
  assert.deepEqual(context.critiqueState, { loading: false, stale: true });
  assert.equal(location.textContent, '');
  assert.equal(badges, 1);
});
