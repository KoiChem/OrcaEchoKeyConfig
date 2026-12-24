'use strict';
// Actual browser UI, synthetic receiver and synthetic Launcher file. No hardware, external navigation or uploads.
const {chromium}=require('playwright'),a=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs'),{createServer}=require('node:http');
const {fixture,checksum}=require('./editor-fixture.cjs'),doc=fixture(),body=JSON.stringify(doc),root=path.resolve(__dirname,'..');
const vals=doc.keymap.flatMap(layer=>{let v=[];for(const k of layer)v[14*k.row+k.col]=k.val;return v});
function mock({vals,hid}){
  const audit=window.__fixture={sent:[],chosen:0,opened:0,closed:0,fail01:false,failLive:false,cancel:false,media:false,closeFail:false,hits:[],sel:0};
  if(!hid){Object.defineProperty(navigator,'hid',{value:undefined,configurable:true});return}
  class Device extends EventTarget {
    constructor(){super();const report=[{reportId:0,items:[{reportSize:8,reportCount:32}]}];Object.assign(this,{vendorId:0x3434,productId:0xd003,productName:'Synthetic Link',opened:false,collections:[{usagePage:0xff60,usage:0x61,inputReports:report,outputReports:report}]});}
    async open(){audit.opened++;this.opened=true}async close(){if(audit.closeFail){audit.closeFail=false;throw Error('mock close failed')}audit.closed++;this.opened=false}
    async sendReport(id,p){if(!this.opened)throw Error('closed');const c=p[0];audit.sent.push([audit.opened,c]);if(c===1&&audit.fail01||c===163&&audit.failLive)return;
      const d=new Uint8Array(32);d[0]=c;
      switch(c){case 177:d.set([2,0,3,0],1);break;case 178:d.set([52,52,141,4,1],2);break;
      case 179:case 161:d.set(new TextEncoder().encode(c===179?'1.0.0':'v1.0.1-ZK'),1);break;case 1:d[2]=12;break;case 17:d[1]=8;break;
      case 4:d.set(p.slice(1,4),1);break;case 18:{d.set(p.slice(1,4),1);const base=p[1]*256+p[2];for(let j=0;j<p[3];j++){let i=base+j,v=vals[i>>1];d[4+j]=i%2?v&255:v>>8}break}
      case 163:d[1]=0;break;case 2:d[1]=3;break;default:throw Error('unauthorized report '+c)}
      setTimeout(()=>{const e=new Event('inputreport');Object.assign(e,{device:this,reportId:0,data:new DataView(d.buffer)});this.dispatchEvent(e)},1)
    }
  }
  const dev=new Device,api=new EventTarget;api.requestDevice=async options=>{audit.chosen++;audit.hits.push(navigator.userActivation.isActive);if(audit.cancel){audit.cancel=false;return []}return [dev]};
  Object.defineProperty(navigator,'hid',{value:api,configurable:true});
}
let cases=0;
(async()=>{
 const server=createServer((req,res)=>{const url=new URL(req.url,'http://localhost');const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));if(!file.startsWith(root+'/')||!fs.existsSync(file)){res.writeHead(404);return res.end()}res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css'})[path.extname(file)]||'text/plain');res.end(fs.readFileSync(file))});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),headless:true});
  for(const [width,height] of [[1440,900],[900,1440],[428,926]])for(const route of ['device-edit','json','live','retry']){
   const ctx=await browser.newContext({viewport:{width,height},acceptDownloads:true}),errors=[];try{
    await ctx.addInitScript(mock,{vals,hid:route!=='json'});await ctx.route('https://launcher.keychron.com/**',r=>r.fulfill({body:'test destination'}));
    const p=await ctx.newPage();p.setDefaultTimeout(4500);p.on('pageerror',e=>errors.push(e.message));await p.goto('http://127.0.0.1:'+server.address().port);
    const e=id=>p.locator('#'+id),phase=v=>p.waitForFunction(x=>document.querySelector('#flow').dataset.phase===x,v),ledger=()=>p.evaluate(()=>window.__fixture);
    const preview=async(name)=>{if(!process.env.ORCA_PREVIEW_DIR)return;const out=path.resolve(process.env.ORCA_PREVIEW_DIR);fs.mkdirSync(out,{recursive:true});await p.screenshot({path:path.join(out,width+'-'+name+'.png')})};
    const click=(id)=>e(id).click(),choose=async(id,b=body)=>{const wait=p.waitForEvent('filechooser');await click(id);await(await wait).setFiles({name:'fixture.json',mimeType:'application/json',buffer:Buffer.from(b)})};
    const fit=async()=>{a(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));for(const id of ['flowPrimary','flowLive','openMap','backEdit','showLive','exportMap','chooseTemplate','openLauncher']){const b=await e(id).boundingBox();if(b)a(b.width>=44&&b.height>=44,'target '+id+' at '+width)}};
    await phase('start');await fit();if(route==='device-edit')await preview('start');if(route==='json'){
      a(await e('flowPrimary').isDisabled());a(await e('openMap').evaluate(b=>b.classList.contains('primary')));await choose('openMap');await phase('editing');a.equal((await ledger()).chosen,0);const skipped=p.locator('.trail [data-skip]');a.equal(await skipped.innerText(),'接続不要');a.equal(await skipped.getAttribute('data-done'),null);
    }else{
      await click('flowPrimary');await phase('connected');a.equal((await ledger()).sent.length,0,'connection never auto-runs a probe');
      if(route==='retry')await p.evaluate(()=>window.__fixture.fail01=true);
      await click('flowPrimary');
      if(route==='retry'){
        await phase('failed');await preview('failed');a.match(await e('flowStatus').innerText(),/電源を入れ直/);a.deepEqual((await ledger()).sent.map(i=>i[1]),[177,178,179,1]);
        a.deepEqual(await p.evaluate(()=>({...session.failure,elapsedMs:undefined})),{step:'proto',command:'01',sendCompleted:true,responseValidated:false,timeout:true,elapsedMs:undefined});
        await p.evaluate(()=>window.__fixture.cancel=true);await click('flowPrimary');await phase('failed');a.equal((await ledger()).sent.length,4,'cancelled retry must send zero');
        await p.evaluate(()=>window.__fixture.fail01=false);await click('flowPrimary');
      }
      await phase('ready');await fit();a(!(await e('diagnosticPanel').evaluate(x=>x.open)));
      if(route==='retry'){let l=await ledger();a.equal(l.opened,2);a.equal(l.closed,1);a.deepEqual(l.sent.filter(x=>x[0]===2).slice(0,4).map(x=>x[1]),[177,178,179,1]);a(l.hits.every(Boolean));}
      if(route==='live'){
        await click('flowLive');await phase('live');await e('liveState').filter({hasText:'LIVE'}).waitFor();a(!(await e('editWorkspace').isVisible()));
        await click('liveBtn');await e('liveState').filter({hasText:'停止中'}).waitFor();a.equal((await ledger()).chosen,1);
        if(width===1440){
          await click('liveBtn');await e('liveState').filter({hasText:'LIVE'}).waitFor();await click('editFromLive');await phase('editing');
          a.match(await e('contextState').innerText(),/実機LIVE中/);
          await click('switchSource');await phase('ready');await click('flowPrimary');await phase('editing');a.match(await e('contextState').innerText(),/実機LIVE中/);
          a(await e('stopFromEdit').isVisible());await click('stopFromEdit');
          await p.waitForFunction(()=>!document.querySelector('#stopFromEdit').offsetWidth);a.match(await e('contextState').innerText(),/本体を確認済み/);
        }
        if(width===900){
          await p.evaluate(()=>window.__fixture.failLive=true);await click('liveBtn');await phase('failed');
          await p.evaluate(()=>window.__fixture.failLive=false);await click('flowPrimary');await phase('ready');a.equal((await ledger()).chosen,2);
          a.equal((await ledger()).sent.filter(x=>x[0]===2)[0][1],177);
        }
      }else if(route==='device-edit'){await click('flowPrimary');await phase('editing');await p.evaluate(()=>scrollTo(0,0));await preview('editing');a(await e('exportMap').isDisabled());await choose('chooseTemplate');await p.waitForFunction(()=>!document.querySelector('#exportMap').disabled)}
    }
    if(route==='device-edit'||route==='json'){
      await p.locator('[data-slot="0"]').click();if(width===428)await click('mobileEdit');await e('keySearch').fill('たぶ');await p.locator('#choices [data-value="43"]').click();a.match(await e('editCount').innerText(),/1/);
      if(route==='device-edit'&&width===1440){
        await click('switchSource');await phase('ready');p.once('dialog',d=>d.dismiss());await click('flowPrimary');await phase('ready');
        await click('backEdit');await phase('editing');a.match(await e('editCount').innerText(),/1/);
      }
      await fit();const got=p.waitForEvent('download');await click('exportMap');const data=JSON.parse(fs.readFileSync(await(await got).path(),'utf8'));
      a.equal(data.MD5,checksum(data.keymap));a.equal(data.keymap.flatMap((layer,l)=>layer.filter((x,i)=>x.val!==doc.keymap[l][i].val)).length,1);
      await phase('exported');await fit();
      if(route==='device-edit'&&width===428){
        await p.evaluate(()=>window.__fixture.closeFail=true);
        await click('openLauncher');await e('flowStatus').filter({hasText:'解放を確認できません'}).waitFor();
      }
      const next=ctx.waitForEvent('page');await click('openLauncher');const handoff=await next;await handoff.waitForURL('https://launcher.keychron.com/**');await handoff.close();
      if(route==='device-edit')a.equal((await ledger()).closed,1);else a.equal((await ledger()).chosen,0);
    }
    await fit();a.deepEqual(errors,[]);cases++;console.log('PASS',width+'x'+height,route);
   }finally{await ctx.close()}
  }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r))}
 console.log(cases,'routes passed');
})().catch(e=>{console.error(e);process.exitCode=1});
