(function(){
  'use strict';
  const E=id=>document.getElementById(id), K=window.OrcaKeys, M=window.OrcaEditorModel, V=window.OrcaEditorView;
  let profile=null, source='',layer=0,slot=0,loading=0,composing=false,imeEndedAt=-Infinity;
  function msg(t='',bad=false){E('editorMessage').textContent=t;E('editorMessage').classList.toggle('error',bad)}
  function button(text,action){const b=document.createElement('button');b.type='button';b.textContent=text;b.addEventListener('click',action);return b}
  function line(el,t,cls=''){const p=document.createElement('p');p.className=cls;p.textContent=t;el.append(p)}
  function coord(index){return 'L'+Math.floor(index/56)+'・行'+(Math.floor(index%56/14)+1)+' 列'+(index%14+1)}
  function index(){return layer*56+slot}
  function dirty(){return !!profile?.diff().length}
  function activate(next,name,kind){
    if(dirty()&&!window.confirm('現在の変更を破棄して別の設定を開きますか？'))return false;
    profile=next;source=kind;layer=0;slot=0;E('sourceName').textContent='読込元：'+(kind==='device'?'実機の読み取り':name);
    E('hardwareNotice').hidden=false;
    E('keySearch').value='';E('keyCategory').value='-1';E('editWorkspace').hidden=false;E('diagnosticPanel').open=false;
    window.OrcaFlow?.activated(kind);render();updateLayout();msg();return true;
  }
  async function openFile(input,template){
    const file=input.files[0];input.value='';if(!file)return;
    const order=++loading,target=profile;
    try{
      if(file.size>2*1024*1024)throw Error('2 MB以下のLauncher JSONを選んでください。');
      const text=await file.text();if(order!==loading||target!==profile)return;
      if(template){if(!profile||source!=='device')return;profile.attachTemplate(text);window.OrcaFlow?.changed();render();msg('元の448値が一致しました。JSONを書き出せます。');}
      else activate(M.fromLauncher(text),file.name,'file');
    }catch(e){if(order===loading&&target===profile){
      const current=profile?E('sourceName').textContent+'。編集中の設定はそのままです。':'読込元：未選択。';
      msg((template?'ひな型':'設定')+'「'+file.name+'」を開けませんでした。'+current+' '+e.message,true);
    }}
  }
  E('openMap').addEventListener('click',()=>E('mapFile').click());
  E('mapFile').addEventListener('change',e=>openFile(e.currentTarget,false));
  E('chooseTemplate').addEventListener('click',()=>E('templateFile').click());
  E('templateFile').addEventListener('change',e=>openFile(e.currentTarget,true));
  window.OrcaEditUI=Object.freeze({importSnapshot(values){try{const next=M.fromDevice(values);++loading;if(activate(next,'実機の読み取り結果（この編集で実機は変わりません）','device'))E('editLayers').scrollIntoView({block:'center'})}catch(e){msg(e.message,true)}}});
  E('exportMap').addEventListener('click',()=>{
    if(!profile||!profile.canExport)return;
    try{const data=profile.exportText(),url=URL.createObjectURL(new Blob([data],{type:'application/json'}));
      const a=document.createElement('a');a.href=url;a.download='Orca-echo-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json';
      document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);msg('編集版のJSONを書き出しました。実機の設定は変更していません。');window.OrcaFlow?.exported();
    }catch(e){msg(e.message,true)}
  });
  function pick(v){if(!profile||!K.pickable(v)||!K.visible(slot))return;
    if(profile.change(index(),v)){window.OrcaFlow?.changed();render();msg(coord(index())+' を「'+K.describe(v)+'」に変更しました。')}
    if(sheet.open)closeDetail();else E('choices').querySelector('[data-value="'+v+'"]')?.focus({preventScroll:true});
  }
  for(const [id,fn] of [['undoMap','undo'],['redoMap','redo']])E(id).addEventListener('click',()=>{if(profile?.[fn]()){window.OrcaFlow?.changed();render();msg(fn==='undo'?'変更を1件取り消しました。':'変更を1件やり直しました。')}});
  function search(){const q=E('keySearch').value.trim(),cat=+E('keyCategory').value;
    return K.search(q,q?-1:cat)}
  function choices(){
    const host=E('choices');host.replaceChildren();if(!profile)return;
    for(const o of search()){const b=button(o.name,()=>pick(o.value));b.dataset.value=o.value;
      b.setAttribute('aria-pressed',String(profile.value(index())===o.value));
      if(o.short!==o.name&&o.short.startsWith('Ctrl+')){const s=document.createElement('small');s.textContent=o.short;b.append(s)}
      host.append(b)}
    if(!host.childElementCount)line(host,'候補がありません。別の言葉で検索してください。','note');
  }
  const searchInput=E('keySearch'),catSelect=E('keyCategory');
  ['すべて',...K.cats].forEach((s,i)=>catSelect.add(new Option(s,i-1)));
  searchInput.addEventListener('input',choices);catSelect.addEventListener('change',()=>{searchInput.value='';choices()});
  searchInput.addEventListener('compositionstart',()=>{composing=true});
  searchInput.addEventListener('compositionend',()=>{composing=false;imeEndedAt=performance.now();choices()});
  searchInput.addEventListener('keydown',e=>{
    if(e.key!=='Enter'||!profile||composing||e.isComposing||e.keyCode===229||performance.now()-imeEndedAt<100)return;
    if(search().length===1){e.preventDefault();pick(search()[0].value)}
  });
  const work=document.querySelector('.workspace'), choice=E('layoutChoice'), sheet=E('editSheet'), setting='orcaEcho.editor.layout.v1';
  try{choice.value=V.preference(localStorage.getItem(setting))}catch{/* Private or restricted storage; keep the in-page choice. */}
  function focusKey(){E('keyDiagram').querySelector('[data-slot="'+slot+'"]')?.focus({preventScroll:true})}
  function closeDetail(){
    if(sheet.open)sheet.close();
    E('inlineDetail').append(E('keyDetail'));focusKey();
  }
  function updateLayout(){
    if(!profile||!work.clientWidth)return;
    const next=V.layout(work.clientWidth,choice.value);
    work.dataset.detail=next.detail;work.dataset.hands=next.hands;
    E('layoutFallback').hidden=!next.fallback;
    E('mobileKey').hidden=next.detail!=='sheet';
    E('inlineDetail').hidden=next.detail==='sheet';
    if(next.detail!=='sheet'&&sheet.open)closeDetail();
  }
  new ResizeObserver(updateLayout).observe(work);
  choice.addEventListener('change',()=>{try{localStorage.setItem(setting,choice.value)}catch{}updateLayout()});
  E('mobileEdit').addEventListener('click',()=>{
    if(work.dataset.detail!=='sheet'||sheet.open)return;
    E('sheetContent').append(E('keyDetail'));sheet.showModal();
    E('closeSheet').focus({preventScroll:true});
  });
  E('closeSheet').addEventListener('click',closeDetail);
  sheet.addEventListener('cancel',e=>{e.preventDefault();closeDetail()});
  function select(s){slot=s;render();focusKey()}
  function render(){
    const changes=profile.diff(),n=changes.length;E('editCount').textContent='変更 '+n+' 件';E('diffCount').textContent='（'+n+'）';E('exportMap').disabled=!profile.canExport;
    E('chooseTemplate').hidden=source!=='device';E('chooseTemplate').textContent=profile.canExport?'ひな型を変更':'選ぶ';E('exportReason').textContent=V.exportHint(profile)+(n?'・実機未反映':'');E('undoMap').disabled=!profile.canUndo;E('redoMap').disabled=!profile.canRedo;
    const layers=E('editLayers');layers.replaceChildren();for(let i=0;i<8;i++){
      const b=button('L'+i,()=>{layer=i;render();E('editLayers').children[i].focus()});b.setAttribute('aria-pressed',String(i===layer));b.title='レイヤー '+i;layers.append(b)
    }
    for(let side=0;side<2;side++){
      const h=E(side?'rightHand':'leftHand');h.replaceChildren();
      for(let r=0;r<4;r++)for(let c=side*7;c<side*7+7;c++){
        const pos=r*14+c;
        if(!K.visible(pos)){const spacer=document.createElement('span');spacer.setAttribute('aria-hidden','true');h.append(spacer);continue}
        const idx=56*layer+pos,val=profile.value(idx),b=button(K.label(val),()=>select(pos));b.className='key';b.dataset.slot=pos;
        b.style.setProperty('--keyshift',((side?[1,2,1,0,1,2,3]:[3,2,1,0,1,2,1])[c%7]*1.8)+'px');
        const legend=K.legend(pos);if(legend){const mark=document.createElement('small');mark.className='physical-legend';mark.textContent=legend;b.prepend(mark)}
        b.classList.toggle('changed',val!==profile.original[idx]);b.setAttribute('aria-pressed',String(pos===slot));b.setAttribute('aria-label',coord(idx)+'：'+K.describe(val)+(legend?'、参考刻印 '+legend:''));b.title=coord(idx)+' / '+K.describe(val)+' '+K.hex(val);h.append(b);
      }
    }
    const idx=index(),v=profile.value(idx),info=E('keyInfo');info.replaceChildren();E('detailTitle').textContent=coord(idx);E('mobileCoord').textContent=coord(idx);E('mobileSummary').textContent=K.describe(v);
    const legend=K.legend(slot);const fnLegend=legend==='Fn1'||legend==='Fn2';
    if(legend)line(info,(fnLegend?'標準配置の参考刻印：':'物理刻印：')+legend);
    if(fnLegend)line(info,'写真の配置を参照。お使いの本体の刻印・単独押しの動作は未確認です。','note');
    line(info,'設定値：'+K.describe(v)+' · '+K.hex(v));
    if(legend&&!fnLegend)line(info,'確認時のL0割り当て：'+(legend==='あいう'?'LANG2':'LANG1')+'（上の設定値が編集中の値）','note');
    if(K.triName(v))line(info,'コード名：'+K.triName(v)+'（割り当てと物理刻印は別です）。','note');
    if(legend&&!fnLegend||v===0x90||v===0x91)line(info,'Windowsでの動作は、キーボード配列とIMEの設定によります。','note');
    if(!K.pickable(v))line(info,'この割り当てはそのまま保持できます。変更した場合は「取り消す」で戻せます。','note');
    E('reservedSlots').textContent=[6,7].map(s=>'列'+(s+1)+'：'+K.hex(profile.value(layer*56+s))).join(' ／ ');
    choices();const list=E('diffList');list.replaceChildren();
    if(!n)line(list,'変更はありません。','note');
    window.OrcaFlow?.sync();
    for(const e of changes){const li=document.createElement('li');li.textContent=coord(e.index)+'：'+K.label(e.before)+' → '+K.label(e.after);list.append(li)}
  }
  window.addEventListener('beforeunload',e=>{if(dirty()){e.preventDefault();e.returnValue=''}});
})();
