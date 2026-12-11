import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

for (const path of ['ai/index.mjs', 'transcribe/index.mjs', 'purge/index.mjs', 'purge/ownership-candidate.mjs']) {
  test(path + ' avoids logging record identifiers and clinical payloads', () => {
    const source = readFileSync(new URL('../lambda/' + path, import.meta.url), 'utf8');
    const logs = source.split('\n').filter((line) => /\bconsole\.(?:log|warn|error|info)\(/.test(line));
    assert.ok(logs.length > 0, 'unexpected removal of all diagnostic output');
    for (const log of logs) {
      assert.doesNotMatch(log, /\b(?:user|session|transcript|prompt|jobId)\s*:|claims\.sub|JSON\.stringify\(\s*(?:event|body)\s*\)/);
    }
  });
}
