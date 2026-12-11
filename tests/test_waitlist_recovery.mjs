import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import { joinWaitlist, wireWaitlist } from '../operations/working/waitlist-recovery-2026-12-05/js/waitlist.mjs';

const apex = new URL('https://dentomic.co.uk/');

test('frontend submits only the normalised email and original source contract', async () => {
  const result = await joinWaitlist(' Fixture@Example.invalid ', apex, {
    fetcher: async (url, request) => {
      assert.equal(url, 'https://parp1j3mp5.execute-api.eu-west-2.amazonaws.com/');
      assert.equal(request.method, 'POST');
      assert.equal(request.credentials, 'omit');
      assert.deepEqual(JSON.parse(request.body), { email: 'fixture@example.invalid', source: 'dentomic.co.uk' });
      return {ok: true, json: async () => ({ok: true, already: true})};
    },
  });
  assert.equal(result, 'accepted');
});

test('bad inputs never reach the API and error responses do not claim success', async () => {
  let calls = 0;
  const rejectNetwork = async () => { calls++; throw new Error('Unexpected call'); };
  for (const value of ['invalid', 'bad@example', 'x'.repeat(256) + '@example.invalid']) {
    assert.equal(await joinWaitlist(value, apex, {fetcher: rejectNetwork}), 'invalid');
  }
  assert.equal(await joinWaitlist('fixture@example.invalid', new URL('https://app.dentomic.co.uk/'),
    {fetcher: rejectNetwork}), 'inactive');
  assert.equal(calls, 0);
  assert.equal(await joinWaitlist('fixture@example.invalid', apex, {
    fetcher: async () => ({status: 429, ok: false}),
  }), 'limited');
  assert.equal(await joinWaitlist('fixture@example.invalid', apex, {
    fetcher: async () => ({ok: true, json: async () => ({})}),
  }), 'failed');
});

test('unsupported origins leave the form disabled', async () => {
  const status = {};
  const button = {};
  let submit;
  const form = {querySelector: key => key.startsWith('button') ? button : key.startsWith('input') ? {} : status,
    addEventListener: (_, fn) => { submit = fn; }};
  wireWaitlist(form, new URL('https://app.dentomic.co.uk'));
  await submit({preventDefault() {}});
  assert.equal(button.disabled, true);
  assert.match(status.textContent, /marketing website/);
});

test('archived backend normalises duplicates and publishes exactly once with fictional adapters', async () => {
  const source = readFileSync(new URL('../operations/working/waitlist-recovery-2026-12-05/reference/original-waitlist-handler.mjs',
    import.meta.url), 'utf8').replace(/^import .*;\r?$/gm, '').replace('export const handler', 'const handler');
  const writes = new Map();
  const notifications = [];
  class Command { constructor(input) { this.input = input; } }
  const context = {
    process: {env: {TOPIC_ARN: 'fictional-topic'}}, PutItemCommand: Command, PublishCommand: Command,
    DynamoDBClient: class { async send({input}) {
      assert.equal(input.TableName, 'dentomic-waitlist');
      assert.equal(input.ConditionExpression, 'attribute_not_exists(email)');
      const key = input.Item.email.S;
      if (writes.has(key)) throw Object.assign(new Error(), {name: 'ConditionalCheckFailedException'});
      writes.set(key, input.Item);
    }},
    SNSClient: class { async send({input}) { notifications.push(input); }},
    console: {error: () => assert.fail('Unexpected error')},
  };
  const handler = vm.runInNewContext(source + '\nhandler', context);
  const request = email => handler({httpMethod: 'POST', body: JSON.stringify({email, source: 'dentomic.co.uk'})});
  assert.equal((await request('not an email')).statusCode, 400);
  assert.deepEqual(JSON.parse((await request(' Fixture@Example.invalid ')).body), {ok: true});
  assert.deepEqual(JSON.parse((await request('fixture@example.invalid')).body), {ok: true, already: true});
  assert.equal(writes.size, 1);
  assert.equal(notifications.length, 1);
  assert.match(notifications[0].Message, /fixture@example.invalid/);
});
