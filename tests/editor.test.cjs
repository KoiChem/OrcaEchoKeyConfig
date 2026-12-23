'use strict';
const test=require('node:test'),a=require('node:assert/strict'),{fixture,checksum}=require('./editor-fixture.cjs');
const {parseLauncher,fromDevice,fromLauncher}=require('../editor/model.js');
const raw=()=>JSON.stringify(fixture(),null,2);
test('unedited roundtrip preserves source bytes, field order, unknown fields and all 448 slots',()=>{
 const txt=raw(),m=fromLauncher(txt);a.equal(m.exportText(),txt);a.equal(m.original.length,448);a(Object.isFrozen(m.original));a.equal(m.diff().length,0);
});
test('one key by coordinate only; undo, redo, no-op and branching',()=>{
 const s=raw(),m=fromLauncher(s);a.equal(m.value(0),41);a(m.change(0,43));a(!m.change(0,43));a.deepEqual(m.diff(),[{index:0,before:41,after:43}]);
 const j=JSON.parse(m.exportText());a.equal(j.keymap[0].at(-1).val,43);a.equal(j.MD5,checksum(j.keymap));a.deepEqual(j.knobs,fixture().knobs);
 a.equal(m.original[0],41);a.equal(m.original[55],0xfabc);a(m.undo());a(!m.undo());a.equal(m.exportText(),s);a(m.redo());a.equal(m.value(0),43);
 a(m.undo());m.change(1,43);a(!m.redo());a(!m.change(1,43));
});
test('raw unknown numbers, escaped strings, array order and formatting survive an edit',()=>{
 const s=raw().replace('"note": "fixture"', '"7": 900719925474099312345, "note": "\\u3042"'),m=fromLauncher(s);m.change(0,43);
 a.match(m.exportText(),/"7": 900719925474099312345, "note": "\\u3042"/);
});
test('original 448-slot device template match, not draft or entry array order',()=>{
 const s=raw(),o=fromLauncher(s),m=fromDevice(o.original);m.change(0,43);a.throws(()=>m.exportText());a.throws(()=>m.attachTemplate(o.changedTemplate||'{}'));
 const other=fromLauncher(s);other.change(0,43);a.throws(()=>m.attachTemplate(other.exportText()));m.attachTemplate(s);a.equal(m.diff().length,1);
 a.equal(parseLauncher(m.exportText()).values[0],43);const stale=fixture();stale.keymap[7][0].val=0xfabc;stale.MD5=checksum(stale.keymap);a.throws(()=>m.attachTemplate(JSON.stringify(stale)));
 a.equal(parseLauncher(m.exportText()).values[0],43);
});
for(const [name,mut] of Object.entries({
 duplicate:p=>{p.keymap[0][1]={...p.keymap[0][0]}},missing:p=>p.keymap[7].pop(),hole:p=>p.keymap.pop(),row:p=>p.keymap[0][0].row=-1,
 col:p=>p.keymap[2][3].col=14,string:p=>p.keymap[2][3].val='43',huge:p=>p.keymap[0][0].val=65536,fraction:p=>p.keymap[0][0].val=1.2,
 badId:p=>p.id=0,version:p=>p.version='2.0.0'
}))test('reject '+name,()=>{const p=fixture();mut(p);p.MD5=checksum(p.keymap);a.throws(()=>fromLauncher(JSON.stringify(p)));});
test('mismatched digest and duplicate object member rejected; malformed raw device arrays rejected',()=>{
 const p=fixture();p.MD5='0'.repeat(32);a.throws(()=>parseLauncher(JSON.stringify(p)));a.throws(()=>parseLauncher(raw().replace('"note":','"note":"unexpected","note":')));
 for(const v of [Array(448),Array(447).fill(0),Array(448).fill(-1)])a.throws(()=>fromDevice(v));
});
test('off-key positions are never editable; unknown imported codes cannot be invented',()=>{
 const m=fromLauncher(raw());for(const i of [6,7,20,21,48,49,50,7*56+6])a.throws(()=>m.change(i,43));
 for(const value of [0xfabc,0x0317,0x7701,0x7c77])a.throws(()=>m.change(0,value));a.equal(m.diff().length,0);
});
