// A presentation projection only; it cannot authorize hardware operations.
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.OrcaFlowState=factory()})(globalThis,()=>{
  'use strict';
  function phase(s){
    if(s.mode==='edit'&&s.profile)return s.saved?'exported':'editing';
    if(s.changing)return 'choosing';
    if(s.dead)return 'failed';
    if(s.operation==='diag')return 'reading';
    if(s.mode==='live'&&s.ready)return 'live';
    if(s.ready)return 'ready';
    if(s.connected)return 'connected';
    return 'start';
  }
  function recovery(f){return f.step==='proto'&&f.receiver&&f.timeout?
    'レシーバーは応答しましたが、本体の設定通信（01）が完了していません。キー入力ができても、本体の電源を入れ直して再試行してください。':
    '設定通信を停止しました。2.4 GHz接続を確認し、公式Launcherを閉じて、もう一度接続してください。'}
  return {phase,recovery};
});
