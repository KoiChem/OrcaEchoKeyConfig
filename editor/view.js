// Presentation decisions only. Resizing must never touch the active profile or editor history.
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.OrcaEditorView=factory()})(this,function(){
  'use strict';
  function preference(v){return ['auto','row','stack'].includes(v)?v:'auto'}
  function layout(width,requested){
    // 14 keys x 44px + 12 in-hand gaps x 4px + 14px between hands.
    const fitsRow=width>=678;
    // Only give the inspector a side column if the board still has 734px (48px keys).
    const detail=width>=734+280+18?'side':width<560?'sheet':'below';
    return {detail,hands:fitsRow&&requested!=='stack'?'row':'stack',fallback:!fitsRow&&requested==='row'};
  }
  function exportHint(p){return !p?'先に設定を開いてください':p.canExport?'書き出し可能':'ひな型が必要'}
  return Object.freeze({preference,layout,exportHint});
});
