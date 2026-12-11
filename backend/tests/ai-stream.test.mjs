import assert from 'node:assert/strict';
import test from 'node:test';
import { consumeDraftStream } from '../lambda/shared/ai-stream.mjs';

const delta = { contentBlockDelta: { delta: { text: 'Fictional draft' } } };
const stop = { messageStop: { stopReason: 'end_turn' } };

test('a late provider fault invalidates a draft even after a normal stop event', async () => {
  const chunks = [];
  const result = await consumeDraftStream([delta, stop, { modelStreamErrorException: {} }], chunk => chunks.push(chunk));
  assert.deepEqual(result, { t: 'error', code: 'incomplete_output' });
  assert.deepEqual(chunks, [{ t: 'delta', text: 'Fictional draft' }]);
});

test('throttling and unavailability are explicit, with no alternate model result', async () => {
  for (const [event, code] of [[{ throttlingException: {} }, 'rate_limited'],
                               [{ serviceUnavailableException: {} }, 'model_unavailable']]) {
    assert.deepEqual(await consumeDraftStream([event], () => assert.fail('unexpected draft chunk')),
                     { t: 'error', code });
  }
});

test('only nonempty output with a successful stop can be completed', async () => {
  assert.equal((await consumeDraftStream([delta, stop], () => {})).t, 'done');
  for (const events of [[stop], [delta], [delta, { messageStop: { stopReason: 'max_tokens' } }]]) {
    assert.deepEqual(await consumeDraftStream(events, () => {}), { t: 'error', code: 'incomplete_output' });
  }
});
