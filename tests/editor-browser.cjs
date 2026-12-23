'use strict';
// Install playwright + Chromium separately. Serves only this repository on loopback.
// Optional: CHROME_PATH=/path/to/chrome node tests/editor-browser.cjs
const {chromium}=require('playwright'),{createServer}=require('node:http'),{readFileSync,promises:fs}=require('node:fs'),path=require('node:path'),a=require('node:assert/strict'),{fixture,checksum}=require('./editor-fixture.cjs');
const root=path.resolve(__dirname,'..');
(async()=>{
 const server=createServer((req,res)=>{try{const logical=new URL(req.url,'http://localhost').pathname;
   const file=path.resolve(root,'.'+(logical==='/'?'/index.html':logical));if(!file.startsWith(root+'/'))throw Error();
   res.setHeader('Content-Type',({'.js':'text/javascript','.css':'text/css','.html':'text/html'})[path.extname(file)]||'text/plain');res.end(readFileSync(file));
 }catch(_){res.statusCode=404;res.end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),headless:true});
 for(const [width,height] of [[1440,900],[900,1440],[428,926]]){
  const ctx=await browser.newContext({viewport:{width,height},acceptDownloads:true});
  try{const p=await ctx.newPage(),errors=[];p.on('pageerror',e=>errors.push(String(e)));
   await p.goto('http://127.0.0.1:'+server.address().port);await p.locator('#mapFile').setInputFiles({name:'synthetic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(fixture()))});
   await p.locator('#editWorkspace').waitFor();a.equal(await p.locator('.key').count(),49);
   const L=await p.locator('#leftHand').boundingBox(),R=await p.locator('#rightHand').boundingBox(),D=await p.locator('#keyDetail').boundingBox();
   if(width===1440){a(R.x>L.x+L.width-1);a(D.x>R.x)}else{a(R.y>=L.y+L.height-1);a(Math.abs(R.x-L.x)<2)}
   await p.locator('[data-slot="0"]').click();await p.locator('#keySearch').fill('たぶ');a.equal(await p.locator('#choices [data-value="43"]').count(),1);
   await p.locator('#keySearch').dispatchEvent('compositionstart');await p.locator('#keySearch').press('Enter');
   await p.locator('#keySearch').dispatchEvent('compositionend');a.match(await p.locator('#editCount').innerText(),/0/);
   await p.locator('[data-value="43"]').click();a.match(await p.locator('#editCount').innerText(),/1/);await p.locator('#undoMap').click();a.match(await p.locator('#editCount').innerText(),/0/);
   await p.locator('#redoMap').click();a.match(await p.locator('#editCount').innerText(),/1/);
   await p.locator('#diagnosticPanel').scrollIntoViewIfNeeded();const ex=await p.locator('#exportMap').boundingBox();a(ex.y>=0&&ex.y+ex.height<=height);
   a(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));const dl=p.waitForEvent('download');await p.locator('#exportMap').click();
   const t=JSON.parse(await fs.readFile(await(await dl).path(),'utf8'));const f=fixture(),changes=t.keymap.flat().filter((k,i)=>k.val!==f.keymap.flat()[i].val);a.equal(changes.length,1);a.equal(changes[0].col,0);a.equal(changes[0].row,0);a.equal(changes[0].val,43);a.equal(t.MD5,checksum(t.keymap));a.deepEqual(errors,[]);console.log('PASS',width+'x'+height,'open → edit → Undo → Redo → save');
  }finally{await ctx.close()}
 }}finally{if(browser)await browser.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1});
