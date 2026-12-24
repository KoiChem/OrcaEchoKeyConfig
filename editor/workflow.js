// One guide, two sources. Device state is always read from the guarded session.
(()=>{
  'use strict';
  const E=id=>document.getElementById(id), show=(id,yes)=>{E(id).hidden=!yes};
  const steps=[['SOURCE','設定の入口'],['READ','本体の読み取り'],['DESK','編集'],['EXPORT','書き出し']];
  const labels={b1:'レシーバーを確認',b2:'接続先を確認',b3:'レシーバーの版を確認',proto:'本体の応答を確認',fw:'本体の版を確認',layers:'レイヤー数を確認',spot:'代表キーを確認',keymap:'全448位置を読み取り',layer:'現在のレイヤーを確認',matrix:'本体の状態を確認'};
  let mode='device',sourceKind='',profile=false,saved=false,revision=0,launching=false,launchNote='',retrying=false;
  function state(){return {mode,profile,saved,changing:changing||retrying,dead:!!session?.dead,connected:!!session?.allowed&&!session.dead,
    ready:!!session?.diagnosed&&!session.dead,operation:busy?.kind}}
  function sync(){
    const s=state(),v=OrcaFlowState.phase(s),edit=v==='editing'||v==='exported',p=E('flowPrimary'),n=E('flowStatus'),box=E('flow'),ok=Object.values(result.steps).filter(x=>x.ok).length;
    const failure=session?.failure||{},reason=session?.stopReason||'',receiver=['b1','b2','b3'].every(k=>result.steps[k]?.ok);
    const info=E('connectNote').textContent,hasHid=!!navigator.hid;
    const guide={
      start:[0,'どこから始めますか？',info||(!hasHid?'実機接続はPC版Chrome・Edgeで。JSONはここで開けます。':''),'実機を接続'],
      choosing:[0,'接続を準備しています','機器の選択が終わるまでお待ちください。','接続中…'],
      connected:[1,'レシーバーを接続しました','本体とキー配列はまだ読み取っていません。','本体を確認して読み取る'],
      reading:[1,'本体を読み取り中', (labels[busy?.step]||'準備中')+' · '+Math.min(11,1+ok)+' / 11 完了','読み取り中…'],
      failed:[1,'読み取りを続けられません',OrcaFlowState.recovery({...failure,receiver})+(reason?'（'+reason+'）':''),'再接続して再診断'],
      ready:[2,'キー配列を読み取りました','8レイヤー · 448位置','配列を編集'],
      live:[2,'実機のライブ表示',smallState==='MAIN'?'実機の入力だけを表示します。':'小窓で実機を表示中', ''],
      editing:[2,'キー配列を編集','変更はこの画面の下書きです。',''],
      exported:[3,'次は公式Launcherで取り込み', launchNote||'書き出したJSONをLauncherで選んでください。まだ実機には反映されていません。','']
    }[v];
    const [idx,title,status,action]=guide;
    box.dataset.phase=v;
    const offline=edit&&sourceKind==='file',liveView=v==='live';
    const names=['入口',offline?'接続不要':'読み取り',liveView?'ライブ':v==='ready'?'使い方':'編集','書き出し'];
    [...box.querySelectorAll('.trail li')].forEach((li,i)=>{
      const skip=i===1&&offline;li.textContent=names[i];li.hidden=liveView&&i===3;
      li.toggleAttribute('data-skip',skip);li.toggleAttribute('data-done',i<idx&&!skip);
      if(i===idx)li.setAttribute('aria-current','step');else li.removeAttribute('aria-current');
    });
    E('flowStep').textContent=liveView?'LIVE':steps[idx][0];E('flowTitle').textContent=title;if(n.textContent!==status)n.textContent=status;
    const watching=busy?.kind==='live';
    E('contextState').toggleAttribute('data-live',watching);
    E('contextState').textContent=s.dead?'通信停止':watching?(busy.stopping?'実機LIVE停止中…':'● 実機LIVE中'):s.ready?'本体を確認済み':s.connected?'レシーバー接続済み':'未接続';
    E('openMap').classList.toggle('primary',!hasHid&&v==='start');p.classList.toggle('primary',hasHid);
    E('exportMap').classList.toggle('primary',v==='editing'&&!E('exportMap').disabled);E('chooseTemplate').classList.toggle('primary',v==='editing'&&E('exportMap').disabled);
    p.textContent=action;show('flowPrimary',!!action);p.disabled=!hasHid||v==='choosing'||v==='reading'||launching||v==='ready'&&!!busy?.stopping;
    show('readProgress',v==='reading'||v==='failed');E('readProgress').value=Math.min(11,(result.device?1:0)+ok);
    show('openMap',v==='start'||v==='failed'||v==='ready'&&profile);show('flowLive',v==='ready');show('backEdit',profile&&!edit);
    show('editFromLive',v==='live'&&!profile);show('showLive',edit&&s.ready&&!watching);show('stopFromEdit',edit&&watching);E('stopFromEdit').disabled=!watching||!!busy?.stopping;show('switchSource',edit||v==='live'||v==='connected'||v==='ready');
    E('switchSource').textContent=edit?(s.dead?'再接続へ':'読込元を選ぶ'):'別のJSONを開く';
    show('liveHome',v==='live');show('openLauncher',v==='exported');show('exportActions',edit);
    E('openLauncher').setAttribute('aria-disabled',String(launching||changing));
    show('editWorkspace',edit);show('hardwareNotice',edit);
  }
  window.OrcaFlow=Object.freeze({sync,activated(kind){sourceKind=kind;profile=true;mode='edit';saved=false;revision++;sync()},changed(){saved=false;revision++;launchNote='';sync()},
    exported(){saved=true;mode='edit';launchNote='';sync();E('flow').scrollIntoView({block:'start'});E('openLauncher').focus({preventScroll:true})}});
  async function connect(retry){
    if(changing||launching||retrying)return;
    mode='device';
    const radio=document.querySelector('input[name=transport][value=receiver]');if(radio)radio.checked=true;
    // connectDevice calls requestDevice synchronously before any await (user activation).
    const chosen=connectDevice('receiver');
    if(retry){retrying=true;sync()}
    try{const next=await chosen;
      if(retry&&next&&session===next&&!next.dead&&mode==='device'&&!busy&&!changing){retrying=false;await runDiagnostic()}
    }finally{retrying=false;sync()}
  }
  E('flowPrimary').addEventListener('click',()=>{
    if(E('flowPrimary').disabled)return;
    switch(E('flow').dataset.phase){case 'start':return connect(false);case 'connected':return runDiagnostic();case 'failed':return connect(true);case 'ready':return useReadSnapshot(true)}
  });
  function toLive(){
    if(!session?.diagnosed||session.dead||changing||busy&&busy.kind!=='live')return;
    mode='live';if(!busy)el.liveBtn.click();sync();E('flow').scrollIntoView({block:'start'});E('flowTitle').focus({preventScroll:true});
  }
  E('stopFromEdit').addEventListener('click',()=>{if(busy?.kind==='live')stopLive(busy)});
  E('editFromLive').addEventListener('click',()=>useReadSnapshot(true));
  E('flowLive').addEventListener('click',toLive);E('showLive').addEventListener('click',toLive);
  E('switchSource').addEventListener('click',()=>{if(mode==='edit'){mode='device';sync();E('flow').scrollIntoView({block:'start'});E('flowTitle').focus({preventScroll:true})}else E('mapFile').click()});
  E('backEdit').addEventListener('click',()=>{mode='edit';sync();E('flowTitle').focus({preventScroll:true})});
  E('openLauncher').addEventListener('click',async e=>{
    if(!saved||launching||changing){e.preventDefault();return}
    if(!session&&!releasePending)return; // ordinary trusted link: no file or data sent.
    e.preventDefault();const popup=window.open('about:blank','_blank');
    if(!popup){launchNote='新しいタブが開けませんでした。ポップアップを許可して再試行してください。';sync();return}
    popup.opener=null;launching=true;const rev=revision;sync();
    try{
      if(smallState!=='MAIN')E('closeSmallBtn').click();
      if(session&&!session.ownedOpen&&session.device.opened)throw Error('別の画面の接続が開いています。接続元を閉じてから再試行してください。');
      if(session&&!(await disconnectDevice()))throw Error('接続の解放を確認できません。再試行してください。');
      await releasePrevious();
      if(session||changing||rev!==revision||!saved){throw Error('状態が変わりました。書き出し内容と接続を確認してください。')}
      popup.location.replace(E('openLauncher').href);launchNote='Launcher側でJSONを選んでください。取り込み結果はこの画面では確認できません。';
    }catch(e){popup.close();launchNote=e.message||'接続を閉じてから再試行してください。'}
    finally{launching=false;sync()}
  });
  sync();
})();
