'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const {layout,preference,exportHint}=require('../editor/view.js');
test('wide work area reserves a right inspector without crowding the hands',()=>a.deepEqual(layout(1300,'auto'),{hands:'row',detail:'side',fallback:false}));
test('portrait PC keeps the hands together and moves detail below',()=>a.deepEqual(layout(827,'auto'),{hands:'row',detail:'below',fallback:false}));
test('mobile keeps seven columns and uses a sheet',()=>a.deepEqual(layout(388,'auto'),{hands:'stack',detail:'sheet',fallback:false}));
test('row needs 14 keys at 44px, 12 gaps at 4px, and one 14px middle gap',()=>{
  a.equal(layout(677.9,'row').fallback,true);a.equal(layout(678,'row').hands,'row');a.equal(layout(678,'row').fallback,false);
});
test('manual stack never flips back to row at wide sizes',()=>a.equal(layout(1400,'stack').hands,'stack'));
test('bad or absent saved choice defaults to automatic',()=>{for(const x of [null,undefined,'',{},'side'])a.equal(preference(x),'auto');for(const x of ['auto','row','stack'])a.equal(preference(x),x)});
test('file source ready even without edits; hardware source requires matching template',()=>{
  a.match(exportHint(null),/設定を開/);a.match(exportHint({canExport:false}),/ひな型が必要/);a.match(exportHint({canExport:true}),/書き出し可能/);
});
