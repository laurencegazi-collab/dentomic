import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source=readFileSync(new URL('../inputs/application/local-development/frontend/js/perio.js',import.meta.url),'utf8');
const start=source.indexOf('  window.perioConnectionLost=');
const end=source.indexOf('  window.perioVoiceTest',start);
assert.ok(start>=0&&end>start);

function liveChart() {
  const chartWrites=[], uiMessages=[];
  const state={
    window:{},liveOn:true,workspaceDeleting:false,precisionHold:false,
    namedPending:{vals:[3,5]},correctionKey:'prior-site',correctionPending:true,
    recLive:()=>true,precisionTokens:text=>text.split(/\s+/),
    isPotentialNumWord:word=>/^(?:[0-9]+|three|five|four)$/.test(word),
    $:()=>({textContent:''}),liveUI(){},
    setStatus:(_,message)=>uiMessages.push(message),
    applySpeech:(text,strict)=>chartWrites.push({text,strict}),
  };
  const context=vm.createContext(state);
  vm.runInContext('function precisionMessage(text, hold) { precisionHold=hold; uiMessages.push(text); }',context);
  state.uiMessages=uiMessages;
  vm.runInContext(source.slice(start,end),context);
  return {state,chartWrites,uiMessages};
}

test('a low-confidence fragment clears the partial named correction and holds later unnamed depths',()=>{
  const {state,chartWrites}=liveChart();
  state.window.perioLive('four',0.64);
  assert.equal(state.namedPending,null);
  assert.equal(state.correctionKey,null);
  assert.equal(state.correctionPending,false);
  assert.equal(state.precisionHold,true);
  state.window.perioLive('three five four',0.98);
  assert.deepEqual(chartWrites,[]);
  state.window.perioLive('UR7 buccal three five four',0.98);
  assert.deepEqual(chartWrites,[{text:'UR7 buccal three five four',strict:true}]);
});

test('disconnect and session deletion fence delayed high-confidence chart input',()=>{
  const {state,chartWrites,uiMessages}=liveChart();
  state.window.perioConnectionLost();
  state.window.perioLive('UR7 buccal three five four',0.99);
  assert.equal(state.liveOn,false);
  assert.match(uiMessages.join(' '),/no delayed words/i);
  state.liveOn=true;
  state.workspaceDeleting=true;
  state.window.perioLive('UR7 buccal three five four',0.99);
  assert.deepEqual(chartWrites,[]);
});
