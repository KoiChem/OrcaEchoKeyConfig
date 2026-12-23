'use strict';
// Requires Playwright + Chromium. No physical device or user profile. Serves just this repo on loopback.
const {chromium}=require('playwright'),{createServer}=require('node:http'),{readFileSync,promises:fs}=require('node:fs'),path=require('node:path'),a=require('node:assert/strict'),{fixture,checksum}=require('./editor-fixture.cjs');
const root=path.resolve(__dirname,'..'), original=fixture(), text=JSON.stringify(original);
const upload=(p,id,name,body)=>p.locator(id).setInputFiles({name,mimeType:'application/json',buffer:Buffer.from(body)});
const values=original.keymap.flatMap(layer=>{const v=[];for(const k of layer)v[14*k.row+k.col]=k.val;return v});
(async()=>{
 const server=createServer((req,res)=>{try{const logical=new URL(req.url,'http://localhost').pathname;
  const file=path.resolve(root,'.'+(logical==='/'?'/index.html':logical));if(!file.startsWith(root+'/'))throw Error();
  res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.html':'text/html'})[path.extname(file)]||'text/plain');res.end(readFileSync(file));
 }catch(_){res.statusCode=404;res.end()}});await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),headless:true});
 for(const [width,height,detail] of [[1440,900,'side'],[900,1440,'below'],[428,926,'sheet']]){
  const ctx=await browser.newContext({viewport:{width,height},acceptDownloads:true});try{
   const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(String(e)));p.setDefaultTimeout(3500);
   await p.goto('http://127.0.0.1:'+server.address().port);
   const el=id=>p.locator('#'+id),txt=id=>el(id).innerText(),check=async f=>{await p.waitForFunction(f)},state=async d=>p.waitForFunction(v=>document.querySelector('.workspace').dataset.detail===v,d);
   a.equal(await txt('exportMap'),'キー設定を書き出す');a.match(await el('downloadBtn').textContent(),/診断ログを保存/);
   await upload(p,'#mapFile','synthetic.json',text);await el('editWorkspace').waitFor();await state(detail);
   a.equal(await p.locator('.key').count(),49);a(!(await el('exportMap').isDisabled()));a.match(await txt('sourceName'),/synthetic.json/);
   const L=await el('leftHand').boundingBox(),R=await el('rightHand').boundingBox(),D=await el('keyDetail').boundingBox();
   if(detail==='sheet'){a(R.y>L.y+L.height);a(Math.abs(R.x-L.x)<2);a.equal(D,null)}else{
    a(R.x>L.x+L.width);a(Math.abs(R.y-L.y)<2);a(detail==='side'?D.x>=R.x+R.width:D.y>L.y+L.height);
   }
   const k=p.locator('[data-slot="0"]');a((await k.boundingBox()).width>=44);await p.locator('#editLayers button').nth(1).click();
   await k.evaluate(e=>e.scrollIntoView({block:'center'}));const scrollBefore=await p.evaluate(()=>scrollY);await k.click();
   if(detail==='sheet'){a.equal(await p.evaluate(()=>scrollY),scrollBefore);a(await el('mobileEdit').isVisible());a(await el('exportMap').isVisible());a(!(await el('keySearch').isVisible()));
    await el('mobileEdit').click();a(await el('keySearch').isVisible());a(!(await el('keySearch').evaluate(e=>document.activeElement===e)));}
   await el('keySearch').fill('たぶ');a.equal(await p.locator('#choices [data-value="43"]').count(),1);
   await el('keySearch').dispatchEvent('compositionstart');await el('keySearch').press('Enter');await el('keySearch').dispatchEvent('compositionend');a.match(await txt('editCount'),/0/);
   await p.locator('[data-value="43"]').click();a.match(await txt('editCount'),/1/);
   if(detail==='sheet'){await check(()=>!document.querySelector('#editSheet').open);a(await k.evaluate(e=>e===document.activeElement));a.match(await txt('mobileSummary'),/Tab|タブ/i);
    await el('mobileEdit').click();await p.keyboard.press('Escape');await check(()=>!document.querySelector('#editSheet').open);a(await k.evaluate(e=>e===document.activeElement));}
   // No state reset across manual layout, narrow fallback, and restoring the viewport.
   await el('layoutChoice').selectOption('stack');a.equal(await p.locator('.workspace').getAttribute('data-hands'),'stack');
   await el('layoutChoice').selectOption('row');await p.setViewportSize({width:428,height:926});await state('sheet');
   a.equal(await p.locator('.workspace').getAttribute('data-hands'),'stack');a.equal(await el('layoutChoice').inputValue(),'row');
   await p.setViewportSize({width:900,height:1440});await state('below');a.equal(await p.locator('.workspace').getAttribute('data-hands'),'row');
   await p.setViewportSize({width,height});await state(detail);
   a.equal(await k.getAttribute('aria-pressed'),'true');a.equal(await p.locator('#editLayers [aria-pressed=true]').innerText(),'L1');a.match(await txt('editCount'),/1/);
   await el('undoMap').click();a.match(await txt('editCount'),/0/);await el('redoMap').click();a.match(await txt('editCount'),/1/);
   await upload(p,'#mapFile','bad.json','{');await check(()=>document.querySelector('#editorMessage').classList.contains('error'));
   a.match(await txt('editorMessage'),/編集中の設定はそのまま/);a.match(await txt('sourceName'),/synthetic/);a.match(await txt('editCount'),/1/);
   await el('diagnosticPanel').scrollIntoViewIfNeeded();const ex=await el('exportMap').boundingBox();a(ex.y>=0&&ex.y+ex.height<=height);a(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   const dl=p.waitForEvent('download');await el('exportMap').click();const out=JSON.parse(await fs.readFile(await(await dl).path(),'utf8'));
   const changes=out.keymap.flatMap((s,l)=>s.filter((e,i)=>e.val!==original.keymap[l][i].val).map(e=>[l,e.row,e.col,e.val]));a.deepEqual(changes,[[1,0,0,43]]);a.equal(out.MD5,checksum(out.keymap));
   await el('undoMap').click();await p.evaluate(v=>window.OrcaEditUI.importSnapshot(v),values);await check(()=>document.querySelector('#exportMap').disabled);
   await k.click();if(detail==='sheet')await el('mobileEdit').click();await el('keySearch').fill('たぶ');await p.locator('[data-value="43"]').click();a.match(await txt('editCount'),/1/);
   a.match(await txt('exportReason'),/ひな型が必要.*実機未反映/);a(await el('chooseTemplate').isVisible());a.match(await txt('hardwareNotice'),/実機.*反映されません/);
   const mismatch=fixture();mismatch.keymap[0][0].val=3;mismatch.MD5=checksum(mismatch.keymap);
   await upload(p,'#templateFile','wrong-template.json',JSON.stringify(mismatch));await check(()=>document.querySelector('#editorMessage').classList.contains('error'));
   a.match(await txt('editorMessage'),/実機/);a.match(await txt('exportReason'),/ひな型が必要/);a(await el('exportMap').isDisabled());a.match(await txt('editCount'),/1/);
   await upload(p,'#templateFile','valid.json',text);await check(()=>!document.querySelector('#exportMap').disabled);a.match(await txt('editCount'),/1/);
   await el('undoMap').click();await p.reload();a.equal(await el('layoutChoice').inputValue(),'row');a.deepEqual(errors,[]);console.log('PASS',width+'x'+height,'both sources, export and state preservation');
  }finally{await ctx.close()}
 }}finally{if(browser)await browser.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1});
