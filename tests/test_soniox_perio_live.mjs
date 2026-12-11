// Perio voice charting needs confirmed words while recording, not at the end. The Soniox dictation passes
// each confirmed chunk, with its lowest token confidence, to onLiveFinal.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createSonioxDictation } from "../frontend/js/soniox-dictation.mjs";

test("confirmed Soniox words reach onLiveFinal as they arrive, with confidence", async () => {
  let emit, finish;
  const start = async ({ emit: e }) => { emit = e; return { done: new Promise((r) => { finish = r; }), finish: async () => finish({ text: "UR3 buccal 4 2 3", complete: true }), pause: () => true, resume: () => true, cancel() {} }; };
  const d = createSonioxDictation({ request: async () => ({}), start, uuid: () => "s1" });
  const live = [], finals = [];
  d.onLiveFinal((x) => live.push(x)); d.onFinal((x) => finals.push(x.text));
  await d.start();
  emit({ type: "final", text: "UR3 buccal ", tokens: [{ text: "UR3", confidence: 0.97 }, { text: " buccal ", confidence: 0.91 }] });
  emit({ type: "final", text: "4 2 3", tokens: [{ text: "4", confidence: 0.88 }, { text: " 2 3", confidence: 0.93 }] });
  assert.deepEqual(live.map((x) => x.text), ["UR3 buccal ", "4 2 3"]);
  assert.equal(live[0].confidence, 0.91);
  assert.equal(live[1].confidence, 0.88);
  await d.stop();
  assert.deepEqual(finals, ["UR3 buccal 4 2 3"], "the whole transcript still arrives once at the end");
});
