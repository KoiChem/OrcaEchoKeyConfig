'use strict';
const test=require('node:test'),a=require('node:assert/strict'),{phase,recovery}=require('../editor/flow-state');
test('initial, connected, running and ready are distinct phases',()=>{a.equal(phase({}),'start');a.equal(phase({connected:true}),'connected');a.equal(phase({operation:'diag'}),'reading');a.equal(phase({ready:true}),'ready')});
test('failed device cannot become ready from stale snapshot',()=>{a.equal(phase({dead:true,ready:true}),'failed')});
test('file editing and successful export need no hardware',()=>{a.equal(phase({mode:'edit',profile:true}),'editing');a.equal(phase({mode:'edit',profile:true,saved:true}),'exported')});
test('live branch distinct from edit; switching entry does not erase draft',()=>{a.equal(phase({mode:'live',ready:true,profile:true}),'live');a.equal(phase({mode:'device',profile:true}),'start')});
test('failure diagnosis is limited to proven receiver + timed out body step',()=>{a.match(recovery({step:'proto',timeout:true,receiver:true}),/電源を入れ直/);for(const arg of [{step:'proto',timeout:false,receiver:true},{step:'b1',timeout:true,receiver:false},{step:'fw',timeout:true,receiver:true}])a.doesNotMatch(recovery(arg),/本体から応答がありません/)});
