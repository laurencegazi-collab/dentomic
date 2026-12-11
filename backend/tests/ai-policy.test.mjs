import {test} from "node:test"; import assert from "node:assert/strict"; import {routeFeature} from "../lambda/shared/ai-policy.mjs";
test("free notes only, no paid routes",()=>{assert.equal(routeFeature("notes","free").modelKey,"WRITE"); assert.equal(routeFeature("letter","free"),null);});
test("premium letters and elite coach",()=>{assert.equal(routeFeature("letter","premium").modelKey,"DOCUMENT");assert.equal(routeFeature("coach","premium"),null);assert.equal(routeFeature("coach","elite").modelKey,"COACH");});
test("invalid feature and plan denied",()=>{assert.equal(routeFeature("__proto__","elite"),null);assert.equal(routeFeature("notes","__proto__"),null);});
test("Lens answer has room to finish (a 420-word consultation needed ~5,800 output tokens)",()=>{assert.ok(routeFeature("lens","elite").maxTokens>=12000);});
