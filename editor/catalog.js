(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.OrcaKeys=api})(globalThis,()=>{
  'use strict';
  const cats=['文字・数字','記号・JIS・IME','移動・編集','修飾・ショートカット','レイヤー','マウス・メディア'];
  const options=[],known=new Map();
  const add=(cat,value,name,aliases='',short=name)=>{const o=Object.freeze({cat,value,name,aliases,short});if(known.has(value))throw Error('duplicate code');known.set(value,o);options.push(o)};
  for(let i=0;i<26;i++)add(0,4+i,String.fromCharCode(65+i));
  [...'1234567890'].forEach((x,i)=>add(0,0x1e+i,x));
  [[0x2d,'−','マイナス ハイフン'],[0x2e,'^','キャレット'],[0x2f,'@','アットマーク'],[0x30,'[','左角括弧'],[0x32,']','右角括弧'],
   [0x33,';','セミコロン'],[0x34,':','コロン'],[0x36,',','コンマ 読点'],[0x37,'.','ピリオド 句点'],[0x38,'/','スラッシュ'],
   [0x87,'ろ','JIS International1'],[0x88,'カタカナ・ひらがな','かな かたかな JIS International2'],[0x89,'￥','円記号 バックスラッシュ JIS International3'],
   [0x8a,'変換','へんかん JIS International4'],[0x8b,'無変換','むへんかん JIS International5'],[0x90,'LANG1','ABC 言語1'],[0x91,'LANG2','あいう 言語2']].forEach(x=>add(1,...x));
  [[40,'Enter','改行 確定 えんたー'],[41,'Esc','エスケープ 取り消し'],[42,'Backspace','戻す ばっくすぺーす'],[43,'Tab','たぶ タブ Tabキー'],
   [44,'Space','空白 すぺーす'],[73,'Insert','挿入'],[74,'Home','先頭'],[75,'Page Up','ページ上'],[76,'Delete','削除'],[77,'End','末尾'],[78,'Page Down','ページ下'],
   [79,'→','右 みぎ'],[80,'←','左 ひだり'],[81,'↓','下 した'],[82,'↑','上 うえ']].forEach(x=>add(2,...x));
  for(let i=0;i<12;i++)add(2,0x3a+i,'F'+(i+1),'ファンクション');
  ['左Ctrl','左Shift','左Alt','左Win','右Ctrl','右Shift','右Alt','右Win'].forEach((s,i)=>add(3,0xe0+i,s,'修飾'));
  [['C','コピー'],['V','貼り付け'],['X','切り取り'],['Z','元に戻す'],['Y','やり直し'],['A','全て選択'],['S','保存'],['F','検索'],
   ['W','タブを閉じる'],['T','新しいタブ'],['P','印刷'],['B','太字'],['I','斜体'],['U','下線']].forEach(([s,label])=>add(3,0x100+4+s.charCodeAt(0)-65,label,'Ctrl+'+s,'Ctrl+'+s));
  add(4,1,'透過（TRNS）','下位レイヤーを使用','▽');add(4,0,'無効（NO）','動作なし','なし');
  // Mouse/media codes are from the Keychron mapping table, not USB consumer usage IDs.
  [[0xd1,'左クリック','マウス ボタン1'],[0xd2,'右クリック','マウス ボタン2'],[0xd3,'中クリック','ホイール マウス ボタン3'],[0xa8,'消音','ミュート'],[0xa9,'音量を上げる','音量＋'],[0xaa,'音量を下げる','音量−']].forEach(x=>add(5,...x));
  const readonly=new Map([[0x7c78,'Upper'],[0x7c77,'Lower'],[0x7701,'マクロ1'],[0x7702,'マクロ2'],[0x7703,'マクロ3']]);
  [...'1234567890'].forEach((s,i)=>readonly.set(0x21e+i,'Shift+'+s));
  function hex(v){return '0x'+v.toString(16).toUpperCase().padStart(4,'0')}
  const label=v=>known.get(v)?.short||readonly.get(v)||hex(v);
  const normalize=s=>s.normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g,k=>String.fromCharCode(k.charCodeAt(0)-96)).trim();
  function search(text,cat=-1){const q=normalize(text);return options.filter(o=>(cat<0||o.cat===cat)&&(!q||normalize(o.name+' '+o.aliases+' '+o.short+' '+hex(o.value)).includes(q)))}
  const hidden=new Set([6,7,20,21,48,49,50]); // five non-keys and two accessory positions, retained, never edited
  const physical=new Map([[3*14+3,'ABC'],[3*14+10,'あいう'],[2*14+6,'Fn2'],[3*14+4,'Fn1']]);
  return {cats,triName:v=>v===0x7c77?'QK_TRI_LAYER_LOWER':v===0x7c78?'QK_TRI_LAYER_UPPER':null,legend:i=>physical.get(i),options:Object.freeze(options),label,hex,visible:i=>Number.isInteger(i)&&i>=0&&i<56&&!hidden.has(i),search,pickable:v=>known.has(v),describe:v=>known.get(v)?.name||readonly.get(v)||'未知のコード（保持）'};
});
