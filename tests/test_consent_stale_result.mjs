import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const app = readFileSync(new URL('../inputs/application/local-development/frontend/js/consent.js', import.meta.url), 'utf8');
const start = app.indexOf('  async function personalise(quiet)');
const end = app.indexOf('  function build(msgNone)', start);

for (const changed of ['note', 'transcript', 'forms', 'session', 'aborted']) {
  test(`personalised consent ignores an in-flight result after ${changed} changes`, async () => {
    let body = 'Fictional original treatment discussion';
    const transcript = {value: 'Fictional original transcript'};
    const context = {
      AbortController, note: {id: 'fixture-A'}, items: [{uid: 'one', treatment: 'Fictional option A'}],
      persBusy: false, persAbort: null, sample: true, window: {}, checkConsentSource: () => true,
      $: () => transcript, noteBody: () => body, renderDocs() {}, setStatus() {}, spin: value => value,
      redact: text => ({text}), normQ: text => text, buildPrompt() {}, useModel() {},
      askJSON: async () => {
        if (changed === 'note') body = 'Fictional current treatment discussion';
        if (changed === 'transcript') transcript.value = 'Fictional current transcript';
        if (changed === 'forms') context.items[0].treatment = 'Fictional clinician edit';
        if (changed === 'session') context.note = {id: 'fixture-B'};
        if (changed === 'aborted') context.persAbort.abort();
        return {forms: [{uid: 'one', treatment: 'Outdated model result'}]};
      },
      saveItems: () => assert.fail('Stale or aborted output must never save'),
    };
    const personalise = vm.runInNewContext(app.slice(start, end) + '\npersonalise', context);
    assert.equal(await personalise(), false);
    assert.notEqual(context.items[0].treatment, 'Outdated model result');
  });
}
