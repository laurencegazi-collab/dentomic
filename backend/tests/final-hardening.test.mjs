import {test} from 'node:test';
import assert from 'node:assert/strict';
import {classify} from '../lambda/shared/retention.mjs';
test('reserved IDs do not exempt arbitrary clinical fields',()=>{
 assert.equal(classify('user','settings',{type:'settings',draft:'fictional'}).exempt,false);
 assert.equal(classify('user','rating#x',{rating:5,extra:{text:'fictional'}}).exempt,false);
 assert.equal(classify('user','ordinary',{type:'rating'}).exempt,false);
 assert.equal(classify('user','rating#x',{rating:5}).exempt,true);
});
test('actual frontend settings and rating shape remain eligible',()=>{
 assert.equal(classify('user','settings',{type:'settings',retentionDays:7,keepWords:['molar'],betaSOP:false,profile:{name:'Clinician',plan:'premium'},myTemplates:[],myConsent:[],style:{rules:[],paused:false}}).exempt,true);
 assert.equal(classify('user','r1796160671831',{type:'rating',at:'2026-12-01T21:00:00Z',dow:1,hour:21,tpl:'exam_recall',total:80,dictation:false,scores:{rapport:12},themes:[]}).exempt,true);
 assert.equal(classify('user','settings',{type:'settings',profile:{transcript:'fictional'}}).exempt,false);
});
