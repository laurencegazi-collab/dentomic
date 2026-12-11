import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseTranscript} from '../lambda/shared/transcript.mjs';
test('timed words and punctuation',()=>assert.deepEqual(parseTranscript({results:[{type:'word',start_time:0,end_time:0.5,alternatives:[{content:'Well'}]},{type:'punctuation',start_time:0.5,end_time:0.5,attaches_to:'previous',alternatives:[{content:'.'}]}]}),{words:[{w:'Well',s:0,e:0.5},{w:'.',s:0.5,e:0.5,p:'attach'}],text:'Well.'}));
test('silence and malformed payload are distinct',()=>{assert.deepEqual(parseTranscript({results:[]}),{words:[],text:''});assert.throws(()=>parseTranscript({}));assert.throws(()=>parseTranscript({results:[{type:'word'}]}));});
