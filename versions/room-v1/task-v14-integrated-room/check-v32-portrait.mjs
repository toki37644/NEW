import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFile,mkdtemp,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
const origin=process.env.CHRISTMAS_PREVIEW_URL || 'http://127.0.0.1:8750';
async function until(fn,label,ms=85000){const end=Date.now()+ms;while(Date.now()<end){const r=await fn();if(r)return r;await delay(120);}throw Error(label);}
const profile=await mkdtemp(join(tmpdir(),'christmas-v12-smoke-'));
const chrome=spawn(process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--remote-debugging-port=0','--user-data-dir='+profile,'--no-first-run','--disable-extensions','--enable-webgl','--ignore-gpu-blocklist','--use-angle=d3d11','about:blank'],{windowsHide:true,stdio:'ignore'});
let ws;
try{
 const port=await until(async()=>{try{return (await readFile(join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0];}catch{return null;}},'Chrome failed to start');
 const target=(await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(t=>t.type==='page');
 ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise(resolve=>ws.addEventListener('open',resolve,{once:true}));
 let num=0;const pending=new Map(),errors=[];
 ws.addEventListener('message',({data})=>{const k=JSON.parse(data);if(k.id){const p=pending.get(k.id);pending.delete(k.id);k.error?p.reject(Error(k.error.message)):p.resolve(k.result);}else if(k.method==='Runtime.exceptionThrown')errors.push(k.params.exceptionDetails.exception?.description);});
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++num;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
 const run=async expression=>{const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description);return r.result.value;};
 await send('Page.enable');await send('Runtime.enable');await send('Network.enable');
 const width=Number(process.argv[2]||390),height=Number(process.argv[3]||844);
 const mobile=process.argv[4]!=='desktop', alt=process.argv.includes('altOverview'), overviewOnly=process.argv.includes('overviewOnly'),extra=(alt?'&altOverview=1':'')+(process.argv.includes('publicSafe')?'&nobackdrop=1':'');
 await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile,screenOrientation:{type:mobile?'portraitPrimary':'landscapePrimary',angle:0}});
 await send('Emulation.setTouchEmulationEnabled',{enabled:mobile,maxTouchPoints:5});
 const vp=async()=>run('({w:innerWidth,h:innerHeight})');
 const show=async id=>{try{await until(()=>run("previewQA.state().current==="+JSON.stringify(id)+"&&!previewQA.state().transition"),'camera '+id,11000);}catch(e){console.error(await run('JSON.stringify(previewQA.state())'));throw e;}};
 const gesture=async(points,held)=>{const dispatch=(type,point)=>send('Input.dispatchTouchEvent',{type,touchPoints:point?[{x:point[0],y:point[1],id:7,radiusX:4,radiusY:4,force:.8}]:[]});await dispatch('touchStart',points[0]);for(const point of points.slice(1))await dispatch('touchMove',point);if(held)await held();await dispatch('touchEnd');};
 const tap=async(x,y)=>mobile?gesture([[x,y]]):(await send('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',buttons:1,clickCount:1}),await send('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',buttons:0,clickCount:1}));
 const screen=async name=>{const {data}=await send('Page.captureScreenshot',{format:'png'});if(process.argv.includes('publicSafe'))return;await writeFile((mobile?'mobile':'desktop-tight')+'-'+width+(alt?'-alt':'')+'-'+name+'.png',Buffer.from(data,'base64'));};
 const prop=async id=>{
   const targets=await run('previewQA.targets()'); const t=targets[id];
   assert(t.hit===id &&t.uv.every(v=>v>.01&&v<.99),JSON.stringify({id,t}));
   assert(await run("document.elementFromPoint("+t.pixel.join(',')+")?.tagName==='CANVAS'"),'visible '+id);
   await tap(...t.pixel);await show(id);
 };
 const press=async text=>{assert(await run("(()=>{const b=[...document.querySelectorAll('#feature-panel button')].find(e=>e.textContent==="+JSON.stringify(text)+");b?.click();return !!b})()"),text);};
 const back=async()=>{await run("document.querySelector('#overview').click()");await show('overview');};
 const ready=async(wipe=false)=>{
   await until(()=>run("!!window.v1UI?.data && !!window.previewQA && document.querySelector('#glass').classList.contains('has-backdrop')").catch(()=>false),'room ready');
   if(wipe&&mobile){
      const g=await run("(()=>{const b=document.querySelector('#glass').getBoundingClientRect();return [b.x,b.y,b.width,b.height]})()");
      const x=u=>Math.round(g[0]+g[2]*u), y=v=>Math.round(g[1]+g[3]*v), points=[];
      for(let i=0;i<11;i++){ const lr=[.16,.31,.48,.65,.81,.91];if(i%2)lr.reverse();for(const a of lr)points.push([x(a),y(.19+i*.056)]);}
      let heldAt;
      await gesture(points,async()=>{assert.equal(await run('previewQA.state().current'),'outside');assert.equal(await run('previewQA.state().transition'),null);heldAt=await run('performance.now()');});
      await show('overview'); const entry=await run('previewQA.state()');assert(entry.entryStartedAt-heldAt>=715,entry.entryStartedAt-heldAt);assert.equal(entry.entryPath.cleared,true);
   }else{await run("document.querySelector('#enter').click()");await show('overview');}
   await until(()=>run("document.querySelector('#windowShot').hidden"),'window overlay removed',10000);
 };
 await send('Page.navigate',{url:origin+'/?qa=1'+extra});await ready(true);assert.deepEqual(await vp(),{w:width,h:height});
 await run("document.querySelector('#feature-notice').hidden=true");await screen('01-overview');
 console.log('targets',JSON.stringify(await run('previewQA.targets()'))); if(overviewOnly)process.exitCode=0; else{
 if(mobile){
    const before=await run('previewQA.state().forward');
    await gesture([[width*.53,height*.45],[width*.75,height*.48],[width*.96,height*.50]]);
    const after=await run('previewQA.state().forward'),delta=Math.acos(Math.max(-1,Math.min(1,before.reduce((n,x,i)=>n+x*after[i],0))));
    assert(delta>.05&&delta<.20,delta);await show('overview');
    await run("document.querySelector('[data-view=tree]').click()");await show('tree');await back();
 }
 await prop('tree');await screen('04-read-share');await press('生成邀请链接');
 const invite=await until(()=>run('window.v1UI.invite'),'invite');
 await send('Network.clearBrowserCookies');await send('Page.navigate',{url:origin+'/?qa=1&guest=1'+extra+new URL(invite).hash});await ready();
 await run("document.querySelector('#feature-notice').hidden=true");
 await prop('desk');await screen('02-write');
 if(mobile){const visible=await run("(()=>{const p=document.querySelector('#feature-panel'),q=[...p.querySelectorAll('button')].find(b=>b.textContent==='写好了，去树边');return q.getBoundingClientRect().bottom<=p.getBoundingClientRect().bottom;})()");assert(visible,'write submit inside portrait panel');}
 await run("document.querySelector('#feature-panel input').value='竖屏来客';document.querySelector('#feature-panel textarea').value='祝你圣诞快乐';");
 await press('写好了，去树边');await show('hang');
 const branch=await run("(()=>{for(let y=150;y<innerHeight*.6;y+=18)for(let x=innerWidth*.36;x<innerWidth*.75;x+=11)if(previewQA.pick(x,y)==='tree'&&document.elementFromPoint(x,y)?.tagName==='CANVAS')return [x,y]})()");
 assert(branch,'visible branch hotspot');await tap(...branch);
 const first=await run('window.v1UI.spot.anchor');assert(first.startsWith('branch-v1-p32-'));
 assert.equal(await run('window.v1UI.data.items.length'),0);
 const next=await run("(()=>{for(let y=260;y<innerHeight*.60;y+=20)for(let x=innerWidth*.50;x<innerWidth*.76;x+=15)if(previewQA.pick(x,y)==='tree'&&document.elementFromPoint(x,y)?.tagName==='CANVAS')return [x,y]})()");
 assert(next,'second visible branch hotspot');await tap(...next);
 const selected=await run('window.v1UI.spot.anchor');assert.notEqual(selected,first);
 assert(await run("!document.querySelector('.placement-preview').hidden"));
 await screen('03-hang');
 await press('确认挂上');await show('tree');
 await run("window.v1UI.refresh(false)");
 const persisted=await run("window.v1UI.data.items.find(x=>x.kind==='card').anchor");assert.equal(selected,persisted);
 assert(await run("!!document.querySelector('.tree-item.card.attached.world-card') && previewQA.savedCardCount()===1"));
 await run("document.querySelector('#feature-notice').hidden=true");await screen('08-saved-world-card');
 const cardPixel=await run("(()=>{const b=document.querySelector('.tree-item.card.world-card'),r=b.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()");await tap(...cardPixel);
 await until(()=>run("document.querySelector('#content-dialog')?.textContent.includes('祝你圣诞快乐')"),'tap 3D greeting card');
 await run("document.querySelector('#content-dialog').close();document.querySelector('#feature-notice').hidden=true");
 if(process.argv.includes('greetingOnly')){assert.deepEqual(errors,[]);console.log('PASS '+width+'x'+height+' true branch pin, write/reselect/confirm/read, exact persisted 3D anchor and rendered card mesh.');}
 else{await back();await prop('gifts');await screen('07-gifts');
 await back();await prop('record');await screen('05-music');await press('窗边微光');await until(()=>run("document.querySelector('#feature-panel').textContent.includes('正在播放')"),'record starts');await press('停止播放');
 await back();await prop('tv');await screen('06-tv'); assert(await run("!!document.querySelector('#feature-panel input[type=file]')"));
 assert.deepEqual(errors,[]);
 console.log('PASS '+width+'x'+height+': original touch wipe+release, six stations and gift, guest card write/hang/read, limited drag and genuine tap routing; no JS errors.');}
}}finally{ws?.close();chrome.kill();}
