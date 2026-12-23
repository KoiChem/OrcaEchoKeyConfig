/* Local-only keymap edit model. The Launcher digest is an interchange checksum, not authentication. */
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./vendor/md5.js'),require('./catalog.js'));
  else root.OrcaEditorModel=factory(root.orcaLauncherDigest,root.OrcaKeys);
})(globalThis,function(md5,keys){
  'use strict';
  const count=448, safe=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max;
  function fail(message){throw Error(message)}
  // Read raw source spans as well as parsed values. Only changed val tokens and MD5 are
  // replaced on export: untouched extension fields, numeric spelling and field order survive.
  function locate(text){
    let i=0;const slots=new Map();let hash;
    function blank(){while(i<text.length&&/\s/.test(text[i]))i++}
    function string(){const start=i++;while(i<text.length){const c=text[i++];if(c==='"')break;if(c==='\\')i++}return JSON.parse(text.slice(start,i))}
    function walk(path){
      if(path.length>80)fail('JSONの入れ子が深すぎます。');blank();const start=i,c=text[i];
      if(c==='{'){i++;blank();const seen=new Set();
        while(text[i]!=='}'){const k=string();if(seen.has(k))fail('同じフィールド名が重複しています。');seen.add(k);blank();i++;walk([...path,k]);blank();if(text[i]===','){i++;blank()}else break}i++;
      }else if(c==='['){i++;blank();let n=0;while(text[i]!==']'){walk([...path,n++]);blank();if(text[i]===','){i++;blank()}else break}i++;
      }else if(c==='"')string();else while(i<text.length&&!/[\s,}\]]/.test(text[i]))i++;
      if(path.length===1&&path[0]==='MD5')hash=[start,i];
      if(path.length===4&&path[0]==='keymap'&&path[3]==='val')slots.set(path[1]+':'+path[2],[start,i]);
    }
    walk([]);return {slots,hash};
  }
  function parseLauncher(text){
    if(typeof text!=='string'||text.length>2*1024*1024)fail('2 MB以下のLauncher JSONを選んでください。');
    const raw=text.charCodeAt(0)===0xfeff?text.slice(1):text,prefix=text.slice(0,text.length-raw.length);
    let data;try{data=JSON.parse(raw)}catch(_){fail('JSONを読み取れません。元のファイルを確認してください。')}
    if(!data||data.id!==875824269||data.version!=='1.0.0')fail('Orca echo JP（形式1.0.0）のLauncher JSONを選んでください。');
    if(!Array.isArray(data.keymap)||data.keymap.length!==8)fail('L0〜L7の8層が必要です。');
    const {slots,hash}=locate(raw), values=new Array(count),ranges=new Array(count);
    data.keymap.forEach((layer,l)=>{
      if(!Array.isArray(layer)||layer.length!==56)fail('L'+l+'には56座標が必要です。');
      layer.forEach((p,n)=>{
        if(!p||!safe(p.row,3)||!safe(p.col,13)||!safe(p.val,65535))fail('L'+l+'：座標または設定値が範囲外です。');
        const i=l*56+p.row*14+p.col;if(values[i]!==undefined)fail('L'+l+'：同じ座標が重複しています。');
        values[i]=p.val;ranges[i]=slots.get(l+':'+n);
      });
    });
    if(typeof data.MD5!=='string'||!/^[a-f\d]{32}$/i.test(data.MD5)||data.MD5.toLowerCase()!==md5(JSON.stringify(data.keymap)))fail('ファイルのチェックサムが一致しません。Launcherから書き出し直してください。');
    return {values:Object.freeze(values),render(draft){
      const edits=[];for(let i=0;i<count;i++)if(values[i]!==draft[i])edits.push([...ranges[i],String(draft[i])]);
      if(!edits.length)return text;
      let out=replace(raw,edits);let digest=md5(JSON.stringify(JSON.parse(out).keymap));
      if(data.MD5.toUpperCase()===data.MD5)digest=digest.toUpperCase();
      edits.push([...hash,JSON.stringify(digest)]);return prefix+replace(raw,edits);
    }};
  }
  function replace(raw,edits){let at=raw.length;const parts=[];
    for(const [a,b,s] of edits.sort((x,y)=>y[0]-x[0])){parts.push(raw.slice(b,at),s);at=a}
    parts.push(raw.slice(0,at));return parts.reverse().join('');
  }
  class Profile{
    #draft;#template;#undo=[];#redo=[];
    constructor(values,template=null){
      if(!Array.isArray(values)||values.length!==count||!Array.from(values).every(v=>safe(v,65535)))fail('実機の全448値を取得できていません。');
      Object.defineProperty(this,'original',{value:Object.freeze([...values]),writable:false});
      this.#draft=[...values];this.#template=template;
    }
    value(i){return this.#draft[i]}
    get canUndo(){return !!this.#undo.length}get canRedo(){return !!this.#redo.length}get canExport(){return !!this.#template}
    change(i,after){if(!safe(i,447)||!safe(after,65535))fail('編集値が範囲外です。');
      const before=this.value(i);if(before===after)return false;
      if(!keys.visible(i%56)||!keys.pickable(after))fail('この位置または割り当ては新規設定できません。');
      this.#undo.push({i,before,after});this.#draft[i]=after;this.#redo=[];return true;
    }
    undo(){const e=this.#undo.pop();if(!e)return false;this.#draft[e.i]=e.before;this.#redo.push(e);return true}
    redo(){const e=this.#redo.pop();if(!e)return false;this.#draft[e.i]=e.after;this.#undo.push(e);return true}
    diff(){const out=[];this.#draft.forEach((after,index)=>{const before=this.original[index];if(before!==after)out.push({index,before,after})});return out}
    attachTemplate(text){const t=parseLauncher(text);if(!t.values.every((v,i)=>v===this.original[i]))fail('ひな型が実機の元の448値と一致しません。編集内容は残っています。');this.#template=t}
    exportText(){if(!this.#template)fail('元の実機設定と一致するひな型を選んでください。');return this.#template.render(this.#draft)}
  }
  return {parseLauncher,fromLauncher(text){const t=parseLauncher(text);return new Profile(t.values,t)},fromDevice:v=>new Profile(v)};
});
