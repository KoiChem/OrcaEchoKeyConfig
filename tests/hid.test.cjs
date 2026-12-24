'use strict';
// No packages or real HID needed. Exercise the shipping inline script, not a copied implementation.
const test=require('node:test'), assert=require('node:assert/strict'), vm=require('node:vm');
const html=require('node:fs').readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function defer(){let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject}}
class Events{
  constructor(){this.events=new Map}
  addEventListener(n,f){if(!this.events.has(n))this.events.set(n,new Set);this.events.get(n).add(f)}
  removeEventListener(n,f){this.events.get(n)?.delete(f)}
  fire(n,e={}){return Promise.all([...this.events.get(n)||[]].map(f=>f(e)))}
}
class Elem extends Events{
  constructor(){super();this.textContent='';this.innerHTML='';this.children=[];this.disabled=false;
    const c=new Set;this.classList={add:(...v)=>v.forEach(x=>c.add(x)),remove:(...v)=>v.forEach(x=>c.delete(x)),toggle:(x,on)=>on?c.add(x):c.delete(x),contains:x=>c.has(x)}}
  appendChild(n){this.children.push(n);n.parentNode=this}
}
function collection(){const report=()=>[{reportId:0,items:[{reportSize:8,reportCount:32}]}];return {usagePage:0xff60,usage:0x61,inputReports:report(),outputReports:report()}}
function payload(a){
  const p=new Uint8Array(32);p[0]=a[0];
  switch(a[0]){
    case 0xb1:p.set([2,0,3,0],1);break;case 0xb2:p.set([0x34,0x34,0x8d,4,1],2);break;
    case 0xb3:case 0xa1:p.set(Buffer.from(a[0]===0xb3?'1.0.0':'v1.0.1-ZK'),1);break;
    case 1:p[2]=12;break;case 0x11:p[1]=8;break;
    case 4:p.set(a.slice(1,4),1);p.set([0x7c,0x78],4);break;
    case 0x12:p.set(a.slice(1,4),1);for(let j=0;j<a[3];j++)p[4+j]=((a[1]<<8)+a[2]+j)&255;break;
    case 0xa3:p[1]=3;break;case 2:p.set([3,0,0x12,0x34],1);break;
  }return p
}
class Device extends Events{
  constructor(extra={}){super();Object.assign(this,{vendorId:0x3434,productId:0xd003,productName:'mock',opened:false,collections:[collection()],sends:[]},extra);
    this.send=(p)=>{this.reply(payload(p));return Promise.resolve()}}
  async open(){this.opened=true}async close(){this.opened=false}
  sendReport(id,p){assert.equal(id,0);assert.equal(p.length,32);this.sends.push([...p]);return this.send([...p])}
  reply(bytes,opts={}){return this.fire('inputreport',{device:this,reportId:0,data:new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),...opts})}
}
function app(){
  const els=new Map, elem=k=>{if(!els.has(k))els.set(k,new Elem);return els.get(k)};
  let mode='receiver',chosen=[],now=100,seq=0; const timers=new Map, hid=new Events;
  const radios=['receiver','wired'].map(value=>Object.assign(new Elem,{value}));
  const document={getElementById:elem,createElement:()=>new Elem,querySelector:s=>s.startsWith('input')?{value:mode}:elem(s),
    querySelectorAll:s=>s.includes('transport')?radios:[...els].filter(([k])=>k.startsWith('li')).map(([,v])=>v)};
  const timer=(f,t,repeat)=>{const id=++seq;timers.set(id,{f,t,end:now+t,repeat});return id};
  const ctx=vm.createContext({document,window:{},navigator:{hid,userAgent:'test'},TextDecoder,Uint8Array,DataView,ArrayBuffer,Blob,Date,console,
    performance:{now:()=>now},setTimeout:(f,t)=>timer(f,t,false),setInterval:(f,t)=>timer(f,t,true),clearTimeout:id=>timers.delete(id),clearInterval:id=>timers.delete(id)});
  const read=s=>vm.runInContext(s,ctx); read(script);hid.requestDevice=async()=>chosen;
  const click=id=>elem(id).fire('click'); // deliberately bypass disabled too: validate in handler
  return {read,ctx,elem,click,hid,radios,stallClock(dt){now+=dt},async connect(d=new Device,t='receiver'){chosen=[d];mode=t;await click('connectBtn');return d},
    async advance(dt){const end=now+dt;while(true){const hit=[...timers].sort((a,b)=>a[1].end-b[1].end).find(x=>x[1].end<=end);
      if(!hit)break;const [id,x]=hit;now=x.end;if(x.repeat)x.end+=x.t;else timers.delete(id);x.f();await tick()}now=end;await tick()},
    async ready(){const d=await this.connect();await click('diagBtn');return d},
    live(){return click('liveBtn')}, result(){return JSON.parse(read('JSON.stringify(result)'))}};
}
test('complete diagnostic returns all 448 BE values; live reflects A3 and a real matrix slot',async()=>{
  const a=app(),d=await a.ready();const m=a.result().steps.keymap.value;assert.equal(m.bytes,896);
  assert.equal(m.layers.flatMap(l=>l.values).length,448);assert.equal(m.layers[0].values[1],0x0203);
  assert.equal(m.layers.at(-1).values.at(-1),0x7e7f);const before=d.sends.length;await a.live();await tick();
  assert.deepEqual(d.sends.slice(before).map(p=>p[0]),[0xa3,2]);assert.equal(a.elem('layerBig').textContent,'L3');
  assert(a.elem('matrix').children[2].classList.contains('on'));
});
for(const [name,when] of [['send succeeds, no response','silent'],['send never settles','stall'],['response first, send never settles','early'],['send rejects','error']]){
  test(name+' ends once, invalidates the session and blocks another run',async()=>{
    const a=app(),d=await a.connect();const gate=defer();d.send=p=>{if(when==='early')d.reply(payload(p));if(when==='error')return Promise.reject(Error('USB'));if(when==='silent')return Promise.resolve();return gate.promise};
    let ended=false;const done=a.click('diagBtn').then(()=>{ended=true});await a.advance(1600);assert.equal(ended,true);
    assert.equal(a.read('session.dead'),true);await a.click('diagBtn');assert.equal(d.sends.length,1);gate.resolve();await done;
  });
}
for(const kind of ['id','short','long','foreign device','bad offset','bad size','bad A3','short matrix','bad matrix offset','wrong spot echo','wrong subcommand','wrong layer count','unsupported FW','bad slot','extra active slot']){
  test('reject '+kind+' before reporting success',async()=>{
    const a=app(),d=await a.connect();let hit=0;d.send=p=>{const b=payload(p),c=p[0];if(!hit){
      if(c===0xb1&&kind==='id'){hit++;d.reply(b,{reportId:1});return}
      if(c===0xb1&&kind==='foreign device'){hit++;d.reply(b,{device:new Device});return}
      if(c===0xb1&&['short','long'].includes(kind)){hit++;d.reply(kind==='short'?b.slice(0,1):Uint8Array.from([...b,0]));return}
      if(c===0x12&&kind==='bad offset'){b[2]^=1;hit++}
      if(c===0x12&&kind==='bad size'){b[3]--;hit++}
      if(c===4&&kind==='wrong spot echo'){b[3]++;hit++}
      if(c===0xa3&&kind==='bad A3'){b[1]=8;hit++}
      if(c===2&&kind==='bad matrix offset'){b[2]=1;hit++}
      if(c===2&&kind==='wrong subcommand'){b[1]=1;hit++}
      if(c===2&&kind==='short matrix'){hit++;d.reply(b.slice(0,3));return}
      if(c===0x11&&kind==='wrong layer count'){b[1]=9;hit++}
      if(c===0xa1&&kind==='unsupported FW'){b[1]=88;hit++}
      if(c===0xb2&&kind==='bad slot'){b[6]=0;hit++}
      if(c===0xb2&&kind==='extra active slot'){b[11]=1;hit++}
    }d.reply(b)};
    const done=a.click('diagBtn');await tick();await a.advance(2000);await done;assert.equal(hit,1);
    assert.equal(a.read('session.dead'),true);assert(!a.elem('log').textContent.includes('診断完了'));assert.notEqual(a.elem('layerBig').textContent,'Lundefined');
    if(['bad slot','extra active slot'].includes(kind))assert(!d.sends.some(p=>p[0]===1));if(kind==='unsupported FW')assert(!d.sends.some(p=>p[0]===4));
  });
}
for(const [kind,dev,t] of [['wrong PID',{productId:0x48d},'receiver'],['wired',{},'wired'],['wrong vendor',{vendorId:0},'receiver'],['no collection',{collections:[]},'receiver'],['wrong report layout',{collections:[{...collection(),outputReports:[]}]},'receiver']]){
  test(kind+' permits enumeration only; no open or report even on forced click',async()=>{const a=app(),d=await a.connect(new Device(dev),t);
    await a.click('diagBtn');await a.live();assert.equal(d.sends.length,0);assert.equal(d.opened,false);assert.equal(a.elem('diagBtn').disabled,true);});
}
for(const variant of ['success','failure']){
  test('old diagnostic late '+variant+' cannot advance/unlock/overwrite new diagnostic',async()=>{
    const a=app(),old=await a.connect(),oldSend=defer();old.send=p=>{old.reply(payload(p));return oldSend.promise};const first=a.click('diagBtn');
    await tick();const next=await a.connect(new Device);const secondSend=defer();next.send=p=>{next.reply(payload(p));return secondSend.promise};
    const second=a.click('diagBtn');await tick();
    const saved=JSON.stringify(a.result()),logs=a.elem('log').textContent;
    variant==='success'?oldSend.resolve():oldSend.reject(Error('stale error'));await first;await tick();
    assert.deepEqual(next.sends.map(p=>p[0]),[0xb1]);assert.equal(a.elem('diagBtn').disabled,true);
    assert.equal(JSON.stringify(a.result()),saved);assert.equal(a.elem('log').textContent,logs);
    await a.click('disconnectBtn');secondSend.resolve();await second;
  });
}
for(const cause of ['BC','disconnect']){
  test(cause+' aborts during response-before-send; no normal result, further sends or stale display',async()=>{
    const a=app(),d=await a.ready(),gate=defer();const n=d.sends.length;d.send=p=>{d.reply(payload(p));return gate.promise};
    await a.live();await tick();
    const nowDone=a.read('session.pending!==null');assert(nowDone);
    if(cause==='BC')await d.reply(payload([0xbc]));else await a.hid.fire('disconnect',{device:d});
    gate.resolve();await tick();assert.equal(a.elem('layerBig').textContent,'L–');
    assert.equal(d.sends.length,n+1);assert(!a.elem('matrix').children.some(x=>x.classList.contains('on')));
    assert.equal(a.read('live.layer'),null);assert.equal(a.read('live.rate'),0);
  });
}
test('STOPPING excludes diag/restart until the outstanding send AND response finish',async()=>{
  const a=app(),d=await a.ready(),base=d.sends.length,gate=defer();d.send=p=>{d.reply(payload(p));return gate.promise};
  await a.live();await a.live();assert.equal(a.elem('diagBtn').disabled,true);await a.click('diagBtn');await a.live();
  assert.equal(d.sends.length,base+1);gate.resolve();await tick();assert.equal(a.elem('diagBtn').disabled,false);assert.equal(d.sends.length,base+1);
  d.send=p=>d.reply(payload(p));await a.click('diagBtn');assert(a.result().steps.keymap.ok);
});
test('strict request length and byte validation; privacy belongs to command, not caller',async()=>{
  const a=app(),d=await a.ready(),n=d.sends.length;
  for(const p of [[4,-1,0,0],[4,0,1.2,0],[4,0,0,14],[4,8,0,0],[4,0,4,0],[4,0,0],[4,0,0,0,0],[0xa3,...Array(32).fill(0)],[2,3,255],[2,3],[2,2,0],[0x12,3,128,1],[0x12,0,0,29],[0x12,0,0,0],[0x12,0,256,1],[5],[0xa3,0],['163'],[NaN]]){
    a.ctx.args=p;await assert.rejects(async()=>a.read('session.request(args)'));}assert.equal(d.sends.length,n);
  const before=a.elem('log').textContent;await a.read('session.request([2,3,0])');
  assert(!a.elem('log').textContent.slice(before.length).includes('12 34'));
  assert(!JSON.stringify(a.result().steps.matrix).includes('12 34'));
});
test('valid report uses DataView byteOffset, not surrounding buffer',async()=>{const a=app(),d=await a.connect();
  d.send=p=>{const backing=new Uint8Array(36).fill(255);backing.set(payload(p),2);d.reply(backing.subarray(2,34))};
  await a.click('diagBtn');assert(a.result().steps.keymap.ok);});
test('common deadline includes delayed dispatch of the timer task',async()=>{
  const a=app(),d=await a.connect(),gate=defer();d.send=p=>{d.reply(payload(p));return gate.promise};
  const run=a.click('diagBtn');a.stallClock(1501);gate.resolve();await tick();assert(a.read('session.dead'));
  assert.equal(d.sends.length,1);await run;
});
test('live freshness clocks are independent; stop and reconnect clear visuals and stats',async()=>{
  const a=app(),d=await a.ready();assert(!a.elem('matrix').children.some(x=>x.classList.contains('on')));
  const gate=defer();let matrix=0;d.send=p=>{if(p[0]===2&&++matrix===2)return gate.promise;return d.reply(payload(p))};
  await a.live();await tick();await a.advance(650);await d.reply(payload([0xa3]));await a.advance(100);
  assert.match(a.elem('liveState').textContent,/押下位置/);assert(!a.elem('matrix').children.some(x=>x.classList.contains('on')));
  await a.click('disconnectBtn');await a.connect(new Device);
  assert.equal(a.elem('layerBig').textContent,'L–');assert.equal(a.read('live.lastLayerAt'),null);
  assert.equal(a.read('live.lastMatrixAt'),null);assert.equal(a.read('live.count'),0);gate.resolve();await tick();
});
test('pending matrix: unsolicited A3 cannot satisfy or unblock STOPPING',async()=>{
  const a=app(),d=await a.ready(),n=d.sends.length;d.send=p=>p[0]===2?undefined:d.reply(payload(p));
  await a.live();await tick();assert.equal(d.sends.length,n+2);await d.reply(payload([0xa3]));
  await a.live();await a.click('diagBtn');assert(a.elem('diagBtn').disabled);assert.equal(d.sends.length,n+2);
  await a.advance(850);assert(a.read('session.dead'));assert(a.elem('diagBtn').disabled);
});
test('matrix with bits outside the 14-column layout is not a good sample',async()=>{
  const a=app(),d=await a.connect();d.send=p=>{const b=payload(p);if(p[0]===2)b[3]=0x80;return d.reply(b)};
  await a.click('diagBtn');assert(a.read('session.dead'));assert(!a.result().steps.matrix.ok);
});
test('late failure after a valid response wins over that early response',async()=>{
  const a=app(),d=await a.connect(),gate=defer();d.send=p=>{d.reply(payload(p));return gate.promise};const run=a.click('diagBtn');
  await tick();gate.reject(Error('USB'));await run;assert(a.read('session.dead'));assert.equal(d.sends.length,1);
  assert.equal(a.result().steps.b1.ok,false);
});
test('physical disconnect and reselecting the same HID object does not resurrect the old diagnostic',async()=>{
  const a=app(),d=await a.connect(),gate=defer();d.send=p=>{d.reply(payload(p));return gate.promise};
  const old=a.click('diagBtn');await tick();await a.hid.fire('disconnect',{device:d});d.opened=false;
  await a.connect(d);d.send=p=>d.reply(payload(p));await a.click('diagBtn');const before=JSON.stringify(a.result());
  gate.resolve();await old;assert.equal(JSON.stringify(a.result()),before);assert.equal(d.sends.filter(p=>p[0]===0xb2).length,1);
});

test('transport choice stays fixed for a connection and becomes editable on disconnect',async()=>{
  const a=app();await a.connect();assert(a.radios.every(r=>r.disabled));await a.click('disconnectBtn');
  assert(a.radios.every(r=>!r.disabled));
});
test('editor receives only copied, validated keymap; editing adds zero HID reports',async()=>{
  const a=app();let imports=[];a.ctx.window.OrcaEditUI={importSnapshot(v){imports.push(Array.from(v))}};
  await a.click('useSnapshot');assert.equal(imports.length,0);
  const d=await a.ready(),sent=d.sends.length;await a.click('useSnapshot');
  assert.deepEqual(imports[0],a.result().steps.keymap.value.layers.flatMap(l=>l.values));assert.equal(d.sends.length,sent);
  imports[0][0]=65535;assert.notEqual(a.result().steps.keymap.value.layers[0].values[0],65535);
  await a.live();await tick();await a.click('useSnapshot');assert.equal(imports.length,1);
  await a.hid.fire('disconnect',{device:d});await a.click('useSnapshot');assert.equal(imports.length,1);
});

// Scripted chooser responses exercise the same button handlers as a user click.
// Record open() calls, not only opened (opening and then closing is also a failure).
const mediaOnly=()=>({usagePage:0x000c,usage:1,inputReports:[],outputReports:[]});
function observedDevice(extra){
  const d=new Device(extra);d.opens=0;
  d.open=async()=>{d.opens++;d.opened=true};return d;
}
function replyToChooser(a,answer){
  const options=[];a.hid.requestDevice=async opts=>{options.push(JSON.parse(JSON.stringify(opts)));if(answer instanceof Error)throw answer;return answer};
  a.hid.getDevices=()=>assert.fail('Do not search for another permission/device automatically.');
  return options;
}
for(const first of ['media','settings']){
  test('connect chooser '+first+' first opens ONLY the verified settings interface',async()=>{
    const a=app(),media=observedDevice({collections:[mediaOnly()]}),cfg=observedDevice({});
    const seen=replyToChooser(a,first==='media'?[media,cfg]:[cfg,media]);await a.click('connectBtn');
    assert.equal(cfg.opens,1);assert.equal(media.opens,0);assert.equal(a.read('session.device'),cfg);
    assert.deepEqual(seen,[{filters:[{vendorId:0x3434,productId:0xd003,usagePage:0xff60,usage:0x61}]}]);
    assert.equal(cfg.sends.length,0,'selection alone must not probe');await a.click('diagBtn');
    assert.equal(a.result().steps.keymap.value.bytes,896);assert.equal(media.sends.length,0);
  });
}
for(const [name,choices,expect] of [
  ['media only',()=>[observedDevice({collections:[mediaOnly()]})],/レシーバーは見つかりました。メディア操作用の接続だけが見えているため、設定通信は開始していません。/],
  ['incorrect input ID',()=>{const c=collection();c.inputReports[0].reportId=1;return [observedDevice({collections:[c]})]},/形式/],
  ['incorrect output size',()=>{const c=collection();c.outputReports[0].items[0].reportCount=31;return [observedDevice({collections:[c]})]},/形式/],
  ['input and output on different collections',()=>[observedDevice({collections:[{...collection(),inputReports:[]},{...collection(),outputReports:[]}]})],/形式/],
  ['two valid interfaces',()=>[observedDevice({}),observedDevice({})],/複数/],
  ['empty result',()=>[],/選択されませんでした/],
  ['wrong PID with correct reports',()=>[observedDevice({productId:0x048d})],/対象外/],
  ['unidentified usage alongside media',()=>[observedDevice({collections:[mediaOnly(),{...mediaOnly(),usagePage:0xff78}]})],/設定用の接続が見つかりません/],
]){
  test('no new communication or selectable session: '+name,async()=>{
    const a=app(),ds=choices();replyToChooser(a,ds);await a.click('connectBtn');
    assert.match(a.elem('connectNote').textContent,expect);assert.equal(a.read('session'),null);
    assert.match(a.elem('connectBtn').textContent,/選び直す/);
    assert.equal(a.elem('connectBtn').disabled,false);assert.equal(a.elem('diagBtn').disabled,true);
    await a.click('diagBtn');await a.live();for(const d of ds){assert.equal(d.opens,0);assert.equal(d.sends.length,0)}
  });
}
test('cancel or picker access failure preserves current session and labels them differently',async()=>{
  const a=app(),old=await a.connect();for(const ans of [[],Object.assign(Error('cancel'),{name:'NotFoundError'}),Object.assign(Error('denied'),{name:'SecurityError'})]){
    replyToChooser(a,ans);await a.click('connectBtn');assert.equal(a.read('session.device'),old);
    assert.match(a.elem('connectNote').textContent,ans.name==='SecurityError'?/選択画面を開けませんでした/:/選択されませんでした/);
    assert.equal(old.sends.length,0);
  }
});
test('failed selection never falls back to a previously opened session; retry consumes a new selection',async()=>{
  const a=app(),old=await a.connect(),m=observedDevice({collections:[mediaOnly()]});
  replyToChooser(a,[m]);await a.click('connectBtn');assert.equal(old.opened,false);await a.click('diagBtn');assert.equal(old.sends.length,0);
  const cfg=observedDevice({});replyToChooser(a,[m,cfg]);await a.click('connectBtn');
  assert.equal(a.read('session.device'),cfg);assert.equal(m.opens,0);assert.equal(cfg.opens,1);assert.equal(cfg.sends.length,0);
});
test('wired enumerates every chosen interface without opening even a receiver-shaped object',async()=>{
  const a=app(),m=observedDevice({collections:[mediaOnly()]}),cfg=observedDevice({});
  const seen=replyToChooser(a,[m,cfg]);await a.connect(m,'wired');
  assert.deepEqual(seen,[{filters:[{vendorId:0x3434}]}]);assert.equal(a.result().devices.length,2);
  assert.match(a.elem('connectNote').textContent,/機器情報のみ/);await a.click('diagBtn');await a.live();
  for(const d of [m,cfg]){assert.equal(d.opens,0);assert.equal(d.sends.length,0)}
  assert.equal(a.elem('downloadBtn').disabled,false);
});
for(const [mode,sent,reply] of [['silent',true,false],['stalled',false,false],['early',false,true]]){
  test('01 timeout records transaction facts only: '+mode,async()=>{
    const a=app(),d=await a.connect(),before=d.send,stalled=defer();
    d.send=req=>{if(req[0]!==1)return before(req);if(mode==='early')d.reply(payload(req));
      return mode==='silent'?Promise.resolve():stalled.promise};
    const pending=a.click('diagBtn');await tick();await a.advance(1600);await pending;
    const f=a.result().steps.proto.transaction;
    assert.deepEqual(Object.keys(f).sort(),['command','elapsedMs','responseValidated','sendCompleted','step','timeout']);
    assert.equal(f.command,'01');assert.equal(f.sendCompleted,sent);assert.equal(f.responseValidated,reply);assert.equal(f.step,'proto');assert.equal(f.timeout,true);
    assert.equal(a.result().steps.b3.ok,true);assert.deepEqual(d.sends.map(x=>x[0]),[177,178,179,1]);stalled.resolve();await tick();
  });
}
