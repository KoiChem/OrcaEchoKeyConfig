'use strict';
const t=require('node:test'),a=require('node:assert/strict'),c=require('../editor/catalog.js');
t('read-only special values are never assignment options',()=>{for(const n of [0x213,0x21e,0x227,0x7701,0x7702,0x7703,0x7c78,0x7c77,0xfabc])a(!c.pickable(n));a.match(c.label(0xfabc),/FABC/);a.match(c.label(0x7701),/1/);a.match(c.label(0x7c78),/Fn1/)});
t('single Ctrl presets, not arbitrary modifiers',()=>{a.equal(c.search('こぴー')[0].value,0x0106);a.equal(c.search('たぶ').some(o=>o.value===43),true);a.equal(c.search('カタカナ').some(o=>o.value===0x88),true);a.equal(c.options.filter(o=>o.value>=0x100&&o.value<0x200).length,14);a(!c.pickable(0x0317))});
t('physical layout is independent of layer codes',()=>{a.equal(Array.from({length:56},(_,i)=>c.visible(i)).filter(Boolean).length,49);a(!c.visible(6));a(!c.visible(7));a(c.visible(0));});
t('JP physical legends use the printed layout, never the imported code',()=>{a.equal(c.legend(45),'ABC');a.equal(c.legend(52),'あいう');a.equal(c.legend(0),undefined)});
