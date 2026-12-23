'use strict';
const {createHash}=require('node:crypto');
const checksum=map=>createHash('md5').update(JSON.stringify(map),'utf8').digest('hex');
function fixture(){
  // Synthetic data, intentionally reverse the usual order; no private profile.
  const keymap=Array.from({length:8},(_,l)=>Array.from({length:56},(_,n)=>{
    const v=55-n;return {col:v%14,marker:'保存🌱',val:l?1:v===0?41:v===55?0xfabc:4+v%26,row:Math.floor(v/14)};
  }));
  return {id:875824269,keymap,version:'1.0.0',knobs:[{untouched:true}],knob:[{left:'KC_UP'}],note:'fixture',MD5:checksum(keymap)};
}
module.exports={fixture,checksum};
if(require.main===module)process.stdout.write(JSON.stringify(fixture(),null,2));
